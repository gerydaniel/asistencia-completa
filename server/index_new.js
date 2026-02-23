const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pool = require('./db');
const { hashFileAsync, calculateDelay, determineShiftType } = require('./utils/helpers');
const { errorHandler, notFoundHandler, asyncHandler } = require('./middleware/errorHandler');

// Import routes
const reportesRouter = require('./routes/reportes');
const ajustesRouter = require('./routes/ajustes');

const app = express();
const PORT = process.env.PORT || 5000;
const GRACE_MINUTES = parseInt(process.env.GRACE_MINUTES) || 5;

// CORS configuration
app.use(cors({
    origin: process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
    credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer configuration with validation
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});

const fileFilter = (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (allowedMimes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file type'), false);
    }
};

const upload = multer({ 
    storage,
    fileFilter,
    limits: { 
        fileSize: 2 * 1024 * 1024 // 2MB
    }
});

// Helper: Compare Face Descriptors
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

// ============= ROUTES =============

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 1. Register Person (Basic)
app.post('/api/personas', asyncHandler(async (req, res) => {
    const { cedula, nombre, paterno, materno, fecha_nacimiento, telefono, consultoria } = req.body;
    
    if (!cedula || !nombre) {
        return res.status(400).json({
            error: 'Validación fallida',
            message: 'cedula y nombre son campos requeridos'
        });
    }

    const result = await pool.query(
        `INSERT INTO transaccional.personas 
         (cedula, nombre, paterno, materno, fecha_nacimiento, telefono, consultoria) 
         VALUES ($1, $2, $3, $4, $5, $6, $7) 
         RETURNING *`,
        [cedula, nombre, paterno, materno, fecha_nacimiento, telefono, consultoria]
    );
    
    res.status(201).json(result.rows[0]);
}));

// 2. Get Person by Cedula
app.get('/api/personas/:cedula', asyncHandler(async (req, res) => {
    const { cedula } = req.params;
    
    const result = await pool.query(
        'SELECT * FROM transaccional.personas WHERE TRIM(cedula) = TRIM($1)',
        [cedula]
    );
    
    if (result.rows.length === 0) {
        return res.status(404).json({ 
            error: 'No encontrado',
            message: 'Persona no encontrada' 
        });
    }
    
    res.json(result.rows[0]);
}));

// 3. Biometric Enrollment
app.post('/api/enrolar', upload.single('foto'), asyncHandler(async (req, res) => {
    const { cedula, faceDescriptor } = req.body;
    const foto = req.file;

    if (!foto || !faceDescriptor) {
        return res.status(400).json({
            error: 'Datos incompletos',
            message: 'Foto y descriptor facial son requeridos'
        });
    }

    const foto_url = `/uploads/${foto.filename}`;
    
    const result = await pool.query(
        `UPDATE transaccional.personas 
         SET foto_referencia = $1, face_descriptor = $2 
         WHERE TRIM(cedula) = TRIM($3) 
         RETURNING *`,
        [foto_url, faceDescriptor, cedula]
    );

    if (result.rows.length === 0) {
        // Clean up uploaded file
        fs.unlinkSync(foto.path);
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Persona no encontrada. Registre sus datos básicos primero.'
        });
    }

    res.json({ 
        message: 'Enrolamiento exitoso', 
        persona: result.rows[0] 
    });
}));

