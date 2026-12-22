#!/bin/sh
# Runs on the server when you run deploy.sh.
# Deploys main: the Enterprise game server and pages right away (games are saved to disk and players reconnect),
# the hub relay only when no room is open (it checks again every minute until then).
set -eu
REPO=/opt/casual-games
WEB=/var/www/html
RELAY=/opt/racer/server.py
ENG=/opt/enterprise
ST=/var/lib/casual-games
mkdir -p "$ST"
cd "$REPO"

git fetch -q origin main
new=$(git rev-parse origin/main)
put() { install -m 644 "$1" "$2.new" && mv -f "$2.new" "$2"; }

# Enterprise game server: swap the files, restart, roll back if it does not come up
EFILES="server/server.js server/engine.js src/data.js src/rules.js"
engine_update() {
  systemctl cat enterprise >/dev/null 2>&1 || { echo "game server not installed: run ops/install.sh"; return 1; }
  ch=0; for f in $EFILES; do cmp -s "enterprise/$f" "$ENG/$f" || ch=1; done
  [ $ch = 1 ] || return 0
  for f in $EFILES; do node --check "enterprise/$f" || { echo "$f does not parse, game server not changed"; return 1; }; done
  for f in $EFILES; do [ -f "$ENG/$f" ] && cp -p "$ENG/$f" "$ENG/$f.prev"; put "enterprise/$f" "$ENG/$f"; done
  systemctl restart enterprise; sleep 2
  if systemctl is-active -q enterprise && curl -sf http://127.0.0.1:8003/api/rooms >/dev/null; then echo "game server updated"; return 0; fi
  for f in $EFILES; do [ -f "$ENG/$f.prev" ] && put "$ENG/$f.prev" "$ENG/$f"; done
  systemctl restart enterprise; echo "new game server did not start, rolled back"; return 1
}

if [ "$new" != "$(cat "$ST/deployed" 2>/dev/null || true)" ] && [ "$new" != "$(cat "$ST/failed" 2>/dev/null || true)" ]; then
  git reset -q --hard "$new"
  if python3 enterprise/build.py >/dev/null && [ "$(wc -c < enterprise/dist/enterprise.html)" -gt 50000 ]; then
    put hub/index.html "$WEB/index.html"
    put hub/places.json "$WEB/places.json"
    if engine_update; then
      put enterprise/dist/enterprise.html "$WEB/enterprise.html"
    else
      echo "Enterprise page not changed (its game server did not update)"
    fi
    echo "$new" > "$ST/deployed"
    echo "deployed pages at $new"
  else
    echo "$new" > "$ST/failed"
    echo "build failed at $new, pages not changed"
  fi
  # pick up a new version of this script for the next run (rename keeps the running copy intact)
  install -m 755 ops/autodeploy.sh /usr/local/bin/casual-games-deploy.new && mv -f /usr/local/bin/casual-games-deploy.new /usr/local/bin/casual-games-deploy
fi

# relay: swap only between games; while rooms are open, check again in a minute
retry() { echo "relay update waiting: $1"; systemd-run -q --on-active=60 --unit=casual-games-retry --timer-property=RemainAfterElapse=no /usr/bin/systemctl start casual-games-deploy.service 2>/dev/null || true; exit 0; }
if ! cmp -s server/server.py "$RELAY"; then
  if ! python3 -c "import ast,sys; ast.parse(open(sys.argv[1]).read())" server/server.py; then
    echo "server.py has a syntax error, relay not changed"; exit 0
  fi
  busy=$(curl -sf http://127.0.0.1:8002/api/busy || true)
  if [ -n "$busy" ]; then
    [ "$busy" = '{"rooms": 0}' ] || retry "$busy"
  else
    # relay without /api/busy (older version): it can only show public rooms
    [ "$(curl -sf http://127.0.0.1:8002/api/rooms || true)" = "[]" ] || retry "rooms open"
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
