#!/usr/bin/env python3
"""Sauvegarde de la page Voix sur le serveur (Python standard, sans dépendance).

Garde les réglages, le test de voix, les rapports d'exercice et les enregistrements
dans DATA_DIR, pour qu'ils restent quand l'adresse du tunnel change ou qu'on change d'appareil.

  GET    /api/voix/state                 -> {"ok": true, "state": {...}}
  PUT    /api/voix/state                 <- {...}  (remplace tout l'état)
  GET    /api/voix/sessions              -> {"ok": true, "sessions": [...]}
  POST   /api/voix/sessions              <- {...}  -> {"ok": true, "id": n}
  PUT    /api/voix/sessions/<id>/audio   <- octets de l'enregistrement
  GET    /api/voix/sessions/<id>/audio   -> enregistrement (avec Range, pour Safari)
  DELETE /api/voix/sessions/<id>
  POST   /api/voix/login                 <- {"code": "..."} -> cookie de session

Séparation voix / musique du Labo (calculée par le conteneur « stems », voir stems/worker.py) :

  GET    /api/stems                      -> {"ok": true, "songs": [...]}
  POST   /api/stems?q=fast|fine&name=... <- octets de la chanson -> {"ok": true, "song": {...}}
  GET    /api/stems/<id>                 -> état et avancement
  GET    /api/stems/<id>/voice|music     -> piste (avec Range)
  GET    /api/stems/<id>/notes           -> notes chantées, au quart de ton
  DELETE /api/stems/<id>

Code d'accès : variable VOIX_CODE (fichier deploy/.env, jamais dans Git). Vide = pas de code.
Après 8 codes faux en 15 minutes depuis la même adresse, les essais sont bloqués 15 minutes.
"""
import hashlib
import hmac
import json
import os
import re
import secrets
import shutil
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

DATA = os.environ.get("DATA_DIR", "/data")
SESS = os.path.join(DATA, "sessions")
AUD = os.path.join(DATA, "audio")
STATE = os.path.join(DATA, "state.json")
STEMS = os.path.join(DATA, "stems")
MAX_JSON = 1 << 20          # 1 Mo
MAX_AUDIO = 40 << 20        # 40 Mo
MAX_SONG = 90 << 20         # 90 Mo (Cloudflare refuse au-delà de 100)
MAX_QUEUE = 6               # chansons en attente
MIN_FREE = 2 << 30          # garder 2 Go libres sur le disque
LOCK = threading.Lock()
AUDIO_TYPES = re.compile(r"^audio/[a-z0-9.+-]+(;\s*codecs=[a-z0-9.,\" -]+)?$", re.I)

CODE = os.environ.get("VOIX_CODE", "")
# Jeton du cookie : dépend du code, donc changer le code déconnecte tous les appareils
TOKEN = hmac.new(CODE.encode(), b"voix-session-v1", hashlib.sha256).hexdigest() if CODE else ""
FAILS = {}  # ip -> [horodatages des essais ratés]

os.makedirs(SESS, exist_ok=True)
os.makedirs(AUD, exist_ok=True)
os.makedirs(STEMS, exist_ok=True)


def write_atomic(path, data):
    tmp = path + ".tmp"
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def read_json(path, default):
    try:
        with open(path, "rb") as f:
            return json.loads(f.read())
    except (OSError, ValueError):
        return default


def next_id():
    ids = [int(n[:-5]) for n in os.listdir(SESS) if n.endswith(".json") and n[:-5].isdigit()]
    return max(ids, default=0) + 1


def songs():
    out = []
    for n in os.listdir(STEMS):
        if re.fullmatch(r"[0-9a-f]{24}", n):
            m = read_json(os.path.join(STEMS, n, "meta.json"), None)
            if isinstance(m, dict):
                out.append(m)
    return sorted(out, key=lambda m: m.get("ts", 0), reverse=True)


