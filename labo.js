/* Oreille · Labo : analyser une chanson (fichier ou son d'un onglet YouTube capté dans le navigateur),
   la découper en parties, repérer maqam, notes, quarts de ton, ornements (3orab), vibrato et sauts,
   puis s'entraîner partie par partie : boucle, ralenti, guide mélodique, bourdon, chant au micro noté. */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mod = (x, n) => ((x % n) + n) % n;
  const circ = (a, b) => { const d = mod(a - b, 1200); return Math.min(d, 1200 - d); };
  const store = {
    get(k, d) { try { const v = localStorage.getItem("labo:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("labo:" + k, JSON.stringify(v)); } catch (e) { /* */ } },
  };
  const voixRange = () => { try { const lo = JSON.parse(localStorage.getItem("voix:low")), hi = JSON.parse(localStorage.getItem("voix:high")); return [lo || 45, hi || 64, lo !== null]; } catch (e) { return [45, 64, false]; } };
  const fmt = (s) => { s = Math.max(0, s); return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); };
  const MAXREC = 6 * 60;

  // ---------- État ----------
  let ctx = null, master = null;
  let song = null;   // { name, id, url, dur, r, mel, secs, deg, names, tonic, key }
  let cur = 0;       // partie choisie
  const opt = { speed: store.get("speed", 1), loop: store.get("loop", true), guide: store.get("guide", false), drone: false, orig: true };
  const audioEl = $("lab-audio");
  async function audio() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination); }
    if (ctx.state === "suspended") await ctx.resume();
    Inst.init(ctx, master);
    return ctx;
  }

  // ---------- Source : onglets ----------
  document.querySelector(".lab-src-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-src]"); if (!b) return;
    document.querySelectorAll(".lab-src-tabs [data-src]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    $("lab-file-box").hidden = b.dataset.src !== "file";
    $("lab-yt-box").hidden = b.dataset.src !== "yt";
  });

  // ---------- Fichier ----------
  const drop = $("lab-drop");
  $("lab-file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ""; });
  ["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  async function loadFile(f) {
    try {
      progress(.02, "قراءة الملف…");
      if (window.Stems) window.Stems.offer(f, f.name.replace(/\.[^.]+$/, ""));
      await audio();
      const buf = await ctx.decodeAudioData(await f.arrayBuffer());
      await analyzeBuffer(buf, f.name.replace(/\.[^.]+$/, ""), URL.createObjectURL(f), f.name + ":" + f.size);
    } catch (err) { fail("تعذّرت قراءة هذا الملف (" + (err && err.message ? err.message : err) + "). جرّب ملف MP3 أو M4A أو WAV أو OGG."); }
  }

  // ---------- YouTube : lecteur intégré + capture du son dans le navigateur ----------
  const ytId = (u) => { const m = String(u).trim().match(/(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/) || String(u).trim().match(/^([\w-]{11})$/); return m ? m[1] : null; };
  $("lab-yt-go").addEventListener("click", () => {
    const id = ytId($("lab-yt-url").value);
    if (!id) { $("lab-yt-msg").textContent = "رابط يوتيوب غير معروف. الصق عنوان الفيديو (youtube.com/watch?v=… أو youtu.be/…)."; return; }
    $("lab-yt-msg").textContent = window.isSecureContext ? "" : insecureMsg();
    $("lab-yt-frame").innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0" title="فيديو يوتيوب" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    $("lab-yt-cap").hidden = false;
    $("lab-yt-cap").dataset.id = id;
  });
  let rec = null;
  // Le micro et la capture d'onglet n'existent qu'en https (ou sur localhost) : sur http://IP:8790 le navigateur les cache
  const SECURE_TS = "https://anashome.tail8ccbbf.ts.net:8443";
  function insecureMsg() {
    const ts = /^(100\.109\.83\.90|anashome(\.tail8ccbbf\.ts\.net)?)$/.test(location.hostname);
    return "الصفحة مفتوحة بعنوان http غير آمن، والمتصفّح يمنع فيه التقاط الصوت والميكروفون. افتح الموقع بعنوان https"
      + (ts ? ": " + SECURE_TS + location.pathname : " (رابط النفق أو عنوان Tailscale الآمن).");
  }
  async function startCapture(kind) {
    if (rec) return;
    await audio();
    let stream;
    try {
      if (!window.isSecureContext || !navigator.mediaDevices) throw new Error(insecureMsg());
      if (kind === "tab") {
        if (!navigator.mediaDevices.getDisplayMedia) throw new Error(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
          ? "الهاتف لا يسمح بالتقاط صوت تبويب. استعمل زر الميكروفون، أو سجّل الشاشة أثناء الفيديو ثم اختر التسجيل في «ملف»."
          : "هذا المتصفّح لا يستطيع التقاط صوت تبويب (استعمل Chrome أو Edge على الحاسوب، أو الميكروفون)");
        stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, preferCurrentTab: true, selfBrowserSurface: "include", systemAudio: "include" });
        if (!stream.getAudioTracks().length) { stream.getTracks().forEach((t) => t.stop()); throw new Error("لم تتمّ مشاركة أيّ صوت: في نافذة المشاركة، اختر هذا التبويب وفعّل «مشاركة صوت التبويب أيضاً»"); }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      }
    } catch (err) { $("lab-yt-msg").textContent = "تعذّر الالتقاط: " + (err && err.message ? err.message : err); return; }
    const src = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    const sp = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain(); mute.gain.value = 0;
    const chunks = []; let n = 0;
    sp.onaudioprocess = (e) => {
      const d = e.inputBuffer.getChannelData(0); chunks.push(new Float32Array(d)); n += d.length;
      const s = n / ctx.sampleRate;
      $("lab-rec-t").textContent = fmt(s) + " / " + fmt(MAXREC);
      if (s >= MAXREC) stopCapture();
    };
    src.connect(sp); sp.connect(mute); mute.connect(ctx.destination);
    rec = { stream, src, sp, chunks, kind, id: $("lab-yt-cap").dataset.id };
    stream.getTracks().forEach((t) => t.addEventListener("ended", () => stopCapture()));
    $("lab-rec").hidden = false; $("lab-cap-btns").hidden = true;
    $("lab-yt-msg").textContent = kind === "tab" ? "الالتقاط جارٍ: شغّل الفيديو (من بداية الجزء الذي تريد التمرّن عليه)، وأوقف حين تحصل على ما تحتاجه." : "الميكروفون يستمع: شغّل الفيديو، وسيُلتقط صوت مكبّرات الصوت.";
  }
  function stopCapture() {
    if (!rec) return;
    const r = rec; rec = null;
    try { r.sp.disconnect(); r.src.disconnect(); } catch (e) { /* */ }
    r.stream.getTracks().forEach((t) => t.stop());
    $("lab-rec").hidden = true; $("lab-cap-btns").hidden = false;
    const n = r.chunks.reduce((s, c) => s + c.length, 0);
    if (n < ctx.sampleRate * 4) { $("lab-yt-msg").textContent = "الالتقاط قصير جداً (أقل من 4 ثوانٍ): أعد المحاولة واترك الفيديو يعمل."; return; }
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let o = 0; for (const c of r.chunks) { d.set(c, o); o += c.length; }
    $("lab-yt-msg").textContent = "";
    const wav = wavBlob(d, ctx.sampleRate);
    if (window.Stems) window.Stems.offer(wav, "يوتيوب " + (r.id || ""));
    analyzeBuffer(buf, "يوتيوب " + (r.id || ""), URL.createObjectURL(wav), "yt:" + (r.id || "") + ":" + Math.round(n / ctx.sampleRate));
  }
  $("lab-cap-tab").addEventListener("click", () => startCapture("tab"));
  $("lab-cap-mic").addEventListener("click", () => startCapture("mic"));
  $("lab-rec-stop").addEventListener("click", stopCapture);
  function wavBlob(x, sr) {
    const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + x.length * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, x.length * 2, true);
    for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return new Blob([b], { type: "audio/wav" });
  }

  // ---------- Analyse ----------
  function progress(p, m) { $("lab-prog").hidden = false; $("lab-prog-bar").style.width = Math.round(p * 100) + "%"; $("lab-prog-m").textContent = m || ""; }
  function fail(m) { $("lab-prog").hidden = true; $("lab-err").hidden = false; $("lab-err").textContent = m; }
  function runWorker(pcm, sr) {
    return new Promise((resolve, reject) => {
      let w = null; try { w = new Worker("detect-worker.js"); } catch (e) { w = null; }
      const local = () => setTimeout(() => { try { resolve(SD.analyze(SD.resample(pcm, sr, SD.SR), { progress: (p, m) => progress(.1 + p * .8, m) })); } catch (err) { reject(err); } }, 30);
      if (!w) { local(); return; }
      w.onmessage = (e) => { const d = e.data; if (d.type === "progress") progress(.1 + d.p * .8, d.m); else if (d.type === "done") { w.terminate(); resolve(d.r); } else if (d.type === "error") { w.terminate(); reject(new Error(d.message)); } };
      w.onerror = (e) => { e.preventDefault(); w.terminate(); local(); };
      w.postMessage({ pcm: pcm.buffer, sampleRate: sr }, [pcm.buffer]);
    });
  }
  async function analyzeBuffer(buf, name, url, id) {
    stopAll();
    $("lab-err").hidden = true; $("lab-out").hidden = true;
    const n = buf.length, ch = buf.numberOfChannels, pcm = new Float32Array(n);
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) pcm[i] += d[i] / ch; }
    if (n / buf.sampleRate < 4) { fail("المقطع قصير جداً: يلزم 4 ثوانٍ على الأقل."); return; }
    progress(.08, "تحليل المقام واللحن…");
    let r;
    try { r = await runWorker(pcm, buf.sampleRate); } catch (err) { fail("فشل التحليل: " + (err && err.message ? err.message : err)); return; }
    progress(.94, "التقسيم إلى أجزاء وتحديد الزخارف…");
    if (song && song.url && song.url !== url) URL.revokeObjectURL(song.url);
    song = build(r, name, url, id, buf.duration);
    audioEl.src = url;
    cur = 0;
    $("lab-prog").hidden = true;
    if (!song.secs.length) { fail("لا يوجد في هذا المقطع لحن مغنّى واضح بما يكفي (موسيقى آلية، أو صوت مغمور). المقام المكتشف: " + r.maqam.ar + " على " + r.root.fr + "."); return; }
    render();
    $("lab-out").hidden = false;
    $("lab-out").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Traitement de la courbe mélodique ----------
  function median(a) { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function cleanMel(c, fps) {
    const n = c.length, p = new Float64Array(n).fill(NaN);
    for (let i = 0; i < n; i++) if (c[i] !== null) p[i] = c[i];
    // trames isolées : bruit
    for (let i = 0; i < n;) { if (isNaN(p[i])) { i++; continue; } let j = i; while (j < n && !isNaN(p[j])) j++; if (j - i < 3) for (let k = i; k < j; k++) p[k] = NaN; i = j; }
    // sauts d'octave : ramener vers la médiane locale (±1,5 s)
    const W = Math.round(1.5 * fps), lm = new Float64Array(n).fill(NaN);
    for (let i = 0; i < n; i += 4) {
      const v = []; for (let k = Math.max(0, i - W); k < Math.min(n, i + W); k++) if (!isNaN(p[k])) v.push(p[k]);
      const m = median(v); for (let k = i; k < Math.min(n, i + 4); k++) lm[k] = m;
    }
    for (let i = 0; i < n; i++) if (!isNaN(p[i]) && !isNaN(lm[i])) { while (p[i] - lm[i] > 750) p[i] -= 1200; while (p[i] - lm[i] < -750) p[i] += 1200; }
    // médiane sur 3 trames
    const q = Float64Array.from(p);
    for (let i = 1; i < n - 1; i++) if (!isNaN(p[i - 1]) && !isNaN(p[i]) && !isNaN(p[i + 1])) q[i] = median([p[i - 1], p[i], p[i + 1]]);
    return q;
  }
  function phrasesOf(p, fps) {
    const out = [], n = p.length, gapMax = Math.round(.35 * fps);
    let a = -1, last = -1;
    for (let i = 0; i < n; i++) {
      if (isNaN(p[i])) continue;
      if (a < 0) a = i;
      else if (i - last > gapMax) { out.push([a, last + 1]); a = i; }
      last = i;
    }
    if (a >= 0) out.push([a, last + 1]);
    // découpe des phrases très longues
    const res = [];
    for (const [s, e] of out) {
      if ((e - s) / fps < .4) continue;
      const parts = Math.ceil((e - s) / fps / 12);
      for (let k = 0; k < parts; k++) res.push([s + Math.round((e - s) * k / parts), s + Math.round((e - s) * (k + 1) / parts)]);
    }
    return res;
  }
  function sectionsOf(ph, fps) {
    const secs = [];
    let c = null;
    for (const [a, b] of ph) {
      if (c && (b - c.a) / fps <= 14 && ((c.b - c.a) / fps < 7 || (a - c.b) / fps < .8)) { c.b = b; c.ph.push([a, b]); }
      else { if (c) secs.push(c); c = { a, b, ph: [[a, b]] }; }
    }
    if (c) secs.push(c);
    // une partie trop courte à la fin rejoint la précédente
    if (secs.length > 1 && (secs[secs.length - 1].b - secs[secs.length - 1].a) / fps < 3.5) { const l = secs.pop(), pr = secs[secs.length - 1]; pr.b = l.b; pr.ph.push(...l.ph); }
    return secs;
  }
  function notesOf(p, a, b, fps) { // notes tenues : la hauteur reste dans ±70 cents
    const out = [];
    for (let i = a; i < b;) {
      if (isNaN(p[i])) { i++; continue; }
      let j = i, sum = 0, cnt = 0;
      while (j < b && !isNaN(p[j]) && (cnt === 0 || Math.abs(p[j] - sum / cnt) < 70)) { sum += p[j]; cnt++; j++; }
      if (cnt >= Math.max(3, Math.round(.12 * fps))) { const v = []; for (let k = i; k < j; k++) v.push(p[k]); out.push({ a: i, b: j, c: median(v), dur: cnt / fps }); i = j; }
      else i++;
    }
    return out;
  }
  function vibratoOf(p, nt, fps) {
    if (nt.dur < .45) return null;
    const xs = [], ys = [];
    for (let k = nt.a; k < nt.b; k++) { xs.push(k); ys.push(p[k]); }
    const n = xs.length, mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
    let sxy = 0, sxx = 0; for (let k = 0; k < n; k++) { sxy += (xs[k] - mx) * (ys[k] - my); sxx += (xs[k] - mx) ** 2; }
    const sl = sxx ? sxy / sxx : 0, r = ys.map((y, k) => y - (my + sl * (xs[k] - mx)));
    let zc = 0, ss = 0; for (let k = 0; k < n; k++) { ss += r[k] * r[k]; if (k && Math.sign(r[k]) !== Math.sign(r[k - 1]) && r[k] !== 0) zc++; }
    const rate = zc / 2 / nt.dur, depth = 2 * Math.SQRT2 * Math.sqrt(ss / n);
    return rate >= 3.5 && rate <= 8.5 && depth >= 20 && depth <= 170 ? { rate, depth } : null;
  }
  function orabOf(p, a, b, fps, nts) {
    // 1) oscillations rapides : extrêmes successifs (écart ≥ 80 cents) à moins de 0,25 s
    const ev = [];
    let ext = [], dir = 0, lastV = NaN, lastI = -1;
    const flush = () => {
      let s = 0;
      for (let k = 1; k <= ext.length; k++) {
        if (k === ext.length || (ext[k][0] - ext[k - 1][0]) / fps > .25) {
          if (k - s >= 4) { const seg = ext.slice(s, k); ev.push({ a: seg[0][0], b: seg[seg.length - 1][0] + 1, moves: k - s - 1, span: Math.max(...seg.map((e) => e[1])) - Math.min(...seg.map((e) => e[1])) }); }
          s = k;
        }
      }
      ext = []; dir = 0; lastV = NaN;
    };
    for (let i = a; i < b; i++) {
      if (isNaN(p[i])) { if (i - lastI > 2) flush(); continue; }
      lastI = i;
      if (isNaN(lastV)) { lastV = p[i]; ext = [[i, p[i]]]; continue; }
      const e = ext[ext.length - 1];
      if (dir >= 0 && p[i] > e[1] && dir === 1) e.splice(0, 2, i, p[i]);
      else if (dir <= 0 && p[i] < e[1] && dir === -1) e.splice(0, 2, i, p[i]);
      else if (p[i] - e[1] >= 80 && dir !== 1) { ext.push([i, p[i]]); dir = 1; }
      else if (e[1] - p[i] >= 80 && dir !== -1) { ext.push([i, p[i]]); dir = -1; }
      lastV = p[i];
    }
    flush();
    // 2) passages rapides : au moins 4 notes brèves (< 0,22 s) qui s'enchaînent
    for (let k = 0; k < nts.length;) {
      let j = k; while (j < nts.length && nts[j].dur < .22 && (j === k || nts[j].a - nts[j - 1].b <= 3)) j++;
      if (j - k >= 4) ev.push({ a: nts[k].a, b: nts[j - 1].b, moves: j - k - 1, span: Math.max(...nts.slice(k, j).map((x) => x.c)) - Math.min(...nts.slice(k, j).map((x) => x.c)), run: true });
      k = Math.max(j, k + 1);
    }
    // fusion des événements qui se chevauchent
    ev.sort((x, y) => x.a - y.a);
    const out = [];
    for (const e of ev) { const l = out[out.length - 1]; if (l && e.a <= l.b + 2) { l.b = Math.max(l.b, e.b); l.moves += e.moves; l.span = Math.max(l.span, e.span); } else out.push({ ...e }); }
    return out.filter((e) => e.moves >= 3);
  }

  // ---------- Construction du modèle de la chanson ----------
  function build(r, name, url, id, dur) {
    const M = r.melody, fps = M.fps, p = cleanMel(M.c, fps), t0 = M.t0;
    const key = r.maqam.key, tonic = r.maqam.tonic, D = SD.MAQAMAT[key][2];
    const names = SD.spellScale(tonic, D);
    const degOf = (c) => { const rel = mod(c - tonic, 1200); let bi = 0, bd = 1e9; D.forEach((d, i) => { const x = circ(rel, d); if (x < bd) { bd = x; bi = i; } }); return { i: bi, dev: (() => { let v = mod(rel - D[bi] + 600, 1200) - 600; return v; })(), far: bd > 60 }; };
    const tOf = (i) => t0 + i / fps;
    const secs = sectionsOf(phrasesOf(p, fps), fps).map((s, si) => {
      const vals = []; for (let i = s.a; i < s.b; i++) if (!isNaN(p[i])) vals.push(p[i]);
      const sorted = Float64Array.from(vals).sort();
      const lo = sorted[Math.floor(sorted.length * .04)], hi = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .96))];
      const nts = notesOf(p, s.a, s.b, fps);
      const use = new Array(D.length).fill(0), off = {};
      let voiced = 0;
      for (const v of vals) { const d = degOf(v); voiced++; if (d.far) { const nm = SD.noteName(v).fr; off[nm] = (off[nm] || 0) + 1; } else use[d.i]++; }
      // justesse du chanteur original sur ses notes tenues
      const devs = D.map(() => []);
      const vib = [];
      for (const nt of nts) { const d = degOf(nt.c); if (!d.far && nt.dur >= .25) devs[d.i].push(d.dev); const v = vibratoOf(p, nt, fps); if (v) vib.push({ ...v, a: nt.a, b: nt.b }); }
      const orab = orabOf(p, s.a, s.b, fps, nts);
      const leaps = [];
      for (let k = 1; k < nts.length; k++) { const g = nts[k].a - nts[k - 1].b, iv = nts[k].c - nts[k - 1].c; if (g <= Math.round(.4 * fps) && Math.abs(iv) >= 450) leaps.push({ i: nts[k].a, iv, from: nts[k - 1].c, to: nts[k].c }); }
      const ends = s.ph.map(([a, b]) => { for (let i = b - 1; i >= a; i--) if (!isNaN(p[i])) return degOf(p[i]); return null; }).filter(Boolean);
      const endCnt = {}; ends.forEach((e) => { if (!e.far) endCnt[e.i] = (endCnt[e.i] || 0) + 1; });
      const len = (s.b - s.a) / fps;
      const qtUsed = D.map((d, i) => i).filter((i) => (tonic + D[i]) % 100 !== 0 && use[i] / voiced > .04);
      const diff = Math.min(3, 1 + (orab.length / len > .12 ? 1 : 0) + ((hi - lo) > 1000 ? 1 : 0) + (leaps.length >= 3 ? 1 : 0) + (qtUsed.length >= 2 ? .5 : 0));
      return { n: si + 1, a: s.a, b: s.b, t0: tOf(s.a) - .25, t1: tOf(s.b) + .35, lo, hi, nts, use, off, voiced, devs, vib, orab, leaps, endCnt, qtUsed, diff: Math.round(diff) };
    });
    return { name, url, id, dur, r, fps, t0, p, key, tonic, D, names, degOf, tOf, secs };
  }
  const fr = (o) => o.fr;
  const nameAbs = (c) => { const n = SD.noteName(c); return n.fr + "\u00a0" + Math.floor((c + 50) / 1200 - 1); }; // ex. Ré4
  const ORD = ["القرار", "الثانية", "الثالثة", "الرابعة", "الخامسة", "السادسة", "السابعة"];
  const DEG = (i) => (i === 0 ? ORD[0] : "الدرجة " + ORD[i]);
  const CONF = { haute: "عالية", moyenne: "متوسطة", faible: "ضعيفة" };
  // عدد + معدود: 1 → مفرد + «واحد»، 2 → مثنى، 3-10 → جمع، 11+ → مفرد منصوب
  const cnt = (k, one, two, few, many) => (k === 1 ? one : k === 2 ? two : k <= 10 ? k + " " + few : k + " " + many);
  const dec = (x) => String(x).replace(",", ".");

  // ---------- Rendu ----------
  function render() {
    const S = song, r = S.r, m = r.maqam;
    const [vlo, vhi, vset] = voixRange();
    const all = []; for (const v of S.p) if (!isNaN(v)) all.push(v);
    const srt = Float64Array.from(all).sort(), glo = srt[Math.floor(srt.length * .03)], ghi = srt[Math.floor(srt.length * .97)];
    const off = (glo + r.tuning.cents) / 100, ofh = (ghi + r.tuning.cents) / 100;
    // transposition à l'octave qui convient à la voix
    let oct = 0; const mid = (vlo + vhi) / 2, smid = (off + ofh) / 2;
    if (smid - mid > 7) oct = -12; else if (mid - smid > 7) oct = 12;
    const fitTxt = ofh + oct > vhi + .5 ? `يصعد فوق مساحة صوتك (${nameAbs((vhi) * 100)}): غنِّه أخفض، أو تمرّن على النغمات العالية وحدها` :
      off + oct < vlo - .5 ? `ينزل تحت مساحة صوتك (${nameAbs(vlo * 100)}): اترك أخفض النغمات في البداية` : "يقع ضمن مساحة صوتك";
    const orabN = S.secs.reduce((s, x) => s + x.orab.length, 0), vibN = S.secs.reduce((s, x) => s + x.vib.length, 0);
    const cands = m.candidates.slice(1).map((c) => `${esc(c.ar)} على ${esc(c.tonic.fr)}`).join("، ");
    $("lab-sum").innerHTML = `
      <div class="lab-sum-top">
        <div><p class="lab-k">المقام</p><p class="lab-big">${esc(m.ar)} <bdi class="lat-t">${esc(m.lat)}</bdi></p>
          <p class="lab-sm">القرار <b>${esc(S.names[0].fr)}</b> · الثقة ${esc(CONF[m.confidence] || m.confidence)}${cands ? ` · وإلا: ${cands}` : ""}</p></div>
        <div><p class="lab-k">مساحة الغناء</p><p class="lab-big">${esc(nameAbs(glo + r.tuning.cents))} ← ${esc(nameAbs(ghi + r.tuning.cents))}</p>
          <p class="lab-sm">${oct ? `إذا غُنّي أوكتافاً ${oct < 0 ? "أخفض" : "أعلى"}، فهو ` : "اللحن "}${fitTxt}${vset ? "" : " (مساحة افتراضية: اضبط مساحتك في صفحة الصوت)"}.</p></div>
        <div><p class="lab-k">الزخارف</p><p class="lab-big">${orabN} <small>عُرَب</small> · ${vibN} <small>فيبراتو</small></p>
          <p class="lab-sm">${cnt(S.secs.length, "جزء واحد", "جزءان", "أجزاء", "جزءاً")} · <bdi>${fmt(S.dur)}</bdi> · لا = ${r.tuning.a4} هرتز</p></div>
      </div>
      <div class="lab-scale"><span class="lab-k">السلّم</span>${S.names.map((n, i) => `<button type="button" class="chip ${(S.tonic + S.D[i]) % 100 ? "qt" : ""}" data-deg="${i}" title="${DEG(i)}">${esc(n.fr)}</button>`).join("")}
        <button type="button" class="btn btn-link mini" id="lab-scale-play">▶ السلّم</button>
        <a class="lab-link" href="maqamat.html#mq-${esc(m.key)}">بطاقة ${esc(m.ar)} ←</a></div>
      <p class="hint">تحليل آلي للّحن الرئيسي: مفيد للتمرّن، لكنه ليس معصوماً. إن قالت أذنك أو مصدر موثوق شيئاً آخر، فثق بهما. الجنس الأسفل: ${esc(m.lowerJins || "؟")}، الجنس الأعلى: ${esc(m.upperJins || "؟")}.</p>`;
    S.oct = oct;
    $("lab-secs").innerHTML = S.secs.map((s, i) => `<button type="button" class="lab-sec" data-sec="${i}" aria-pressed="${i === cur}">
      <b>الجزء ${s.n}</b><span dir="ltr">${fmt(s.t0 + .25)}–${fmt(s.t1 - .35)}</span><i>${"★".repeat(s.diff)}${"☆".repeat(3 - s.diff)}</i>${bestOf(i) !== null ? `<em>${bestOf(i)}٪</em>` : ""}</button>`).join("");
    drawOverview();
    renderSection();
  }
  const bestKey = (i) => "best:" + song.id + ":" + i;
  const bestOf = (i) => store.get(bestKey(i), null);

  function renderSection() {
    const S = song, s = S.secs[cur], nm = (i) => S.names[i].fr;
    document.querySelectorAll(".lab-sec").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.sec === cur)));
    const tot = s.use.reduce((a, b) => a + b, 0) || 1;
    const top = s.use.map((u, i) => [i, u / tot]).filter(([, f]) => f > .03).sort((a, b) => b[1] - a[1]);
    const offs = Object.entries(s.off).map(([k, v]) => [k, v / s.voiced]).filter(([, f]) => f > .05).sort((a, b) => b[1] - a[1]);
    const endBest = Object.entries(s.endCnt).sort((a, b) => b[1] - a[1])[0];
    // conseils
    const tips = [];
    s.qtUsed.forEach((i) => {
      const dv = s.devs[i].length ? Math.round(median(s.devs[i])) : null;
      tips.push(`<li><b>${esc(nm(i))} (${DEG(i)})</b> ربع تون: صوّب نحوها بين ${esc(SD.noteName(S.tonic + S.D[i] - 50).fr)} و${esc(SD.noteName(S.tonic + S.D[i] + 50).fr)}، دون أن تنزلق نحو إحداهما.${dv !== null && Math.abs(dv) >= 12 ? ` هنا يضعها المغنّي <b dir="ltr">${dv > 0 ? "+" : ""}${dv} سنت</b> ${dv > 0 ? "أعلى" : "أخفض"} من ربع التون الدقيق: قلّد طبقته هو، لا طبقة البيانو.` : ""}</li>`);
    });
    if (s.orab.length) tips.push(`<li><b>${cnt(s.orab.length, "مقطع عُرَب واحد", "مقطعا عُرَب", "مقاطع عُرَب", "مقطع عُرَب")}</b> (<bdi>${s.orab.slice(0, 4).map((o) => fmt(S.tOf(o.a))).join("، ")}</bdi>): استمع ${s.orab.length > 1 ? "إليها" : "إليه"} بسرعة 0.5×، ثم ${s.orab.length > 1 ? "غنِّها" : "غنِّه"} نغمة بنغمة، ببطء وبدقّة، ثم أسرِع. العُرَب يأتي من الحلق، خفيفاً: لا تضغط.</li>`);
    if (s.vib.length) { const rt = median(s.vib.map((v) => v.rate)), dp = median(s.vib.map((v) => v.depth)); tips.push(`<li><b>فيبراتو على ${cnt(s.vib.length, "نغمة ممدودة واحدة", "نغمتين ممدودتين", "نغمات ممدودة", "نغمة ممدودة")}</b> (≈ ${rt.toFixed(1)} اهتزازة/ث، والسعة ≈ ${Math.round(dp)} سنت): امدد النغمة أولاً مستقيمة ودقيقة، ثم دع الفيبراتو يأتي في آخرها.</li>`); }
    if (s.leaps.length) tips.push(`<li><b>${cnt(s.leaps.length, "قفزة واحدة", "قفزتان", "قفزات", "قفزة")}</b> (${s.leaps.slice(0, 3).map((l) => `<bdi>${fmt(S.tOf(l.i))}</bdi>: ${esc(SD.noteName(l.from).fr)} ← ${esc(SD.noteName(l.to).fr)}`).join(" · ")}): اسمع نغمة الوصول في رأسك قبل أن تقفز.</li>`);
    if (endBest) { const i = +endBest[0]; tips.push(`<li><b>تستقرّ الجمل على ${esc(nm(i))}</b> (${i === 0 ? "القرار: أحسّ بهذا الاستقرار" : DEG(i) + (i === 3 || i === 4 ? "، نغمة ارتكاز: يتنفّس اللحن قبل أن يكمل" : "")}).</li>`); }
    if (offs.length) tips.push(`<li><b>نغمات خارج السلّم</b>: ${offs.map(([k, f]) => `${esc(k)} (${Math.round(f * 100)}٪)`).join("، ")}. انتقال إلى جنس آخر (تحويل) أو صيغة من المقام (مثلاً سي♭ في نزول الراست): استمع إلى هذه اللحظة وحدها.</li>`);
    if (!tips.length) tips.push("<li>جزء بسيط: ركّز على دقّة النغمات الممدودة ونهايات الجمل.</li>");
    $("lab-sec-t").textContent = `الجزء ${s.n} · \u2066${fmt(s.t0 + .25)}–${fmt(s.t1 - .35)}\u2069`;
    $("lab-sec-info").innerHTML = `
      <div class="lab-stats">
        <span><b>المساحة</b> ${esc(nameAbs(s.lo + S.r.tuning.cents))} ← ${esc(nameAbs(s.hi + S.r.tuning.cents))}</span>
        <span><b>أكثر النغمات غناءً</b> ${top.slice(0, 5).map(([i, f]) => `${esc(nm(i))} ${Math.round(f * 100)}٪`).join(" · ")}</span>
        <span><b>الصعوبة</b> ${"★".repeat(s.diff)}${"☆".repeat(3 - s.diff)}</span>
      </div>
      <h3>على ماذا تركّز</h3><ul class="lab-tips">${tips.join("")}</ul>`;
    $("lab-score").innerHTML = bestOf(cur) !== null ? `<p class="lab-sm">رقمك القياسي في هذا الجزء: <b>${bestOf(cur)}٪</b></p>` : "";
    drawRoll();
    drawOverview();
  }

  // ---------- Dessins ----------
  function setupCanvas(cv, h) {
    const w = cv.clientWidth || 600, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); return [g, w, h];
  }
  function drawOverview() {
    const S = song; if (!S) return;
    const cv = $("lab-ov"), [g, w, h] = setupCanvas(cv, 90);
    g.clearRect(0, 0, w, h);
    const vals = []; for (const v of S.p) if (!isNaN(v)) vals.push(v);
    const srt = Float64Array.from(vals).sort(), lo = srt[Math.floor(srt.length * .02)] - 150, hi = srt[Math.floor(srt.length * .98)] + 150;
    const X = (t) => t / S.dur * w, Y = (c) => h - 6 - (c - lo) / (hi - lo) * (h - 12);
    S.secs.forEach((s, i) => {
      g.fillStyle = i === cur ? "rgba(247,201,72,.55)" : i % 2 ? "rgba(43,27,14,.06)" : "rgba(43,27,14,.12)";
      g.fillRect(X(s.t0), 0, X(s.t1) - X(s.t0), h);
      g.fillStyle = "#5C4630"; g.font = "700 11px Barlow, sans-serif"; g.fillText(String(s.n), X(s.t0) + 3, 12);
      s.orab.forEach((o) => { g.fillStyle = "rgba(142,68,173,.55)"; g.fillRect(X(S.tOf(o.a)), h - 5, Math.max(2, X(S.tOf(o.b)) - X(S.tOf(o.a))), 5); });
    });
    g.strokeStyle = "#2B1B0E"; g.lineWidth = 1.2; g.beginPath();
    let pen = false;
    for (let i = 0; i < S.p.length; i++) { const v = S.p[i]; if (isNaN(v)) { pen = false; continue; } const x = X(S.tOf(i)), y = Y(v); if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; }
    g.stroke();
    const t = audioEl.currentTime || 0;
    g.fillStyle = "#E63946"; g.fillRect(X(t) - 1, 0, 2, h);
  }
  let singTrace = [];
  function drawRoll() {
    const S = song; if (!S) return;
    const s = S.secs[cur], cv = $("lab-roll"), [g, w, h] = setupCanvas(cv, 280);
    g.clearRect(0, 0, w, h);
    const lo = s.lo - 250, hi = s.hi + 250, L = 46;
    const X = (t) => L + (t - s.t0) / (s.t1 - s.t0) * (w - L - 6), Y = (c) => h - 16 - (c - lo) / (hi - lo) * (h - 26);
    // grille des degrés du maqam
    g.font = "700 11px Barlow, sans-serif"; g.textBaseline = "middle";
    for (let oc = Math.floor((lo - S.tonic) / 1200) - 1; oc <= Math.ceil((hi - S.tonic) / 1200) + 1; oc++) {
      S.D.forEach((d, i) => {
        const c = S.tonic + oc * 1200 + d; if (c < lo || c > hi) return;
        const y = Y(c), q = (S.tonic + d) % 100 !== 0;
        g.strokeStyle = i === 0 ? "rgba(230,57,70,.55)" : q ? "rgba(214,160,0,.6)" : "rgba(43,27,14,.16)";
        g.lineWidth = i === 0 ? 1.6 : 1; g.setLineDash(q ? [4, 4] : []);
        g.beginPath(); g.moveTo(L, y); g.lineTo(w - 4, y); g.stroke(); g.setLineDash([]);
        g.fillStyle = i === 0 ? "#B71C2C" : q ? "#8a6500" : "#5C4630"; g.fillText(S.names[i].fr, 4, y);
      });
    }
    // ornements
    s.orab.forEach((o) => { const x0 = X(S.tOf(o.a)), x1 = X(S.tOf(o.b)); g.fillStyle = "rgba(142,68,173,.16)"; g.fillRect(x0, 0, x1 - x0, h - 14); g.fillStyle = "#6c2f8a"; g.fillText("عُرَب", x0 + 2, 8); });
    s.vib.forEach((v) => { const x0 = X(S.tOf(v.a)), x1 = X(S.tOf(v.b)); g.strokeStyle = "#1565A8"; g.lineWidth = 1.5; g.beginPath(); for (let x = x0; x <= x1; x += 2) g.lineTo(x, h - 9 + Math.sin((x - x0) / 2.2) * 3); g.stroke(); });
    // notes tenues
    s.nts.forEach((nt) => { if (nt.dur < .2) return; const d = S.degOf(nt.c); g.fillStyle = d.far ? "rgba(120,120,120,.35)" : (S.tonic + S.D[d.i]) % 100 ? "rgba(247,201,72,.75)" : "rgba(244,162,97,.6)"; g.fillRect(X(S.tOf(nt.a)), Y(nt.c) - 4, X(S.tOf(nt.b)) - X(S.tOf(nt.a)), 8); });
    // mélodie
    g.strokeStyle = "#2B1B0E"; g.lineWidth = 2; g.beginPath();
    let pen = false;
    for (let i = s.a; i < s.b; i++) { const v = S.p[i]; if (isNaN(v)) { pen = false; continue; } const x = X(S.tOf(i)), y = Y(v); if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; }
    g.stroke();
    // ta voix
    if (singTrace.length) {
      g.strokeStyle = "#E63946"; g.lineWidth = 2.2; g.beginPath(); pen = false; let lt = -1;
      for (const [t, c] of singTrace) { if (c === null || t - lt > .12) pen = false; if (c === null) { lt = t; continue; } const x = X(t), y = Y(c); if (pen) g.lineTo(x, y); else g.moveTo(x, y); pen = true; lt = t; }
      g.stroke();
    }
    // temps
    g.fillStyle = "#5C4630"; g.textBaseline = "alphabetic";
    for (let t = Math.ceil(s.t0); t <= s.t1; t += Math.max(1, Math.round((s.t1 - s.t0) / 8))) g.fillText(fmt(t), X(t) - 10, h - 2);
    const t = audioEl.currentTime || 0;
    if (t >= s.t0 && t <= s.t1) { g.fillStyle = "#E63946"; g.fillRect(X(t) - 1, 0, 2, h - 14); }
  }
  $("lab-ov").addEventListener("click", (e) => {
    if (!song) return;
    const rc = e.currentTarget.getBoundingClientRect(), t = (e.clientX - rc.left) / rc.width * song.dur;
    const i = song.secs.findIndex((s) => t >= s.t0 && t <= s.t1);
    if (i >= 0 && i !== cur) { stopAll(); cur = i; renderSection(); }
    audioEl.currentTime = Math.max(0, t);
    drawOverview(); drawRoll();
  });
  $("lab-secs").addEventListener("click", (e) => { const b = e.target.closest("[data-sec]"); if (!b) return; stopAll(); cur = +b.dataset.sec; renderSection(); });
  window.addEventListener("resize", () => { if (song && !$("lab-out").hidden) { drawOverview(); drawRoll(); } });

  // ---------- Lecture d'une partie ----------
  let playing = false, raf = 0, guide = null, drone = null, singing = null;
  function setSpeedUI() {
    document.querySelectorAll("#lab-speed [data-speed]").forEach((b) => b.setAttribute("aria-pressed", String(+b.dataset.speed === opt.speed)));
    $("lab-loop").checked = opt.loop; $("lab-guide").checked = opt.guide; $("lab-orig").checked = opt.orig; $("lab-drone").checked = opt.drone;
  }
  $("lab-speed").addEventListener("click", (e) => { const b = e.target.closest("[data-speed]"); if (!b) return; opt.speed = +b.dataset.speed; store.set("speed", opt.speed); setSpeedUI(); if (playing) restart(); });
  $("lab-loop").addEventListener("change", (e) => { opt.loop = e.target.checked; store.set("loop", opt.loop); });
  $("lab-guide").addEventListener("change", (e) => { opt.guide = e.target.checked; store.set("guide", opt.guide); if (playing) restart(); });
  $("lab-orig").addEventListener("change", (e) => { opt.orig = e.target.checked; audioEl.muted = !opt.orig; });
  $("lab-drone").addEventListener("change", (e) => { opt.drone = e.target.checked; if (playing) { stopDrone(); if (opt.drone) startDrone(); } });
  $("lab-play").addEventListener("click", () => { if (playing) stopAll(); else playSection(); });

  async function playSection(sing) {
    const S = song; if (!S) return;
    if (window.Stems) window.Stems.pause();
    await audio();
    stopAll(true);
    const s = S.secs[cur];
    audioEl.playbackRate = opt.speed; audioEl.preservesPitch = true; audioEl.mozPreservesPitch = true; audioEl.webkitPreservesPitch = true;
    audioEl.muted = !opt.orig;
    audioEl.currentTime = Math.max(0, s.t0);
    try { await audioEl.play(); } catch (e) { /* */ }
    playing = true;
    $("lab-play").textContent = "■ إيقاف"; $("lab-play").classList.add("playing");
    if (opt.guide) startGuide(audioEl.currentTime);
    if (opt.drone) startDrone();
    if (sing) singing.t0 = s.t0;
    const tick = () => {
      if (!playing) return;
      const t = audioEl.currentTime;
      if (singing) sampleMic(t);
      drawRoll(); drawOverview();
      if (t >= s.t1 || audioEl.ended) {
        if (singing) { finishSing(); return; }
        if (opt.loop) { audioEl.currentTime = s.t0; if (opt.guide) { stopGuide(); startGuide(s.t0); } }
        else { stopAll(); return; }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }
  function restart() { const t = audioEl.currentTime; playSection().then(() => { audioEl.currentTime = t; if (opt.guide) { stopGuide(); startGuide(t); } }); }
  function stopAll(keepSing) {
    playing = false; cancelAnimationFrame(raf);
    try { audioEl.pause(); } catch (e) { /* */ }
    stopGuide(); stopDrone();
    if (!keepSing) stopSing();
    if (ctx) Inst.stop();
    $("lab-play").textContent = "▶ استمع إلى الجزء"; $("lab-play").classList.remove("playing");
  }
  // guide : la mélodie détectée jouée par un son doux, à la vitesse choisie
  function startGuide(from) {
    const S = song, s = S.secs[cur], sp = opt.speed;
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    o.type = "triangle"; f.type = "lowpass"; f.frequency.value = 1800; gn.gain.value = 0;
    o.connect(f); f.connect(gn); gn.connect(master);
    const now = ctx.currentTime + .03, tune = S.r.tuning.cents;
    let on = false;
    for (let i = Math.max(s.a, Math.floor((from - S.t0) * S.fps)); i < s.b; i++) {
      const at = now + (S.tOf(i) - from) / sp; if (at < now) continue;
      const v = S.p[i];
      if (isNaN(v)) { if (on) { gn.gain.setTargetAtTime(0, at, .02); on = false; } continue; }
      o.frequency.setValueAtTime(440 * Math.pow(2, (v + tune + S.oct * 100 - 6900) / 1200), at);
      if (!on) { gn.gain.setTargetAtTime(.16, at, .02); on = true; }
    }
    gn.gain.setTargetAtTime(0, now + (s.t1 - from) / sp, .03);
    o.start(now); o.stop(now + (s.t1 - from) / sp + .3);
    guide = { o, gn };
  }
  function stopGuide() { if (guide) { try { guide.gn.gain.cancelScheduledValues(0); guide.gn.gain.value = 0; guide.o.stop(); } catch (e) { /* */ } guide = null; } }
  function startDrone() {
    const S = song, f0 = 440 * Math.pow(2, (S.tonic + S.r.tuning.cents - 900) / 1200) / 2; // qarar, octave grave
    const gn = ctx.createGain(); gn.gain.value = 0; gn.gain.setTargetAtTime(.07, ctx.currentTime, .3); gn.connect(master);
    const os = [1, 1.5, 2].map((k) => { const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = f0 * k; const g2 = ctx.createGain(); g2.gain.value = k === 1 ? 1 : .35; o.connect(g2); g2.connect(gn); o.start(); return o; });
    drone = { gn, os };
  }
  function stopDrone() { if (drone) { const d = drone; drone = null; d.gn.gain.setTargetAtTime(0, ctx.currentTime, .05); setTimeout(() => d.os.forEach((o) => o.stop()), 300); } }

  $("lab-sum").addEventListener("click", async (e) => {
    const S = song; if (!S) return;
    const chip = e.target.closest("[data-deg]"), all = e.target.closest("#lab-scale-play");
    if (!chip && !all) return;
    await audio(); if (S.inst !== true) { await Inst.preload("piano"); S.inst = true; }
    stopAll();
    const base = 60 + mod(S.tonic, 1200) / 100 + (mod(S.tonic, 1200) > 600 ? -12 : 0);
    if (chip) { Inst.note("piano", base + S.D[+chip.dataset.deg] / 100, ctx.currentTime + .02, 1.2); return; }
    const seq = S.D.concat([1200]); seq.forEach((d, i) => Inst.note("piano", base + d / 100, ctx.currentTime + .05 + i * .38, .5));
  });

  // ---------- Chanter avec : micro + score ----------
  $("lab-sing").addEventListener("click", async () => {
    if (singing) { finishSing(); return; }
    await audio();
    let st;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } }); }
    catch (err) { $("lab-score").innerHTML = `<p class="lab-warn">الميكروفون غير متاح: ${esc(err && err.message ? err.message : err)}</p>`; return; }
    const src = ctx.createMediaStreamSource(st), an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
    singing = { st, src, an, buf: new Float32Array(2048), pts: [] };
    singTrace = [];
    $("lab-sing").textContent = "■ إنهاء"; $("lab-sing").classList.add("rec");
    $("lab-score").innerHTML = `<p class="lab-sm">🎧 الأفضل مع سمّاعات: وإلا فالميكروفون يسمع الأغنية أيضاً. غنِّ مع ${opt.orig ? "الصوت الأصلي" : "الدليل اللحني"}؛ صوتك يظهر بالأحمر.</p>`;
    playSection(true);
  });
  function sampleMic(t) {
    const S = song, sg = singing; if (!sg) return;
    sg.an.getFloatTimeDomainData(sg.buf);
    const m = yin(sg.buf, ctx.sampleRate, 70, 1000);
    const c = m === null ? null : m * 100 - S.r.tuning.cents;
    sg.pts.push([t, c]);
    // affichage : ramené à l'octave de la référence la plus proche
    let disp = c;
    if (c !== null) { const i = Math.round((t - S.t0) * S.fps), ref = S.p[i]; if (!isNaN(ref)) disp = c + Math.round((ref - c) / 1200) * 1200; }
    singTrace.push([t, disp]);
  }
  function stopSing() {
    if (!singing) return;
    singing.st.getTracks().forEach((x) => x.stop()); try { singing.src.disconnect(); } catch (e) { /* */ }
    singing = null;
    $("lab-sing").textContent = "🎤 غنِّ معها"; $("lab-sing").classList.remove("rec");
  }
  function finishSing() {
    const S = song, sg = singing; if (!sg) return;
    const pts = sg.pts; stopSing(); stopAll();
    const s = S.secs[cur], tol = Math.round(.15 * S.fps);
    let ref = 0, hit = 0, sung = 0; const dev = S.D.map(() => []);
    for (const [t, c] of pts) {
      const i = Math.round((t - S.t0) * S.fps); if (i < s.a || i >= s.b || isNaN(S.p[i])) continue;
      ref++; if (c === null) continue; sung++;
      let best = 1e9, bc = 0;
      for (let k = Math.max(s.a, i - tol); k <= Math.min(s.b - 1, i + tol); k++) { const r = S.p[k]; if (isNaN(r)) continue; const d = c + Math.round((r - c) / 1200) * 1200 - r; if (Math.abs(d) < Math.abs(best)) { best = d; bc = r; } }
      if (Math.abs(best) <= 50) hit++;
      if (Math.abs(best) <= 150) { const dg = S.degOf(bc); if (!dg.far) dev[dg.i].push(best); }
    }
    if (ref < 10) { $("lab-score").innerHTML = `<p class="lab-warn">الغناء المرجعي غير كافٍ خلال محاولتك: أعد تشغيل الجزء كاملاً.</p>`; drawRoll(); return; }
    const score = Math.round(hit / ref * 100), presence = Math.round(sung / ref * 100);
    const prev = bestOf(cur); if (prev === null || score > prev) store.set(bestKey(cur), score);
    const fb = dev.map((a, i) => [i, a.length >= 6 ? median(a) : null, a.length]).filter(([, m]) => m !== null && Math.abs(m) >= 20).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 4);
    const verdict = score >= 80 ? "دقيق جداً! انتقل إلى الجزء التالي، أو اشتغل على الأداء (الزخارف، والتلوين)." : score >= 55 ? "جيد: بقيت بعض المقاطع لضبطها. أعد بسرعة 0.75×." : "أعد بسرعة 0.5× مع الدليل اللحني، نغمة بنغمة، ثم زد السرعة.";
    $("lab-score").innerHTML = `<div class="lab-res"><p class="lab-big">${score}٪</p><p>من النغمات صحيحة (بفارق أقل من ربع تون) · غنّيت ${presence}٪ من الوقت${prev !== null ? ` · الرقم القياسي ${Math.max(prev, score)}٪` : ""}</p>
      <p><b>${verdict}</b></p>
      ${fb.length ? `<ul class="lab-tips">${fb.map(([i, m]) => `<li>نغمتك <b>${esc(S.names[i].fr)}</b> (${DEG(i)}) في المتوسط <b>${Math.round(m) > 0 ? "أعلى" : "أخفض"} بـ${Math.abs(Math.round(m))} سنت</b>${(S.tonic + S.D[i]) % 100 ? ": إنها ربع تون، استمع إليها وحدها (السلّم في أعلى الصفحة)" : ""}.</li>`).join("")}</ul>` : presence > 40 ? "<p>لا توجد درجة تنحرف بوضوح: أحسنت.</p>" : ""}
      <p class="lab-sm">غنِّ في الأوكتاف الذي يناسبك: النتيجة تقارن النغمات أيّاً كان الأوكتاف.</p></div>`;
    const b = document.querySelector(`.lab-sec[data-sec="${cur}"]`); if (b) { let em = b.querySelector("em"); if (!em) { em = document.createElement("em"); b.appendChild(em); } em.textContent = bestOf(cur) + "٪"; }
    drawRoll();
  }
  function yin(b, sr, fmin, fmax) {
    const N = b.length;
    let rms = 0; for (let i = 0; i < N; i++) rms += b[i] * b[i];
    if (Math.sqrt(rms / N) < .01) return null;
    const minTau = Math.max(2, Math.floor(sr / fmax)), maxTau = Math.min(Math.ceil(sr / fmin), Math.floor(N / 2) - 1);
    const W = N - maxTau - 2, diff = new Float32Array(maxTau + 2);
    for (let tau = minTau; tau <= maxTau + 1; tau++) { let d = 0; for (let i = 0; i < W; i++) { const v = b[i] - b[i + tau]; d += v * v; } diff[tau] = d; }
    const cm = new Float32Array(maxTau + 2); let cum = 0, best = 0;
    for (let tau = minTau; tau <= maxTau + 1; tau++) { cum += diff[tau]; cm[tau] = diff[tau] * (tau - minTau + 1) / Math.max(cum, 1e-12); }
    for (let tau = minTau + 1; tau <= maxTau; tau++) if (cm[tau] < .12) { while (tau + 1 <= maxTau && cm[tau + 1] < cm[tau]) tau++; best = tau; break; }
    if (!best) return null;
    let tau = best;
    if (best > minTau && best < maxTau + 1) { const a = diff[best - 1], c0 = diff[best], c = diff[best + 1], den = a + c - 2 * c0; if (den > 0) tau = best + (a - c) / (2 * den); }
    const f = sr / tau;
    return f >= fmin && f <= fmax ? 69 + 12 * Math.log2(f / 440) : null;
  }

  audioEl.addEventListener("ended", () => { if (playing && !opt.loop && !singing) stopAll(); });
  setSpeedUI();
  window.Labo = { stop: () => { stopAll(); if (rec) stopCapture(); }, get song() { return song; }, analyzeBuffer, build };
})();
