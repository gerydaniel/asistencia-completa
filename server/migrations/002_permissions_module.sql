-- Migration 002: Permissions Module with Hour-Based Compensation
-- Execute: psql -U postgres -d asistencia_db -f migrations/002_permissions_module.sql

-- ============================================
-- 1. TABLA: permisos
-- ============================================
CREATE TABLE IF NOT EXISTS transaccional.permisos (
    id SERIAL PRIMARY KEY,
    persona_id INTEGER NOT NULL REFERENCES transaccional.personas(id) ON DELETE CASCADE,
    fecha_permiso DATE NOT NULL,
    horas_solicitadas DECIMAL(4,2) NOT NULL CHECK (horas_solicitadas > 0 AND horas_solicitadas <= 24),
    motivo TEXT NOT NULL,
    documento_respaldo TEXT, -- Ruta al archivo PDF/imagen
    estado VARCHAR(20) DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'APROBADO', 'RECHAZADO')),
    
    -- Audit trail
    solicitado_at TIMESTAMP DEFAULT NOW(),
    aprobado_por INTEGER REFERENCES transaccional.usuarios_app(id),
    aprobado_at TIMESTAMP,
    rechazado_por INTEGER REFERENCES transaccional.usuarios_app(id),
    rechazado_at TIMESTAMP,
    comentario_rechazo TEXT,
    
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- 2. TABLA: compensacion_horas
-- ============================================
CREATE TABLE IF NOT EXISTS transaccional.compensacion_horas (
    id SERIAL PRIMARY KEY,
    permiso_id INTEGER NOT NULL REFERENCES transaccional.permisos(id) ON DELETE CASCADE,
    fecha_compensacion DATE NOT NULL,
    horas_planificadas DECIMAL(4,2) NOT NULL CHECK (horas_planificadas > 0),
    horas_completadas DECIMAL(4,2) DEFAULT 0 CHECK (horas_completadas >= 0),
    completado BOOLEAN DEFAULT FALSE,
    marcaje_id INTEGER REFERENCES transaccional.asistencias(id) ON DELETE SET NULL,
    
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
    -- Constraint: Máximo 3 días de compensación por permiso (Validado vía Trigger)
);

-- ============================================
-- FUNCION: Validar Máximo 3 Compensaciones
-- ============================================
CREATE OR REPLACE FUNCTION transaccional.check_max_compensaciones()
RETURNS TRIGGER AS $$
BEGIN
    IF (SELECT COUNT(*) FROM transaccional.compensacion_horas WHERE permiso_id = NEW.permiso_id) >= 3 THEN
        RAISE EXCEPTION 'No se pueden registrar más de 3 días de compensación por permiso.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_check_max_compensaciones
    BEFORE INSERT ON transaccional.compensacion_horas
    FOR EACH ROW
    EXECUTE FUNCTION transaccional.check_max_compensaciones();

-- ============================================
-- 3. TABLA: alertas_marcaje
-- ============================================
CREATE TABLE IF NOT EXISTS transaccional.alertas_marcaje (
    id SERIAL PRIMARY KEY,
    persona_id INTEGER NOT NULL REFERENCES transaccional.personas(id) ON DELETE CASCADE,
    fecha DATE NOT NULL,
    turno_faltante VARCHAR(20) NOT NULL CHECK (turno_faltante IN ('ENTRADA_MAÑANA', 'SALIDA_COMIDA', 'ENTRADA_TARDE', 'SALIDA_TARDE')),
    hora_alerta TIME NOT NULL, -- 09:00, 12:30, 13:30, 18:00
    estado VARCHAR(20) DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'JUSTIFICADO', 'IGNORADO')),
    permiso_id INTEGER REFERENCES transaccional.permisos(id) ON DELETE SET NULL,
    notificado_supervisor BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP DEFAULT NOW(),
    
    -- Evitar duplicados
    UNIQUE(persona_id, fecha, turno_faltante)
);

