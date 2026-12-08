"""Papertrail HTTP service. Board URLs are private-by-possession edit links."""
import base64
import hashlib
import json
import math
import os
import re
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent
DB = Path(os.getenv('PAPERTRAIL_DB', ROOT.parent / 'papertrail-data.sqlite3'))
ORIGIN = os.getenv('PAPERTRAIL_ORIGIN', 'http://localhost:3000').rstrip('/')
CLIENT_ID = os.getenv('GOOGLE_CLIENT_ID')
CLIENT_SECRET = os.getenv('GOOGLE_CLIENT_SECRET')
GOOGLE = bool(CLIENT_ID and CLIENT_SECRET)
TEAM_ORIGIN = os.getenv('PAPERTRAIL_TEAM_ORIGIN', '').rstrip('/')
TOKEN = re.compile(r'[A-Za-z0-9_-]{32,100}\Z')
BOARD_PATH = re.compile(r'/api/boards/([A-Za-z0-9_-]{32,100})\Z')


def open_db():
    return sqlite3.connect(DB, timeout=10)


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def contains_token(value):
    return isinstance(value, str) and TOKEN.fullmatch(value)


def board_path(token):
    return '/#board=' + token if contains_token(token) else '/'


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


ITEM_ID = re.compile(r'[A-Za-z0-9_-]{1,100}\Z')
COLORS = {'butter', 'sage', 'rose', 'sky', 'lilac'}


def valid_number(value, minimum):
    return type(value) in (int, float) and math.isfinite(value) and minimum <= value <= 1_000_000


def validate_board(board):
    notes = board['notes']
    sections = board['sections']
    links = board['links']
    if not all(isinstance(collection, list) for collection in (notes, sections, links)):
        raise ValueError('Invalid collections')
    if len(notes) > 1000 or len(sections) > 250 or len(links) > 5000:
        raise ValueError('Board size limit')
    for key in ('width', 'height'):
        if not valid_number(board[key], 1):
            raise ValueError('Invalid board dimensions')
    for collection in (notes, sections):
        ids = set()
        for item in collection:
            item_id = item['id']
            if not ITEM_ID.fullmatch(item_id) or item_id in ids:
                raise ValueError('Invalid item ID')
            ids.add(item_id)
            if not all(valid_number(item[key], 0 if key in ('x', 'y') else 1)
                       for key in ('x', 'y', 'width', 'height')):
                raise ValueError('Invalid item dimensions')
            if collection is notes:
                if item['color'] not in COLORS or not isinstance(item['title'], str) or len(item['title']) > 32000:
                    raise ValueError('Invalid note')
                if 'done' in item and type(item['done']) is not bool:
                    raise ValueError('Invalid completion flag')
            elif (not isinstance(item['name'], str) or len(item['name']) > 100
                  or ('done' in item and type(item['done']) is not bool)):
                raise ValueError('Invalid section')
    note_ids = {note['id'] for note in notes}
    for link in links:
        if not isinstance(link, list) or len(link) != 2 or link[0] == link[1] or not set(link) <= note_ids:
            raise ValueError('Invalid connection')
    if len(json_bytes(board)) > 2_000_000:
        raise ValueError('Board size limit')


def patch_board(board, patch):
    for collection in ('notes', 'sections'):
        changes = patch.get(collection, {})
        removed = set(changes.get('remove', []))
        items = {item['id']: item for item in board.get(collection, []) if item['id'] not in removed}
        for item in changes.get('add', []):
            items.setdefault(item['id'], item)
        for item in changes.get('update', []):
            if item['id'] in items:
                items[item['id']].update(item)
        board[collection] = list(items.values())
    removed_links = {tuple(sorted(link)) for link in patch.get('removeLinks', [])}
    note_ids = {note['id'] for note in board['notes']}
    board['links'] = [
        list(pair) for pair in dict.fromkeys(
            tuple(sorted(link)) for link in board.get('links', []) + patch.get('addLinks', [])
            if len(link) == 2 and link[0] != link[1] and set(link) <= note_ids
        ) if pair not in removed_links
    ]
    for dimension in ('width', 'height'):
        if dimension in patch:
            board[dimension] = max(board[dimension], patch[dimension])
    return board


