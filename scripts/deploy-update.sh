#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Suma Kaugsai ("Vivir Bonito") — Script de actualización en producción
#
# Uso habitual (desde pioxii u otro usuario con sudo):
#   sudo /usr/local/bin/update-suma-kaugsai.sh
#
# Uso directo como usuario deploy:
#   /usr/local/bin/update-suma-kaugsai.sh
#   bash /var/www/suma-kaugsai/scripts/deploy-update.sh
# ==============================================================================

DEPLOY_USER="${DEPLOY_USER:-deploy}"
APP_DIR="${APP_DIR:-/var/www/suma-kaugsai}"
BRANCH="${DEPLOY_BRANCH:-main}"
LOCK_FILE="${LOCK_FILE:-/tmp/suma-kaugsai-deploy.lock}"
BACKEND_HEALTH_URL="${BACKEND_HEALTH_URL:-http://127.0.0.1:4000/api/health}"
FRONTEND_LOCAL_URL="${FRONTEND_LOCAL_URL:-http://127.0.0.1:3000/}"
SKIP_INSTALL=0
SKIP_SEED=0
SKIP_FRONTEND=0
SKIP_HEALTHCHECK=0
ORIG_ARGS=("$@")

usage() {
  cat <<'EOF'
Uso: update-suma-kaugsai.sh [opciones]

Opciones:
  --branch <rama>      Rama de Git a desplegar (por defecto: main)
  --dir <ruta>         Ruta del proyecto (por defecto: /var/www/suma-kaugsai)
  --skip-install       Omitir pnpm install --frozen-lockfile
  --skip-seed          Omitir pnpm db:seed (idempotente)
  --skip-frontend      Omitir compilación del frontend Next.js
  --skip-healthcheck   Omitir verificación HTTP local post-recarga
  -h, --help           Mostrar esta ayuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --branch)
      BRANCH="${2:?Falta el valor para --branch}"
      shift 2
      ;;
    --dir)
      APP_DIR="${2:?Falta el valor para --dir}"
      shift 2
      ;;
    --skip-install)
      SKIP_INSTALL=1
      shift
      ;;
    --skip-seed)
      SKIP_SEED=1
      shift
      ;;
    --skip-frontend)
      SKIP_FRONTEND=1
      shift
      ;;
    --skip-healthcheck)
      SKIP_HEALTHCHECK=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Error: opción desconocida '$1'" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# Si se ejecuta como root (ej. sudo /usr/local/bin/update-suma-kaugsai.sh),
# delegar automáticamente al usuario de despliegue (deploy).
if [[ "$(id -u)" -eq 0 ]]; then
  if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
    echo "Error: el usuario de despliegue '$DEPLOY_USER' no existe en este servidor." >&2
    exit 1
  fi
  SCRIPT_PATH="$(readlink -f "$0")"
  exec sudo -u "$DEPLOY_USER" -H \
    env \
      DEPLOY_USER="$DEPLOY_USER" \
      APP_DIR="$APP_DIR" \
      DEPLOY_BRANCH="$BRANCH" \
      LOCK_FILE="$LOCK_FILE" \
      BACKEND_HEALTH_URL="$BACKEND_HEALTH_URL" \
      FRONTEND_LOCAL_URL="$FRONTEND_LOCAL_URL" \
    bash -l "$SCRIPT_PATH" "${ORIG_ARGS[@]+"${ORIG_ARGS[@]}"}"
fi

CURRENT_USER="$(id -un)"
if [[ "$CURRENT_USER" != "$DEPLOY_USER" ]]; then
  echo "Error: ejecuta este script como '$DEPLOY_USER' o con 'sudo $0'." >&2
  exit 1
fi

# Asegurar rutas habituales de Node, pnpm, corepack, nvm y PM2 en shells no interactivos
export PATH="$HOME/.local/share/pnpm:$HOME/.npm-global/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  # shellcheck disable=SC1090
  source "$HOME/.nvm/nvm.sh"
fi
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=2048}"

# Evitar ejecuciones simultáneas
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Error: ya existe otra actualización en curso (lock: $LOCK_FILE)." >&2
  exit 1
fi

START_TS="$(date +%s)"
log_step() {
  echo ""
  echo "========================================================================"
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
  echo "========================================================================"
}

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: comando requerido no encontrado en PATH: $1" >&2
    exit 1
  fi
}

require_cmd git
require_cmd node
require_cmd pnpm
require_cmd pm2

if [[ ! -d "$APP_DIR/.git" ]]; then
  echo "Error: '$APP_DIR' no es un repositorio Git válido." >&2
  exit 1
fi

cd "$APP_DIR"

if [[ ! -f ".env" || ! -f "apps/backend/.env" ]]; then
  echo "Error: faltan archivos .env o apps/backend/.env en $APP_DIR." >&2
  exit 1
fi