-- ============================================
-- 4. TABLA: configuracion_email
-- ============================================
CREATE TABLE IF NOT EXISTS transaccional.configuracion_email (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(30) NOT NULL UNIQUE CHECK (tipo IN ('ALERTAS_ATRASOS', 'ALERTAS_MARCAJES')),
    destinatarios JSONB NOT NULL, -- Array de emails: ["email1@example.com", "email2@example.com"]
    horario_envio VARCHAR(20), -- Cron expression: "0 19 * * *"
    activo BOOLEAN DEFAULT TRUE,
    
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- 5. TABLA: historial_emails
-- ============================================
CREATE TABLE IF NOT EXISTS transaccional.historial_emails (
    id SERIAL PRIMARY KEY,
    tipo VARCHAR(30) NOT NULL,
    destinatarios TEXT[] NOT NULL,
    asunto TEXT NOT NULL,
    contenido TEXT,
    enviado_at TIMESTAMP DEFAULT NOW(),
    exitoso BOOLEAN DEFAULT FALSE,
    error_mensaje TEXT
);

-- ============================================
-- 6. ACTUALIZAR TABLA: asistencias
-- ============================================
-- Ya existen estas columnas de la migración anterior, pero las agregamos por si acaso
ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS origen VARCHAR(20) DEFAULT 'AUTOMATICO' CHECK (origen IN ('AUTOMATICO', 'MANUAL'));

ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS ajuste_id INTEGER REFERENCES transaccional.ajustes_marcaje(id) ON DELETE SET NULL;

ALTER TABLE transaccional.asistencias 
    ADD COLUMN IF NOT EXISTS atraso_minutos INTEGER DEFAULT 0;

-- ============================================
-- 7. ÍNDICES DE RENDIMIENTO
-- ============================================
CREATE INDEX IF NOT EXISTS idx_permisos_persona_fecha 
    ON transaccional.permisos(persona_id, fecha_permiso);

CREATE INDEX IF NOT EXISTS idx_permisos_estado 
    ON transaccional.permisos(estado);

CREATE INDEX IF NOT EXISTS idx_compensacion_permiso 
    ON transaccional.compensacion_horas(permiso_id);

CREATE INDEX IF NOT EXISTS idx_compensacion_fecha 
    ON transaccional.compensacion_horas(fecha_compensacion);

CREATE INDEX IF NOT EXISTS idx_alertas_persona_fecha 
    ON transaccional.alertas_marcaje(persona_id, fecha);

CREATE INDEX IF NOT EXISTS idx_alertas_estado 
    ON transaccional.alertas_marcaje(estado);

CREATE INDEX IF NOT EXISTS idx_alertas_notificado 
    ON transaccional.alertas_marcaje(notificado_supervisor);

CREATE INDEX IF NOT EXISTS idx_historial_emails_tipo_fecha 
    ON transaccional.historial_emails(tipo, enviado_at DESC);

-- ============================================
-- 8. INSERTAR CONFIGURACIÓN INICIAL DE EMAILS
-- ============================================
INSERT INTO transaccional.configuracion_email (tipo, destinatarios, horario_envio, activo)
VALUES 
    ('ALERTAS_ATRASOS', '["supervisor@empresa.com"]'::jsonb, '0 19 * * *', true),
    ('ALERTAS_MARCAJES', '["supervisor@empresa.com"]'::jsonb, '0 9 * * *', true)
ON CONFLICT (tipo) DO NOTHING;

-- ============================================
-- 9. FUNCIÓN: Trigger para actualizar updated_at
-- ============================================
CREATE OR REPLACE FUNCTION transaccional.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Aplicar trigger a tablas relevantes
DROP TRIGGER IF EXISTS update_permisos_updated_at ON transaccional.permisos;
CREATE TRIGGER update_permisos_updated_at
    BEFORE UPDATE ON transaccional.permisos
    FOR EACH ROW
    EXECUTE FUNCTION transaccional.update_updated_at_column();

DROP TRIGGER IF EXISTS update_compensacion_updated_at ON transaccional.compensacion_horas;
CREATE TRIGGER update_compensacion_updated_at
    BEFORE UPDATE ON transaccional.compensacion_horas
    FOR EACH ROW
    EXECUTE FUNCTION transaccional.update_updated_at_column();

-- ============================================
-- 10. VISTA: Permisos con Compensación
-- ============================================
CREATE OR REPLACE VIEW transaccional.v_permisos_completos AS
SELECT 
    p.id,
    p.persona_id,
    per.cedula,
    per.nombre,
    per.paterno,
    per.materno,
    p.fecha_permiso,
    p.horas_solicitadas,
    p.motivo,
    p.documento_respaldo,
    p.estado,
    p.solicitado_at,
    p.aprobado_at,
    p.rechazado_at,
    p.comentario_rechazo,
    -- Agregaciones de compensación
    COALESCE(SUM(c.horas_planificadas), 0) as total_horas_planificadas,
    COALESCE(SUM(c.horas_completadas), 0) as total_horas_completadas,
    CASE 
        WHEN COALESCE(SUM(c.horas_completadas), 0) >= p.horas_solicitadas THEN true
        ELSE false
    END as compensacion_completa
FROM transaccional.permisos p
JOIN transaccional.personas per ON p.persona_id = per.id
LEFT JOIN transaccional.compensacion_horas c ON p.id = c.permiso_id
GROUP BY p.id, per.cedula, per.nombre, per.paterno, per.materno;

COMMENT ON VIEW transaccional.v_permisos_completos IS 'Vista completa de permisos con información de compensación agregada';

-- ============================================
-- 11. VISTA: Alertas con Información de Persona
-- ============================================
CREATE OR REPLACE VIEW transaccional.v_alertas_completas AS
SELECT 
    a.id,
    a.persona_id,
    p.cedula,
    p.nombre,
    p.paterno,
    p.materno,
    p.consultoria,
    a.fecha,
    a.turno_faltante,
    a.hora_alerta,
    a.estado,
    a.notificado_supervisor,
    a.permiso_id,
    perm.estado as permiso_estado
FROM transaccional.alertas_marcaje a
JOIN transaccional.personas p ON a.persona_id = p.id
LEFT JOIN transaccional.permisos perm ON a.permiso_id = perm.id;

COMMENT ON VIEW transaccional.v_alertas_completas IS 'Vista de alertas con datos completos de persona y permiso asociado';

-- ============================================
-- MIGRACIÓN COMPLETADA
-- ============================================
-- Verificar tablas creadas:
-- \dt transaccional.*

-- Verificar vistas:
-- \dv transaccional.*