class H(BaseHTTPRequestHandler):
    server_version = "voix-api"

    def log_message(self, fmt, *args):  # journal court
        print("%s %s" % (self.command, self.path), flush=True)

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def fail(self, code, msg):
        self.send_json({"ok": False, "error": msg}, code)

    def body(self, limit):
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = -1
        if n < 0 or n > limit:
            return None
        return self.rfile.read(n)

    def json_body(self):
        raw = self.body(MAX_JSON)
        if raw is None:
            return None
        try:
            v = json.loads(raw or b"null")
        except ValueError:
            return None
        return v if isinstance(v, dict) else None

    # ---------- code d'accès ----------
    def client_ip(self):
        return (self.headers.get("CF-Connecting-IP") or self.headers.get("X-Real-IP") or self.client_address[0]).strip()

    def authed(self):
        if not CODE:
            return True
        m = re.search(r"(?:^|;\s*)voix=([0-9a-f]{64})", self.headers.get("Cookie", "") or "")
        return bool(m) and hmac.compare_digest(m.group(1), TOKEN)

    def login(self):
        ip, now = self.client_ip(), time.time()
        with LOCK:
            recent = [t for t in FAILS.get(ip, []) if now - t < 900]
            FAILS[ip] = recent
        if len(recent) >= 8:
            return self.fail(429, "trop d'essais")
        v = self.json_body() or {}
        code = str(v.get("code", ""))
        if not CODE or hmac.compare_digest(code.encode(), CODE.encode()):
            body = b'{"ok": true}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            if CODE:
                self.send_header("Set-Cookie", "voix=%s; Path=/api/; Max-Age=31536000; HttpOnly; SameSite=Strict" % TOKEN)
            self.end_headers()
            self.wfile.write(body)
            with LOCK:
                FAILS.pop(ip, None)
            return
        time.sleep(1)
        with LOCK:
            FAILS.setdefault(ip, []).append(now)
        self.fail(401, "code faux")

    def guard(self):
        if self.authed():
            return True
        self.fail(401, "code requis")
        return False

    # ---------- routes ----------
    def route(self):
        p = self.path.split("?", 1)[0]
        if p == "/api/health":
            return ("health", None)
        if p == "/api/voix/state":
            return ("state", None)
        if p == "/api/voix/sessions":
            return ("sessions", None)
        if p == "/api/voix/login":
            return ("login", None)
        if p == "/api/stems":
            return ("stems", None)
        m = re.fullmatch(r"/api/stems/([0-9a-f]{24})(?:/(voice|music|notes))?", p)
        if m:
            return ("stem-" + (m.group(2) or "meta"), m.group(1))
        m = re.fullmatch(r"/api/voix/sessions/(\d{1,9})(/audio)?", p)
        if m:
            return ("audio" if m.group(2) else "session", int(m.group(1)))
        return (None, None)

    def do_GET(self):
        r, sid = self.route()
        if r == "health":
            return self.send_json({"ok": True})
        if r is not None and not self.guard():
            return
        if r == "state":
            return self.send_json({"ok": True, "state": read_json(STATE, {})})
        if r == "sessions":
            out = []
            for n in os.listdir(SESS):
                if n.endswith(".json"):
                    e = read_json(os.path.join(SESS, n), None)
                    if isinstance(e, dict):
                        out.append(e)
            out.sort(key=lambda e: e.get("ts", 0), reverse=True)
            return self.send_json({"ok": True, "sessions": out})
        if r == "audio":
            meta = read_json(os.path.join(SESS, "%d.json" % sid), None)
            path = os.path.join(AUD, "%d.bin" % sid)
            if not meta or not os.path.exists(path):
                return self.fail(404, "pas d'enregistrement")
            return self.send_file(path, meta.get("audioType") or "application/octet-stream")
        if r == "stems":
            return self.send_json({"ok": True, "songs": songs()})
        if r and r.startswith("stem-"):
            m = read_json(os.path.join(STEMS, sid, "meta.json"), None)
            if not isinstance(m, dict):
                return self.fail(404, "introuvable")
            if r == "stem-meta":
                return self.send_json({"ok": True, "song": m})
            if m.get("state") != "done":
                return self.fail(409, "pas encore prêt")
            if r == "stem-notes":
                return self.send_json({"ok": True, "notes": read_json(os.path.join(STEMS, sid, "notes.json"), None)})
            return self.send_file(os.path.join(STEMS, sid, r[5:] + ".mp3"), "audio/mpeg")
        self.fail(404, "introuvable")

    def add_song(self):
        """Reçoit une chanson par morceaux (jamais entière en mémoire) et la met en attente."""
        try:
            n = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            n = 0
        if n <= 0 or n > MAX_SONG:
            return self.fail(413, "chanson vide ou trop grosse")
        if shutil.disk_usage(STEMS).free < MIN_FREE + n:
            return self.fail(507, "disque plein")
        if sum(m.get("state") in ("queued", "running") for m in songs()) >= MAX_QUEUE:
            return self.fail(429, "file pleine")
        qs = parse_qs(urlsplit(self.path).query)
        q = "fine" if qs.get("q", [""])[0] == "fine" else "fast"
        name = re.sub(r"[\x00-\x1f]", " ", qs.get("name", [""])[0]).strip()[:120]
        tmp = os.path.join(STEMS, "envoi-" + secrets.token_hex(8))
        h, left = hashlib.sha256(q.encode()), n
        try:
            with open(tmp, "wb") as f:
                while left > 0:
                    chunk = self.rfile.read(min(1 << 18, left))
                    if not chunk:
                        return self.fail(400, "envoi interrompu")
                    f.write(chunk)
                    h.update(chunk)
                    left -= len(chunk)
            sid = h.hexdigest()[:24]      # même chanson et même qualité : même identifiant, rien n'est recalculé
            d = os.path.join(STEMS, sid)
            with LOCK:
                m = read_json(os.path.join(d, "meta.json"), None)
                if not isinstance(m, dict) or m.get("state") == "error":
                    os.makedirs(d, exist_ok=True)
                    os.replace(tmp, os.path.join(d, "source.bin"))
                    m = {"id": sid, "name": name, "q": q, "ts": int(time.time() * 1000), "state": "queued", "p": 0}
                    write_atomic(os.path.join(d, "meta.json"), json.dumps(m, ensure_ascii=False).encode())
            return self.send_json({"ok": True, "song": m})
        finally:
            try:
                os.remove(tmp)
            except OSError:
                pass

    def send_file(self, path, ctype):
        if not os.path.exists(path):
            return self.fail(404, "introuvable")
        size = os.path.getsize(path)
        start, end = 0, size - 1
        rng = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", "") or "")
        if rng and (rng.group(1) or rng.group(2)):
            if rng.group(1):
                start = int(rng.group(1))
                end = min(int(rng.group(2)), size - 1) if rng.group(2) else size - 1
            else:
                start = max(0, size - int(rng.group(2)))
            if start > end or start >= size:
                self.send_response(416)
                self.send_header("Content-Range", "bytes */%d" % size)
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Range", "bytes %d-%d/%d" % (start, end, size))
        else:
            self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(end - start + 1))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Cache-Control", "private, max-age=86400")
        self.end_headers()
        with open(path, "rb") as f:
            f.seek(start)
            left = end - start + 1
            while left > 0:
                chunk = f.read(min(65536, left))
                if not chunk:
                    break
                self.wfile.write(chunk)
                left -= len(chunk)

    def do_PUT(self):
        r, sid = self.route()
        if not self.guard():
            return
        if r == "state":
            v = self.json_body()
            if v is None:
                return self.fail(400, "état invalide")
            with LOCK:
                write_atomic(STATE, json.dumps(v, ensure_ascii=False).encode())
            return self.send_json({"ok": True})
        if r == "audio":
            ctype = (self.headers.get("Content-Type") or "").strip()
            if not AUDIO_TYPES.match(ctype):
                return self.fail(415, "type audio refusé")
            meta_path = os.path.join(SESS, "%d.json" % sid)
            if not os.path.exists(meta_path):
                return self.fail(404, "séance introuvable")
            raw = self.body(MAX_AUDIO)
            if raw is None:
                return self.fail(413, "enregistrement trop gros")
            with LOCK:
                write_atomic(os.path.join(AUD, "%d.bin" % sid), raw)
                meta = read_json(meta_path, {})
                meta["hasAudio"] = True
                meta["audioType"] = ctype
                write_atomic(meta_path, json.dumps(meta, ensure_ascii=False).encode())
            return self.send_json({"ok": True})
        self.fail(404, "introuvable")

    def do_POST(self):
        r, _ = self.route()
        if r == "login":
            return self.login()
        if not self.guard():
            return
        if r == "stems":
            return self.add_song()
        if r != "sessions":
            return self.fail(404, "introuvable")
        v = self.json_body()
        if v is None:
            return self.fail(400, "séance invalide")
        with LOCK:
            sid = next_id()
            v["id"] = sid
            v["hasAudio"] = False
            write_atomic(os.path.join(SESS, "%d.json" % sid), json.dumps(v, ensure_ascii=False).encode())
        self.send_json({"ok": True, "id": sid})

    def do_DELETE(self):
        r, sid = self.route()
        if not self.guard():
            return
        if r == "stem-meta":
            with LOCK:
                shutil.rmtree(os.path.join(STEMS, sid), ignore_errors=True)
            return self.send_json({"ok": True})
        if r != "session":
            return self.fail(404, "introuvable")
        with LOCK:
            for p in (os.path.join(SESS, "%d.json" % sid), os.path.join(AUD, "%d.bin" % sid)):
                try:
                    os.remove(p)
                except OSError:
                    pass
        self.send_json({"ok": True})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    print("voix-api sur le port %d, données dans %s, code d'accès %s" % (port, DATA, "activé" if CODE else "désactivé"), flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()
