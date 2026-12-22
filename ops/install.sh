#!/bin/sh
# One-time server setup for auto-deploy from GitHub. Run as root: sudo sh ops/install.sh
set -eu
[ -d /opt/casual-games/.git ] || git clone -q https://github.com/Mayank5112/casual-games.git /opt/casual-games
install -m 755 /opt/casual-games/ops/autodeploy.sh /usr/local/bin/casual-games-deploy

cat > /etc/systemd/system/casual-games-deploy.service <<'EOF'
[Unit]
Description=Deploy casual-games from GitHub main
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/casual-games-deploy
EOF

cat > /etc/systemd/system/casual-games-deploy.timer <<'EOF'
[Unit]
Description=Check GitHub for casual-games updates every minute

[Timer]
OnBootSec=1min
OnUnitActiveSec=1min

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable -q --now casual-games-deploy.timer
echo "auto-deploy on"
