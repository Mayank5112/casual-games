"""Local checks for the relay (server/server.py): reconnect, grace, private rooms, names, kick.
usage: python tests/relay_test.py
"""
import http.client
import json
import os
import subprocess
import sys
import threading
import time
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = 8077
env = dict(os.environ, PORT=str(PORT))
srv = subprocess.Popen([sys.executable, '-u', os.path.join(ROOT, 'server', 'server.py')], env=env)
time.sleep(0.8)
fails = 0


def ok(c, msg):
    global fails
    print(('ok   ' if c else 'FAIL ') + msg)
    fails += 0 if c else 1


class Conn:
    def __init__(self, qs):
        self.msgs = []
        self.c = http.client.HTTPConnection('127.0.0.1', PORT)
        self.c.request('GET', '/api/room/stream?' + qs)
        self.sock = self.c.sock
        self.r = self.c.getresponse()
        threading.Thread(target=self.read, daemon=True).start()
        self.wait(lambda m: 'hello' in m or 'err' in m)
        h = next((m for m in self.msgs if 'hello' in m or 'err' in m), {})
        self.err = h.get('err')
        h = h.get('hello', {})
        self.id, self.room, self.tok, self.host = h.get('id'), h.get('room'), h.get('tok'), h.get('host')

    def read(self):
        try:
            for line in self.r:
                line = line.decode().strip()
                if line.startswith('data: '):
                    self.msgs.append(json.loads(line[6:]))
        except Exception:
            pass

    def wait(self, f, t=3):
        end = time.time() + t
        while time.time() < end:
            if any(f(m) for m in self.msgs):
                return True
            time.sleep(0.05)
        return False

    def close(self):
        import socket, struct
        try:  # abortive close (RST), like a phone losing signal or a killed tab
            self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack('ii', 1, 0))
            self.sock.close()
            self.r.fp.close()
        except Exception:
            pass
        self.c.close()

    def up(self, body):
        c = http.client.HTTPConnection('127.0.0.1', PORT)
        c.request('POST', '/api/up?room=%s&id=%s' % (self.room, self.id), json.dumps(body))
        c.getresponse().read()
        c.close()


def rooms():
    c = http.client.HTTPConnection('127.0.0.1', PORT)
    c.request('GET', '/api/rooms?g=tycoon')
    return json.loads(c.getresponse().read())


try:
    q = urllib.parse.quote
    h = Conn('host=1&g=tycoon&rc=1&priv=1&name=' + q('Ráhul K  Sharma!!'))
    ok(h.host and h.tok, 'host gets a seat token')
    ok(not any(r['c'] == h.room for r in rooms()), 'private room is not listed')
    h.up({'_priv': 0})
    ok(any(r['c'] == h.room for r in rooms()), 'host can make the room public')
    ok(next(r for r in rooms() if r['c'] == h.room)['h'] == 'Ráhul K Shar', 'names keep unicode and spaces, 12 chars max')

    g = Conn('room=%s&rc=1&name=Guest' % h.room)
    ok(h.wait(lambda m: m.get('ev') == 'join' and m.get('id') == g.id), 'host sees join')
    h.up({'hi': 1})
    ok(g.wait(lambda m: m.get('hi') == 1), 'host broadcast reaches guest')

    g.close()
    ok(h.wait(lambda m: m.get('ev') == 'off' and m.get('id') == g.id, 13), 'guest drop -> host gets "off", not "leave"')
    ok(not any(m.get('ev') == 'leave' for m in h.msgs), 'seat is kept during grace')
    g2 = Conn('room=%s&rc=1&tok=%s' % (h.room, g.tok))
    ok(g2.id == g.id and not g2.host, 'guest reconnects to the same seat')
    ok(h.wait(lambda m: m.get('ev') == 'back' and m.get('id') == g.id), 'host gets "back"')
    bad = Conn('room=%s&tok=nope' % h.room)
    ok(bad.err == 'Seat expired', 'unknown token is refused')

    h.close()
    ok(g2.wait(lambda m: m.get('ev') == 'hostoff' and m.get('s') == 60, 13), 'host drop -> guests told, 60 s grace')
    h2 = Conn('host=1&room=%s&rc=1&tok=%s' % (h.room, h.tok))
    ok(h2.host and h2.id == h.id, 'host reconnects as host')
    ok(g2.wait(lambda m: m.get('ev') == 'hoston'), 'guests told host is back')
    g2.up({'a': 'roll'})
    ok(h2.wait(lambda m: m.get('from') == g.id), 'guest messages reach the returned host')

    k = Conn('room=%s&rc=1&name=Kick' % h.room)
    h2.up({'_kick': k.id})
    ok(k.wait(lambda m: m.get('ev') == 'kicked'), 'kicked player is told')
    ok(next(r for r in rooms() if r['c'] == h.room)['n'] == 2, 'kicked seat is freed')

    old = Conn('room=%s&name=Old' % h.room)  # no rc: old hub behaviour
    old.close()
    ok(h2.wait(lambda m: m.get('ev') == 'leave' and m.get('id') == old.id, 13), 'client without rc=1 leaves at once (hub games unchanged)')

    g2.up({'_bye': 1})
    ok(h2.wait(lambda m: m.get('ev') == 'leave' and m.get('id') == g.id), 'explicit leave frees the seat at once')
    h2.up({'_bye': 1})
    time.sleep(0.3)
    ok(not any(r['c'] == h.room for r in rooms()), 'host leave closes the room at once')

finally:
    srv.terminate()
print('\n%d failing' % fails if fails else '\nALL RELAY CHECKS PASSED')
sys.exit(1 if fails else 0)
