"""Atelier de séparation : prend les chansons déposées par api.py dans /data/stems/<id>/ et les traite une par une.

  source.bin  chanson envoyée (effacée à la fin)      meta.json   état (queued, running, done, error)
  voice.mp3 / music.mp3  les deux pistes              notes.json  mélodie chantée, au quart de ton
Le conteneur n'a pas de réseau : il ne parle à api.py que par ce dossier.
"""
import json
import os
import subprocess
import sys
import time
import traceback

import numpy as np

import notes
import separate

ROOT = os.path.join(os.environ.get("DATA_DIR", "/data"), "stems")
SR = separate.SR
MAX_S = 600


class Gone(Exception):
    """La chanson a été supprimée pendant le traitement."""


class Bad(Exception):
    """Message affiché tel quel dans le Labo."""


def load(d):
    try:
        with open(os.path.join(d, "meta.json"), "rb") as f:
            m = json.loads(f.read())
            return m if isinstance(m, dict) else None
    except (OSError, ValueError):
        return None


def write(d, name, obj):
    tmp = os.path.join(d, name + ".tmp")
    try:
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(obj, f, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, os.path.join(d, name))
    except FileNotFoundError:
        raise Gone


def decode(path):
    r = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-protocol_whitelist", "file,pipe", "-i", path, "-vn", "-map", "0:a:0",
                        "-t", str(MAX_S + 1), "-ac", "2", "-ar", str(SR), "-f", "f32le", "pipe:1"],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=600)
    x = np.frombuffer(r.stdout[:len(r.stdout) // 8 * 8], np.float32).reshape(-1, 2).T.copy()
    if x.shape[1] < SR * 4:
        raise Bad("تعذّرت قراءة هذا الملف، أو أنه أقصر من 4 ثوانٍ. جرّب MP3 أو M4A أو WAV.")
    if x.shape[1] > SR * MAX_S:
        raise Bad("الأغنية أطول من 10 دقائق: اقطعها أولاً.")
    return np.nan_to_num(x)


def encode(x, path):
    p = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0",
                        "-c:a", "libmp3lame", "-b:a", "192k", "-f", "mp3", path],
                       input=x.T.astype("<f4").tobytes(), stderr=subprocess.PIPE, timeout=900)
    if p.returncode:
        raise RuntimeError(p.stderr.decode(errors="replace")[-300:])


def mono16(x):
    p = subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "pipe:0", "-ac", "1", "-ar", str(notes.SR),
                        "-f", "f32le", "pipe:1"], input=x.T.astype("<f4").tobytes(), stdout=subprocess.PIPE, check=True, timeout=600)
    return np.frombuffer(p.stdout, np.float32)


def process(d, m):
    t0 = time.time()
    m.update(state="running", tries=m.get("tries", 0) + 1, p=0.01, step="decode", left=None)
    write(d, "meta.json", m)
    mix = decode(os.path.join(d, "source.bin"))
    m["dur"] = round(mix.shape[1] / SR, 2)
    peak = float(np.abs(mix).max())
    if peak < 1e-4:
        raise Bad("هذا المقطع صامت.")
    if peak > 1:
        mix /= peak
    t1 = time.time()

    def tick(p):
        m.update(step="separate", p=round(.03 + .85 * p, 3), left=round((time.time() - t1) * (1 - p) / p + m["dur"] * .12))
        write(d, "meta.json", m)

    voice, music = separate.separate(mix, m.get("q"), tick)
    del mix
    m.update(step="notes", p=.9, left=round(m["dur"] * .1))
    write(d, "meta.json", m)
    res = notes.analyze(mono16(voice), mono16(music))
    write(d, "notes.json", res)
    m.update(step="encode", p=.95)
    write(d, "meta.json", m)
    # les deux pistes gardent leur niveau relatif ; on évite seulement la saturation
    g = min(1.0, .99 / max(float(np.abs(voice).max()), float(np.abs(music).max()), 1e-6))
    encode(voice * g, os.path.join(d, "voice.mp3"))
    encode(music * g, os.path.join(d, "music.mp3"))
    m.update(state="done", p=1, left=0, step="", notes=len(res["notes"]), took=round(time.time() - t0))
    write(d, "meta.json", m)
    os.remove(os.path.join(d, "source.bin"))
    print("fait", os.path.basename(d), m["q"], "%.0f s de musique en %d s" % (m["dur"], m["took"]), flush=True)


def pending():
    out = []
    for n in os.listdir(ROOT):
        d = os.path.join(ROOT, n)
        m = load(d)
        if m and m.get("state") in ("queued", "running"):   # « running » au démarrage : traitement interrompu, on reprend
            out.append((m.get("ts", 0), d, m))
    return sorted(out, key=lambda x: x[0])


def main():
    os.makedirs(ROOT, exist_ok=True)
    print("atelier prêt", flush=True)
    while True:
        jobs = pending()
        if not jobs:
            time.sleep(1.5)
            continue
        _, d, m = jobs[0]
        try:
            if m.get("tries", 0) >= 2:
                raise Bad("توقّفت المعالجة مرّتين. احذف الأغنية وأعد المحاولة بالجودة السريعة.")
            process(d, m)
        except (Gone, FileNotFoundError):
            if os.path.isdir(d) and load(d):
                m.update(state="error", error="الملف غير موجود على الخادم. أعد إرسال الأغنية.")
                try:
                    write(d, "meta.json", m)
                except Gone:
                    pass
        except Exception as e:
            if not isinstance(e, Bad):
                traceback.print_exc()
            m.update(state="error", error=str(e) if isinstance(e, Bad) else "حدث خطأ أثناء المعالجة. أعد المحاولة.")
            try:
                write(d, "meta.json", m)
                os.remove(os.path.join(d, "source.bin"))
            except (Gone, OSError):
                pass


if __name__ == "__main__":
    sys.exit(main())
