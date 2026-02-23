# Advanced Reporting & Manual Corrections - Implementation Guide

## 🚀 Quick Start

### 1. Run Database Migration
```bash
psql -U postgres -d asistencia_db -f migrations/001_advanced_reporting.sql
```

### 2. Update Environment Variables
```bash
cp .env.example .env
# Edit .env with your configuration
```

### 3. Install Dependencies (if needed)
```bash
npm install
```

### 4. Start Server
```bash
# Option 1: Use new refactored server
node index_new.js

# Option 2: Backup old and replace
mv index.js index_old.js
mv index_new.js index.js
node index.js
```

## 📋 New API Endpoints

### Reports

#### GET /api/reportes
Advanced filtering and pagination
```
GET /api/reportes?from=2026-01-01&to=2026-01-31&cedula=335&turno=MANANA&soloAtrasos=1&page=1&pageSize=50
```

#### GET /api/reportes/resumen
Dashboard metrics
```
GET /api/reportes/resumen?from=2026-01-01&to=2026-01-31
```

#### GET /api/reportes/ausencias
Missing attendance marks
```
GET /api/reportes/ausencias?from=2026-01-20&to=2026-01-25
```

#### GET /api/reportes/export
CSV export
```
GET /api/reportes/export?from=2026-01-01&to=2026-01-31&format=csv
```

### Manual Corrections

#### POST /api/ajustes
Create adjustment request
```json
{
  "persona_id": 1,
  "fecha_local": "2026-01-23",
  "turno": "ENTRADA_MAÑANA",
  "accion": "AGREGAR",
  "motivo": "Olvido marcar entrada por reunión urgente",
  "hora_propuesta": "08:45:00"
}
```

#### GET /api/ajustes
List requests
```
GET /api/ajustes?estado=PENDIENTE
```

#### POST /api/ajustes/:id/aprobar-supervisor
Supervisor approval
```json
{
  "usuario_id": 2
}
```

#### POST /api/ajustes/:id/aprobar-final
Final approval (executes change)
```json
{
  "usuario_id": 1
}
```

#### POST /api/ajustes/:id/rechazar
Reject request
```json
{
  "usuario_id": 2,
  "comentario": "Motivo insuficiente, solicitar más detalles"
}
```

## 🔐 Security Improvements

1. **File Upload Validation**: Only JPEG/PNG, max 2MB
2. **CORS Configuration**: Restricted by environment variable
3. **Async File Operations**: No blocking I/O
4. **Input Validation**: Middleware for all endpoints
5. **SQL Injection Prevention**: Parameterized queries only
6. **Error Handling**: Centralized middleware

## 📊 Database Changes

### New Tables
- `usuarios_app`: User authentication and roles
- `ajustes_marcaje`: Manual correction workflow

### New Columns (asistencias)
- `origen`: AUTOMATICO | MANUAL
- `ajuste_id`: Link to correction request
- `atraso_minutos`: Calculated delay

### New Indexes
- Performance indexes on frequently queried columns
- Composite indexes for date ranges

## 🎯 Key Features

### Shift Logic Update
- **ENTRADA_MAÑANA**: < 12:00 (was 13:00)
- **SALIDA_MAÑANA**: 12:00 - 12:59
- **ENTRADA_TARDE**: 13:00 - 17:29
- **SALIDA_TARDE**: >= 17:30

### Grace Period
- Configurable via `GRACE_MINUTES` env variable
- Default: 5 minutes
- Only applies to ENTRADA shifts

### Approval Workflow
```
PENDIENTE → APROBADO_SUPERVISOR → APROBADO_FINAL → [Executed]
         ↘ RECHAZADO
```

## 📁 Project Structure
```
server/
├── index.js (or index_new.js)
├── routes/
│   ├── reportes.js
│   └── ajustes.js
├── middleware/
│   ├── errorHandler.js
│   └── validation.js
├── utils/
│   └── helpers.js
├── migrations/
│   └── 001_advanced_reporting.sql
└── .env.example
```

## 🧪 Testing

### Test Endpoints
```bash
# Health check
curl http://localhost:5000/health

# Get reports
curl "http://localhost:5000/api/reportes?from=2026-01-01&pageSize=10"

# Create adjustment
curl -X POST http://localhost:5000/api/ajustes \
  -H "Content-Type: application/json" \
  -d '{
    "persona_id": 1,
    "fecha_local": "2026-01-23",
    "turno": "ENTRADA_MAÑANA",
    "accion": "AGREGAR",
    "motivo": "Test adjustment request",
    "hora_propuesta": "08:30:00"
  }'
```

## 🔄 Migration Notes

1. Backup current database before running migration
2. Test on development environment first
3. Update existing `atraso_minutos` values (included in migration)
4. Create default users for testing (included in migration)

## 📝 Next Steps

1. Implement JWT authentication
2. Add role-based access control middleware
3. Create frontend components for new endpoints
4. Add unit tests
5. Set up logging system
6. Implement rate limiting

## 🐛 Troubleshooting

### Migration Fails
- Check PostgreSQL version (requires 9.5+)
- Verify schema `transaccional` exists
- Check user permissions

### File Upload Errors
- Verify `uploads/` directory exists and is writable
- Check file size limits in nginx/proxy if applicable

### CORS Issues
- Update `ALLOWED_ORIGIN` in `.env`
- Restart server after env changes
