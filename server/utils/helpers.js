const crypto = require('crypto');
const fs = require('fs');

/**
 * Hash a file asynchronously using streams
 * @param {string} filepath - Path to file
 * @returns {Promise<string>} - SHA256 hex digest
 */
function hashFileAsync(filepath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash('sha256');
        const stream = fs.createReadStream(filepath);

        stream.on('data', chunk => hash.update(chunk));
        stream.on('end', () => resolve(hash.digest('hex')));
        stream.on('error', reject);
    });
}

/**
 * Calculate delay in minutes based on shift type and time
 * Only ENTRADA shifts have delays. SALIDA shifts don't count as delays.
 * @param {Date} datetime - Timestamp of attendance
 * @param {string} tipoRegistro - Type of registration
 * @param {number} graceMinutes - Grace period in minutes
 * @returns {number} - Delay in minutes (0 if on time)
 */
function calculateDelay(datetime, tipoRegistro, graceMinutes = 5) {
    const minutes = datetime.getHours() * 60 + datetime.getMinutes();

    if (tipoRegistro === 'ENTRADA_MAÑANA') {
        const target = 8 * 60 + 30; // 08:30
        const limit = target + graceMinutes;
        return minutes > limit ? minutes - target : 0;
    }

    if (tipoRegistro === 'ENTRADA_TARDE') {
        const target = 13 * 60; // 13:00
        const limit = target + graceMinutes;
        return minutes > limit ? minutes - target : 0;
    }

    // SALIDA_COMIDA and SALIDA_TARDE don't have delays
    return 0;
}

/**
 * Determine shift type based on current time
 * New logic with 30-minute early window:
 * - ENTRADA_MAÑANA: 08:00-11:59 (expected 08:30)
 * - SALIDA_COMIDA: 12:00-12:29 (expected 12:30)
 * - ENTRADA_TARDE: 12:30-17:29 (expected 13:00)
 * - SALIDA_TARDE: 17:30+ (expected 18:00)
 * @param {Date} datetime - Current timestamp
 * @returns {string} - Shift type
 */
function determineShiftType(datetime) {
    const minutes = datetime.getHours() * 60 + datetime.getMinutes();

    // 08:00 - 11:59 (480 - 719 min) → ENTRADA_MAÑANA
    if (minutes >= 480 && minutes < 720) {
        return 'ENTRADA_MAÑANA';
    }
    // 12:00 - 12:29 (720 - 749 min) → SALIDA_COMIDA
    else if (minutes >= 720 && minutes < 750) {
        return 'SALIDA_COMIDA';
    }
    // 12:30 - 17:29 (750 - 1049 min) → ENTRADA_TARDE
    else if (minutes >= 750 && minutes < 1050) {
        return 'ENTRADA_TARDE';
    }
    // 17:30+ (>= 1050 min) → SALIDA_TARDE
    else {
        return 'SALIDA_TARDE';
    }
}

/**
 * Validate date format (YYYY-MM-DD)
 * @param {string} dateStr - Date string
 * @returns {boolean}
 */
function isValidDate(dateStr) {
    if (!dateStr) return false;
    const regex = /^\d{4}-\d{2}-\d{2}$/;
    if (!regex.test(dateStr)) return false;

    const date = new Date(dateStr);
    return date instanceof Date && !isNaN(date);
}

/**
 * Sanitize cedula input
 * @param {string} cedula - ID number
 * @returns {string} - Sanitized cedula
 */
function sanitizeCedula(cedula) {
    if (!cedula) return '';
    return cedula.toString().trim().replace(/[^\d]/g, '');
}

/**
 * Get expected schedules with early marking windows
 * @returns {Object} - Schedule configuration
 */
function getExpectedSchedules() {
    return {
        ENTRADA_MAÑANA: {
            esperado: '08:30',
            ventana_desde: '08:00',
            minutos_esperado: 510,
            minutos_ventana_desde: 480
        },
        SALIDA_COMIDA: {
            esperado: '12:30',
            ventana_desde: '12:00',
            minutos_esperado: 750,
            minutos_ventana_desde: 720
        },
        ENTRADA_TARDE: {
            esperado: '13:00',
            ventana_desde: '12:30',
            minutos_esperado: 780,
            minutos_ventana_desde: 750
        },
        SALIDA_TARDE: {
            esperado: '18:00',
            ventana_desde: '17:30',
            minutos_esperado: 1080,
            minutos_ventana_desde: 1050
        }
    };
}

/**
 * Check if current time is within allowed window for a shift
 * @param {Date} datetime - Current timestamp
 * @param {string} tipoRegistro - Shift type
 * @returns {boolean} - True if within allowed window
 */
function canMarkShift(datetime, tipoRegistro) {
    const minutes = datetime.getHours() * 60 + datetime.getMinutes();
    const schedules = getExpectedSchedules();

    if (!schedules[tipoRegistro]) {
        return false;
    }

    const config = schedules[tipoRegistro];

    // For ENTRADA shifts, can mark from ventana_desde onwards
    if (tipoRegistro === 'ENTRADA_MAÑANA') {
        return minutes >= config.minutos_ventana_desde && minutes < 720; // Before 12:00
    }

    if (tipoRegistro === 'SALIDA_COMIDA') {
        return minutes >= config.minutos_ventana_desde && minutes < 750; // 12:00-12:29
    }

    if (tipoRegistro === 'ENTRADA_TARDE') {
        return minutes >= config.minutos_ventana_desde && minutes < 1050; // 12:30-17:29
    }

    if (tipoRegistro === 'SALIDA_TARDE') {
        return minutes >= config.minutos_ventana_desde; // From 17:30 onwards
    }

    return false;
}

/**
 * Get alert time for a shift type (30 minutes after expected time)
 * @param {string} tipoRegistro - Shift type
 * @returns {string|null} - Alert time in HH:MM format
 */
function getAlertTimeForShift(tipoRegistro) {
    const alertTimes = {
        'ENTRADA_MAÑANA': '09:00',
        'SALIDA_COMIDA': '12:30',
        'ENTRADA_TARDE': '13:30',
        'SALIDA_TARDE': '18:00'
    };

    return alertTimes[tipoRegistro] || null;
}

module.exports = {
    hashFileAsync,
    calculateDelay,
    determineShiftType,
    isValidDate,
    sanitizeCedula,
    getExpectedSchedules,
    canMarkShift,
    getAlertTimeForShift
};