// 4. Register Attendance
app.post('/api/asistencia', upload.single('foto'), asyncHandler(async (req, res) => {
    const { cedula, faceDescriptor } = req.body;
    const foto = req.file;

    if (!foto) {
        return res.status(400).json({
            error: 'Datos incompletos',
            message: 'Foto es requerida'
        });
    }

    // A. Find Person
    const personaRes = await pool.query(
        'SELECT * FROM transaccional.personas WHERE TRIM(cedula) = TRIM($1)',
        [cedula]
    );
    
    if (personaRes.rows.length === 0) {
        fs.unlinkSync(foto.path);
        return res.status(404).json({
            error: 'No encontrado',
            message: 'Persona no encontrada'
        });
    }
    
    const persona = personaRes.rows[0];

    // B. Biometric Validation (1:1)
    if (persona.face_descriptor && faceDescriptor) {
        const distance = getEuclideanDistance(persona.face_descriptor, faceDescriptor);
        console.log(`Distancia biométrica: ${distance}`);
        
        if (distance > 0.6) {
            fs.unlinkSync(foto.path);
            return res.status(401).json({ 
                error: 'Biometría fallida', 
                message: `El rostro no coincide con el registrado (Diff: ${distance.toFixed(2)})` 
            });
        }
    }

    // C. Determine Shift Type
    const now = new Date();
    const tipoRegistro = determineShiftType(now);

    // D. Check for Duplicate
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const duplicado = await pool.query(`
        SELECT * FROM transaccional.asistencias 
        WHERE persona_id = $1 
        AND fecha_registro >= $2 
        AND tipo_registro = $3
    `, [persona.id, startOfDay, tipoRegistro]);

    if (duplicado.rows.length > 0) {
        fs.unlinkSync(foto.path);
        return res.status(400).json({ 
            error: 'Ya registrado', 
            message: `Ya has registrado tu ${tipoRegistro.replace('_', ' ')} el día de hoy.` 
        });
    }

    // E. Calculate Delay
    const delayMinutes = calculateDelay(now, tipoRegistro, GRACE_MINUTES);

    // F. Hash File Asynchronously
    const foto_url = `/uploads/${foto.filename}`;
    const hex = await hashFileAsync(foto.path);

    // G. Check for Duplicate Photo (Anti-spoofing)
    const fotoDuplicada = await pool.query(
        'SELECT * FROM transaccional.asistencias WHERE foto_hash = $1',
        [hex]
    );
    const esFraude = fotoDuplicada.rows.length > 0;

    // H. Insert Attendance Record
    const newAsistencia = await pool.query(
        `INSERT INTO transaccional.asistencias 
         (persona_id, foto_url, foto_hash, tipo_registro, validado, atraso_minutos, origen, fecha_registro) 
         VALUES ($1, $2, $3, $4, $5, $6, 'AUTOMATICO', NOW()) 
         RETURNING *`,
        [persona.id, foto_url, hex, tipoRegistro, !esFraude, delayMinutes]
    );

    res.json({
        message: `Asistencia ${tipoRegistro.replace('_', ' ')} Registrada`,
        data: newAsistencia.rows[0],
        persona: {
            cedula: persona.cedula,
            nombre: persona.nombre,
            paterno: persona.paterno
        },
        atraso: delayMinutes,
        mensaje_tiempo: delayMinutes > 0 
            ? `Atraso de ${delayMinutes} minutos` 
            : 'A tiempo'
    });
}));

// ============= MOUNT ROUTERS =============
app.use('/api/reportes', reportesRouter);
app.use('/api/ajustes', ajustesRouter);

// ============= ERROR HANDLING =============
app.use(notFoundHandler);
app.use(errorHandler);

// ============= START SERVER =============
pool.connect((err, client, release) => {
    if (err) {
        return console.error('Error adquiriendo cliente:', err.stack);
    }
    
    client.query('SELECT NOW()', (err, result) => {
        release();
        
        if (err) {
            return console.error('Error ejecutando query:', err.stack);
        }
        
        console.log('✓ Conexión a Base de Datos exitosa:', result.rows[0].now);
        
        app.listen(PORT, () => {
            console.log(`✓ Server running on port ${PORT}`);
            console.log(`✓ Grace period: ${GRACE_MINUTES} minutes`);
            console.log(`✓ CORS origin: ${process.env.ALLOWED_ORIGIN || 'http://localhost:5173'}`);
        });
    });
});

module.exports = app;
