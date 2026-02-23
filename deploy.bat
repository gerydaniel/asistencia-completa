@echo off
echo ========================================
echo   Sistema de Asistencia - Deployment
echo ========================================
echo.

echo [1/5] Instalando dependencias del backend...
cd server
call npm install --production
if %errorlevel% neq 0 (
    echo ERROR: Fallo al instalar dependencias del backend
    pause
    exit /b 1
)
echo OK - Dependencias del backend instaladas
echo.

echo [2/5] Instalando dependencias del frontend...
cd ..\client
call npm install
if %errorlevel% neq 0 (
    echo ERROR: Fallo al instalar dependencias del frontend
    pause
    exit /b 1
)
echo OK - Dependencias del frontend instaladas
echo.

echo [3/5] Construyendo frontend para produccion...
call npm run build
if %errorlevel% neq 0 (
    echo ERROR: Fallo al construir frontend
    pause
    exit /b 1
)
echo OK - Frontend construido en client/dist
echo.

echo [4/5] Verificando configuracion...
if not exist "..\server\.env" (
    echo ADVERTENCIA: No se encontro archivo .env en server/
    echo Por favor, cree el archivo .env con la configuracion de produccion
    pause
)
echo.

echo [5/5] Creando carpeta de uploads...
cd ..\server
if not exist "uploads" mkdir uploads
if not exist "logs" mkdir logs
echo OK - Carpetas creadas
echo.

echo ========================================
echo   Deployment completado exitosamente!
echo ========================================
echo.
echo Proximos pasos:
echo 1. Configurar archivo server/.env con credenciales de produccion
echo 2. Ejecutar migracion de base de datos: node run_migration.js
echo 3. Iniciar backend: node index.js (o usar PM2)
echo 4. Configurar servidor web (Nginx/IIS) para servir client/dist
echo.
echo Presione cualquier tecla para salir...
pause >nul
