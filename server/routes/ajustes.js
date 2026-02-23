const express = require('express');
const router = express.Router();
const pool = require('../db');
const { validateAjusteRequest } = require('../middleware/validation');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * POST /api/ajustes
 * Create a new adjustment request
 */
router.post('/', validateAjusteRequest, asyncHandler(async (req, res) => {
    const {
        persona_id,
        fecha_local,
        turno,
        accion,
        motivo,
        marcaje_original_id,
        hora_propuesta,
        solicitado_por = 1 // TODO: Get from auth middleware
    } = req.body;

    // Verify persona exists
    const personaCheck = await pool.query(
        'SELECT id FROM transaccional.personas WHERE id = $1',
        [persona_id]
    );

    if (personaCheck.rows.length === 0) {
        return res.status(404).json({
            error: 'Persona no encontrada',
            message: `No existe persona con id ${persona_id}`
        });
    }

    // If action is ELIMINAR or MODIFICAR, verify marcaje exists
    if (['ELIMINAR', 'MODIFICAR'].includes(accion)) {
        if (!marcaje_original_id) {
            return res.status(400).json({
                error: 'Validación fallida',
                message: 'marcaje_original_id es requerido para acciones ELIMINAR y MODIFICAR'
            });
        }

        const marcajeCheck = await pool.query(
            'SELECT id FROM transaccional.asistencias WHERE id = $1',
            [marcaje_original_id]
        );

        if (marcajeCheck.rows.length === 0) {
            return res.status(404).json({
                error: 'Marcaje no encontrado',
                message: `No existe marcaje con id ${marcaje_original_id}`
            });
        }
    }

    // Check for duplicate pending request
    const duplicateCheck = await pool.query(`
        SELECT id FROM transaccional.ajustes_marcaje
        WHERE persona_id = $1
        AND fecha_local = $2
        AND turno = $3
        AND estado IN ('PENDIENTE', 'APROBADO_SUPERVISOR')
    `, [persona_id, fecha_local, turno]);

    if (duplicateCheck.rows.length > 0) {
        return res.status(409).json({
            error: 'Solicitud duplicada',
            message: 'Ya existe una solicitud pendiente para esta persona, fecha y turno'
        });
    }

    // Insert adjustment request
    const result = await pool.query(`
        INSERT INTO transaccional.ajustes_marcaje (
            persona_id, fecha_local, turno, accion, motivo,
            solicitado_por, marcaje_original_id, hora_propuesta
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
    `, [persona_id, fecha_local, turno, accion, motivo, solicitado_por, marcaje_original_id, hora_propuesta]);

    res.status(201).json({
        message: 'Solicitud de ajuste creada exitosamente',
        ajuste: result.rows[0]
    });
}));

/**
 * GET /api/ajustes
 * List adjustment requests with filters
 */
