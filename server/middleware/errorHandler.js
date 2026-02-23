/**
 * Centralized error handling middleware
 */
function errorHandler(err, req, res, next) {
    console.error('Error:', err);
    
    // Multer file upload errors
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
            error: 'Archivo demasiado grande',
            message: 'El tamaño máximo permitido es 2MB'
        });
    }
    
    if (err.message === 'Invalid file type') {
        return res.status(400).json({
            error: 'Tipo de archivo inválido',
            message: 'Solo se permiten imágenes JPEG y PNG'
        });
    }
    
    // Database errors
    if (err.code === '23505') { // Unique violation
        return res.status(409).json({
            error: 'Conflicto',
            message: 'El registro ya existe'
        });
    }
    
    if (err.code === '23503') { // Foreign key violation
        return res.status(400).json({
            error: 'Referencia inválida',
            message: 'El registro referenciado no existe'
        });
    }
    
    // Validation errors
    if (err.name === 'ValidationError') {
        return res.status(400).json({
            error: 'Error de validación',
            message: err.message
        });
    }
    
    // Default error
    res.status(err.status || 500).json({
        error: 'Error del servidor',
        message: process.env.NODE_ENV === 'production' 
            ? 'Ha ocurrido un error interno' 
            : err.message
    });
}

/**
 * 404 handler
 */
function notFoundHandler(req, res) {
    res.status(404).json({
        error: 'No encontrado',
        message: `Ruta ${req.method} ${req.path} no existe`
    });
}

/**
 * Async route wrapper to catch errors
 */
function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

module.exports = {
    errorHandler,
    notFoundHandler,
    asyncHandler
};
