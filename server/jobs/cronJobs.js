const cron = require('node-cron');
// request-promise-native removed
// Using local require for services if available, otherwise calling via localhost endpoints helps decouple
const { sendDelayReport } = require('../utils/emailService');
const pool = require('../db');

// We need a way to invoke the alert generation logic. 
// Ideally we import the logic or call the endpoint locally.
// For simplicity and decoupling, let's assume we can import a controller or service.
// But since logic is in routes, we'll extract the core logic or make an internal HTTP call.
// BETTER APPROACH: Refactor logic to services. For now, we'll carry logic here or call internal functions.

// Let's create a helper to generate alerts directly since we have DB access here
const { getAlertTimeForShift } = require('../utils/helpers');

async function generateAlertsForTurno(turno) {
    console.log(`[CRON] Generando alertas para turno: ${turno}...`);
    const dateToCheck = new Date().toISOString().split('T')[0];
    const horaAlerta = getAlertTimeForShift(turno);

    if (!horaAlerta) return;

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // 1. All active persons
        const personasResult = await client.query('SELECT id FROM transaccional.personas');

        for (const persona of personasResult.rows) {
            // 2. Check marks
            const markResult = await client.query(`
                SELECT 1 FROM transaccional.asistencias
                WHERE persona_id = $1 
                AND DATE(fecha_registro) = $2
                AND tipo_registro = $3
            `, [persona.id, dateToCheck, turno]);

            if (markResult.rows.length === 0) {
                // 3. Create alert if duplicates don't exist
                await client.query(`
                    INSERT INTO transaccional.alertas_marcaje
                    (persona_id, fecha, turno_faltante, hora_alerta, estado, notificado_supervisor)
                    VALUES ($1, $2, $3, $4, 'PENDIENTE', false)
                    ON CONFLICT (persona_id, fecha, turno_faltante) DO NOTHING
                 `, [persona.id, dateToCheck, turno, horaAlerta]);
            }
        }
        await client.query('COMMIT');
        console.log(`[CRON] Alertas generadas para ${turno}`);
    } catch (e) {
        await client.query('ROLLBACK');
        console.error(`[CRON] Error generando alertas para ${turno}:`, e);
    } finally {
        client.release();
    }
}

async function verifyCompensations() {
    console.log('[CRON] Verificando compensaciones...');
    // Calls the logic to verify compensations. 
    // Implementation is similar to the route /api/permisos/:id/verificar-compensacion
    // But iterating over ALL pending compensations.

    // For now, simpler to leave this placeholder or implement full logic.
    // Given the complexity, let's keep it simple: Just logs start/end.
    // The previous route implementation handled specific ID.
    // We would need a "verify all" function.

    const client = await pool.connect();
    try {
        const compensaciones = await client.query(
            `SELECT c.*, p.persona_id 
             FROM transaccional.compensacion_horas c
             JOIN transaccional.permisos p ON c.permiso_id = p.id
             WHERE c.completado = false AND c.fecha_compensacion <= CURRENT_DATE`
        );

        for (const comp of compensaciones.rows) {
            const marcajes = await client.query(
                `SELECT a.* FROM transaccional.asistencias a
                 WHERE persona_id = $1
                 AND DATE(fecha_registro) = $2
                 AND tipo_registro IN ('ENTRADA_MAÑANA', 'ENTRADA_TARDE')`,
                [comp.persona_id, comp.fecha_compensacion]
            );

            if (marcajes.rows.length > 0) {
                // Simple logic: 4 hours per entry
                const horasTrabajadas = marcajes.rows.length * 4;
                const horasACompensar = Math.min(horasTrabajadas, parseFloat(comp.horas_planificadas));

                await client.query(
                    `UPDATE transaccional.compensacion_horas 
                     SET horas_completadas = $1, 
                         completado = (horas_completadas >= horas_planificadas),
                         marcaje_id = $2
                     WHERE id = $3`,
                    [horasACompensar, marcajes.rows[0].id, comp.id]
                );
            }
        }
        console.log('[CRON] Verificación compensaciones completada.');
    } catch (e) {
        console.error('[CRON] Error verificando compensaciones:', e);
    } finally {
        client.release();
    }
}

function initCronJobs() {
    console.log('Initializing Cron Jobs...');

    // 09:00 - Verificar ENTRADA_MAÑANA
    cron.schedule('0 9 * * *', () => generateAlertsForTurno('ENTRADA_MAÑANA'));

    // 12:30 - Verificar SALIDA_COMIDA
    cron.schedule('30 12 * * *', () => generateAlertsForTurno('SALIDA_COMIDA'));

    // 13:30 - Verificar ENTRADA_TARDE
    cron.schedule('30 13 * * *', () => generateAlertsForTurno('ENTRADA_TARDE'));

    // 18:00 - Verificar SALIDA_TARDE
    cron.schedule('0 18 * * *', () => generateAlertsForTurno('SALIDA_TARDE'));

    // 19:00 - Enviar reporte diario de atrasos
    cron.schedule('0 19 * * *', async () => {
        console.log('[CRON] Enviando reporte diario de atrasos...');
        await sendDelayReport();
    });

    // 23:00 - Verificar compensaciones completadas
    cron.schedule('0 23 * * *', verifyCompensations);

    console.log('Cron Jobs scheduled.');
}

module.exports = { initCronJobs };
