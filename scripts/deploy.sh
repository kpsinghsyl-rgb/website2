#!/bin/bash
# sylCloud Website — Deployment Script
# Usage: bash scripts/deploy.sh [staging|production]
set -euo pipefail

ENV="${1:-production}"
APP_NAME="sylcloud-website"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "======================================"
echo "  sylCloud Website Deployment"
echo "  Environment: $ENV"
echo "  Directory:   $APP_DIR"
echo "======================================"

# 1. Run audit
echo "[1/5] Running audit..."
node "$APP_DIR/scripts/audit.js" || { echo "Audit failed — aborting deployment"; exit 1; }

# 2. Verify required files
echo "[2/5] Verifying required files..."
REQUIRED=("server.js" "package.json" "public/index.html")
for f in "${REQUIRED[@]}"; do
  if [ ! -f "$APP_DIR/$f" ]; then echo "Missing: $f"; exit 1; fi
done
echo "  ✓ All required files present"

# 3. Check Node.js version
echo "[3/5] Checking Node.js version..."
NODE_VERSION=$(node -v | sed 's/v//' | cut -d. -f1)
if [ "$NODE_VERSION" -lt 18 ]; then echo "Node.js 18+ required"; exit 1; fi
echo "  ✓ Node.js $(node -v)"

# 4. Create logs directory
echo "[4/5] Setting up directories..."
mkdir -p "$APP_DIR/logs"
chmod 755 "$APP_DIR/logs"
echo "  ✓ Directories ready"

# 5. PM2 / systemd deploy (PM2 preferred for Node.js production)
echo "[5/5] Starting/reloading server..."
if command -v pm2 &> /dev/null; then
  pm2 describe "$APP_NAME" &> /dev/null && pm2 reload "$APP_NAME" || pm2 start "$APP_DIR/server.js" \
    --name "$APP_NAME" \
    --env "$ENV" \
    --max-memory-restart 512M \
    --log "$APP_DIR/logs/pm2.log" \
    --error "$APP_DIR/logs/pm2-error.log" \
    --time
  pm2 save
  echo "  ✓ Running under PM2"
else
  echo "  ℹ PM2 not found — starting with node directly"
  echo "  To install PM2: npm install -g pm2"
  NODE_ENV="$ENV" node "$APP_DIR/server.js" &
  echo "  ✓ Started (PID $!)"
fi

echo ""
echo "======================================"
echo "  Deployment complete!"
echo "  URL: http://localhost:${PORT:-3000}"
echo "======================================"
