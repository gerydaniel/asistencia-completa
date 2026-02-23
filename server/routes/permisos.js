const express = require('express');
const router = express.Router();
const pool = require('../db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { asyncHandler } = require('../middleware/errorHandler');

// Configure multer for document uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, '../uploads/permisos');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'permiso-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/jpg', 'application/pdf'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Tipo de archivo no permitido. Solo PDF, JPG, PNG'), false);
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB
    }
});

/**
 * POST /api/permisos
 * Create a new permission request
 */
router.post('/', upload.single('documento_respaldo'), asyncHandler(async (req, res) => {
    const {
        persona_id,
        fecha_permiso,
        horas_solicitadas,
        motivo,
        compensaciones // JSON string: [{fecha, horas}, ...]
    } = req.body;

    // Validation
    if (!persona_id || !fecha_permiso || !horas_solicitadas || !motivo) {
        return res.status(400).json({
            error: 'Datos incompletos',
            message: 'persona_id, fecha_permiso, horas_solicitadas y motivo son requeridos'
        });
    }

    if (!req.file) {
        return res.status(400).json({
            error: 'Documento requerido',
            message: 'Debe adjuntar un documento de respaldo (PDF o imagen)'
        });
    }

    // Parse compensaciones
    let compensacionesArray;
    try {
        compensacionesArray = JSON.parse(compensaciones);
    } catch (e) {
        return res.status(400).json({
            error: 'Formato inválido',
            message: 'El campo compensaciones debe ser un JSON válido'
        });
    }

    // Validate compensaciones
    if (!Array.isArray(compensacionesArray) || compensacionesArray.length === 0) {
        return res.status(400).json({
            error: 'Compensaciones requeridas',
            message: 'Debe proporcionar al menos un día de compensación'
        });
    }

    if (compensacionesArray.length > 3) {
        return res.status(400).json({
            error: 'Máximo 3 días',
            message: 'Solo puede compensar en máximo 3 días diferentes'
        });
    }

    // Validate sum of compensation hours equals requested hours
    const totalCompensacion = compensacionesArray.reduce((sum, c) => sum + parseFloat(c.horas), 0);
    const horasSolicitadasNum = parseFloat(horas_solicitadas);

    if (Math.abs(totalCompensacion - horasSolicitadasNum) > 0.01) {
        return res.status(400).json({
            error: 'Horas no cuadran',
            message: `La suma de horas de compensación (${totalCompensacion}) debe ser igual a las horas solicitadas (${horasSolicitadasNum})`
        });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // Insert permission
        const documento_url = `/uploads/permisos/${req.file.filename}`;
        const permisoResult = await client.query(
            `INSERT INTO transaccional.permisos 
             (persona_id, fecha_permiso, horas_solicitadas, motivo, documento_respaldo, estado)
             VALUES ($1, $2, $3, $4, $5, 'PENDIENTE')
             RETURNING *`,
            [persona_id, fecha_permiso, horas_solicitadas, motivo, documento_url]
        );

        const permiso = permisoResult.rows[0];

        // Insert compensaciones
        for (const comp of compensacionesArray) {
            await client.query(
                `INSERT INTO transaccional.compensacion_horas 
                 (permiso_id, fecha_compensacion, horas_planificadas)
                 VALUES ($1, $2, $3)`,
                [permiso.id, comp.fecha, comp.horas]
            );
        }

        await client.query('COMMIT');

        // Fetch complete permission with compensaciones
        const completeResult = await pool.query(
            `SELECT 
                p.*,
                per.cedula,
                per.nombre,
                per.paterno,
                json_agg(
                    json_build_object(
                        'id', c.id,
                        'fecha_compensacion', c.fecha_compensacion,
                        'horas_planificadas', c.horas_planificadas,
                        'horas_completadas', c.horas_completadas,
                        'completado', c.completado
                    ) ORDER BY c.fecha_compensacion
                ) as compensaciones
             FROM transaccional.permisos p
             JOIN transaccional.personas per ON p.persona_id = per.id
             LEFT JOIN transaccional.compensacion_horas c ON p.id = c.permiso_id
             WHERE p.id = $1
             GROUP BY p.id, per.cedula, per.nombre, per.paterno`,
            [permiso.id]
        );

        res.status(201).json({
            message: 'Permiso solicitado exitosamente',
            permiso: completeResult.rows[0]
        });

    } catch (error) {
        await client.query('ROLLBACK');
        // Clean up uploaded file on error
        if (req.file) {
            fs.unlinkSync(req.file.path);
        }
        throw error;
    } finally {
        client.release();
    }
}));

