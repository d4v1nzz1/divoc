#!/bin/bash
# ============================================================
# DIVOC · Bootstrap Script
# Inicializa el proyecto desde cero
# ============================================================

set -euo pipefail

# Colores
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║          DIVOC · Bootstrap del Proyecto                ║${NC}"
echo -e "${BLUE}║          Stack E Soberano · Fase 1                     ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════╝${NC}"
echo ""

# Verificar prerequisitos
echo -e "${YELLOW}🔍 Verificando prerequisitos...${NC}"

command -v node >/dev/null 2>&1 || { echo -e "${RED}✗ Node.js no instalado. Instala Node 22.23.2${NC}"; exit 1; }
command -v pnpm >/dev/null 2>&1 || { echo -e "${RED}✗ pnpm no instalado. Instala pnpm 9.12.0${NC}"; exit 1; }
command -v docker >/dev/null 2>&1 || { echo -e "${RED}✗ Docker no instalado${NC}"; exit 1; }
command -v git >/dev/null 2>&1 || { echo -e "${RED}✗ Git no instalado${NC}"; exit 1; }

NODE_VERSION=$(node -v | sed 's/^v//')
if [ "$NODE_VERSION" != "22.23.2" ]; then
  echo -e "${RED}✗ Node.js debe ser exactamente 22.23.2. Versión actual: $(node -v)${NC}"
  exit 1
fi

PNPM_VERSION=$(pnpm -v)
if [ "$PNPM_VERSION" != "9.12.0" ]; then
  echo -e "${RED}✗ pnpm debe ser exactamente 9.12.0. Versión actual: $PNPM_VERSION${NC}"
  exit 1
fi

echo -e "${GREEN}✓ Node $(node -v)${NC}"
echo -e "${GREEN}✓ pnpm $(pnpm -v)${NC}"
echo -e "${GREEN}✓ Docker $(docker -v | cut -d, -f1)${NC}"
echo -e "${GREEN}✓ Git $(git --version | cut -d' ' -f3)${NC}"
echo ""

# Configurar variables de entorno
echo -e "${YELLOW}🔐 Configurando variables de entorno...${NC}"

if [ ! -f .env ]; then
  cp .env.example .env

  # Generar secrets seguros
  JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')
  JWT_REFRESH_SECRET=$(openssl rand -base64 64 | tr -d '\n')

  # Reemplazar placeholders (compatible con macOS y Linux)
  if [[ "$OSTYPE" == "darwin"* ]]; then
    sed -i '' "s|JWT_SECRET=.*|JWT_SECRET=$JWT_SECRET|" .env
    sed -i '' "s|JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=$JWT_REFRESH_SECRET|" .env
  else
    sed -i "s|JWT_SECRET=.*|JWT_SECRET=$JWT_SECRET|" .env
    sed -i "s|JWT_REFRESH_SECRET=.*|JWT_REFRESH_SECRET=$JWT_REFRESH_SECRET|" .env
  fi

  echo -e "${GREEN}✓ .env creado con secrets generados${NC}"
else
  echo -e "${YELLOW}⚠ .env ya existe, no se sobrescribe${NC}"
fi
echo ""

# Inicializar git si hace falta
if [ ! -d .git ]; then
  echo -e "${YELLOW}📦 Inicializando repositorio git...${NC}"
  git init -b main
  git add .
  git commit -m "chore: initial commit · DIVOC monorepo bootstrap"
  echo -e "${GREEN}✓ Repositorio git inicializado${NC}"
  echo ""
fi

# Levantar PostgreSQL
echo -e "${YELLOW}🐘 Levantando PostgreSQL...${NC}"
docker-compose up -d postgres
echo "Esperando a que postgres esté listo..."
sleep 5
echo -e "${GREEN}✓ PostgreSQL corriendo en localhost:5432${NC}"
echo ""

# Próximos pasos
echo -e "${BLUE}╔════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║                  Próximos Pasos                        ║${NC}"
echo -e "${BLUE}╚════════════════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${GREEN}✓ Bootstrap completado.${NC} Ahora ejecuta:"
echo ""
echo -e "  ${YELLOW}1.${NC} Crear estructura de apps y packages:"
echo "     mkdir -p apps/divoc-api apps/cdivoc-web apps/divoc-ops"
echo "     mkdir -p packages/shared-types packages/ui packages/db"
echo ""
echo -e "  ${YELLOW}2.${NC} Inicializar Prisma:"
echo "     cd packages/db && pnpm init && pnpm add -D prisma && pnpm add @prisma/client"
echo "     pnpm prisma init"
echo ""
echo -e "  ${YELLOW}3.${NC} Continúa con Claude Code:"
echo "     'compadre, lee CLAUDE.md y empecemos por el setup del backend'"
echo ""
echo -e "${BLUE}Documentos clave a leer:${NC}"
echo "  - README.md"
echo "  - CLAUDE.md  (cómo se comporta Claude Code)"
echo "  - docs/ARCHITECTURE.md"
echo "  - docs/HITO_3_CHECKLIST.md"
echo ""
echo -e "${GREEN}🚀 Go, go, go, compadre!${NC}"
