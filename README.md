# Casual Games

Browser party games you play with friends online. Create a room, share the 4-letter code, play. No accounts, no frameworks, no CDNs.

## Games

- **Hub** (`hub/index.html`): Atlas, Tic Tac Toe, Carrom and Bluff, plus a link to Mayank Enterprise.
- **Mayank Enterprise** (`enterprise/`): online property-trading board game for 2–6 players. It has:
  - auctions, trading, mortgages and a turn timer;
  - house rules: Free Parking jackpot, double GO salary, time limit;
  - power cards, a savings account;
  - reconnect after a dropped connection, emoji reactions, and an end screen with stats.

## How it works

- `server/server.py` is a small relay (Python standard library only) that groups players into rooms and forwards messages over Server-Sent Events.
- The host's browser runs the game; other players send their moves to the host.

## Run locally

```
npm install                    # Playwright, used only by the tests
npx playwright install chromium
python enterprise/build.py     # builds enterprise/dist/enterprise.html
```

`tests/serve.mjs` starts the relay and serves both pages. The tests use it:

```
node tests/engine.test.mjs     # game rules
python tests/relay_test.py     # relay
node tests/flow.mjs            # full browser game: lobby, turns, reconnect
node tests/layout.mjs          # layout at 6 screen sizes
node tests/soak.mjs            # 4 and 6 bot players
node tests/hub.mjs             # hub
```

## Deploy

1. Serve `hub/index.html` as `/` and `enterprise/dist/enterprise.html` as `/enterprise.html` with any web server.
2. Run `PORT=8002 python3 server/server.py` (it listens on 127.0.0.1).
3. Proxy `/a-api/` to `http://127.0.0.1:8002/api/`, with buffering off so the event stream works:

```
location /a-api/ {
  proxy_pass http://127.0.0.1:8002/api/;
  proxy_buffering off;
  proxy_read_timeout 1h;
}
```

### Auto-deploy from GitHub

The server deploys the `main` branch by itself: merge a PR (or push to `main`) and it goes live within a minute.

- One-time setup on the server: `sudo sh ops/install.sh`. It clones this repo to `/opt/casual-games` and starts a systemd timer that runs `ops/autodeploy.sh` every minute.
- When `main` has a new commit, the script builds Mayank Enterprise and swaps in the hub and game pages. If the build fails, the live pages stay as they are.
- When `server/server.py` changes, the relay restarts only once no room is open, so nobody's game is cut. If the new relay doesn't start, it rolls back.
- Logs: `journalctl -u casual-games-deploy`.
- To deploy right away instead of waiting, run `sh deploy.sh`. It triggers the same job over ssh, using the alias `oracle`.