/**
 * GET /api/permisos
 * List permissions with filters
 */
router.get('/', asyncHandler(async (req, res) => {
    const { estado, persona_id, from, to, page = 1, pageSize = 50 } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (estado) {
        conditions.push(`p.estado = $${paramIndex++}`);
        params.push(estado);
    }

    if (persona_id) {
        conditions.push(`p.persona_id = $${paramIndex++}`);
        params.push(persona_id);
    }

    if (from) {
        conditions.push(`p.fecha_permiso >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`p.fecha_permiso <= $${paramIndex++}`);
        params.push(to);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const limit = parseInt(pageSize);

    // Get total count
    const countQuery = `
        SELECT COUNT(*) as total
        FROM transaccional.permisos p
        ${whereClause}
    `;
    const countResult = await pool.query(countQuery, params);
    const totalCount = parseInt(countResult.rows[0].total);

    // Get data with compensaciones
    const dataQuery = `
        SELECT 
            p.*,
            per.cedula,
            per.nombre,
            per.paterno,
            per.materno,
            COALESCE(
                json_agg(
                    json_build_object(
                        'id', c.id,
                        'fecha_compensacion', c.fecha_compensacion,
                        'horas_planificadas', c.horas_planificadas,
                        'horas_completadas', c.horas_completadas,
                        'completado', c.completado
                    ) ORDER BY c.fecha_compensacion
                ) FILTER (WHERE c.id IS NOT NULL),
                '[]'
            ) as compensaciones
        FROM transaccional.permisos p
        JOIN transaccional.personas per ON p.persona_id = per.id
        LEFT JOIN transaccional.compensacion_horas c ON p.id = c.permiso_id
        ${whereClause}
        GROUP BY p.id, per.cedula, per.nombre, per.paterno, per.materno
        ORDER BY p.solicitado_at DESC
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
 * POST /api/permisos/:id/aprobar
 * Approve a permission request (supervisor)
 */
router.post('/:id/aprobar', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { usuario_id } = req.body; // Supervisor user ID

    // Check if permission exists and is pending
    const permisoResult = await pool.query(
        'SELECT * FROM transaccional.permisos WHERE id = $1',
        [id]
    );

    if (permisoResult.rows.length === 0) {
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Permiso no encontrado'
        });
    }

    const permiso = permisoResult.rows[0];

    if (permiso.estado !== 'PENDIENTE') {
        return res.status(400).json({
            error: 'Estado inválido',
            message: `El permiso ya fue ${permiso.estado.toLowerCase()}`
        });
    }

    // Update permission status
    const updateResult = await pool.query(
        `UPDATE transaccional.permisos 
         SET estado = 'APROBADO', aprobado_por = $1, aprobado_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [usuario_id, id]
    );

    res.json({
        message: 'Permiso aprobado exitosamente',
        permiso: updateResult.rows[0]
    });
}));

/**
 * POST /api/permisos/:id/rechazar
 * Reject a permission request
 */
router.post('/:id/rechazar', asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { usuario_id, comentario_rechazo } = req.body;

    if (!comentario_rechazo) {
        return res.status(400).json({
            error: 'Comentario requerido',
            message: 'Debe proporcionar un comentario de rechazo'
        });
    }

    const permisoResult = await pool.query(
        'SELECT * FROM transaccional.permisos WHERE id = $1',
        [id]
    );

    if (permisoResult.rows.length === 0) {
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Permiso no encontrado'
        });
    }

    const permiso = permisoResult.rows[0];

    if (permiso.estado !== 'PENDIENTE') {
        return res.status(400).json({
            error: 'Estado inválido',
            message: `El permiso ya fue ${permiso.estado.toLowerCase()}`
        });
    }

    const updateResult = await pool.query(
        `UPDATE transaccional.permisos 
         SET estado = 'RECHAZADO', rechazado_por = $1, rechazado_at = NOW(), comentario_rechazo = $2
         WHERE id = $3
         RETURNING *`,
        [usuario_id, comentario_rechazo, id]
    );

    res.json({
        message: 'Permiso rechazado',
        permiso: updateResult.rows[0]
    });
}));

/**
 * GET /api/permisos/:id/compensacion
 * Get compensation status for a permission
 */
router.get('/:id/compensacion', asyncHandler(async (req, res) => {
    const { id } = req.params;

    const result = await pool.query(
        `SELECT 
            c.*,
            a.fecha_registro as marcaje_fecha,
            a.tipo_registro as marcaje_tipo
         FROM transaccional.compensacion_horas c
         LEFT JOIN transaccional.asistencias a ON c.marcaje_id = a.id
         WHERE c.permiso_id = $1
         ORDER BY c.fecha_compensacion`,
        [id]
    );

    const compensaciones = result.rows;
    const totalPlanificadas = compensaciones.reduce((sum, c) => sum + parseFloat(c.horas_planificadas), 0);
    const totalCompletadas = compensaciones.reduce((sum, c) => sum + parseFloat(c.horas_completadas), 0);
    const porcentaje = totalPlanificadas > 0 ? (totalCompletadas / totalPlanificadas * 100).toFixed(1) : 0;

    res.json({
        compensaciones,
        resumen: {
            total_horas_planificadas: totalPlanificadas,
            total_horas_completadas: totalCompletadas,
            porcentaje_completado: parseFloat(porcentaje),
            completado: totalCompletadas >= totalPlanificadas
        }
    });
}));

/**
 * POST /api/permisos/:id/verificar-compensacion
 * Verify and update compensation status (called by cron job)
 */
router.post('/:id/verificar-compensacion', asyncHandler(async (req, res) => {
    const { id } = req.params;

    // Get all compensaciones for this permission
    const compensaciones = await pool.query(
        `SELECT * FROM transaccional.compensacion_horas 
         WHERE permiso_id = $1 AND completado = false`,
        [id]
    );

    let updated = 0;

    for (const comp of compensaciones.rows) {
        // Check if there are attendance marks for this compensation date
        const marcajes = await pool.query(
            `SELECT a.* 
             FROM transaccional.asistencias a
             JOIN transaccional.permisos p ON a.persona_id = p.persona_id
             WHERE p.id = $1
             AND DATE(a.fecha_registro) = $2
             AND a.tipo_registro IN ('ENTRADA_MAÑANA', 'ENTRADA_TARDE')`,
            [id, comp.fecha_compensacion]
        );

        if (marcajes.rows.length > 0) {
            // Calculate hours worked (simplified: count entry marks * 4 hours each)
            const horasTrabajadas = marcajes.rows.length * 4;
            const horasACompensar = Math.min(horasTrabajadas, parseFloat(comp.horas_planificadas));

            await pool.query(
                `UPDATE transaccional.compensacion_horas 
                 SET horas_completadas = $1, 
                     completado = (horas_completadas >= horas_planificadas),
                     marcaje_id = $2
                 WHERE id = $3`,
                [horasACompensar, marcajes.rows[0].id, comp.id]
            );

            updated++;
        }
    }

    res.json({
        message: `Verificación completada. ${updated} compensaciones actualizadas.`,
        updated
    });
}));

module.exports = router;
