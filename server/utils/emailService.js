const nodemailer = require('nodemailer');
const pool = require('../db');

/**
 * Create email transporter
 * @returns {Object} - Nodemailer transporter
 */
function createTransporter() {
    return nodemailer.createTransporter({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: false, // true for 465, false for other ports
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
        }
    });
}

/**
 * Generate HTML for delay report
 * @param {Array} delays - Array of delay records
 * @param {string} fecha - Date of report
 * @returns {string} - HTML content
 */
function generateDelayReportHTML(delays, fecha) {
    const totalMinutos = delays.reduce((sum, d) => sum + d.atraso_minutos, 0);
    const empleadosAfectados = new Set(delays.map(d => d.cedula)).size;

    let html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        h1 { color: #2c3e50; }
        .summary { background: #ecf0f1; padding: 15px; border-radius: 5px; margin-bottom: 20px; }
        .summary-item { display: inline-block; margin-right: 30px; }
        .summary-item strong { color: #e74c3c; font-size: 24px; }
        table { border-collapse: collapse; width: 100%; margin-top: 20px; }
        th { background-color: #34495e; color: white; padding: 12px; text-align: left; }
        td { padding: 10px; border-bottom: 1px solid #ddd; }
        tr:hover { background-color: #f5f5f5; }
        .delay-high { color: #e74c3c; font-weight: bold; }
        .delay-medium { color: #f39c12; }
        .delay-low { color: #27ae60; }
        .footer { margin-top: 30px; font-size: 12px; color: #7f8c8d; }
    </style>
</head>
<body>
    <h1>📊 Reporte de Atrasos - ${fecha}</h1>
    
    <div class="summary">
        <div class="summary-item">
            <div>Total Atrasos</div>
            <strong>${delays.length}</strong>
        </div>
        <div class="summary-item">
            <div>Empleados Afectados</div>
            <strong>${empleadosAfectados}</strong>
        </div>
        <div class="summary-item">
            <div>Total Minutos</div>
            <strong>${totalMinutos} min</strong>
        </div>
    </div>

    <table>
        <thead>
            <tr>
                <th>Cédula</th>
                <th>Empleado</th>
                <th>Consultoría</th>
                <th>Hora Marcado</th>
                <th>Tipo</th>
                <th>Atraso (min)</th>
            </tr>
        </thead>
        <tbody>
`;

    delays.forEach(delay => {
        const delayClass = delay.atraso_minutos > 30 ? 'delay-high' :
            delay.atraso_minutos > 15 ? 'delay-medium' : 'delay-low';

        const nombreCompleto = `${delay.nombre} ${delay.paterno || ''} ${delay.materno || ''}`.trim();
        const hora = new Date(delay.fecha_registro).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

        html += `
            <tr>
                <td>${delay.cedula}</td>
                <td>${nombreCompleto}</td>
                <td>${delay.consultoria || 'N/A'}</td>
                <td>${hora}</td>
                <td>${delay.tipo_registro.replace('_', ' ')}</td>
                <td class="${delayClass}">${delay.atraso_minutos} min</td>
            </tr>
        `;
    });

    html += `
        </tbody>
    </table>

    <div class="footer">
        <p>Este es un reporte automático generado por el Sistema de Asistencia.</p>
        <p>Fecha de generación: ${new Date().toLocaleString('es-ES')}</p>
    </div>
</body>
</html>
    `;

    return html;
}

/**
 * Send delay report to supervisors
 * @param {string} fecha - Date for report (YYYY-MM-DD), defaults to today
 * @returns {Promise<Object>} - Result of email send
 */
async function sendDelayReport(fecha = null) {
    try {
        // Use today if no date provided
        if (!fecha) {
            const today = new Date();
            fecha = today.toISOString().split('T')[0];
        }

        // Get configuration
        const configResult = await pool.query(
            `SELECT destinatarios, activo 
             FROM transaccional.configuracion_email 
             WHERE tipo = 'ALERTAS_ATRASOS'`
        );

        if (configResult.rows.length === 0 || !configResult.rows[0].activo) {
            console.log('Email configuration not found or inactive');
            return { success: false, message: 'Email configuration not active' };
        }

        const destinatarios = configResult.rows[0].destinatarios;

        // Get delays for the day
        const delaysResult = await pool.query(
            `SELECT 
                p.cedula,
                p.nombre,
                p.paterno,
                p.materno,
                p.consultoria,
                a.fecha_registro,
                a.tipo_registro,
                a.atraso_minutos
             FROM transaccional.asistencias a
             JOIN transaccional.personas p ON a.persona_id = p.id
             WHERE DATE(a.fecha_registro) = $1
             AND a.atraso_minutos > 0
             ORDER BY a.atraso_minutos DESC, p.paterno, p.nombre`,
            [fecha]
        );

        if (delaysResult.rows.length === 0) {
            console.log(`No delays found for ${fecha}`);
            // Still log that we sent a report (with 0 delays)
            await pool.query(
                `INSERT INTO transaccional.historial_emails 
                 (tipo, destinatarios, asunto, contenido, exitoso)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    'ALERTAS_ATRASOS',
                    destinatarios,
                    `Reporte de Atrasos - ${fecha}`,
                    'No se registraron atrasos en este día',
                    true
                ]
            );
            return { success: true, message: 'No delays to report', count: 0 };
        }

        // Generate HTML
        const htmlContent = generateDelayReportHTML(delaysResult.rows, fecha);

        // Send email
        const transporter = createTransporter();
        const mailOptions = {
            from: process.env.EMAIL_FROM || process.env.SMTP_USER,
            to: destinatarios.join(', '),
            subject: `📊 Reporte de Atrasos - ${fecha} (${delaysResult.rows.length} registros)`,
            html: htmlContent
        };

        const info = await transporter.sendMail(mailOptions);

        // Log success
        await pool.query(
            `INSERT INTO transaccional.historial_emails 
             (tipo, destinatarios, asunto, contenido, exitoso)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                'ALERTAS_ATRASOS',
                destinatarios,
                mailOptions.subject,
                `Enviado exitosamente. ${delaysResult.rows.length} atrasos reportados.`,
                true
            ]
        );

        console.log(`Delay report sent successfully: ${info.messageId}`);
        return {
            success: true,
            message: 'Email sent successfully',
            messageId: info.messageId,
            count: delaysResult.rows.length
        };

    } catch (error) {
        console.error('Error sending delay report:', error);

        // Log error
        try {
            await pool.query(
                `INSERT INTO transaccional.historial_emails 
                 (tipo, destinatarios, asunto, exitoso, error_mensaje)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    'ALERTAS_ATRASOS',
                    [],
                    `Reporte de Atrasos - ${fecha}`,
                    false,
                    error.message
                ]
            );
        } catch (logError) {
            console.error('Error logging email failure:', logError);
        }

        return { success: false, message: error.message };
    }
}

/**
 * Send test email to verify configuration
 * @param {string} to - Test recipient email
 * @returns {Promise<Object>} - Result
 */
async function sendTestEmail(to) {
    try {
        const transporter = createTransporter();
        const mailOptions = {
            from: process.env.EMAIL_FROM || process.env.SMTP_USER,
            to: to,
            subject: 'Test - Sistema de Asistencia',
            html: `
                <h1>✅ Configuración de Email Correcta</h1>
                <p>Este es un correo de prueba del Sistema de Asistencia.</p>
                <p>Si recibes este mensaje, la configuración SMTP está funcionando correctamente.</p>
                <p><strong>Fecha:</strong> ${new Date().toLocaleString('es-ES')}</p>
            `
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`Test email sent: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error('Error sending test email:', error);
        return { success: false, message: error.message };
    }
}

module.exports = {
    sendDelayReport,
    sendTestEmail,
    generateDelayReportHTML
};