if ! git diff --quiet || ! git diff --cached --quiet; then
  echo "Error: hay cambios locales sin commitear en archivos rastreados de $APP_DIR." >&2
  git status -sb >&2
  exit 1
fi

PREV_COMMIT="$(git rev-parse --short HEAD)"
log_step "1/8 Actualizando código desde origin/$BRANCH (commit actual: $PREV_COMMIT)"
git fetch origin "$BRANCH"
git checkout "$BRANCH"
git pull --ff-only origin "$BRANCH"
NEW_COMMIT="$(git rev-parse --short HEAD)"
echo "Commit actualizado: $PREV_COMMIT -> $NEW_COMMIT"
if [[ "$PREV_COMMIT" != "$NEW_COMMIT" ]]; then
  echo "Cambios aplicados:"
  git log --oneline "${PREV_COMMIT}..${NEW_COMMIT}"
fi

if [[ "$SKIP_INSTALL" -eq 0 ]]; then
  log_step "2/8 Instalando dependencias (pnpm install --frozen-lockfile)"
  pnpm install --frozen-lockfile
else
  log_step "2/8 Omitiendo instalación de dependencias (--skip-install)"
fi

log_step "3/8 Compilando paquetes compartidos (shared-types y shared-validation)"
pnpm --filter @suma-kaugsai/shared-types build
pnpm --filter @suma-kaugsai/shared-validation build

log_step "4/8 Generando cliente Prisma y aplicando migraciones pendientes"
pnpm db:generate
pnpm db:migrate:deploy

if [[ "$SKIP_SEED" -eq 0 ]]; then
  log_step "5/8 Ejecutando seed idempotente (permisos, roles y parámetros base)"
  pnpm db:seed
else
  log_step "5/8 Omitiendo seed (--skip-seed)"
fi

log_step "6/8 Compilando backend NestJS"
pnpm --filter @suma-kaugsai/backend build

if [[ "$SKIP_FRONTEND" -eq 0 ]]; then
  log_step "7/8 Compilando frontend Next.js y sincronizando assets standalone"
  pnpm --filter @suma-kaugsai/frontend build

  STANDALONE_APP_DIR="apps/frontend/.next/standalone/apps/frontend"
  if [[ -d "$STANDALONE_APP_DIR" ]]; then
    rm -rf "$STANDALONE_APP_DIR/.next/static"
    mkdir -p "$STANDALONE_APP_DIR/.next"
    cp -r apps/frontend/.next/static "$STANDALONE_APP_DIR/.next/static"
    if [[ -d apps/frontend/public ]]; then
      rm -rf "$STANDALONE_APP_DIR/public"
      cp -r apps/frontend/public "$STANDALONE_APP_DIR/public"
    fi
  fi
else
  log_step "7/8 Omitiendo compilación de frontend (--skip-frontend)"
fi

log_step "8/8 Recargando procesos PM2 y guardando estado"
if [[ -f "ecosystem.config.cjs" ]]; then
  if pm2 jlist 2>/dev/null | grep -q '"name":"suma-kaugsai-backend"'; then
    pm2 reload ecosystem.config.cjs --update-env
  else
    pm2 start ecosystem.config.cjs --update-env
  fi
else
  pm2 reload all --update-env
fi
pm2 save

if [[ "$SKIP_HEALTHCHECK" -eq 0 ]] && command -v curl >/dev/null 2>&1; then
  echo ""
  echo "Verificando salud local de backend y frontend..."
  BACKEND_OK=0
  for i in $(seq 1 30); do
    if curl -fsS --max-time 3 "$BACKEND_HEALTH_URL" >/dev/null 2>&1; then
      BACKEND_OK=1
      break
    fi
    sleep 1
  done

  if [[ "$BACKEND_OK" -ne 1 ]]; then
    echo "Error: el backend no respondió en $BACKEND_HEALTH_URL tras 30s." >&2
    pm2 logs suma-kaugsai-backend --lines 30 --nostream >&2 || true
    exit 1
  fi
  echo "Backend health OK: $(curl -fsS --max-time 3 "$BACKEND_HEALTH_URL")"

  if [[ "$SKIP_FRONTEND" -eq 0 ]]; then
    FRONTEND_CODE="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$FRONTEND_LOCAL_URL" || echo "000")"
    echo "Frontend local HTTP: $FRONTEND_CODE ($FRONTEND_LOCAL_URL)"
    if [[ "$FRONTEND_CODE" == "000" || "$FRONTEND_CODE" =~ ^5 ]]; then
      echo "Error: el frontend respondió con código $FRONTEND_CODE." >&2
      pm2 logs suma-kaugsai-frontend --lines 30 --nostream >&2 || true
      exit 1
    fi
  fi
fi

ELAPSED="$(( $(date +%s) - START_TS ))"
echo ""
pm2 status
echo ""
echo "Actualización de Suma Kaugsai completada con éxito en ${ELAPSED}s (${PREV_COMMIT} -> ${NEW_COMMIT})."
