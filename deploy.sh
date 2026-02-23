#!/bin/bash

echo "========================================"
echo "  Sistema de Asistencia - Deployment"
echo "========================================"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
    echo -e "${YELLOW}ADVERTENCIA: No ejecute este script como root${NC}"
    exit 1
fi

echo "[1/5] Instalando dependencias del backend..."
cd server
npm install --production
if [ $? -ne 0 ]; then
    echo -e "${RED}ERROR: Fallo al instalar dependencias del backend${NC}"
    exit 1
fi
echo -e "${GREEN}OK - Dependencias del backend instaladas${NC}"
echo ""

echo "[2/5] Instalando dependencias del frontend..."
cd ../client
npm install
if [ $? -ne 0 ]; then
    echo -e "${RED}ERROR: Fallo al instalar dependencias del frontend${NC}"
    exit 1
fi
echo -e "${GREEN}OK - Dependencias del frontend instaladas${NC}"
echo ""

echo "[3/5] Construyendo frontend para producción..."
npm run build
if [ $? -ne 0 ]; then
    echo -e "${RED}ERROR: Fallo al construir frontend${NC}"
    exit 1
fi
echo -e "${GREEN}OK - Frontend construido en client/dist${NC}"
echo ""

echo "[4/5] Verificando configuración..."
if [ ! -f "../server/.env" ]; then
    echo -e "${YELLOW}ADVERTENCIA: No se encontró archivo .env en server/${NC}"
    echo "Por favor, cree el archivo .env con la configuración de producción"
fi
echo ""

echo "[5/5] Creando carpetas necesarias..."
cd ../server
mkdir -p uploads logs
chmod 755 uploads
echo -e "${GREEN}OK - Carpetas creadas${NC}"
echo ""

echo "========================================"
echo -e "${GREEN}  Deployment completado exitosamente!${NC}"
echo "========================================"
echo ""
echo "Próximos pasos:"
echo "1. Configurar archivo server/.env con credenciales de producción"
echo "2. Ejecutar migración de base de datos: node run_migration.js"
echo "3. Instalar PM2: npm install -g pm2"
echo "4. Iniciar backend: pm2 start ecosystem.config.js"
echo "5. Configurar Nginx para servir client/dist"
echo ""
