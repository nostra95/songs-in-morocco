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
"""
import json
import os
import re
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

DATA = os.environ.get("DATA_DIR", "/data")
SESS = os.path.join(DATA, "sessions")
AUD = os.path.join(DATA, "audio")
STATE = os.path.join(DATA, "state.json")
MAX_JSON = 1 << 20          # 1 Mo
MAX_AUDIO = 40 << 20        # 40 Mo
LOCK = threading.Lock()
AUDIO_TYPES = re.compile(r"^audio/[a-z0-9.+-]+(;\s*codecs=[a-z0-9.,\" -]+)?$", re.I)

os.makedirs(SESS, exist_ok=True)
os.makedirs(AUD, exist_ok=True)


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

    # ---------- routes ----------
    def route(self):
        p = self.path.split("?", 1)[0]
        if p == "/api/health":
            return ("health", None)
        if p == "/api/voix/state":
            return ("state", None)
        if p == "/api/voix/sessions":
            return ("sessions", None)
        m = re.fullmatch(r"/api/voix/sessions/(\d{1,9})(/audio)?", p)
        if m:
            return ("audio" if m.group(2) else "session", int(m.group(1)))
        return (None, None)

    def do_GET(self):
        r, sid = self.route()
        if r == "health":
            return self.send_json({"ok": True})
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
            return self.send_audio(sid)
        self.fail(404, "introuvable")

    def send_audio(self, sid):
        meta = read_json(os.path.join(SESS, "%d.json" % sid), None)
        path = os.path.join(AUD, "%d.bin" % sid)
        if not meta or not os.path.exists(path):
            return self.fail(404, "pas d'enregistrement")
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
        self.send_header("Content-Type", meta.get("audioType") or "application/octet-stream")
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
    print("voix-api sur le port %d, données dans %s" % (port, DATA), flush=True)
    ThreadingHTTPServer(("0.0.0.0", port), H).serve_forever()
