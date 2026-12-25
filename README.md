# Casual Games

Browser party games you play with friends online. Create a room, share the 4-letter code, play. No accounts, no frameworks, no CDNs.

## Games

- **Hub** (`hub/index.html`): Atlas, Tic Tac Toe, Carrom and Bluff, plus a link to Mayank Enterprise.
  - Bluff's card pictures are Byron Knoll's public-domain Vector Playing Cards (via github.com/hayeah/playing-cards-assets), shrunk to WebP and embedded in the page, so it still needs no extra files.
- **Mayank Enterprise** (`enterprise/`): online property-trading board game for 2–6 players. It has:
  - auctions, trading, mortgages and a turn timer;
  - house rules: Free Parking jackpot, double GO salary, time limit;
  - power cards, a savings account;
  - the Mayor: every 3 rounds the poorest player is elected and picks 3 powers;
  - Mystery Properties with hidden traits, achievements, a live dashboard and statistics;
  - avatars, unlockable dice skins and board themes;
  - reconnect after a dropped connection (games survive a server restart), emoji reactions, and an end screen with stats.

## How it works

- `server/server.py` is a small relay (Python standard library only) for the hub games. It groups players into rooms and forwards messages over Server-Sent Events; the host's browser runs the game.
- Mayank Enterprise runs on its own Node server, `enterprise/server/server.js` (no dependencies, works on Node 12+). The game rules (`enterprise/server/engine.js` with `enterprise/src/rules.js`) run there, so hidden information stays on the server. Browsers get state over Server-Sent Events and send moves with `POST /act`. Rooms are saved to a JSON file and restored on restart.

## Run locally

```
npm install                    # Playwright, used only by the tests
npx playwright install chromium
python enterprise/build.py     # builds enterprise/dist/enterprise.html
```

`tests/serve.mjs` starts the relay and the game server and serves both pages. The tests use it:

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
2. Run `PORT=8002 python3 server/server.py` and `PORT=8003 DATA=/var/lib/enterprise/rooms.json node enterprise/server/server.js` (both listen on 127.0.0.1).
3. Proxy `/a-api/` to `http://127.0.0.1:8002/api/` and `/e-api/` to `http://127.0.0.1:8003/api/`, with buffering off so the event streams work:

```
location /a-api/ {
  proxy_pass http://127.0.0.1:8002/api/;
  proxy_buffering off;
  proxy_read_timeout 1h;
}
location /e-api/ {
  proxy_pass http://127.0.0.1:8003/api/;
  proxy_buffering off;
  proxy_read_timeout 1h;
}
```

### Deploy from GitHub

The server deploys only when you say so, and always takes what is on `main` on GitHub.

- One-time server setup: `sudo sh ops/install.sh`. It clones this repo to `/opt/casual-games`, adds the deploy job, installs Node and the `enterprise` service (user `enterprise`, data in `/var/lib/enterprise`), and adds `/e-api/` to nginx.
- To deploy, merge to `main`, then run `sh deploy.sh`. It starts the job over ssh, using the alias `oracle`, and prints the log.
- The job (`ops/autodeploy.sh`) pulls `main`, builds Mayank Enterprise and swaps in the hub and game pages. If the build fails, the live pages stay as they are.
- When the Enterprise game server changes, it restarts right away (games are saved; players reconnect by themselves). If it doesn't start, it rolls back and the old Enterprise page stays.
- When `server/server.py` changes, the relay restarts only once no room is open; until then the job checks again every minute. If the new relay doesn't start, it rolls back.
- Logs: `journalctl -u casual-games-deploy` on the server.
