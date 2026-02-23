const express = require('express');
const router = express.Router();
const pool = require('../db');
const { asyncHandler } = require('../middleware/errorHandler');

/**
 * GET /api/emails/configurar
 * Get current email configuration
 */
router.get('/configurar', asyncHandler(async (req, res) => {
    const result = await pool.query(
        'SELECT * FROM transaccional.configuracion_email ORDER BY tipo'
    );
    res.json(result.rows);
}));

/**
 * POST /api/emails/configurar
 * Update email configuration
 */
router.post('/configurar', asyncHandler(async (req, res) => {
    const { tipo, destinatarios, horario_envio, activo } = req.body;

    if (!tipo || !destinatarios) {
        return res.status(400).json({ error: 'Tipo y destinatarios son requeridos' });
    }

    // destinatarios needs to be a JSON array string for the query if passed as array
    const destinatariosJson = JSON.stringify(destinatarios);

    const query = `
        INSERT INTO transaccional.configuracion_email (tipo, destinatarios, horario_envio, activo)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (tipo) 
        DO UPDATE SET 
            destinatarios = EXCLUDED.destinatarios,
            horario_envio = COALESCE(EXCLUDED.horario_envio, transaccional.configuracion_email.horario_envio),
            activo = EXCLUDED.activo,
            updated_at = NOW()
        RETURNING *
    `;

    const result = await pool.query(query, [tipo, destinatariosJson, horario_envio, activo]);

    res.json({
        message: 'Configuración actualizada',
        config: result.rows[0]
    });
}));

/**
 * GET /api/emails/historial
 * Get email history
 */
router.get('/historial', asyncHandler(async (req, res) => {
    const { tipo, limit = 50 } = req.query;

    let query = 'SELECT * FROM transaccional.historial_emails';
    const params = [];

    if (tipo) {
        query += ' WHERE tipo = $1';
        params.push(tipo);
    }

    query += ' ORDER BY enviado_at DESC LIMIT $' + (params.length + 1);
    params.push(limit);

    const result = await pool.query(query, params);

    res.json(result.rows);
}));

module.exports = router;
