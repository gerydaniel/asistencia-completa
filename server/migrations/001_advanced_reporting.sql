-- Migration: Advanced Reporting & Manual Corrections System
-- Execute this migration to add new tables and columns

-- 1. Create usuarios_app table for authentication and authorization
CREATE TABLE IF NOT EXISTS transaccional.usuarios_app (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(255), -- bcrypt hash for future auth
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('OPERADOR', 'SUPERVISOR', 'SUPERUSUARIO')),
    activo BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW()
);

-- 2. Create ajustes_marcaje table for manual correction workflow
CREATE TABLE IF NOT EXISTS transaccional.ajustes_marcaje (
    id SERIAL PRIMARY KEY,
    persona_id INTEGER NOT NULL REFERENCES transaccional.personas(id) ON DELETE CASCADE,
    fecha_local DATE NOT NULL,
    turno VARCHAR(20) NOT NULL CHECK (turno IN ('ENTRADA_MAÑANA', 'SALIDA_MAÑANA', 'ENTRADA_TARDE', 'SALIDA_TARDE')),
    accion VARCHAR(20) NOT NULL CHECK (accion IN ('AGREGAR', 'ELIMINAR', 'MODIFICAR')),
    motivo TEXT NOT NULL,
    estado VARCHAR(20) DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'APROBADO_SUPERVISOR', 'APROBADO_FINAL', 'RECHAZADO')),
    
    -- Audit trail fields
    solicitado_por INTEGER REFERENCES transaccional.usuarios_app(id),
    solicitado_at TIMESTAMP DEFAULT NOW(),
    aprobado_supervisor_por INTEGER REFERENCES transaccional.usuarios_app(id),
    aprobado_supervisor_at TIMESTAMP,
    aprobado_final_por INTEGER REFERENCES transaccional.usuarios_app(id),
    aprobado_final_at TIMESTAMP,
    rechazado_por INTEGER REFERENCES transaccional.usuarios_app(id),
    rechazado_at TIMESTAMP,
    comentario_rechazo TEXT,
    
    -- For modifications: link to original record
    marcaje_original_id INTEGER REFERENCES transaccional.asistencias(id) ON DELETE SET NULL,
    hora_propuesta TIME,
    
    created_at TIMESTAMP DEFAULT NOW()
);

-- 3. Add new columns to asistencias table
ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS origen VARCHAR(20) DEFAULT 'AUTOMATICO' CHECK (origen IN ('AUTOMATICO', 'MANUAL'));

ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS ajuste_id INTEGER REFERENCES transaccional.ajustes_marcaje(id) ON DELETE SET NULL;

ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS atraso_minutos INTEGER DEFAULT 0;

-- 4. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_asistencias_persona_fecha 
    ON transaccional.asistencias(persona_id, fecha_registro);

CREATE INDEX IF NOT EXISTS idx_asistencias_tipo_registro 
    ON transaccional.asistencias(tipo_registro);

CREATE INDEX IF NOT EXISTS idx_asistencias_validado 
    ON transaccional.asistencias(validado);

CREATE INDEX IF NOT EXISTS idx_asistencias_fecha_registro 
    ON transaccional.asistencias(fecha_registro DESC);

CREATE INDEX IF NOT EXISTS idx_ajustes_estado 
    ON transaccional.ajustes_marcaje(estado);

CREATE INDEX IF NOT EXISTS idx_ajustes_persona_fecha 
    ON transaccional.ajustes_marcaje(persona_id, fecha_local);

CREATE INDEX IF NOT EXISTS idx_personas_cedula 
    ON transaccional.personas(cedula);

-- 5. Insert default users (optional - for testing)
INSERT INTO transaccional.usuarios_app (username, rol) 
VALUES 
    ('admin', 'SUPERUSUARIO'),
    ('supervisor1', 'SUPERVISOR'),
    ('operador1', 'OPERADOR')
ON CONFLICT (username) DO NOTHING;

-- 6. Update existing asistencias records to set atraso_minutos
-- This is a one-time calculation for historical data
UPDATE transaccional.asistencias a
SET atraso_minutos = CASE
    WHEN a.tipo_registro IN ('ENTRADA_MAÑANA', 'MAÑANA') THEN
        GREATEST(0, 
            EXTRACT(HOUR FROM a.fecha_registro) * 60 + EXTRACT(MINUTE FROM a.fecha_registro) - (8 * 60 + 30)
        )
    WHEN a.tipo_registro IN ('ENTRADA_TARDE', 'TARDE') THEN
        GREATEST(0, 
            EXTRACT(HOUR FROM a.fecha_registro) * 60 + EXTRACT(MINUTE FROM a.fecha_registro) - (14 * 60)
        )
    ELSE 0
END
WHERE atraso_minutos = 0 OR atraso_minutos IS NULL;

-- 7. Create view for easy reporting
CREATE OR REPLACE VIEW transaccional.v_asistencias_completas AS
SELECT 
    a.id,
    a.persona_id,
    p.cedula,
    p.nombre,
    p.paterno,
    p.materno,
    p.consultoria,
    a.fecha_registro,
    DATE(a.fecha_registro) as fecha_local,
    a.tipo_registro,
    a.validado,
    a.origen,
    a.atraso_minutos,
    a.foto_url,
    a.ajuste_id,
    CASE 
        WHEN a.tipo_registro LIKE '%MAÑANA%' THEN 'MANANA'
        WHEN a.tipo_registro LIKE '%TARDE%' THEN 'TARDE'
        ELSE 'DESCONOCIDO'
    END as turno_agrupado
FROM transaccional.asistencias a
JOIN transaccional.personas p ON a.persona_id = p.id;

COMMENT ON VIEW transaccional.v_asistencias_completas IS 'Vista completa de asistencias con datos de persona para reportes';

-- Migration complete
