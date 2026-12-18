import json
import os
import queue
import random
import re
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

MAXROOMS = 12
MAXP = 6
LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'

lock = threading.Lock()
rooms = {}  # code -> {'host': id, 'hn': name, 'pl': {id: Queue}}
seq = [0]


def enc(obj):
    return ('data: ' + json.dumps(obj, separators=(',', ':')) + '\n\n').encode()


def put(q, data, force=False):
    if force or q.qsize() < 30:
        q.put(data)


def clean_name(s):
    return re.sub(r'[^A-Za-z0-9 ]', '', s)[:8].strip() or 'P'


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
                lst = [{'c': c, 'h': r['hn'], 'n': len(r['pl']), 'm': MAXP, 'g': r.get('g', '')} for c, r in rooms.items() if not gq or r.get('g', '') == gq]
            self._json(lst)
            return
        if u.path != '/api/room/stream':
            self.send_error(404)
            return
        q = parse_qs(u.query)
        name = clean_name(q.get('name', ['P'])[0])
        host = q.get('host', [''])[0] == '1'
        want = re.sub(r'[^A-Z]', '', q.get('room', [''])[0].upper())[:4]
        err = None
        pid = code = cq = None
        with lock:
            if host:
                if len(rooms) >= MAXROOMS:
                    err = 'Server busy, try later'
                else:
                    code = ''.join(random.choice(LETTERS) for _ in range(4))
                    while code in rooms:
                        code = ''.join(random.choice(LETTERS) for _ in range(4))
                    seq[0] += 1
                    pid = str(seq[0])
                    cq = queue.Queue()
                    rooms[code] = {'host': pid, 'hn': name, 'g': ''.join(ch for ch in q.get('g', [''])[0] if ch.isalpha())[:8].lower(), 'pl': {pid: cq}}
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
                    r['pl'][pid] = cq
                    put(r['pl'][r['host']], enc({'ev': 'join', 'id': pid, 'name': name}), True)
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
            self.wfile.write(enc({'hello': {'id': pid, 'room': code, 'host': host}}))
            self.wfile.flush()
            while True:
                try:
                    d = cq.get(timeout=10)
                except queue.Empty:
                    d = b': k\n\n'
                self.wfile.write(d)
                self.wfile.flush()
        except Exception:
            pass
        finally:
            if pid:
                with lock:
                    r = rooms.get(code)
                    if r and pid in r['pl']:
                        del r['pl'][pid]
                        if pid == r['host']:
                            for q2 in r['pl'].values():
                                put(q2, enc({'ev': 'closed'}), True)
                            del rooms[code]
                        else:
                            put(r['pl'][r['host']], enc({'ev': 'leave', 'id': pid}), True)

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
                            to = body.pop('_to', None) if isinstance(body, dict) else None
                            data = enc(body)
                            if to is not None:
                                if str(to) in r['pl'] and str(to) != pid:
                                    put(r['pl'][str(to)], data)
                            else:
                                for p2, q2 in r['pl'].items():
                                    if p2 != pid:
                                        put(q2, data)
                        elif n <= 500:
                            put(r['pl'][r['host']], enc({'from': pid, 'msg': body}), True)
        self.send_response(200)
        self.send_header('Content-Length', '0')
        self.end_headers()


if __name__ == '__main__':
    srv = ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PORT', '8000'))), H)
    srv.daemon_threads = True
    srv.serve_forever()
