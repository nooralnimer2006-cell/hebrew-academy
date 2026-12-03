#!/usr/bin/env bash
# Pull the latest code and restart. Run on the server: sudo bash deploy/update.sh
set -euo pipefail
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$APP_DIR"
sudo -u academy node --env-file=.env server/scripts/backup.js
git config --global --add safe.directory "$APP_DIR" || true
git pull --ff-only
chown -R academy:academy "$APP_DIR"
sudo -u academy bash -c "npm ci --omit=dev && npm --prefix client ci && npm --prefix client run build"
systemctl restart hebrew-academy
echo "✓ Updated."
