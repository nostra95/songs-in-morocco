(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const mod = (x, m) => ((x % m) + m) % m;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  const state = { fr: false, result: null, meta: null, capo: 0, tr: 0, audioUrl: null, current: -1, raf: 0 };

  // ---------- Noms de notes et d'accords ----------
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const FR = ["دو", "دو#", "ري", "مي♭", "مي", "فا", "فا#", "صول", "لا♭", "لا", "سي♭", "سي"];
  const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const QSUF = ["", "m", "7"];
  function parseChord(l) { const m = /^([A-G][b#]?)(m|7)?$/.exec(l); return m ? { root: PC[m[1]], q: m[2] === "m" ? 1 : m[2] === "7" ? 2 : 0 } : null; }
  // G#m plutôt que Abm (accords mineurs) ; le reste suit EN / FR
  const chordName = (root, q) => (q === 1 && mod(root, 12) === 8 ? (state.fr ? "صول#" : "G#") : (state.fr ? FR : EN)[mod(root, 12)]) + QSUF[q];
  const labelOf = (l, shift) => { const c = parseChord(l); return c ? chordName(c.root - (shift || 0), c.q) : l; };
  const nn = (n) => (n ? (state.fr ? n.fr : n.west) : "–");

  // ---------- Formes d'accords (corde grave -> aiguë) ----------
  const OPEN = {
    "0:0": [-1, 3, 2, 0, 1, 0], "0:2": [-1, 3, 2, 3, 1, 0],
    "2:0": [-1, -1, 0, 2, 3, 2], "2:1": [-1, -1, 0, 2, 3, 1], "2:2": [-1, -1, 0, 2, 1, 2],
    "4:0": [0, 2, 2, 1, 0, 0], "4:1": [0, 2, 2, 0, 0, 0], "4:2": [0, 2, 0, 1, 0, 0],
    "7:0": [3, 2, 0, 0, 0, 3], "7:2": [3, 2, 0, 0, 0, 1],
    "9:0": [-1, 0, 2, 2, 2, 0], "9:1": [-1, 0, 2, 2, 1, 0], "9:2": [-1, 0, 2, 0, 2, 0],
    "11:2": [-1, 2, 1, 2, 0, 2],
  };
  function shapeFor(root, q) {
    const k = mod(root, 12) + ":" + q;
    if (OPEN[k]) return { frets: OPEN[k], open: true };
    const fE = mod(root - 4, 12) || 12, fA = mod(root - 9, 12) || 12;
    if (fE <= fA) {
      const f = fE;
      const fr = q === 0 ? [f, f + 2, f + 2, f + 1, f, f] : q === 1 ? [f, f + 2, f + 2, f, f, f] : [f, f + 2, f, f + 1, f, f];
      return { frets: fr, barre: { fret: f, from: 0, to: 5 } };
    }
    const f = fA;
    const fr = q === 0 ? [-1, f, f + 2, f + 2, f + 2, f] : q === 1 ? [-1, f, f + 2, f + 2, f + 1, f] : [-1, f, f + 2, f, f + 2, f];
    return { frets: fr, barre: { fret: f, from: 1, to: 5 } };
  }
  function chordSVG(root, q, realLabel) {
    const sh = shapeFor(root, q);
    const played = sh.frets.filter((f) => f > 0);
    const minF = played.length ? Math.min(...played) : 1, maxF = played.length ? Math.max(...played) : 1;
    const base = maxF > 4 ? minF : 1;
    const W = 84, H = 112, x0 = 16, sx = 11, y0 = 32, fy = 15;
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="أكورد ${esc(chordName(root, q))}">`;
    s += `<text x="${W / 2}" y="14" text-anchor="middle" font-size="14" font-weight="700" fill="#2B1B0E">${esc(chordName(root, q))}</text>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${x0 + i * sx}" y1="${y0}" x2="${x0 + i * sx}" y2="${y0 + 4 * fy}" stroke="#6B5236"/>`;
    for (let j = 0; j <= 4; j++) s += `<line x1="${x0}" y1="${y0 + j * fy}" x2="${x0 + 5 * sx}" y2="${y0 + j * fy}" stroke="#6B5236" stroke-width="${j === 0 && base === 1 ? 3 : 1}"/>`;
    if (base > 1) s += `<text x="${x0 - 4}" y="${y0 + fy * 0.5 + 4}" text-anchor="end" font-size="10" fill="#B5530F">${base}</text>`;
    if (sh.barre) {
      const y = y0 + (sh.barre.fret - base + 0.5) * fy;
      s += `<rect x="${x0 + sh.barre.from * sx - 5}" y="${y - 5}" width="${(sh.barre.to - sh.barre.from) * sx + 10}" height="10" rx="5" fill="#E63946"/>`;
    }
    sh.frets.forEach((f, i) => {
      const x = x0 + i * sx;
      if (f === -1) s += `<text x="${x}" y="${y0 - 6}" text-anchor="middle" font-size="9" fill="#6B5236">×</text>`;
      else if (f === 0) s += `<circle cx="${x}" cy="${y0 - 9}" r="3" fill="none" stroke="#6B5236" stroke-width="1.2"/>`;
      else if (!(sh.barre && f === sh.barre.fret)) s += `<circle cx="${x}" cy="${y0 + (f - base + 0.5) * fy}" r="4.6" fill="#E63946"/>`;
    });
    if (realLabel) s += `<text x="${W / 2}" y="${H - 2}" text-anchor="middle" font-size="10" fill="#B5530F">الصوت: ${esc(realLabel)}</text>`;
    return s + "</svg>";
  }
  // Capo qui donne le plus de formes ouvertes (pondéré par la durée de chaque accord)
  function bestCapo(summary) {
    let best = { capo: 0, score: -1 };
    for (let c = 0; c <= 7; c++) {
      let sc = 0;
      for (const { label, share } of summary) { const p = parseChord(label); if (p && OPEN[mod(p.root - c, 12) + ":" + p.q]) sc += share; }
      sc -= c * 0.015;
      if (sc > best.score + 1e-9) best = { capo: c, score: sc };
    }
    return best.capo;
  }

  // ---------- Manche : gamme du maqam (quarts de ton en jaune, à tirer d'un quart) ----------
  const TUNING = [64, 59, 55, 50, 45, 40];
  function maqamNeck(tonic, degrees, capo) {
    capo = capo || 0;
    const FRETS = 15, left = 46, fw = 54, top = 26, gap = 26;
    const W = left + FRETS * fw + 16, H = top + 5 * gap + 44;
    const tl = degrees.map((d, i) => ({ c: mod(tonic + d.theory, 1200), note: d.note, i }));
    let s = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="سلّم المقام على الزند">`;
    s += `<rect x="${left}" y="${top - 8}" width="${FRETS * fw}" height="${5 * gap + 16}" rx="6" fill="#6B4226"/>`;
    [3, 5, 7, 9, 15].forEach((f) => (s += `<circle cx="${left + (f - 0.5) * fw}" cy="${top + 2.5 * gap}" r="5" fill="#8A5A35"/>`));
    s += `<circle cx="${left + 11.5 * fw}" cy="${top + 1.5 * gap}" r="5" fill="#8A5A35"/><circle cx="${left + 11.5 * fw}" cy="${top + 3.5 * gap}" r="5" fill="#8A5A35"/>`;
    for (let f = 0; f <= FRETS; f++) {
      const x = left + f * fw;
      s += `<line x1="${x}" y1="${top - 8}" x2="${x}" y2="${top + 5 * gap + 8}" stroke="${f === 0 ? "#FFF8EC" : "#C9A27A"}" stroke-width="${f === 0 ? 4 : 1.5}"/>`;
      if (f > 0) s += `<text x="${left + (f - 0.5) * fw}" y="${H - 8}" text-anchor="middle" font-size="11" fill="#5C4630">${f}</text>`;
    }
    ["e", "B", "G", "D", "A", "E"].forEach((n, i) => {
      const y = top + i * gap;
      s += `<line x1="${left}" y1="${y}" x2="${left + FRETS * fw}" y2="${y}" stroke="#EADBC0" stroke-width="${0.8 + i * 0.3}"/>`;
      s += `<text x="1" y="${y + 4}" font-size="10" fill="#5C4630">${n}</text>`;
    });
    if (capo > 0) {
      const cx = left + (capo - 0.5) * fw;
      s += `<rect x="${cx - 7}" y="${top - 14}" width="14" height="${5 * gap + 28}" rx="7" fill="#2B1B0E" opacity=".55"/>`;
      s += `<text x="${cx}" y="${top - 16}" text-anchor="middle" font-size="10" font-weight="700" fill="#2B1B0E">CAPO</text>`;
    }
    TUNING.forEach((open, i) => {
      const y = top + i * gap;
      for (let f = capo; f <= FRETS; f++) {
        const c = mod((open + f) * 100, 1200);
        for (const d of tl) {
          const quarter = mod(d.c, 100) === 50;
          if ((quarter ? mod(d.c - 50, 1200) : d.c) !== c) continue;
          const x = f === 0 ? left - 20 : left + (f - 0.5) * fw;
          const fill = d.i === 0 ? "#E63946" : quarter ? "#F7C948" : "#FFF8EC";
          const label = (state.fr ? d.note.fr : d.note.west).replace("½♭", "").replace("½♯", "");
          s += `<circle cx="${x}" cy="${y}" r="11" fill="${fill}"/>`;
          s += `<text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="${label.length > 3 ? 7.5 : 9.5}" font-weight="700" fill="#2B1B0E">${esc(label)}</text>`;
          if (quarter) s += `<text x="${x + 13}" y="${y - 6}" font-size="11" font-weight="700" fill="#F7C948">↑</text>`;
        }
      }
    });
    return s + "</svg>";
  }

  // ---------- Transposition : copie du résultat décalée de state.tr demi-tons ----------
  const SD = window.SongDetect;
  function trLabel(l, t) { const c = parseChord(l); return c ? SD.PCN[mod(c.root + t, 12)] + QSUF[c.q] : l; }
  let viewCache = { r: null, t: 0, v: null };
  function view() {
    const r = state.result, t = state.tr;
    if (!t || !r) return r;
    if (viewCache.r === r && viewCache.t === t) return viewCache.v;
    const T = t * 100, mq = r.maqam, nt = mod(mq.tonic + T, 1200);
    // Orthographe : la lettre du qarar qui donne le moins d'altérations (G♯ mineur plutôt que A♭ avec C♭ et F♭)
    const L0 = "CDEFGAB".indexOf(SD.noteName(nt).west[0]);
    const cost = (l) => mq.degrees.reduce((k, d, i) => { const w = SD.spelled(nt + d.theory, l + i).west; return k + (w.length - 1) + (/[♭♯]{2}|\?/.test(w) ? 9 : 0); }, 0);
    const L = [L0, L0 - 1, L0 + 1].map((l) => ((l % 7) + 7) % 7).sort((x, y) => cost(x) - cost(y))[0];
    const sh = (n) => (n ? Object.assign({}, n, SD.noteName(n.cents + T)) : n);
    const v = Object.assign({}, r, {
      key: Object.assign({}, r.key, { tonic: mod(r.key.tonic + t, 12) }),
      maqam: Object.assign({}, mq, {
        tonic: nt,
        degrees: mq.degrees.map((d, i) => Object.assign({}, d, { note: SD.spelled(nt + d.theory, L + i) })),
        candidates: mq.candidates.map((c) => Object.assign({}, c, { tonic: sh(c.tonic) })),
      }),
      root: Object.assign({}, r.root, SD.spelled(nt, L), { finalNote: sh(r.root.finalNote) }),
      bass: Object.assign({}, r.bass, mod(r.bass.cents + T - nt, 1200) === 0 ? SD.spelled(nt, L) : SD.noteName(r.bass.cents + T), { top: r.bass.top.map(sh) }),
      chords: Object.assign({}, r.chords, {
        segments: r.chords.segments.map((g) => Object.assign({}, g, { label: trLabel(g.label, t), root: g.root < 0 ? g.root : mod(g.root + t, 12) })),
        summary: r.chords.summary.map((g) => Object.assign({}, g, { label: trLabel(g.label, t) })),
        loop: r.chords.loop ? Object.assign({}, r.chords.loop, { chords: r.chords.loop.chords.map((l) => trLabel(l, t)) }) : r.chords.loop,
      }),
    });
    viewCache = { r, t, v };
    return v;
  }
  const TR_TXT = (t) => `${t > 0 ? "+" : "−"}${Math.abs(t)} · ${["", "نصف تون", "تون", "تون ونصف", "تونان", "تونان ونصف", "ثلاثة تونات"][Math.abs(t)]} ${t > 0 ? "أعلى" : "أخفض"}`;

  // ---------- Piano ----------
  const PI = () => window.Piano && Piano.isPiano();
  const capoNow = () => (PI() ? 0 : state.capo);
  const chordBox = (root, q, realLabel) => (PI()
    ? Piano.chord(root, q, { label: chordName(root, q), name: (pc) => (state.fr ? FR : EN)[mod(pc, 12)] })
    : chordSVG(root, q, realLabel));
  function maqamKeys(tonic, degrees) {
    const notes = degrees.map((d, i) => {
      const c = mod(tonic + d.theory, 1200);
      return { c, fill: i === 0 ? "#E63946" : mod(c, 100) === 50 ? "#F7C948" : "#FFF8EC", label: (state.fr ? d.note.fr : d.note.west).replace("½♭", "").replace("½♯", "") };
    });
    let lo = 60 + Math.floor(mod(tonic, 1200) / 100); if (lo >= 67) lo -= 12;
    return Piano.scale(notes, { box: [lo, lo + 12] });
  }

  // ---------- Sources (onglets) ----------
  const tabs = ["search", "file", "mic"];
  function selectTab(name) {
    tabs.forEach((t) => {
      $("tab-" + t).setAttribute("aria-selected", t === name);
      $("pane-" + t).hidden = t !== name;
    });
  }
  tabs.forEach((t) => $("tab-" + t).addEventListener("click", () => selectTab(t)));

  // ---------- Recherche : iTunes + Deezer ----------
  async function itunes(q, country) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=10&country=${country}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("البحث غير متاح");
    return (await r.json()).results.filter((x) => x.previewUrl).map((x) => ({
      title: x.trackName, artist: x.artistName, album: x.collectionName || "", art: x.artworkUrl100 || "",
      artBig: (x.artworkUrl100 || "").replace("100x100", "300x300"), preview: x.previewUrl, src: "iTunes",
    }));
  }
  // Deezer n'autorise pas les appels directs depuis une page : on passe par JSONP
  let jsonpN = 0;
  function deezer(q) {
    return new Promise((resolve) => {
      const cb = "__dz" + (++jsonpN), sc = document.createElement("script");
      const done = (list) => { delete window[cb]; sc.remove(); clearTimeout(timer); resolve(list); };
      const timer = setTimeout(() => done([]), 6000);
      window[cb] = (d) => done(((d && d.data) || []).filter((x) => x.preview && x.readable !== false).map((x) => ({
        title: x.title, artist: x.artist ? x.artist.name : "", album: x.album ? x.album.title : "", art: x.album ? x.album.cover_small || "" : "",
        artBig: x.album ? x.album.cover_medium || "" : "", preview: x.preview, src: "Deezer",
      })));
      sc.onerror = () => done([]);
      sc.src = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=10&output=jsonp&callback=${cb}`;
      document.head.appendChild(sc);
    });
  }
  const norm = (t) => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^a-z0-9\u0600-\u06ff]+/g, "");
  async function findAll(q) {
    const [a, b] = await Promise.all([
      itunes(q, "MA").then((r) => r.length ? r : itunes(q, "FR")).catch(() => []),
      deezer(q),
    ]);
    const out = [], seen = new Set();
    // on alterne les deux sources, sans doublons (même titre + même artiste)
    for (let k = 0; k < Math.max(a.length, b.length); k++) for (const r of [a[k], b[k]]) {
      if (!r) continue;
      const key = norm(r.title) + "|" + norm(r.artist);
      if (seen.has(key)) continue;
      seen.add(key); out.push(r);
    }
    return out.slice(0, 12);
  }
  async function search(q) {
    const list = $("results");
    list.innerHTML = `<li class="muted">جارٍ البحث…</li>`;
    hideError();
    try {
      let res = await findAll(q), note = "";
      if (!res.length) {   // orthographe différente : on cherche par artiste (fin de la saisie) puis par titre (début)
        const words = q.split(/\s+/);
        for (const part of [words.slice(-2).join(" "), words.slice(0, 2).join(" ")]) {
          if (words.length < 3 || res.length) break;
          res = await findAll(part);
          if (res.length) note = `<li class="muted">لا نتيجة مطابقة لـ«${esc(q)}». هذا ما يطابق «${esc(part)}»:</li>`;
        }
      }
      if (!res.length) { list.innerHTML = `<li class="muted">لم يُعثر على أي أغنية. جرّب كلمات أقل أو كتابة أخرى (مثلاً «Lamaallem»)، أو اختر «ملف أو فيديو».</li>`; return; }
      list.innerHTML = note + res.map((r, i) => `<li><button type="button" class="result" data-i="${i}">
          <img src="${esc(r.art)}" alt="" width="56" height="56" loading="lazy">
          <span class="r-t"><bdi>${esc(r.title)}</bdi><small><bdi>${esc(r.artist)}${r.album ? " · " + esc(r.album) : ""}</bdi></small><span class="src-tag">${r.src}</span></span>
          <span class="r-go">حلّل</span>
        </button></li>`).join("");
      list.onclick = (e) => {
        const b = e.target.closest("[data-i]"); if (!b) return;
        const r = res[+b.dataset.i];
        analyzeUrl(r.preview, { title: r.title, artist: r.artist, art: r.artBig, source: `مقطع 30 ثانية (${r.src})` });
      };
    } catch (err) {
      list.innerHTML = "";
      showError("لم يستجب البحث. تحقّق من اتصالك، أو اختر «ملف أو فيديو».");
    }
  }
  $("search-form").addEventListener("submit", (e) => { e.preventDefault(); const q = $("q").value.trim(); if (q) search(q); });

  // ---------- Fichier ----------
  function onFile(f) {
    if (!f) return;
    const name = f.name.replace(/\.[^.]+$/, "");
    const video = /^video\//.test(f.type) || /\.(mov|mp4)$/i.test(f.name);
    if (f.size > 600 * 1024 * 1024) return showError("الفيديو ثقيل جداً (أكثر من 600 ميغابايت). قصّه بطول الأغنية، أو خفّض جودة التسجيل.");
    analyzeBlob(f, { title: video && /^(RPReplay|Screen|Screenrecord|Enregistrement|IMG_|VID_)/i.test(name) ? "تسجيل الشاشة" : name, artist: "", source: video ? "فيديو" : "ملف صوتي" });
  }
  $("file").addEventListener("change", (e) => onFile(e.target.files[0]));
  const drop = $("drop");
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => onFile(e.dataTransfer.files[0]));

  // ---------- Enregistrement (micro) ----------
  const MAX_REC = 360;
  let rec = null;
  function record(stream, btn, timeEl, idleLabel, meta) {
    const chunks = [], start = Date.now();
    const audioOnly = new MediaStream(stream.getAudioTracks());
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    rec = new MediaRecorder(audioOnly, type ? { mimeType: type } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const timer = setInterval(() => {
      const s = (Date.now() - start) / 1000;
      timeEl.textContent = fmtTime(s);
      if (s >= MAX_REC && rec.state === "recording") rec.stop();
    }, 250);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      btn.textContent = idleLabel;
      btn.classList.remove("rec");
      const secs = (Date.now() - start) / 1000;
      if (secs < 6) return showError("التسجيل قصير جداً: يلزم 6 ثوانٍ من الموسيقى على الأقل.");
      analyzeBlob(new Blob(chunks, { type: rec.mimeType || "audio/webm" }), meta());
    };
    // si l'utilisateur arrête le partage depuis la barre du navigateur
    stream.getTracks().forEach((t) => t.addEventListener("ended", () => rec && rec.state === "recording" && rec.stop()));
    rec.start(1000);
    btn.textContent = "■ أوقف وحلّل";
    btn.classList.add("rec");
  }

  $("mic-btn").addEventListener("click", async () => {
    if (rec && rec.state === "recording") { rec.stop(); return; }
    hideError();
    if (!navigator.mediaDevices || !window.MediaRecorder) return showError("متصفّحك لا يسمح بالتسجيل. جرّب Chrome أو Safari حديثاً.");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      record(stream, $("mic-btn"), $("mic-time"), "● سجّل", () => ({ title: "تسجيل بالميكروفون", artist: new Date().toLocaleString("ar-MA"), source: "الميكروفون" }));
    } catch (err) {
      showError("رُفض الوصول إلى الميكروفون. اسمح بالميكروفون لهذا الموقع في متصفّحك.");
    }
  });

  // ---------- Décodage + analyse ----------
  function showError(msg) { const e = $("error"); e.textContent = msg; e.hidden = false; }
  function hideError() { $("error").hidden = true; }
  function setProgress(p, msg) { $("progress").hidden = false; $("progress-bar").style.width = Math.round(p * 100) + "%"; if (msg) $("progress-msg").textContent = msg; }

  async function analyzeUrl(url, meta) {
    try {
      setProgress(0.01, "تنزيل المقطع…");
      const r = await fetch(url);
      if (!r.ok) throw new Error("download");
      const blob = await r.blob();
      await run(blob, meta, url);
    } catch (err) { fail(err); }
  }
  async function analyzeBlob(blob, meta) {
    try { await run(blob, meta, URL.createObjectURL(blob)); } catch (err) { fail(err); }
  }
  function fail(err) {
    $("progress").hidden = true;
    const m = err && err.message;
    if (m === "download") showError("تعذّر تنزيل المقطع. أعد المحاولة، أو حمّل الملف الصوتي.");
    else if (m === "decode") showError("لم يستطع المتصفّح قراءة هذا الملف. جرّب mp3 أو m4a.");
    else showError(m || "فشل التحليل.");
  }
  async function run(blob, meta, playUrl) {
    hideError();
    setProgress(0.02, "فكّ ترميز الصوت…");
    const buf = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    let audio;
    try { audio = await new Promise((res, rej) => { const p = ctx.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); }); }
    catch (e) { throw new Error("decode"); }
    finally { if (ctx.close) ctx.close(); }
    const n = audio.length, ch = audio.numberOfChannels, pcm = new Float32Array(n);
    for (let c = 0; c < ch; c++) { const d = audio.getChannelData(c); for (let i = 0; i < n; i++) pcm[i] += d[i] / ch; }
    const result = await analyzePcm(pcm, audio.sampleRate);
    if (state.audioUrl && state.audioUrl.startsWith("blob:") && state.audioUrl !== playUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = playUrl;
    state.result = result;
    state.meta = meta;
    state.capo = bestCapo(result.chords.summary);
    state.tr = 0;
    state.current = -1;
    $("progress").hidden = true;
    renderResult();
    $("out").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function analyzePcm(pcm, sampleRate) {
    return new Promise((resolve, reject) => {
      let worker = null;
      try { worker = new Worker("detect-worker.js"); } catch (e) { worker = null; }
      if (!worker) {   // repli (ex. page ouverte en local) : calcul sur la page
        setTimeout(() => {
          try {
            const x = SongDetect.resample(pcm, sampleRate, SongDetect.SR);
            resolve(SongDetect.analyze(x, { progress: (p, m) => setProgress(p, m) }));
          } catch (err) { reject(err); }
        }, 30);
        return;
      }
      worker.onmessage = (e) => {
        const d = e.data;
        if (d.type === "progress") setProgress(Math.max(0.05, d.p), d.m);
        else if (d.type === "done") { worker.terminate(); resolve(d.r); }
        else if (d.type === "error") { worker.terminate(); reject(new Error(d.message)); }
      };
      worker.onerror = () => {   // le worker n'a pas pu démarrer : calcul sur la page
        worker.terminate();
        try { resolve(SongDetect.analyze(SongDetect.resample(pcm, sampleRate, SongDetect.SR), { progress: (p, m) => setProgress(p, m) })); } catch (err) { reject(err); }
      };
      worker.postMessage({ pcm: pcm.buffer, sampleRate }, [pcm.buffer]);
    });
  }

  // ---------- Rendu du résultat ----------
  const CONF = { haute: "ثقة عالية", moyenne: "ثقة متوسطة", faible: "ثقة ضعيفة" };
  function mainGrid(r) {
    if (r.chords.loop) return r.chords.loop.chords;
    // sinon : les accords principaux, dans l'ordre où ils arrivent
    const main = new Set(r.chords.summary.filter((s) => s.share >= 0.06).slice(0, 6).map((s) => s.label));
    const order = [];
    for (const s of r.chords.segments) if (main.has(s.label) && !order.includes(s.label)) order.push(s.label);
    return order;
  }
  function guitarScaleTip(m) {
    const t = nn(m.degrees[0].note);
    const tips = {
      hijaz: `على الغيتار: المقام الفريجي المسيطر (الصيغة الخامسة من المينور الهارموني) انطلاقاً من ${t}. هو اللون «الراي / الشرقي» المعروف.`,
      hijazkar: `على الغيتار: سلّم «الهارموني المزدوج» انطلاقاً من ${t} (ثانية صغيرة، ثالثة كبيرة، سادسة صغيرة، سابعة كبيرة).`,
      nahawand: `على الغيتار: ${t} مينور طبيعي؛ والخماسي الصغير من ${t} للارتجال بلا مخاطرة.`,
      nahawand_h: `على الغيتار: ${t} مينور هارموني؛ والخماسي الصغير من ${t} للارتجال بلا مخاطرة.`,
      kurd: `على الغيتار: المقام الفريجي انطلاقاً من ${t} (مينور بثانية صغيرة).`,
      ajam: `على الغيتار: سلّم ${t} ماجور؛ والخماسي الكبير من ${t} للارتجال بلا مخاطرة.`,
      bayati: `على الغيتار: الأساس ${t} مينور، لكن الثانية نصف بيمول: اعزف دستان الثانية الصغيرة واسحب الوتر ربع تون (↑).`,
      rast: `على الغيتار: الأساس ${t} ماجور، لكن الثالثة والسابعة نصف بيمول: اعزف الدستان الأدنى واسحب ربع تون (↑).`,
      saba: `على الغيتار: ثانية نصف بيمول (↑) ورابعة ناقصة، شديد التعبير؛ ابقَ قريباً من القرار.`,
      sikah: `على الغيتار: القرار نفسه ربع تون: اسحب الوتر (↑) على كل نغمة صفراء.`,
    };
    return tips[m.key] || `النغمات الصفراء أرباع تون: اعزف الدستان المبيَّن واسحب الوتر ربع تون (↑).`;
  }
  function pianoScaleTip(m) {
    const t = nn(m.degrees[0].note);
    const has = m.degrees.some((d) => mod(m.tonic + d.theory, 100) === 50);
    return has
      ? `على البيانو: النغمات الصفراء أرباع تون، بين المفتاح المبيَّن والذي يليه. البيانو لا يستطيع عزفها: خذ المفتاح المبيَّن (أو أورغاً شرقياً بأرباع التون). أنهِ جُمَلك على القرار ${t}.`
      : `على البيانو: كل النغمات تقع على مفاتيح. اعزفها باليد اليمنى من القرار ${t}، وأمسك ${t} باليد اليسرى كقرار ممتد.`;
  }
  function renderResult() {
    const r = view(), m = state.meta, out = $("out"), r0 = state.result;
    if (!r) return;
    const capo = capoNow(), grid = mainGrid(r);
    const used = r.chords.summary.slice(0, 10).map((s) => s.label);
    const mq = r.maqam;
    let capoOpts = "";
    for (let c = 0; c <= 7; c++) capoOpts += `<option value="${c}"${c === capo ? " selected" : ""}>${c === 0 ? "بدون كابو" : "كابو " + c}</option>`;
    let trOpts = "";
    for (let t = -6; t <= 6; t++) trOpts += `<option value="${t}"${t === state.tr ? " selected" : ""}>${t === 0 ? "0 · الطبقة الأصلية" : TR_TXT(t)}</option>`;
    const gridTxt = grid.map((l) => labelOf(l)).join(" – ");
    const gridPlay = grid.map((l) => labelOf(l, capo)).join(" – ");
    const tempoTxt = `${Math.round(r.tempo.bpm)}`;
    const cand = mq.candidates.slice(1).map((c) => `${c.ar} على ${nn(c.tonic)}`).join("، ");
    const q = encodeURIComponent(((m.title || "") + " " + (m.artist || "")).trim());

    out.innerHTML = `
      <nav class="out-nav glass" aria-label="أقسام النتيجة">
        <h2 class="step-title"><span>2</span>النتيجة</h2>
        <a class="chip" href="#sec-infos">معلومات</a><a class="chip" href="#sec-accords">الأكوردات</a><a class="chip" href="#sec-grille">التسلسل</a><a class="chip" href="#sec-maqam">المقام</a>
        <button type="button" class="chip play-mini" id="play2" aria-label="تشغيل">▶ استمع</button>
      </nav>
      <section class="glass card head-card">
        ${m.art ? `<img class="art" src="${esc(m.art)}" alt="" width="120" height="120">` : `<div class="art art-empty" aria-hidden="true">♪</div>`}
        <div class="head-txt">
          <p class="kicker">${esc(m.source)} · ${fmtTime(r.duration)} محلَّلة</p>
          <h2><bdi>${esc(m.title)}</bdi></h2>
          ${m.artist ? `<p class="artist"><bdi>${esc(m.artist)}</bdi></p>` : ""}
          <div class="player" dir="ltr">
            <button type="button" class="play" id="play" aria-label="تشغيل">▶</button>
            <div class="track" id="track"><i id="track-bar"></i></div>
            <span class="t" id="t">0:00</span>
          </div>
          <audio id="audio" src="${esc(state.audioUrl)}" preload="auto"></audio>
        </div>
      </section>

      <section class="tiles" id="sec-infos" aria-label="معلومات">
        <div class="tile glass"><span>الإيقاع</span><b>${tempoTxt}<small> BPM</small></b><em>${r.tempo.steady ? "نبض منتظم" : "نبض حرّ"} · ½ ${Math.round(r.tempo.half)} · ×2 ${Math.round(r.tempo.double)}</em></div>
        <div class="tile glass"><span>الطبقة</span><b>${esc(chordName(r.key.tonic, r.key.mode === "minor" ? 1 : 0).replace(/m$/, ""))}<small> ${r.key.mode === "minor" ? "مينور" : "ماجور"}</small></b><em>حسب الأكوردات</em></div>
        <div class="tile glass tile-maqam"><span>المقام</span><b>${esc(mq.ar)}</b><em><bdi>${esc(mq.lat)}</bdi> على ${esc(nn(r.root))} · ${CONF[mq.confidence]}</em></div>
        <div class="tile glass"><span>القرار (نغمة الأساس)</span><b>${esc(nn(r.root))}</b><em>${esc(r.root.ar)}</em><em>${r.root.finalNote ? "آخر نغمة مغنّاة: " + esc(nn(r.root.finalNote)) : ""}</em></div>
        <div class="tile glass"><span>الباص</span><b>${esc(nn(r.bass))}</b><em>${r.bass.sameAsRoot ? "= القرار" : "النغمات الغليظة: " + r.bass.top.map((n) => esc(nn(n))).join("، ")}</em></div>
        <div class="tile glass"><span>الدوزان</span><b>${r.tuning.a4}<small> Hz</small></b><em>مقارنةً بـ لا 440: <bdi dir="ltr">${r.tuning.cents >= 0 ? "+" : ""}${r.tuning.cents}</bdi> سنت${Math.abs(r.tuning.cents) > 15 ? ": دوزن غيتارك " + (r.tuning.cents > 0 ? "أعلى" : "أخفض") + " قليلاً لتعزف مع التسجيل" : ""}</em></div>
      </section>

      <section class="glass card" id="sec-accords">
        <div class="now">
          <div><span class="lbl">الآن</span><div class="now-chord" id="now">${grid[0] ? esc(labelOf(grid[0], capo)) : "–"}</div></div>
          <div><span class="lbl">بعده</span><div class="next-chord" id="next">${grid[1] ? esc(labelOf(grid[1], capo)) : ""}</div></div>
          <div class="now-shape" id="now-shape"></div>
        </div>
        <div class="row-between">
          <h3>الأكوردات، ضربةً ضربة</h3>
          <div class="tr-row">
            <label class="capo-sel">تصوير الطبقة <select id="tr">${trOpts}</select></label>
            <label class="capo-sel g-only">أعزف بـ <select id="capo">${capoOpts}</select></label>
          </div>
        </div>
        ${state.tr ? `<p class="hint tr-hint">مُصوَّر <b>${TR_TXT(state.tr)}</b>: الطبقة <b dir="ltr">${esc(chordName(r0.key.tonic, r0.key.mode === "minor" ? 1 : 0))}</b> ← <b dir="ltr">${esc(chordName(r.key.tonic, r.key.mode === "minor" ? 1 : 0))}</b>. الأكوردات والقرار والباص والمقام في الطبقة الجديدة؛ أما المقطع الصوتي فيبقى في طبقته الأصلية.</p>` : ""}
        <p class="hint">${capo ? `نصيحة: مع <b>الكابو ${capo}</b> تعزف وضعيات مفتوحة سهلة. الأسماء أدناه هي ما تعزفه؛ أما الصوت الحقيقي فيبقى ${state.tr ? "صوت الطبقة المصوَّرة" : "صوت التسجيل"}.` : "انقر على أكورد للانتقال إلى تلك اللحظة من الأغنية."}</p>
        <div class="timeline" id="timeline" dir="ltr">${r.chords.segments.map((s, i) => {
          const w = Math.max(1, Math.round((s.t1 - s.t0) / (60 / r.tempo.bpm)));
          return `<button type="button" class="seg-c${s.label === "N" ? " none" : ""}" data-seg="${i}" style="flex-grow:${s.label === "N" ? 0 : w}" title="${fmtTime(s.t0)}">${s.label === "N" ? "·" : esc(labelOf(s.label, capo))}</button>`;
        }).join("")}</div>
      </section>

      <section class="glass card" id="sec-grille">
        <h3>التسلسل الرئيسي</h3>
        <p class="grid-big"><bdi dir="ltr">${esc(capo ? gridPlay : gridTxt)}</bdi>${capo ? ` <span class="capo-tag">كابو ${capo}</span>` : ""}</p>
        ${capo ? `<p class="hint">الصوت الحقيقي: <bdi dir="ltr">${esc(gridTxt)}</bdi></p>` : ""}
        ${PI() ? `<p class="hint">على البيانو: اليد اليسرى (بالأزرق) = الباص، اليد اليمنى = الأكورد (الأساس بالأحمر). المس أكورداً لتسمعه.</p>` : ""}
        <div class="chords" dir="ltr">${used.map((l) => { const p = parseChord(l); if (!p) return ""; return `<div class="chord">${chordBox(p.root - capo, p.q, capo ? labelOf(l) : "")}</div>`; }).join("")}</div>
        <div class="actions">
          <button type="button" class="btn" id="copy">انسخ التسلسل</button>
          <a class="btn btn-link" href="https://www.ultimate-guitar.com/search.php?search_type=title&value=${q}" target="_blank" rel="noopener">قارن على Ultimate Guitar ↗</a>
          <a class="btn btn-link" href="https://www.youtube.com/results?search_query=${q}%20chords%20guitar" target="_blank" rel="noopener">دروس يوتيوب ↗</a>
        </div>
      </section>

      <section class="glass card" id="sec-maqam">
        <h3>المقام: ${esc(mq.ar)} <small><bdi>${esc(mq.lat)}</bdi> · القرار ${esc(nn(r.root))}</small></h3>
        <p class="hint">${mq.lowerJins ? `الجنس الأسفل: <b>${esc(mq.lowerJins)}</b>. ` : ""}${mq.upperJins ? `الجنس الأعلى: <b>${esc(mq.upperJins)}</b>. ` : ""}${cand ? `احتمالات أخرى: ${esc(cand)}.` : ""}${mq.fromMelody ? "" : " لم يُكتشف إلا القليل من اللحن المغنّى: التقدير مأخوذ أساساً من المرافقة."}</p>
        <div class="degrees" dir="ltr">${mq.degrees.map((d, i) => `<div class="deg${mod(mq.tonic + d.theory, 100) === 50 ? " q" : ""}">
            <span class="deg-n">${i + 1}</span><b>${esc(nn(d.note))}</b><span lang="ar">${esc(d.note.ar)}</span>
            <em>${d.diff === 0 ? "مضبوطة" : (d.diff > 0 ? "+" : "") + d.diff + " سنت"}</em></div>`).join("")}</div>
        <p class="tip">${esc(PI() ? pianoScaleTip(mq) : guitarScaleTip(mq))}</p>
        ${PI() ? `<p class="capo-line"><b>بيانو</b> · الأوكتاف المؤطَّر يبدأ من القرار: اعزفه باليد اليمنى. المس نغمة لتسمعها (أرباع التون تُسمع مضبوطة).</p>
        <div class="kbd-wrap">${maqamKeys(mq.tonic, mq.degrees)}</div>
        <p class="legend"><span><i class="dot dot-root"></i> القرار</span><span><i class="dot dot-orient"></i> ربع تون (↑: بين هذا المفتاح والذي يليه)</span><span><i class="dot dot-note"></i> نغمة من المقام</span></p>` : `<p class="capo-line">${capo ? `<b>الكابو على الدستان ${capo}</b> · دوزان عادي (مي لا ري صول سي مي). النغمات هي نغمات المقام الحقيقية؛ الدساتين قبل الكابو لا تُعزف.` : `<b>بدون كابو</b> · دوزان عادي (مي لا ري صول سي مي).`}</p>
        <div class="neck-wrap">${maqamNeck(mq.tonic, mq.degrees, capo)}</div>
        <p class="legend"><span><i class="dot dot-root"></i> القرار</span><span><i class="dot dot-orient"></i> ربع تون (اسحب ↑)</span><span><i class="dot dot-note"></i> نغمة من المقام</span></p>`}
      </section>`;

    wirePlayer();
    $("tr").addEventListener("change", (e) => {
      state.tr = +e.target.value;
      state.capo = bestCapo(view().chords.summary);
      const t = $("audio").currentTime, playing = !$("audio").paused; renderResult(); const a = $("audio"); a.currentTime = t; if (playing) a.play();
    });
    $("capo").addEventListener("change", (e) => { state.capo = +e.target.value; const t = $("audio").currentTime, playing = !$("audio").paused; renderResult(); const a = $("audio"); a.currentTime = t; if (playing) a.play(); });
    $("copy").addEventListener("click", async () => {
      const txt = gridTxt;
      try { await navigator.clipboard.writeText(txt); $("copy").textContent = "نُسخ!"; } catch (e) { $("copy").textContent = txt; }
      setTimeout(() => { const b = $("copy"); if (b) b.textContent = "انسخ التسلسل"; }, 1800);
    });
    out.hidden = false;
    state.current = -2;
    updateNow(0);
  }

  // ---------- Lecteur synchronisé ----------
  function segAt(t) { const segs = state.result.chords.segments; for (let i = 0; i < segs.length; i++) if (t >= segs[i].t0 && t < segs[i].t1) return i; return -1; }
  function updateNow(t) {
    const segs = view().chords.segments, i = segAt(t);
    if (i === state.current) return;
    const tl = $("timeline"); if (!tl) return;
    const prev = tl.querySelector(".on"); if (prev) prev.classList.remove("on");
    state.current = i;
    if (i < 0) return;
    const el = tl.querySelector(`[data-seg="${i}"]`);
    if (el) { el.classList.add("on"); if (!$("audio").paused) el.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    let k = i; while (k < segs.length && segs[k].label === "N") k++;
    let n = k + 1; while (n < segs.length && segs[n].label === "N") n++;
    const cur = segs[k], nx = segs[n];
    const cp = capoNow();
    $("now").textContent = cur ? labelOf(cur.label, cp) : "–";
    $("next").textContent = nx ? labelOf(nx.label, cp) : "";
    const p = cur && parseChord(cur.label);
    $("now-shape").innerHTML = p ? chordBox(p.root - cp, p.q, "") : "";
  }
  function wirePlayer() {
    const a = $("audio"), btn = $("play"), bar = $("track-bar"), track = $("track");
    cancelAnimationFrame(state.raf);
    const tick = () => {
      const d = a.duration || state.result.duration;
      bar.style.width = (100 * a.currentTime / d) + "%";
      $("t").textContent = fmtTime(a.currentTime);
      updateNow(a.currentTime);
      if (!a.paused) state.raf = requestAnimationFrame(tick);
    };
    const b2 = $("play2");
    const toggle = () => { if (a.paused) a.play(); else a.pause(); };
    btn.addEventListener("click", toggle);
    b2.addEventListener("click", toggle);
    a.addEventListener("play", () => { btn.textContent = "❚❚"; btn.setAttribute("aria-label", "إيقاف مؤقت"); b2.textContent = "❚❚ إيقاف"; state.raf = requestAnimationFrame(tick); });
    a.addEventListener("pause", () => { btn.textContent = "▶"; btn.setAttribute("aria-label", "تشغيل"); b2.textContent = "▶ استمع"; tick(); });
    a.addEventListener("ended", () => { a.currentTime = 0; });
    track.addEventListener("click", (e) => { const rc = track.getBoundingClientRect(); a.currentTime = (e.clientX - rc.left) / rc.width * (a.duration || state.result.duration); tick(); });
    $("timeline").addEventListener("click", (e) => {
      const b = e.target.closest("[data-seg]"); if (!b) return;
      a.currentTime = state.result.chords.segments[+b.dataset.seg].t0 + 0.01; tick();
      if (a.paused) a.play();
    });
  }

  // ---------- Notation et lien depuis le Songbook ----------
  $("notation").addEventListener("change", (e) => {
    state.fr = e.target.checked;
    if (state.result) { const a = $("audio"), t = a.currentTime, playing = !a.paused; renderResult(); $("audio").currentTime = t; if (playing) $("audio").play(); }
  });
  if (window.Piano) Piano.onChange(() => {
    if (state.result) { const a = $("audio"), t = a.currentTime, playing = !a.paused; renderResult(); $("audio").currentTime = t; if (playing) $("audio").play(); }
  });
  const pq = new URLSearchParams(location.search).get("q");
  if (pq) { $("q").value = pq; search(pq); }
})();