router.get('/', asyncHandler(async (req, res) => {
    const { estado, persona_id, from, to } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (estado) {
        conditions.push(`a.estado = $${paramIndex++}`);
        params.push(estado.toUpperCase());
    }

    if (persona_id) {
        conditions.push(`a.persona_id = $${paramIndex++}`);
        params.push(parseInt(persona_id));
    }

    if (from) {
        conditions.push(`a.fecha_local >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`a.fecha_local <= $${paramIndex++}`);
        params.push(to);
    }

    const whereClause = conditions.length > 0 
        ? 'WHERE ' + conditions.join(' AND ') 
        : '';

    const query = `
        SELECT 
            a.*,
            p.cedula,
            p.nombre,
            p.paterno,
            u1.username as solicitado_por_username,
            u2.username as aprobado_supervisor_username,
            u3.username as aprobado_final_username,
            u4.username as rechazado_por_username
        FROM transaccional.ajustes_marcaje a
        JOIN transaccional.personas p ON a.persona_id = p.id
        LEFT JOIN transaccional.usuarios_app u1 ON a.solicitado_por = u1.id
        LEFT JOIN transaccional.usuarios_app u2 ON a.aprobado_supervisor_por = u2.id
        LEFT JOIN transaccional.usuarios_app u3 ON a.aprobado_final_por = u3.id
        LEFT JOIN transaccional.usuarios_app u4 ON a.rechazado_por = u4.id
        ${whereClause}
        ORDER BY a.solicitado_at DESC
    `;

    const result = await pool.query(query, params);

    res.json({
        ajustes: result.rows,
        total: result.rows.length
    });
}));

/**
 * POST /api/ajustes/:id/aprobar-supervisor
 * Supervisor approval (first level)
 */
router.post('/:id/aprobar-supervisor', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { usuario_id = 2 } = req.body; // TODO: Get from auth middleware

    // Verify user role
    const userCheck = await pool.query(
        'SELECT rol FROM transaccional.usuarios_app WHERE id = $1',
        [usuario_id]
    );

    if (userCheck.rows.length === 0 || !['SUPERVISOR', 'SUPERUSUARIO'].includes(userCheck.rows[0].rol)) {
        return res.status(403).json({
            error: 'Acceso denegado',
            message: 'Solo supervisores pueden aprobar solicitudes'
        });
    }

    // Get adjustment
    const ajusteCheck = await pool.query(
        'SELECT * FROM transaccional.ajustes_marcaje WHERE id = $1',
        [id]
    );

    if (ajusteCheck.rows.length === 0) {
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Solicitud de ajuste no existe'
        });
    }

    const ajuste = ajusteCheck.rows[0];

    if (ajuste.estado !== 'PENDIENTE') {
        return res.status(400).json({
            error: 'Estado inválido',
            message: `No se puede aprobar una solicitud en estado ${ajuste.estado}`
        });
    }

    // Update to supervisor approved
    const result = await pool.query(`
        UPDATE transaccional.ajustes_marcaje
        SET estado = 'APROBADO_SUPERVISOR',
            aprobado_supervisor_por = $1,
            aprobado_supervisor_at = NOW()
        WHERE id = $2
        RETURNING *
    `, [usuario_id, id]);

    res.json({
        message: 'Solicitud aprobada por supervisor',
        ajuste: result.rows[0]
    });
}));

/**
 * POST /api/ajustes/:id/aprobar-final
 * Final approval and execution (superuser only)
 */
router.post('/:id/aprobar-final', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { usuario_id = 1 } = req.body; // TODO: Get from auth middleware

    // Verify user role
    const userCheck = await pool.query(
        'SELECT rol FROM transaccional.usuarios_app WHERE id = $1',
        [usuario_id]
    );

    if (userCheck.rows.length === 0 || userCheck.rows[0].rol !== 'SUPERUSUARIO') {
        return res.status(403).json({
            error: 'Acceso denegado',
            message: 'Solo superusuarios pueden aprobar finalmente'
        });
    }

    // Get adjustment
    const ajusteCheck = await pool.query(
        'SELECT * FROM transaccional.ajustes_marcaje WHERE id = $1',
        [id]
    );

    if (ajusteCheck.rows.length === 0) {
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Solicitud de ajuste no existe'
        });
    }

    const ajuste = ajusteCheck.rows[0];

    if (ajuste.estado !== 'APROBADO_SUPERVISOR') {
        return res.status(400).json({
            error: 'Estado inválido',
            message: `Solo se pueden aprobar finalmente solicitudes en estado APROBADO_SUPERVISOR`
        });
    }

    // Begin transaction
    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        // Execute the adjustment based on action
        if (ajuste.accion === 'AGREGAR') {
            // Insert new attendance record
            await client.query(`
                INSERT INTO transaccional.asistencias (
                    persona_id, 
                    fecha_registro, 
                    tipo_registro, 
                    validado, 
                    origen, 
                    ajuste_id,
                    foto_url,
                    foto_hash
                ) VALUES ($1, $2::date + $3::time, $4, true, 'MANUAL', $5, '', '')
            `, [
                ajuste.persona_id,
                ajuste.fecha_local,
                ajuste.hora_propuesta || '08:00:00',
                ajuste.turno,
                ajuste.id
            ]);
        } else if (ajuste.accion === 'ELIMINAR') {
            // Soft delete or mark as invalid
            await client.query(`
                UPDATE transaccional.asistencias
                SET validado = false, ajuste_id = $1
                WHERE id = $2
            `, [ajuste.id, ajuste.marcaje_original_id]);
        } else if (ajuste.accion === 'MODIFICAR') {
            // Update existing record
            await client.query(`
                UPDATE transaccional.asistencias
                SET fecha_registro = $1::date + $2::time,
                    ajuste_id = $3,
                    origen = 'MANUAL'
                WHERE id = $4
            `, [
                ajuste.fecha_local,
                ajuste.hora_propuesta,
                ajuste.id,
                ajuste.marcaje_original_id
            ]);
        }

        // Update adjustment status
        await client.query(`
            UPDATE transaccional.ajustes_marcaje
            SET estado = 'APROBADO_FINAL',
                aprobado_final_por = $1,
                aprobado_final_at = NOW()
            WHERE id = $2
        `, [usuario_id, id]);

        await client.query('COMMIT');

        res.json({
            message: 'Solicitud aprobada y ejecutada exitosamente',
            ajuste_id: id
        });
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}));

/**
 * POST /api/ajustes/:id/rechazar
 * Reject an adjustment request
 */
router.post('/:id/rechazar', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { usuario_id = 2, comentario } = req.body; // TODO: Get from auth middleware

    if (!comentario || comentario.trim().length < 10) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: 'El comentario de rechazo es requerido (mínimo 10 caracteres)'
        });
    }

    // Get adjustment
    const ajusteCheck = await pool.query(
        'SELECT * FROM transaccional.ajustes_marcaje WHERE id = $1',
        [id]
    );

    if (ajusteCheck.rows.length === 0) {
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Solicitud de ajuste no existe'
        });
    }

    const ajuste = ajusteCheck.rows[0];

    if (!['PENDIENTE', 'APROBADO_SUPERVISOR'].includes(ajuste.estado)) {
        return res.status(400).json({
            error: 'Estado inválido',
            message: `No se puede rechazar una solicitud en estado ${ajuste.estado}`
        });
    }

    // Update to rejected
    const result = await pool.query(`
        UPDATE transaccional.ajustes_marcaje
        SET estado = 'RECHAZADO',
            rechazado_por = $1,
            rechazado_at = NOW(),
            comentario_rechazo = $2
        WHERE id = $3
        RETURNING *
    `, [usuario_id, comentario, id]);

    res.json({
        message: 'Solicitud rechazada',
        ajuste: result.rows[0]
    });
}));

module.exports = router;
