const express = require('express');
const router = express.Router();
const pool = require('../db');
const { asyncHandler } = require('../middleware/errorHandler');
const { getExpectedSchedules, getAlertTimeForShift } = require('../utils/helpers');

/**
 * GET /api/alertas/marcajes-faltantes
 * Get pending alerts
 */
router.get('/marcajes-faltantes', asyncHandler(async (req, res) => {
    const { from, to, persona_id, turno, estado = 'PENDIENTE', page = 1, pageSize = 50 } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (from) {
        conditions.push(`a.fecha >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`a.fecha <= $${paramIndex++}`);
        params.push(to);
    }

    if (persona_id) {
        conditions.push(`a.persona_id = $${paramIndex++}`);
        params.push(persona_id);
    }

    if (turno) {
        conditions.push(`a.turno_faltante = $${paramIndex++}`);
        params.push(turno);
    }

    if (estado) {
        conditions.push(`a.estado = $${paramIndex++}`);
        params.push(estado);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const limit = parseInt(pageSize);

    // Get total count
    const countQuery = `
        SELECT COUNT(*) as total
        FROM transaccional.alertas_marcaje a
        ${whereClause}
    `;
    const countResult = await pool.query(countQuery, params);
    const totalCount = parseInt(countResult.rows[0].total);

    // Get alerts with person details
    const dataQuery = `
        SELECT 
            a.*,
            p.cedula,
            p.nombre,
            p.paterno,
            p.materno,
            perm.id as permiso_id,
            perm.motivo as permiso_motivo
        FROM transaccional.alertas_marcaje a
        JOIN transaccional.personas p ON a.persona_id = p.id
        LEFT JOIN transaccional.permisos perm ON a.permiso_id = perm.id
        ${whereClause}
        ORDER BY a.fecha DESC, a.hora_alerta DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex}
    `;
    params.push(limit, offset);

    const dataResult = await pool.query(dataQuery, params);

    res.json({
        data: dataResult.rows,
        total_count: totalCount,
        page: parseInt(page),
        pageSize: limit,
        total_pages: Math.ceil(totalCount / limit)
    });
}));

/**
 * POST /api/alertas/generar
 * Generate alerts for missing marks (called by cron jobs)
 */
router.post('/generar', asyncHandler(async (req, res) => {
    const { turno, fecha } = req.body; // turno: 'ENTRADA_MAÑANA', etc.

    if (!turno) {
        return res.status(400).json({ error: 'Turno requerido' });
    }

    // Use provided date or today
    const dateToCheck = fecha || new Date().toISOString().split('T')[0];

    // Get alert time for this shift
    const horaAlerta = getAlertTimeForShift(turno);

    if (!horaAlerta) {
        return res.status(400).json({ error: 'Turno inválido o sin hora de alerta configurada' });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Get all active persons
        // Note: In a real system you might filter by active status or contract
        const personasQuery = `SELECT id FROM transaccional.personas`;
        const personasResult = await client.query(personasQuery);
        const personas = personasResult.rows;

        let alertsGenerated = 0;

        for (const persona of personas) {
            // 2. Check if person has marked for this shift
            const markQuery = `
                SELECT 1 FROM transaccional.asistencias
                WHERE persona_id = $1 
                AND DATE(fecha_registro) = $2
                AND tipo_registro = $3
            `;
            const markResult = await client.query(markQuery, [persona.id, dateToCheck, turno]);

            // 3. If no mark, generate alert
            if (markResult.rows.length === 0) {
                // Check if alert already exists to avoid duplicates
                const alertExists = await client.query(`
                    SELECT 1 FROM transaccional.alertas_marcaje
                    WHERE persona_id = $1 AND fecha = $2 AND turno_faltante = $3
                `, [persona.id, dateToCheck, turno]);

                if (alertExists.rows.length === 0) {
                    // Check if there is an approved permission covering this date
                    // If so, we could auto-justify or mark differently, but requirement says 
                    // "generate alert" then justify. We'll link permission if exists.

                    const permQuery = `
                        SELECT id FROM transaccional.permisos
                        WHERE persona_id = $1 
                        AND fecha_permiso = $2
                        AND estado = 'APROBADO'
                    `;
                    const permResult = await client.query(permQuery, [persona.id, dateToCheck]);
                    const permisoId = permResult.rows.length > 0 ? permResult.rows[0].id : null;
                    const estado = permisoId ? 'JUSTIFICADO' : 'PENDIENTE';

                    await client.query(`
                        INSERT INTO transaccional.alertas_marcaje
                        (persona_id, fecha, turno_faltante, hora_alerta, estado, permiso_id, notificado_supervisor)
                        VALUES ($1, $2, $3, $4, $5, $6, false)
                    `, [persona.id, dateToCheck, turno, horaAlerta, estado, permisoId]);

                    alertsGenerated++;
                }
            }
        }

        await client.query('COMMIT');

        res.json({
            message: `Proceso completado. ${alertsGenerated} alertas generadas.`,
            alerts_generated: alertsGenerated,
            turno,
            fecha: dateToCheck
        });

    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}));

/**
 * POST /api/alertas/:id/justificar
 * Link an alert to a permission
 */
router.post('/:id/justificar', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { permiso_id } = req.body;

    if (!permiso_id) {
        return res.status(400).json({ error: 'ID de permiso requerido' });
    }

    // Verify permission exists
    const permResult = await pool.query(
        'SELECT * FROM transaccional.permisos WHERE id = $1',
        [permiso_id]
    );

    if (permResult.rows.length === 0) {
        return res.status(404).json({ error: 'Permiso no encontrado' });
    }

    // Update alert
    const result = await pool.query(
        `UPDATE transaccional.alertas_marcaje
         SET estado = 'JUSTIFICADO', permiso_id = $1
         WHERE id = $2
         RETURNING *`,
        [permiso_id, id]
    );

    if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Alerta no encontrada' });
    }

    res.json({
        message: 'Alerta justificada exitosamente',
        alerta: result.rows[0]
    });
}));

/**
 * GET /api/alertas/por-persona/:personaId
 * Get alerts for a specific person
 */
router.get('/por-persona/:personaId', asyncHandler(async (req, res) => {
    const { personaId } = req.params;
    const { limit = 10 } = req.query;

    const result = await pool.query(
        `SELECT a.*, p.motivo as permiso_motivo
         FROM transaccional.alertas_marcaje a
         LEFT JOIN transaccional.permisos p ON a.permiso_id = p.id
         WHERE a.persona_id = $1
         ORDER BY a.fecha DESC, a.hora_alerta DESC
         LIMIT $2`,
        [personaId, limit]
    );

    res.json(result.rows);
}));

module.exports = router;
