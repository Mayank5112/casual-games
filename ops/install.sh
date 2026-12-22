#!/bin/sh
# One-time server setup for deploying from GitHub main. Run as root: sudo sh install.sh
# Deploys happen only when you run deploy.sh.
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

systemctl daemon-reload
echo "ready: run deploy.sh to deploy"
