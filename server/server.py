import json
import os
import queue
import random
import secrets
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MAXROOMS = 12
MAXP = 6
LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

lock = threading.Lock()
rooms = {}  # code -> {'host': id, 'hn': name, 'g': game, 'priv': bool, 'pl': {id: player}}
# player = {'q': Queue or None (offline), 'tok': reconnect token, 'rc': keeps seat on disconnect, 'gen': connection count}
GRACE_GUEST = 30
GRACE_HOST = 60
seq = [0]


def enc(obj):
    return ('data: ' + json.dumps(obj, separators=(',', ':')) + '\n\n').encode()


def put(q, data, force=False):
    if force or q.qsize() < 30:
        q.put(data)


def clean_name(s):
    s = ''.join(ch for ch in s if ch.isalnum() or ch == ' ')
    return ' '.join(s.split())[:12].strip() or 'P'


def send_to(r, pid, data, force=False):
    p = r['pl'].get(pid)
    if p and p['q'] is not None:
        put(p['q'], data, force)


def drop(code, pid):
    # remove a seat for good (lock held)
    r = rooms.get(code)
    if not r or pid not in r['pl']:
        return
    del r['pl'][pid]
    if pid == r['host']:
        for p2 in list(r['pl']):
            send_to(r, p2, enc({'ev': 'closed'}), True)
        del rooms[code]
    else:
        send_to(r, r['host'], enc({'ev': 'leave', 'id': pid}), True)


def expire(code, pid, gen):
    with lock:
        r = rooms.get(code)
        p = r and r['pl'].get(pid)
        if p and p['q'] is None and p['gen'] == gen:
            drop(code, pid)


