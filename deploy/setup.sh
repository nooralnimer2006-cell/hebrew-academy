#!/usr/bin/env bash
# One-time server setup for an Ubuntu 22.04 / 24.04 server (Azure, Oracle Cloud, any VPS).
# Run from the project folder on the server:   sudo bash deploy/setup.sh [your-domain]
# Without a domain, a free HTTPS address <ip-with-dashes>.sslip.io is used.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_USER=academy
DOMAIN="${1:-}"

if [ -z "$DOMAIN" ]; then
  IP="$(curl -fsS https://api.ipify.org)"
  DOMAIN="${IP//./-}.sslip.io"
fi
echo "==> Domain: $DOMAIN"

echo "==> Swap (the free 1 GB machine needs it to build the site)"
if [ "$(free -m | awk '/^Mem:/{print $2}')" -lt 2000 ] && ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> System packages"
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

echo "==> Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "==> Caddy (automatic HTTPS)"
if ! command -v caddy >/dev/null; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -y && apt-get install -y caddy
fi

echo "==> Firewall: open ports 80 and 443 (needed on Oracle images; harmless elsewhere)"
for port in 80 443; do
  iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null \
    || iptables -I INPUT 1 -p tcp --dport "$port" -m state --state NEW -j ACCEPT
done
netfilter-persistent save

echo "==> App user and files"
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
if [ ! -f "$APP_DIR/.env" ]; then
  cp "$APP_DIR/.env.example" "$APP_DIR/.env"
  sed -i "s#^APP_URL=.*#APP_URL=https://$DOMAIN#" "$APP_DIR/.env"
fi
chmod 600 "$APP_DIR/.env"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

echo "==> Install and build"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR' && npm ci --omit=dev && npm --prefix client ci && npm --prefix client run build"

echo "==> systemd service"
cat > /etc/systemd/system/hebrew-academy.service <<EOF
[Unit]
Description=Hebrew Academy (العبرية بين يديك)
After=network.target

[Service]
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node --env-file=$APP_DIR/.env server/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/hebrew-academy-backup.service <<EOF
[Unit]
Description=Hebrew Academy database backup

[Service]
Type=oneshot
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node --env-file=$APP_DIR/.env server/scripts/backup.js
EOF

cat > /etc/systemd/system/hebrew-academy-backup.timer <<EOF
[Unit]
Description=Daily Hebrew Academy backup

[Timer]
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now hebrew-academy hebrew-academy-backup.timer
systemctl restart hebrew-academy

echo "==> Caddy site"
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
  encode gzip
  reverse_proxy 127.0.0.1:4000
}
EOF
systemctl reload caddy || systemctl restart caddy

echo
echo "✓ Done. Open: https://$DOMAIN"
echo "  Next: edit $APP_DIR/.env (email + Azure), then: sudo systemctl restart hebrew-academy"
echo "  Create the admin: sudo -u $APP_USER node --env-file=$APP_DIR/.env $APP_DIR/server/scripts/create-admin.js you@example.com 'StrongPassword'"
