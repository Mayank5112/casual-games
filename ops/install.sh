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

# Mayank Enterprise game server (Node; the Ubuntu 22.04 package is Node 12, which the server supports)
command -v node >/dev/null || { apt-get update -q && apt-get install -y -q nodejs; }
id enterprise >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin enterprise
install -d -o enterprise -g enterprise -m 750 /var/lib/enterprise
install -d -m 755 /opt/enterprise/server /opt/enterprise/src
install -m 644 /opt/casual-games/ops/enterprise.service /etc/systemd/system/enterprise.service

# nginx: /e-api/ -> the game server (added once, next to /a-api/)
NG=/etc/nginx/sites-available/default
if ! grep -q "location /e-api/" "$NG"; then
  cp -p "$NG" "$NG.bak"
  python3 - "$NG" <<'PY'
import sys
p = sys.argv[1]; s = open(p).read()
block = """    location /e-api/ {
        proxy_pass http://127.0.0.1:8003/api/;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 1h;
    }
"""
i = s.rstrip().rfind("}")
open(p, "w").write(s[:i] + block + s[i:])
PY
  if nginx -t 2>/dev/null; then systemctl reload nginx; else mv -f "$NG.bak" "$NG"; echo "nginx config test failed, not changed"; exit 1; fi
fi

systemctl daemon-reload
systemctl enable -q enterprise
echo "ready: run deploy.sh to deploy"
