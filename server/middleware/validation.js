const { isValidDate, sanitizeCedula } = require('../utils/helpers');

/**
 * Validation middleware for query parameters
 */
function validateReportQuery(req, res, next) {
    const { from, to, cedula, turno, soloAtrasos, validado, page, pageSize } = req.query;
    
    // Validate dates
    if (from && !isValidDate(from)) {
        return res.status(400).json({
            error: 'Fecha inválida',
            message: 'El parámetro "from" debe tener formato YYYY-MM-DD'
        });
    }
    
    if (to && !isValidDate(to)) {
        return res.status(400).json({
            error: 'Fecha inválida',
            message: 'El parámetro "to" debe tener formato YYYY-MM-DD'
        });
    }
    
    // Validate turno enum
    if (turno && !['MANANA', 'TARDE'].includes(turno.toUpperCase())) {
        return res.status(400).json({
            error: 'Turno inválido',
            message: 'El parámetro "turno" debe ser MANANA o TARDE'
        });
    }
    
    // Validate boolean flags
    if (soloAtrasos && !['0', '1'].includes(soloAtrasos)) {
        return res.status(400).json({
            error: 'Parámetro inválido',
            message: 'El parámetro "soloAtrasos" debe ser 0 o 1'
        });
    }
    
    if (validado && !['0', '1'].includes(validado)) {
        return res.status(400).json({
            error: 'Parámetro inválido',
            message: 'El parámetro "validado" debe ser 0 o 1'
        });
    }
    
    // Validate pagination
    const pageNum = parseInt(page) || 1;
    const pageSizeNum = parseInt(pageSize) || 50;
    
    if (pageNum < 1) {
        return res.status(400).json({
            error: 'Paginación inválida',
            message: 'El parámetro "page" debe ser mayor a 0'
        });
    }
    
    if (pageSizeNum < 1 || pageSizeNum > 100) {
        return res.status(400).json({
            error: 'Paginación inválida',
            message: 'El parámetro "pageSize" debe estar entre 1 y 100'
        });
    }
    
    // Sanitize cedula
    if (cedula) {
        req.query.cedula = sanitizeCedula(cedula);
    }
    
    next();
}

/**
 * Validation middleware for adjustment requests
 */
function validateAjusteRequest(req, res, next) {
    const { persona_id, fecha_local, turno, accion, motivo } = req.body;
    
    if (!persona_id || !Number.isInteger(persona_id)) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: 'persona_id es requerido y debe ser un número entero'
        });
    }
    
    if (!fecha_local || !isValidDate(fecha_local)) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: 'fecha_local es requerida y debe tener formato YYYY-MM-DD'
        });
    }
    
    const validTurnos = ['ENTRADA_MAÑANA', 'SALIDA_MAÑANA', 'ENTRADA_TARDE', 'SALIDA_TARDE'];
    if (!turno || !validTurnos.includes(turno)) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: `turno debe ser uno de: ${validTurnos.join(', ')}`
        });
    }
    
    const validAcciones = ['AGREGAR', 'ELIMINAR', 'MODIFICAR'];
    if (!accion || !validAcciones.includes(accion)) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: `accion debe ser uno de: ${validAcciones.join(', ')}`
        });
    }
    
    if (!motivo || motivo.trim().length < 10) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: 'motivo es requerido y debe tener al menos 10 caracteres'
        });
    }
    
    next();
}

module.exports = {
    validateReportQuery,
    validateAjusteRequest
};
