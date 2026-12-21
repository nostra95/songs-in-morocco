# Séparation voix / musique et notes chantées (processeur seul, aucun réseau à l'exécution)
FROM python:3.12-slim AS models
WORKDIR /models
RUN python - <<'PY'
import hashlib, io, os, tarfile, urllib.request
B = "https://github.com/k2-fsa/sherpa-onnx/releases/download/source-separation-models/"
def get(name, sha):
    d = urllib.request.urlopen(B + name, timeout=300).read()
    assert hashlib.sha256(d).hexdigest() == sha, "empreinte inattendue : " + name
    return d
t = tarfile.open(fileobj=io.BytesIO(get("sherpa-onnx-spleeter-2stems.tar.bz2", "e26401d9c1801f43c0229731d78d32c2e80085e3aceedeb25f29d2de5fa68ca2")))
for n in ("vocals", "accompaniment"):
    m = next(x for x in t.getmembers() if x.name.endswith("/" + n + ".onnx"))
    open("spleeter-%s.onnx" % n, "wb").write(t.extractfile(m).read())
open("mdx-vocals.onnx", "wb").write(get("UVR_MDXNET_1_9703.onnx", "1edd6f6891afd845cdc5b325d008075007ccffa6965861ae88411396d60fcc03"))
PY

FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* \
 && pip install --no-cache-dir onnxruntime==1.32.0 numpy==2.5.5
COPY --from=models /models /models
COPY notes.py separate.py worker.py /app/
ENV PYTHONDONTWRITEBYTECODE=1
CMD ["python", "/app/worker.py"]
