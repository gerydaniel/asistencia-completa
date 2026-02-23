const express = require('express');
const router = express.Router();
const pool = require('../db');
const { validateReportQuery } = require('../middleware/validation');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * GET /api/reportes
 * Advanced reporting with filters and pagination
 */
router.get('/', validateReportQuery, asyncHandler(async (req, res) => {
    const {
        from,
        to,
        cedula,
        turno,
        soloAtrasos,
        validado,
        page = 1,
        pageSize = 50
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(pageSize);
    const limit = parseInt(pageSize);

    // Build dynamic WHERE clause
    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (from) {
        conditions.push(`DATE(a.fecha_registro) >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`DATE(a.fecha_registro) <= $${paramIndex++}`);
        params.push(to);
    }

    if (cedula) {
        conditions.push(`p.cedula LIKE $${paramIndex++}`);
        params.push(`%${cedula}%`);
    }

    if (turno) {
        const turnoUpper = turno.toUpperCase();
        conditions.push(`a.tipo_registro LIKE $${paramIndex++}`);
        params.push(`%${turnoUpper}%`);
    }

    if (soloAtrasos === '1') {
        conditions.push('a.atraso_minutos > 0');
    }

    if (validado !== undefined) {
        conditions.push(`a.validado = $${paramIndex++}`);
        params.push(validado === '1');
    }

    const whereClause = conditions.length > 0
        ? 'WHERE ' + conditions.join(' AND ')
        : '';

    // Get total count
    const countQuery = `
        SELECT COUNT(*) as total
        FROM transaccional.asistencias a
        JOIN transaccional.personas p ON a.persona_id = p.id
        ${whereClause}
    `;
    const countResult = await pool.query(countQuery, params);
    const totalCount = parseInt(countResult.rows[0].total);

    // Get paginated data
    const dataQuery = `
        SELECT 
            a.id,
            a.persona_id,
            p.cedula,
            p.nombre,
            p.paterno,
            p.materno,
            p.consultoria,
            a.fecha_registro,
            a.tipo_registro,
            a.validado,
            a.origen,
            a.atraso_minutos,
            a.foto_url,
            a.ajuste_id
        FROM transaccional.asistencias a
        JOIN transaccional.personas p ON a.persona_id = p.id
        ${whereClause}
        ORDER BY a.fecha_registro DESC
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
 * GET /api/reportes/resumen
 * Summary metrics for dashboard
 */
router.get('/resumen', asyncHandler(async (req, res) => {
    const { from, to } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (from) {
        conditions.push(`DATE(fecha_registro) >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`DATE(fecha_registro) <= $${paramIndex++}`);
        params.push(to);
    }

    const whereClause = conditions.length > 0
        ? 'WHERE ' + conditions.join(' AND ')
        : '';

    // Get basic metrics
    const metricsQuery = `
        SELECT 
            COUNT(*) as total_registros,
            SUM(CASE WHEN atraso_minutos = 0 THEN 1 ELSE 0 END) as puntuales,
            SUM(CASE WHEN atraso_minutos > 0 THEN 1 ELSE 0 END) as atrasados
        FROM transaccional.asistencias
        ${whereClause}
    `;
    const metricsResult = await pool.query(metricsQuery, params);

    // Get top delays
    const topQuery = `
        SELECT 
            p.cedula,
            p.nombre,
            p.paterno,
            SUM(a.atraso_minutos) as total_minutos,
            COUNT(*) as veces
        FROM transaccional.asistencias a
        JOIN transaccional.personas p ON a.persona_id = p.id
        ${whereClause}
        ${whereClause ? 'AND' : 'WHERE'} a.atraso_minutos > 0
        GROUP BY p.cedula, p.nombre, p.paterno
        ORDER BY total_minutos DESC
        LIMIT 5
    `;
    const topResult = await pool.query(topQuery, params);

    res.json({
        total_registros: parseInt(metricsResult.rows[0].total_registros),
        puntuales: parseInt(metricsResult.rows[0].puntuales),
        atrasados: parseInt(metricsResult.rows[0].atrasados),
        top_atrasos: topResult.rows
    });
}));

/**
 * GET /api/reportes/ausencias
 * Find missing attendance marks
 */
router.get('/ausencias', asyncHandler(async (req, res) => {
    const { from, to } = req.query;

    if (!from || !to) {
        return res.status(400).json({
            error: 'Parámetros requeridos',
            message: 'Los parámetros "from" y "to" son obligatorios'
        });
    }

    // Get all persons and dates in range
    // Then check which marks are missing
    const query = `
        WITH date_range AS (
            SELECT generate_series(
                $1::date,
                $2::date,
                '1 day'::interval
            )::date AS fecha
        ),
        personas_activas AS (
            SELECT DISTINCT persona_id, cedula, nombre, paterno
            FROM transaccional.v_asistencias_completas
            WHERE fecha_local BETWEEN $1 AND $2
        ),
        expected_marks AS (
            SELECT 
                p.persona_id,
                p.cedula,
                p.nombre,
                p.paterno,
                d.fecha,
                unnest(ARRAY['ENTRADA_MAÑANA', 'SALIDA_MAÑANA', 'ENTRADA_TARDE', 'SALIDA_TARDE']) as tipo_esperado
            FROM personas_activas p
            CROSS JOIN date_range d
        ),
        actual_marks AS (
            SELECT 
                persona_id,
                DATE(fecha_registro) as fecha,
                tipo_registro
            FROM transaccional.asistencias
            WHERE DATE(fecha_registro) BETWEEN $1 AND $2
        )
        SELECT 
            e.cedula,
            e.nombre,
            e.paterno,
            e.fecha,
            e.tipo_esperado as tipo_faltante
        FROM expected_marks e
        LEFT JOIN actual_marks a 
            ON e.persona_id = a.persona_id 
            AND e.fecha = a.fecha 
            AND e.tipo_esperado = a.tipo_registro
        WHERE a.tipo_registro IS NULL
        ORDER BY e.fecha DESC, e.cedula, e.tipo_esperado
        LIMIT 500
    `;

    const result = await pool.query(query, [from, to]);

    res.json({
        ausencias: result.rows,
        total: result.rows.length
    });
}));

/**
 * GET /api/reportes/export
 * Export to CSV
 */
router.get('/export', asyncHandler(async (req, res) => {
    const { from, to, format = 'csv' } = req.query;

    if (format !== 'csv') {
        return res.status(400).json({
            error: 'Formato no soportado',
            message: 'Solo se soporta formato CSV'
        });
    }

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (from) {
        conditions.push(`DATE(a.fecha_registro) >= $${paramIndex++}`);
        params.push(from);
    }

    if (to) {
        conditions.push(`DATE(a.fecha_registro) <= $${paramIndex++}`);
        params.push(to);
    }

    const whereClause = conditions.length > 0
        ? 'WHERE ' + conditions.join(' AND ')
        : '';

    const query = `
        SELECT 
            p.cedula,
            p.nombre,
            p.paterno,
            p.materno,
            p.consultoria,
            TO_CHAR(a.fecha_registro, 'YYYY-MM-DD') as fecha,
            TO_CHAR(a.fecha_registro, 'HH24:MI:SS') as hora,
            a.tipo_registro,
            a.atraso_minutos,
            CASE WHEN a.validado THEN 'SI' ELSE 'NO' END as validado,
            a.origen
        FROM transaccional.asistencias a
        JOIN transaccional.personas p ON a.persona_id = p.id
        ${whereClause}
        ORDER BY a.fecha_registro DESC
    `;

    const result = await pool.query(query, params);

    // Generate CSV
    const headers = ['Cedula', 'Nombre', 'Paterno', 'Materno', 'Consultoria', 'Fecha', 'Hora', 'Tipo', 'Atraso (min)', 'Validado', 'Origen'];
    const csvRows = [headers.join(',')];

    result.rows.forEach(row => {
        const values = [
            row.cedula,
            row.nombre,
            row.paterno || '',
            row.materno || '',
            row.consultoria || '',
            row.fecha,
            row.hora,
            row.tipo_registro,
            row.atraso_minutos,
            row.validado,
            row.origen
        ];
        csvRows.push(values.map(v => `"${v}"`).join(','));
    });

    const csv = csvRows.join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="reporte_${Date.now()}.csv"`);
    res.send('\uFEFF' + csv); // BOM for Excel UTF-8 support
}));

/**
 * GET /api/reportes/por-empleado
 * Detailed report for a specific employee with daily breakdown and permissions
 */
router.get('/por-empleado', asyncHandler(async (req, res) => {
    const { persona_id, from, to } = req.query;

    if (!persona_id || !from || !to) {
        return res.status(400).json({ error: 'Parámetros requeridos: persona_id, from, to' });
    }

    // 1. Get employee details
    const personaQuery = 'SELECT cedula, nombre, paterno, materno FROM transaccional.personas WHERE id = $1';
    const personaResult = await pool.query(personaQuery, [persona_id]);

    if (personaResult.rows.length === 0) {
        return res.status(404).json({ error: 'Empleado no encontrado' });
    }
    const empleado = personaResult.rows[0];

    // 2. Get attendance marks
    // We want to pivot this data in JS or use a complex query. Let's do JS processing for flexibility
    const marksQuery = `
        SELECT 
            DATE(fecha_registro) as fecha,
            tipo_registro,
            fecha_registro,
            atraso_minutos,
            validado
        FROM transaccional.asistencias
        WHERE persona_id = $1 
        AND DATE(fecha_registro) BETWEEN $2 AND $3
        ORDER BY fecha_registro
    `;
    const marksResult = await pool.query(marksQuery, [persona_id, from, to]);

    // 3. Get permissions
    const permQuery = `
        SELECT 
            p.id,
            p.fecha_permiso,
            p.horas_solicitadas,
            p.estado,
            c.completado as compensado
        FROM transaccional.permisos p
        LEFT JOIN (
            SELECT permiso_id, bool_and(completado) as completado 
            FROM transaccional.compensacion_horas 
            GROUP BY permiso_id
        ) c ON p.id = c.permiso_id
        WHERE p.persona_id = $1 
        AND p.fecha_permiso BETWEEN $2 AND $3
        AND p.estado = 'APROBADO'
    `;
    const permResult = await pool.query(permQuery, [persona_id, from, to]);

    // Process Data
    const daysMap = {};
    let totalMinutosRetraso = 0;
    let diasConRetraso = 0;

    // Initialize days map with marks
    marksResult.rows.forEach(row => {
        const fechaStr = row.fecha.toISOString().split('T')[0];
        if (!daysMap[fechaStr]) {
            daysMap[fechaStr] = {
                fecha: fechaStr,
                marcados: [],
                permiso: null
            };
        }

        daysMap[fechaStr].marcados.push({
            tipo: row.tipo_registro,
            hora: new Date(row.fecha_registro).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
            atraso_minutos: row.atraso_minutos,
            validado: row.validado
        });

        if (row.atraso_minutos > 0) {
            totalMinutosRetraso += row.atraso_minutos;
        }
    });

    // Count days with delays (any mark > 0 delay in a day counts the day as delayed)
    Object.values(daysMap).forEach(day => {
        if (day.marcados.some(m => m.atraso_minutos > 0)) {
            diasConRetraso++;
        }
    });

    // Add permissions to days
    let horasPermisoAprobadas = 0;
    permResult.rows.forEach(perm => {
        const fechaStr = perm.fecha_permiso.toISOString().split('T')[0];
        horasPermisoAprobadas += parseFloat(perm.horas_solicitadas);

        if (!daysMap[fechaStr]) {
            daysMap[fechaStr] = {
                fecha: fechaStr,
                marcados: [],
                permiso: null
            };
        }

        daysMap[fechaStr].permiso = {
            id: perm.id,
            horas: perm.horas_solicitadas,
            estado: perm.estado,
            compensado: perm.compensado || false
        };
    });

    // Get Pending Compensation Hours
    const pendingCompQuery = `
        SELECT SUM(horas_planificadas - horas_completadas) as pendientes
        FROM transaccional.compensacion_horas ch
        JOIN transaccional.permisos p ON ch.permiso_id = p.id
        WHERE p.persona_id = $1 AND p.estado = 'APROBADO'
    `;
    const pendingResult = await pool.query(pendingCompQuery, [persona_id]);
    const horasPendienteCompensar = parseFloat(pendingResult.rows[0].pendientes || 0);

    const detallePorDia = Object.values(daysMap).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));

    res.json({
        empleado: {
            cedula: empleado.cedula,
            nombre: `${empleado.nombre} ${empleado.paterno || ''} ${empleado.materno || ''}`.trim()
        },
        periodo: { desde: from, hasta: to },
        resumen: {
            dias_con_retraso: diasConRetraso,
            total_minutos_retraso: totalMinutosRetraso,
            promedio_retraso: diasConRetraso > 0 ? Math.round(totalMinutosRetraso / diasConRetraso) : 0,
            horas_permiso_aprobadas: horasPermisoAprobadas,
            horas_pendiente_compensar: horasPendienteCompensar
        },
        detalle_por_dia: detallePorDia
    });
}));

/**
 * GET /api/reportes/resumen-permisos
 * Overall summary of permissions for a period
 */
router.get('/resumen-permisos', asyncHandler(async (req, res) => {
    const { from, to } = req.query;

    const conditions = [];
    const params = [];
    let paramIndex = 1;

    if (from) {
        conditions.push(`fecha_permiso >= $${paramIndex++}`);
        params.push(from);
    }
    if (to) {
        conditions.push(`fecha_permiso <= $${paramIndex++}`);
        params.push(to);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const query = `
        SELECT 
            COUNT(*) FILTER (WHERE estado = 'APROBADO') as total_permisos_aprobados,
            SUM(horas_solicitadas) FILTER (WHERE estado = 'APROBADO') as total_horas_aprobadas,
            COUNT(*) FILTER (WHERE estado = 'PENDIENTE') as permisos_pendientes
        FROM transaccional.permisos
        ${whereClause}
    `;

    const result = await pool.query(query, params);

    // Get compensation stats
    // This is global, might need filtering by permission date which is harder with JOINs in simple summary
    // Let's do a separate simplified query roughly matching the period via permission date
    const compQuery = `
        SELECT 
            COUNT(*) FILTER (WHERE ch.completado = true) as compensacion_completada,
            COUNT(*) FILTER (WHERE ch.completado = false) as compensacion_pendiente
        FROM transaccional.compensacion_horas ch
        JOIN transaccional.permisos p ON ch.permiso_id = p.id
        ${whereClause.replace(/fecha_permiso/g, 'p.fecha_permiso')}
    `;
    const compResult = await pool.query(compQuery, params);

    res.json({
        total_permisos_aprobados: parseInt(result.rows[0].total_permisos_aprobados || 0),
        total_horas_aprobadas: parseFloat(result.rows[0].total_horas_aprobadas || 0),
        permisos_pendientes: parseInt(result.rows[0].permisos_pendientes || 0),
        compensacion_completada: parseInt(compResult.rows[0].compensacion_completada || 0),
        compensacion_pendiente: parseInt(compResult.rows[0].compensacion_pendiente || 0)
    });
}));

module.exports = router;