class H(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.request.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)

    def log_message(self, *a):
        pass

    def _json(self, obj):
        b = json.dumps(obj).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/api/rooms':
            with lock:
                gq = parse_qs(u.query).get('g', [''])[0]
                lst = [{'c': c, 'h': r['hn'], 'n': len(r['pl']), 'm': MAXP, 'g': r.get('g', '')} for c, r in rooms.items() if (not gq or r.get('g', '') == gq) and not r.get('priv')]
            self._json(lst)
            return
        if u.path == '/api/busy':  # all rooms, private ones too: the auto-deploy restarts the relay only at 0
            with lock:
                n = len(rooms)
            self._json({'rooms': n})
            return
        if u.path != '/api/room/stream':
            self.send_error(404)
            return
        q = parse_qs(u.query)
        name = clean_name(q.get('name', ['P'])[0])
        host = q.get('host', [''])[0] == '1'
        want = re.sub(r'[^A-Z]', '', q.get('room', [''])[0].upper())[:4]
        tok = q.get('tok', [''])[0][:40]
        rc = q.get('rc', [''])[0] == '1'
        err = None
        pid = code = cq = None
        with lock:
            r = rooms.get(want) if tok else None
            mine = [k for k, v in r['pl'].items() if v['tok'] == tok] if r else []
            if tok and not mine:
                err = 'Seat expired'
            elif mine:
                # reconnect to the same seat; an older connection of this seat is closed
                code, pid = want, mine[0]
                p = r['pl'][pid]
                if p['q'] is not None:
                    put(p['q'], None, True)
                cq = p['q'] = queue.Queue()
                p['gen'] += 1
                host = pid == r['host']
                tok = p['tok']
                if host:
                    for p2 in r['pl']:
                        if p2 != pid:
                            send_to(r, p2, enc({'ev': 'hoston'}), True)
                else:
                    send_to(r, r['host'], enc({'ev': 'back', 'id': pid}), True)
            elif host:
                if len(rooms) >= MAXROOMS:
                    err = 'Server busy, try later'
                else:
                    code = ''.join(random.choice(LETTERS) for _ in range(4))
                    while code in rooms:
                        code = ''.join(random.choice(LETTERS) for _ in range(4))
                    seq[0] += 1
                    pid = str(seq[0])
                    cq = queue.Queue()
                    tok = secrets.token_urlsafe(12)
                    rooms[code] = {'host': pid, 'hn': name, 'g': ''.join(ch for ch in q.get('g', [''])[0] if ch.isalpha())[:8].lower(),
                                   'priv': q.get('priv', [''])[0] == '1', 'pl': {pid: {'q': cq, 'tok': tok, 'rc': rc, 'gen': 1}}}
            else:
                r = rooms.get(want)
                if not r:
                    err = 'Room not found'
                elif len(r['pl']) >= MAXP:
                    err = 'Room is full'
                else:
                    code = want
                    seq[0] += 1
                    pid = str(seq[0])
                    cq = queue.Queue()
                    tok = secrets.token_urlsafe(12)
                    r['pl'][pid] = {'q': cq, 'tok': tok, 'rc': rc, 'gen': 1}
                    send_to(r, r['host'], enc({'ev': 'join', 'id': pid, 'name': name}), True)
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream')
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Accel-Buffering', 'no')
        self.end_headers()
        try:
            if err:
                self.wfile.write(enc({'err': err}))
                self.wfile.flush()
                return
            self.wfile.write(enc({'hello': {'id': pid, 'room': code, 'host': host, 'tok': tok}}))
            self.wfile.flush()
            while True:
                try:
                    d = cq.get(timeout=10)
                except queue.Empty:
                    d = b': k\n\n'
                if d is None:
                    break
                self.wfile.write(d)
                self.wfile.flush()
        except Exception:
            pass
        finally:
            if pid:
                with lock:
                    r = rooms.get(code)
                    p = r and r['pl'].get(pid)
                    if p and p['q'] is cq:
                        if p['rc']:
                            # keep the seat for a grace period
                            p['q'] = None
                            g = GRACE_HOST if pid == r['host'] else GRACE_GUEST
                            if pid == r['host']:
                                for p2 in r['pl']:
                                    send_to(r, p2, enc({'ev': 'hostoff', 's': g}), True)
                            else:
                                send_to(r, r['host'], enc({'ev': 'off', 'id': pid}), True)
                            t = threading.Timer(g, expire, (code, pid, p['gen']))
                            t.daemon = True
                            t.start()
                        else:
                            drop(code, pid)

    def do_POST(self):
        u = urlparse(self.path)
        if u.path == '/api/up':
            q = parse_qs(u.query)
            code = q.get('room', [''])[0]
            pid = q.get('id', [''])[0]
            n = 0
            try:
                n = int(self.headers.get('Content-Length') or 0)
                body = json.loads(self.rfile.read(n)) if 0 < n <= 6000 else None
            except Exception:
                body = None
            if body is not None:
                with lock:
                    r = rooms.get(code)
                    if r and pid in r['pl']:
                        if pid == r['host']:
                            ctl = isinstance(body, dict) and ('_priv' in body or '_kick' in body or '_bye' in body)
                            if ctl:
                                # host control messages, not relayed
                                if '_priv' in body:
                                    r['priv'] = bool(body['_priv'])
                                k = str(body.get('_kick', ''))
                                if k in r['pl'] and k != pid:
                                    send_to(r, k, enc({'ev': 'kicked'}), True)
                                    send_to(r, k, None, True)
                                    del r['pl'][k]
                                if body.get('_bye'):
                                    drop(code, pid)
                            else:
                                to = body.pop('_to', None) if isinstance(body, dict) else None
                                data = enc(body)
                                if to is not None:
                                    if str(to) != pid:
                                        send_to(r, str(to), data)
                                else:
                                    for p2 in r['pl']:
                                        if p2 != pid:
                                            send_to(r, p2, data)
                        elif n <= 500:
                            if isinstance(body, dict) and body.get('_bye'):
                                drop(code, pid)
                            else:
                                send_to(r, r['host'], enc({'from': pid, 'msg': body}), True)
        self.send_response(200)
        self.send_header('Content-Length', '0')
        self.end_headers()


if __name__ == '__main__':
    srv = ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PORT', '8000'))), H)
    srv.daemon_threads = True
    srv.serve_forever()
