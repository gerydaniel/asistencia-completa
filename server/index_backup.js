const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('./db');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
}

// Multer Setup
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, 'uploads/')
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname)
    }
});
const upload = multer({ storage: storage });

const getEuclideanDistance = (desc1, desc2) => {
    if (!desc1 || !desc2) return 1.0; 
    try {
        const d1 = typeof desc1 === 'string' ? JSON.parse(desc1) : desc1;
        const d2 = typeof desc2 === 'string' ? JSON.parse(desc2) : desc2;
        return Math.sqrt(d1.map((val, i) => Math.pow(val - d2[i], 2)).reduce((a, b) => a + b));
    } catch (e) {
        console.error('Error comparing faces:', e);
        return 1.0;
    }
};

// Routes

// 1. Registrar Persona
app.post('/api/personas', async (req, res) => {
    try {
        const { cedula, nombre, paterno, materno, fecha_nacimiento } = req.body;
        const newPersona = await pool.query(
            'INSERT INTO transaccional.personas (cedula, nombre, paterno, materno, fecha_nacimiento) VALUES ($1, $2, $3, $4, $5) RETURNING *',
            [cedula, nombre, paterno, materno, fecha_nacimiento]
        );
        res.json(newPersona.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// 1b. Obtener Persona por Cédula (TRIM FIX)
app.get('/api/personas/:cedula', async (req, res) => {
    try {
        const { cedula } = req.params;
        const persona = await pool.query('SELECT * FROM transaccional.personas WHERE TRIM(cedula) = TRIM($1)', [cedula]);
        if (persona.rows.length === 0) {
            return res.status(404).json({ message: 'Persona no encontrada' });
        }
        res.json(persona.rows[0]);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// 2. Enrolamiento Biometrico
app.post('/api/enrolar', upload.single('foto'), async (req, res) => {
    try {
        const { cedula, faceDescriptor } = req.body;
        const foto = req.file;

        if (!foto || !faceDescriptor) {
            return res.status(400).send('Foto y descriptor facial requeridos');
        }

        const foto_url = `/uploads/${foto.filename}`;
        
        const result = await pool.query(
            `UPDATE transaccional.personas 
             SET foto_referencia = $1, face_descriptor = $2 
             WHERE cedula = $3 RETURNING *`,
            [foto_url, faceDescriptor, cedula]
        );

        if (result.rows.length === 0) {
            return res.status(404).send('Persona no encontrada. Registre sus datos básicos primero.');
        }

        res.json({ message: 'Enrolamiento exitoso', persona: result.rows[0] });

    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error: ' + err.message);
    }
});

// 3. Registrar Asistencia
app.post('/api/asistencia', upload.single('foto'), async (req, res) => {
    try {
        const { cedula, faceDescriptor } = req.body;
        const foto = req.file;

        if (!foto) {
            return res.status(400).send('Foto es requerida');
        }

        const personaRes = await pool.query('SELECT * FROM transaccional.personas WHERE TRIM(cedula) = TRIM($1)', [cedula]);
        if (personaRes.rows.length === 0) {
            return res.status(404). send('Persona no encontrada');
        }
        const persona = personaRes.rows[0];

        if (persona.face_descriptor && faceDescriptor) {
            const distance = getEuclideanDistance(persona.face_descriptor, faceDescriptor);
            console.log(`Distancia biometrica: ${distance}`);
            if (distance > 0.6) {
                return res.status(401).json({ 
                    error: 'Biometría fallida', 
                    message: `El rostro no coincide con el registrado (Diff: ${distance.toFixed(2)})` 
                });
            }
        }

        const now = new Date();
        const currentHour = now.getHours();
        const currentMin = now.getMinutes();
        const currentTime = currentHour * 60 + currentMin;
        // Lógica de 4 Marcaciones Estricta
        // 1. Entrada Mañana: < 13:00 (780 min)
        // 2. Salida Mañana: 13:00 - 13:59 (780 - 839 min)
        // 3. Entrada Tarde: 14:00 - 17:29 (840 - 1049 min)
        // 4. Salida Tarde: >= 17:30 (1050 min)

        let tipoRegistro = '';
        let targetTime = 0;
        let limitTime = 0;
        let esAtrasable = false;

        if (currentTime < 780) { // Antes de 13:00
            tipoRegistro = 'ENTRADA_MAÑANA';
            targetTime = 8 * 60 + 30; // 08:30
            limitTime = 8 * 60 + 35; // 08:35
            esAtrasable = true;
        } 
        else if (currentTime >= 780 && currentTime < 840) { // 13:00 a 13:59
            tipoRegistro = 'SALIDA_MAÑANA';
            esAtrasable = false;
        }
        else if (currentTime >= 840 && currentTime < 1050) { // 14:00 a 17:29
            tipoRegistro = 'ENTRADA_TARDE';
            targetTime = 14 * 60; // 14:00
            limitTime = 14 * 60 + 5; // 14:05
            esAtrasable = true;
        }
        else { // >= 17:30
            tipoRegistro = 'SALIDA_TARDE';
            esAtrasable = false;
        }

        // Verificar si ya existe este marcado especifico hoy
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const duplicado = await pool.query(`
            SELECT * FROM transaccional.asistencias 
            WHERE persona_id = $1 
            AND fecha_registro >= $2 
            AND tipo_registro = $3
        `, [persona.id, startOfDay, tipoRegistro]);

        if (duplicado.rows.length > 0) {
            return res.status(400).json({ 
                error: 'Ya registrado', 
                message: `Ya has registrado tu ${tipoRegistro.replace('_', ' ')} el día de hoy.` 
            });
        }

        // Calcular Atraso
        let delayMinutes = 0;
        if (esAtrasable && currentTime > limitTime) {
            delayMinutes = currentTime - targetTime;
        }
        const foto_url = `/uploads/${foto.filename}`;
        
        const fileBuffer = fs.readFileSync(foto.path);
        const hashSum = crypto.createHash('sha256');
        hashSum.update(fileBuffer);
        const hex = hashSum.digest('hex');

        const fotoDuplicada = await pool.query('SELECT * FROM transaccional.asistencias WHERE foto_hash = $1', [hex]);
        let esFraude = fotoDuplicada.rows.length > 0;

        const newAsistencia = await pool.query(
            'INSERT INTO transaccional.asistencias (persona_id, foto_url, foto_hash, tipo_registro, validado, fecha_registro) VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING *',
            [persona.id, foto_url, hex, tipoRegistro, !esFraude]
        );

        res.json({
            message: `Asistencia ${tipoRegistro.replace('_', ' ')} Registrada`,
            data: newAsistencia.rows[0],
            persona: persona,
            atraso: delayMinutes,
            mensaje_tiempo: delayMinutes > 0 ? `Atraso de ${delayMinutes} minutos` : 'A tiempo'
        });

    } catch (err) {
        console.error('Error en asistencia:', err);
        res.status(500).json({ 
            message: 'Error del Servidor: ' + err.message,
            error: err.message 
        });
    }
});

// 4. Reportes
app.get('/api/reportes', async (req, res) => {
    try {
        const allAsistencias = await pool.query(`
            SELECT a.*, p.nombre, p.paterno, p.materno, p.cedula,
                   a.fecha_registro as fecha_real
            FROM transaccional.asistencias a
            JOIN transaccional.personas p ON a.persona_id = p.id
            ORDER BY a.fecha_registro DESC
        `);
        res.json(allAsistencias.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

app.use((err, req, res, next) => {
    console.error('UNHANDLED ERROR:', err);
    res.status(500).send('Internal Server Error');
});

pool.connect((err, client, release) => {
    if (err) {
        return console.error('Error adquiriendo cliente', err.stack);
    }
    client.query('SELECT NOW()', (err, result) => {
        release();
        if (err) {
            return console.error('Error ejecutando query', err.stack);
        }
        console.log('Conexión a Base de Datos exitosa:', result.rows[0]);
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    });
});
