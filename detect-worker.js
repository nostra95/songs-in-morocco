// Analyse en arrière-plan : la page reste fluide pendant le calcul.
importScripts("detect-core.js");
self.onmessage = (e) => {
  const { pcm, sampleRate } = e.data;
  try {
    const x = SongDetect.resample(new Float32Array(pcm), sampleRate, SongDetect.SR);
    self.postMessage({ type: "progress", p: 0.04, m: "Préparation…" });
    const r = SongDetect.analyze(x, { progress: (p, m) => self.postMessage({ type: "progress", p, m }) });
    self.postMessage({ type: "done", r });
  } catch (err) {
    self.postMessage({ type: "error", message: err && err.message ? err.message : String(err) });
  }
};
