#!/bin/sh
# Runs on the server every minute (casual-games-deploy.timer).
# Deploys whatever is on GitHub's main branch: pages right away, the relay only when no room is open.
set -eu
REPO=/opt/casual-games
WEB=/var/www/html
RELAY=/opt/racer/server.py
ST=/var/lib/casual-games
mkdir -p "$ST"
cd "$REPO"

git fetch -q origin main
new=$(git rev-parse origin/main)
put() { install -m 644 "$1" "$2.new" && mv -f "$2.new" "$2"; }

if [ "$new" != "$(cat "$ST/deployed" 2>/dev/null || true)" ] && [ "$new" != "$(cat "$ST/failed" 2>/dev/null || true)" ]; then
  git reset -q --hard "$new"
  if python3 enterprise/build.py >/dev/null && [ "$(wc -c < enterprise/dist/enterprise.html)" -gt 50000 ]; then
    put hub/index.html "$WEB/index.html"
    put hub/places.json "$WEB/places.json"
    put enterprise/dist/enterprise.html "$WEB/enterprise.html"
    echo "$new" > "$ST/deployed"
    echo "deployed pages at $new"
  else
    echo "$new" > "$ST/failed"
    echo "build failed at $new, pages not changed"
  fi
  # pick up a new version of this script for the next run (rename keeps the running copy intact)
  install -m 755 ops/autodeploy.sh /usr/local/bin/casual-games-deploy.new && mv -f /usr/local/bin/casual-games-deploy.new /usr/local/bin/casual-games-deploy
fi

# relay: swap only between games, retried every minute until the server is empty
if ! cmp -s server/server.py "$RELAY"; then
  if ! python3 -c "import ast,sys; ast.parse(open(sys.argv[1]).read())" server/server.py; then
    echo "server.py has a syntax error, relay not changed"; exit 0
  fi
  busy=$(curl -sf http://127.0.0.1:8002/api/busy || true)
  if [ -n "$busy" ]; then
    [ "$busy" = '{"rooms": 0}' ] || { echo "relay update waiting: $busy"; exit 0; }
  else
    # relay without /api/busy (older version): it can only show public rooms
    [ "$(curl -sf http://127.0.0.1:8002/api/rooms || true)" = "[]" ] || { echo "relay update waiting: rooms open"; exit 0; }
  fi
  cp -p "$RELAY" "$RELAY.prev"
  put server/server.py "$RELAY"
  systemctl restart atlas-relay
  sleep 1
  if systemctl is-active -q atlas-relay; then
    echo "relay updated"
  else
    put "$RELAY.prev" "$RELAY"; systemctl restart atlas-relay
    echo "new relay did not start, rolled back"
  fi
fi
