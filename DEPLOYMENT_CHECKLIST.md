# Sistema de Asistencia - Checklist de Deployment

## Pre-Deployment

- [ ] Código probado en desarrollo
- [ ] Base de datos de producción creada
- [ ] Credenciales de producción preparadas
- [ ] Servidor con acceso SSH/RDP
- [ ] Dominio configurado (si aplica)

## Instalación

- [ ] Node.js instalado (v16+)
- [ ] PostgreSQL instalado (v12+)
- [ ] Nginx/Apache/IIS instalado
- [ ] PM2 instalado (Linux) o NSSM (Windows)
- [ ] Archivos del proyecto transferidos

## Configuración

- [ ] Archivo `.env` creado y configurado
- [ ] Base de datos migrada (`database.sql`)
- [ ] Migración enterprise ejecutada (`run_migration.js`)
- [ ] Carpeta `uploads/` creada con permisos
- [ ] Frontend construido (`npm run build`)

## Servidor Web

- [ ] Nginx/Apache/IIS configurado
- [ ] Reverse proxy para `/api` configurado
- [ ] Proxy para `/uploads` configurado
- [ ] SSL/HTTPS configurado (recomendado)
- [ ] Firewall configurado

## Backend

- [ ] PM2/systemd/NSSM configurado
- [ ] Backend iniciado y corriendo
- [ ] Logs sin errores
- [ ] Endpoint `/health` responde

## Verificación

- [ ] Frontend accesible desde navegador
- [ ] Login de enrolamiento funciona (supervisor1/supervisor1)
- [ ] Login de supervisor funciona (admin1/4dmin1)
- [ ] Registro de asistencia funciona
- [ ] Enrolamiento biométrico funciona
- [ ] Panel de supervisor muestra datos
- [ ] Exportación Excel/PDF/CSV funciona
- [ ] Fotos se guardan correctamente

## Seguridad

- [ ] Archivo `.env` con permisos restrictivos
- [ ] Contraseñas fuertes en base de datos
- [ ] CORS configurado correctamente
- [ ] Firewall activo
- [ ] SSL/HTTPS activo (producción)
- [ ] Backups automáticos configurados

## Post-Deployment

- [ ] Documentación entregada
- [ ] Usuarios capacitados
- [ ] Monitoreo configurado
- [ ] Plan de backups establecido
- [ ] Contacto de soporte definido

## Notas

**Fecha de deployment:** _________________

**Servidor:** _________________

**Dominio:** _________________

**Responsable:** _________________

**Observaciones:**
_______________________________________
_______________________________________
_______________________________________