class Handler(SimpleHTTPRequestHandler):
    def log_request(self, code='-', size='-'):
        # Requests can include short-lived OAuth codes or board edit tokens.
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def json(self, status, data):
        body = json_bytes(data)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def payload(self):
        length = int(self.headers.get('Content-Length', 0))
        if not 0 < length <= 2_000_000 or self.headers.get_content_type() != 'application/json':
            raise ValueError('Invalid request size or content type')
        value = json.loads(self.rfile.read(length))
        if not isinstance(value, dict):
            raise ValueError('Expected an object')
        return value

    def cookie(self, name):
        values = SimpleCookie(self.headers.get('Cookie', ''))
        return values[name].value if name in values else ''

    def redirect(self, location, cookies=()):
        self.send_response(303)
        self.send_header('Location', location)
        for name, value, age in cookies:
            secure = '; Secure' if ORIGIN.startswith('https:') else ''
            self.send_header('Set-Cookie', f'{name}={value}; Path=/; HttpOnly; SameSite=Lax; Max-Age={age}{secure}')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def session(self, conn):
        return conn.execute(
            'SELECT a.name,a.board,a.subject FROM sessions s JOIN accounts a ON s.subject=a.subject WHERE s.token=? AND s.expires>?',
            (digest(self.cookie('papertrail_session')), int(time.time())),
        ).fetchone()

    def do_HEAD(self):
        if urlsplit(self.path).path in ('/', '/index.html', '/app.js', '/style.css'):
            super().do_HEAD()
        else:
            self.send_error(404)

    def do_GET(self):
        path = urlsplit(self.path).path
        route = BOARD_PATH.fullmatch(path)
        view = re.fullmatch(r'/api/view/(v_[a-f0-9]{64})', path)
        if route or view:
            query = ('SELECT b.revision,b.data FROM board_views v JOIN boards b ON b.token=v.board WHERE v.token=?'
                     if view else 'SELECT revision,data FROM boards WHERE token=?')
            with closing(open_db()) as conn:
                row = conn.execute(query, (digest((view or route)[1]),)).fetchone()
            if not row:
                self.json(404, {'error': 'Board not found'})
            elif parse_qs(urlsplit(self.path).query).get('since') == [str(row[0])]:
                self.send_response(204)
                self.end_headers()
            else:
                self.json(200, {'revision': row[0], 'board': json.loads(row[1])})
        elif path == '/api/library':
            self.library()
        elif path == '/api/session':
            with closing(open_db()) as conn:
                profile = self.session(conn)
            self.json(200, {'google': GOOGLE, 'teamOrigin': TEAM_ORIGIN, 'name': profile[0] if profile else None, 'board': profile[1] if profile else None})
        elif path == '/auth/google':
            self.google_start()
        elif path == '/auth/google/callback':
            self.google_callback()
        elif path in ('/', '/index.html', '/app.js', '/style.css'):
            super().do_GET()
        else:
            self.json(404, {'error': 'Page not found'})

    def do_POST(self):
        path = urlsplit(self.path).path
        if self.headers.get('Sec-Fetch-Site') == 'cross-site':
            self.json(403, {'error': 'Cross-site request'})
            return
        if path == '/auth/signout':
            with closing(open_db()) as conn, conn:
                conn.execute('DELETE FROM sessions WHERE token=?', (digest(self.cookie('papertrail_session')),))
            self.redirect('/', [('papertrail_session', '', 0)])
            return
        try:
            data = self.payload()
            if path == '/api/library':
                self.library(data)
            elif path.startswith('/api/view/'):
                self.json(403, {'error': 'View-only link'})
            else:
                tool = re.fullmatch(r'/api/boards/([A-Za-z0-9_-]{32,100})/(share|presence)', path)
                if tool:
                    self.board_tool(tool[1], tool[2], data)
                else:
                    self.write_board(path, data)
        except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
            self.json(400, {'error': 'Invalid board data'})

    def library(self, data=None):
        with closing(open_db()) as conn, conn:
            profile = self.session(conn)
            if not profile:
                self.json(401, {'error': 'Sign in first'})
                return
            if data is None:
                rows = conn.execute('SELECT token,name FROM board_library WHERE subject=? ORDER BY updated DESC', (profile[2],))
                self.json(200, {'boards': [{'token': token, 'name': name} for token, name in rows]})
                return
            token, name = data.get('token'), data.get('name')
            if not contains_token(token) or not isinstance(name, str) or not name.strip() or len(name) > 100:
                raise ValueError('Invalid board')
            if not conn.execute('SELECT 1 FROM boards WHERE token=?', (digest(token),)).fetchone():
                self.json(404, {'error': 'Board not found'})
                return
            self.save_library_entry(conn, profile, token, name.strip())
        self.json(200, {'ok': True})

    def save_library_entry(self, conn, profile, token, name):
        conn.execute('INSERT INTO board_library VALUES (?,?,?,?) ON CONFLICT(subject,token) DO UPDATE SET name=excluded.name,updated=excluded.updated',
                     (profile[2], token, name, time.time_ns() // 1000000))
        conn.execute('UPDATE accounts SET board=? WHERE subject=?', (token, profile[2]))

    def board_tool(self, token, action, data):
        hashed = digest(token)
        with closing(open_db()) as conn, conn:
            if not conn.execute('SELECT 1 FROM boards WHERE token=?', (hashed,)).fetchone():
                self.json(404, {'error': 'Board not found'})
                return
            if action == 'share':
                view = 'v_' + digest('papertrail-view:' + token)
                conn.execute('INSERT OR IGNORE INTO board_views VALUES (?,?)', (digest(view), hashed))
                result = {'token': view}
            else:
                visitor = data['visitor']
                if not contains_token(visitor):
                    raise ValueError('Invalid visitor')
                x, y = (value if valid_number(value, 0) else None for value in (data.get('x'), data.get('y')))
                profile = self.session(conn)
                name = profile[0] if profile and '@' not in profile[0] else 'Guest ' + visitor[:4]
                now = int(time.time())
                conn.execute('DELETE FROM board_presence WHERE seen<?', (now - 20,))
                conn.execute('INSERT INTO board_presence VALUES (?,?,?,?,?,?) ON CONFLICT(board,visitor) DO UPDATE SET name=excluded.name,x=excluded.x,y=excluded.y,seen=excluded.seen',
                             (hashed, visitor, name, x, y, now))
                rows = conn.execute('SELECT visitor,name,x,y FROM board_presence WHERE board=? AND visitor<>? AND seen>=? ORDER BY seen DESC LIMIT 30',
                                    (hashed, visitor, now - 20))
                result = {'peers': [dict(zip(('visitor','name','x','y'), row)) for row in rows]}
        self.json(200, result)

    def write_board(self, path, data):
        route = BOARD_PATH.fullmatch(path)
        if path == '/api/team-copy':
            self.team_copy(data)
        elif path == '/api/boards':
            name = data.pop('libraryName', None)
            validate_board(data)
            if name is not None and (not isinstance(name, str) or not name.strip() or len(name) > 100):
                raise ValueError('Invalid board name')
            token = secrets.token_urlsafe(32)
            with closing(open_db()) as conn, conn:
                profile = self.session(conn) if name else None
                conn.execute('INSERT INTO boards VALUES (?,1,?)', (digest(token), json_bytes(data)))
                if profile:
                    self.save_library_entry(conn, profile, token, name.strip())
            self.json(201, {'token': token, 'revision': 1, 'board': data, 'accountSaved': bool(profile)})
        elif route:
            with closing(open_db()) as conn, conn:
                conn.execute('BEGIN IMMEDIATE')
                row = conn.execute('SELECT revision,data FROM boards WHERE token=?', (digest(route[1]),)).fetchone()
                if not row:
                    self.json(404, {'error': 'Board not found'})
                    return
                revision = row[0] + 1
                board = patch_board(json.loads(row[1]), data)
                validate_board(board)
                conn.execute('UPDATE boards SET revision=?,data=? WHERE token=?', (revision, json_bytes(board), digest(route[1])))
            self.json(200, {'revision': revision, 'board': board})
        else:
            self.json(404, {'error': 'Page not found'})

    def team_copy(self, data):
        token = data.get('token')
        if not TEAM_ORIGIN or not contains_token(token):
            self.json(404, {'error': 'Team site unavailable'})
            return
        with closing(open_db()) as conn:
            row = conn.execute('SELECT data FROM boards WHERE token=?', (digest(token),)).fetchone()
        if not row:
            self.json(404, {'error': 'Board not found'})
            return
        request = Request(TEAM_ORIGIN + '/api/boards/' + token, data=row[0], method='PUT',
                          headers={'Content-Type': 'application/json'})
        try:
            with urlopen(request, timeout=15) as response:
                if response.status not in (200, 201):
                    self.json(502, {'error': 'Team site did not accept the board'})
                    return
        except OSError:
            self.json(502, {'error': 'Team site could not be reached'})
            return
        self.json(200, {'url': TEAM_ORIGIN + board_path(token)})

    def google_start(self):
        if not GOOGLE:
            self.json(503, {'error': 'Google sign-in requires a configured OAuth client'})
            return
        board = parse_qs(urlsplit(self.path).query).get('board', [''])[0]
        state = secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b'=').decode()
        now = int(time.time())
        with closing(open_db()) as conn, conn:
            conn.execute('DELETE FROM oauth WHERE expires<=?', (now,))
            conn.execute('INSERT INTO oauth VALUES (?,?,?,?)', (digest(state), verifier, board if contains_token(board) else '', now + 600))
        query = urlencode({'client_id': CLIENT_ID, 'redirect_uri': ORIGIN + '/auth/google/callback',
                           'response_type': 'code', 'scope': 'openid email profile', 'state': state,
                           'code_challenge': challenge, 'code_challenge_method': 'S256'})
        self.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + query, [('papertrail_oauth', state, 600)])

    def google_callback(self):
        params = parse_qs(urlsplit(self.path).query)
        state = params.get('state', [''])[0]
        code = params.get('code', [''])[0]
        if not GOOGLE or not state or not secrets.compare_digest(state, self.cookie('papertrail_oauth')):
            self.redirect('/?auth=failed')
            return
        now = int(time.time())
        with closing(open_db()) as conn, conn:
            row = conn.execute('DELETE FROM oauth WHERE state=? AND expires>? RETURNING verifier,board', (digest(state), now)).fetchone()
        if not code or not row:
            self.redirect('/?auth=failed' + board_path(row[1] if row else '')[1:], [('papertrail_oauth', '', 0)])
            return
        try:
            payload = urlencode({'client_id': CLIENT_ID, 'client_secret': CLIENT_SECRET, 'code': code,
                                 'code_verifier': row[0], 'grant_type': 'authorization_code',
                                 'redirect_uri': ORIGIN + '/auth/google/callback'}).encode()
            with urlopen(Request('https://oauth2.googleapis.com/token', data=payload), timeout=10) as response:
                access_token = json.load(response)['access_token']
            request = Request('https://openidconnect.googleapis.com/v1/userinfo', headers={'Authorization': 'Bearer ' + access_token})
            with urlopen(request, timeout=10) as response:
                profile = json.load(response)
            subject = profile['sub']
            name = profile.get('name') or profile.get('email') or 'Google account'
        except (OSError, ValueError, KeyError):
            self.redirect('/?auth=failed' + board_path(row[1])[1:], [('papertrail_oauth', '', 0)])
            return
        token = secrets.token_urlsafe(32)
        with closing(open_db()) as conn, conn:
            previous = conn.execute('SELECT board FROM accounts WHERE subject=?', (subject,)).fetchone()
            board = row[1] if row[1] and conn.execute('SELECT 1 FROM boards WHERE token=?', (digest(row[1]),)).fetchone() else (previous[0] if previous else '')
            conn.execute('INSERT INTO accounts VALUES (?,?,?) ON CONFLICT(subject) DO UPDATE SET name=excluded.name,board=excluded.board', (subject, name, board))
            conn.execute('INSERT INTO sessions VALUES (?,?,?)', (digest(token), subject, now + 2592000))
        self.redirect(board_path(board), [('papertrail_oauth', '', 0), ('papertrail_session', token, 2592000)])


if __name__ == '__main__':
    os.chdir(ROOT)
    os.umask(0o077)
    with closing(open_db()) as conn, conn:
        conn.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS boards(token TEXT PRIMARY KEY, revision INTEGER NOT NULL, data BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS oauth(state TEXT PRIMARY KEY, verifier TEXT NOT NULL, board TEXT NOT NULL, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS accounts(subject TEXT PRIMARY KEY, name TEXT NOT NULL, board TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, subject TEXT NOT NULL, expires INTEGER NOT NULL);
        """)
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS board_views (token TEXT PRIMARY KEY, board TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS board_library (subject TEXT NOT NULL, token TEXT NOT NULL, name TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(subject,token));
            CREATE TABLE IF NOT EXISTS board_presence (board TEXT NOT NULL, visitor TEXT NOT NULL, name TEXT NOT NULL, x REAL, y REAL, seen INTEGER NOT NULL, PRIMARY KEY(board,visitor));
        """)
    ThreadingHTTPServer(('0.0.0.0', int(os.getenv('PORT', '3000'))), Handler).serve_forever()
