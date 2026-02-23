CREATE SCHEMA IF NOT EXISTS transaccional;

CREATE TABLE IF NOT EXISTS transaccional.personas (
    id SERIAL PRIMARY KEY,
    cedula VARCHAR(20) UNIQUE NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    paterno VARCHAR(100) NOT NULL,
    materno VARCHAR(100),
    fecha_nacimiento DATE,
    foto_referencia TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transaccional.asistencias (
    id SERIAL PRIMARY KEY,
    persona_id INTEGER REFERENCES transaccional.personas(id),
    foto_url TEXT NOT NULL,
    foto_hash VARCHAR(64),
    tipo_registro VARCHAR(20), -- 'ENTRADA', 'SALIDA'
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    validado BOOLEAN DEFAULT FALSE
);

-- Indices para busqueda rapida
CREATE INDEX idx_personas_cedula ON transaccional.personas(cedula);
CREATE INDEX idx_asistencias_fecha ON transaccional.asistencias(fecha_registro);
