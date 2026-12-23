/* الأذن · المختبر: Labo · séparation voix / musique et notes chantées.
   Le calcul se fait sur le serveur (deploy/stems) ; cette page envoie la chanson, suit l'avancement,
   joue la voix seule ou la musique seule et dessine les notes du chanteur, au quart de ton (courbe, puis piano roll pour les rejouer). */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mod = (x, n) => ((x % n) + n) % n;
  const fmt = (s) => { s = Math.max(0, s); return Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0"); };
  const API = "api/stems", MAX = 90 * 1024 * 1024;
  const Q = { fast: "سريعة", fine: "دقيقة" };

  let source = null;        // { blob, name } : la chanson choisie en haut du Labo
  let songs = [], open = null, timer = 0, sending = false, ready = false;
  const el = { voice: $("st-a-voice"), music: $("st-a-music") };
  let track = null, raf = 0; // piste en cours de lecture

  // ---------- Noms : usage arabe courant (فا♯ et دو♯ plutôt que صول♭ et ري♭) ----------
  const nameOf = (c) => { const q = mod(Math.round(c / 50) * 50, 1200); return q === 600 ? "فا♯" : q === 100 ? "دو♯" : SD.noteName(q).fr; };
  const octOf = (c) => Math.floor((Math.round(c / 50) * 50) / 1200) - 1;
  const isQt = (c) => mod(c, 100) !== 0;

  // ---------- Serveur ----------
  function askCode() {
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.className = "gate";
      box.innerHTML = `<form class="gate-card paper" dir="rtl"><h2>🔒 رمز الدخول</h2>
        <p>فصل الصوت يجري على خادمك: أدخل الرمز نفسه المستعمل في صفحة الصوت. يُطلب مرّة واحدة على هذا الجهاز.</p>
        <input type="password" autocomplete="current-password" aria-label="رمز الدخول" required>
        <p class="gate-err" aria-live="polite"></p>
        <div class="actions"><button type="submit" class="btn btn-solid">دخول</button><button type="button" class="btn btn-link">إلغاء</button></div></form>`;
      document.body.appendChild(box);
      const inp = box.querySelector("input"), err = box.querySelector(".gate-err");
      inp.focus();
      box.querySelector("button[type=button]").addEventListener("click", () => { box.remove(); resolve(false); });
      box.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault(); err.textContent = "…";
        try {
          const r = await fetch("api/voix/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: inp.value }) });
          if (r.ok) { box.remove(); resolve(true); return; }
          err.textContent = r.status === 429 ? "محاولات كثيرة: انتظر ربع ساعة ثم أعِد." : "الرمز غير صحيح."; inp.select();
        } catch (x) { err.textContent = "الخادم لا يجيب. أعِد المحاولة."; }
      });
    });
  }
  const msg = (t) => { $("st-msg").textContent = t || ""; };

  // état : "ok", "code" (code requis) ou "off" (pas de serveur : GitHub Pages)
  async function refresh() {
    clearTimeout(timer);
    let state = "off";
    try {
      const r = await fetch(API, { cache: "no-store" });
      if (r.status === 401) state = "code";
      else if (r.ok) { const j = await r.json(); if (j && j.ok) { songs = j.songs; state = "ok"; } }
    } catch (e) { /* pas de serveur */ }
    if (state === "off" && ready) { timer = setTimeout(refresh, 8000); return "off"; }  // coupure passagère
    ready = state === "ok";
    $("st-off").hidden = state !== "off";
    $("st-main").hidden = state === "off";
    $("st-unlock").hidden = state !== "code";
    renderList(); renderGo();
    if (songs.some((s) => s.state === "queued" || s.state === "running")) timer = setTimeout(refresh, document.hidden ? 15000 : 2500);
    return state;
  }
  async function unlock() { return (await askCode()) ? (await refresh()) === "ok" : false; }
  $("st-unlock").addEventListener("click", unlock);

  // ---------- Envoi ----------
  function offer(blob, name) { source = { blob, name }; msg(""); renderGo(); if (!ready) refresh(); }
  function renderGo() {
    $("st-src").innerHTML = source ? `الأغنية: <b><bdi>${esc(source.name)}</bdi></b>` : "اختر أولاً أغنية في الأعلى: ملف من حاسوبك، أو صوت ملتقَط من يوتيوب.";
    $("st-go").disabled = !source || sending;
  }
  $("st-go").addEventListener("click", async () => {
    if (!source || sending) return;
    if (source.blob.size > MAX) { msg("الملف كبير جداً (90 ميغابايت على الأكثر): حوّله إلى MP3 أو M4A."); return; }
    if (!ready && (await refresh()) !== "ok" && !(await unlock())) return;
    const q = document.querySelector('input[name="st-q"]:checked').value, src = source;
    sending = true; renderGo(); bar(0, "إرسال الأغنية إلى الخادم…");
    try {
      const s = await send(src, q);
      if (s.state === "done") { await refresh(); show(s.id); } else msg("بدأت المعالجة. يمكنك مغادرة الصفحة والعودة لاحقاً: تبقى الأغنية في القائمة.");
    } catch (e) { msg(e.message); }
    sending = false; $("st-prog").hidden = true;
    await refresh();
  });
  function bar(p, t) { $("st-prog").hidden = false; $("st-prog-bar").style.width = Math.round(p * 100) + "%"; $("st-prog-m").textContent = t; }
  function send(src, q) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      x.open("POST", `${API}?q=${q}&name=${encodeURIComponent(src.name.slice(0, 120))}`);
      x.setRequestHeader("Content-Type", "application/octet-stream");
      x.upload.onprogress = (e) => { if (e.lengthComputable) bar(e.loaded / e.total, `إرسال الأغنية إلى الخادم… ${Math.round(e.loaded / e.total * 100)}٪`); };
      x.onerror = () => reject(new Error("انقطع الإرسال. تحقّق من الاتصال ثم أعِد المحاولة."));
      x.onload = () => {
        let j = null; try { j = JSON.parse(x.responseText); } catch (e) { /* */ }
        if (x.status === 200 && j && j.ok) resolve(j.song);
        else reject(new Error({ 401: "انتهت صلاحية الدخول: أعِد المحاولة وأدخل الرمز.", 413: "الملف كبير جداً (90 ميغابايت على الأكثر).", 429: "أغانٍ كثيرة في الانتظار: انتظر حتى تنتهي إحداها.", 507: "قرص الخادم ممتلئ: احذف أغاني قديمة من القائمة." }[x.status] || "رفض الخادم الأغنية (" + x.status + ")."));
        if (x.status === 401) ready = false;
      };
      x.send(src.blob);
    });
  }

  // ---------- Liste des chansons ----------
  const STEP = { decode: "قراءة الملف", separate: "فصل الصوت", notes: "كشف النغمات", encode: "حفظ المقطعين" };
  const left = (s) => (s.left == null ? "" : s.left < 60 ? " · أقل من دقيقة" : ` · بقي ${Math.ceil(s.left / 60)} د تقريباً`);
  function renderList() {
    $("st-list").innerHTML = songs.map((s) => {
      const st = s.state === "done" ? `<button type="button" class="btn btn-link mini" data-open="${s.id}">${open && open.id === s.id ? "مفتوحة" : "افتح"}</button>`
        : s.state === "error" ? `<span class="lab-warn">${esc(s.error || "تعذّرت المعالجة")}</span>`
          : s.state === "queued" ? "<span>في الانتظار…</span>"
            : `<span class="lab-prog-bar"><i style="width:${Math.round((s.p || 0) * 100)}%"></i></span><span>${STEP[s.step] || ""} <bdi>${Math.round((s.p || 0) * 100)}٪</bdi>${left(s)}</span>`;
      return `<li class="${open && open.id === s.id ? "on" : ""}"><b><bdi>${esc(s.name || "أغنية")}</bdi></b><small>جودة ${Q[s.q] || ""}${s.dur ? ` · <bdi>${fmt(s.dur)}</bdi>` : ""}</small><div>${st}</div>
        <button type="button" class="st-del" data-del="${s.id}" aria-label="حذف ${esc(s.name || "الأغنية")}" title="حذف">✕</button></li>`;
    }).join("");
    $("st-list-box").hidden = !songs.length;
  }
  $("st-list").addEventListener("click", async (e) => {
    const o = e.target.closest("[data-open]"), d = e.target.closest("[data-del]");
    if (o) show(o.dataset.open);
    if (d) {
      const s = songs.find((x) => x.id === d.dataset.del);
      if (!confirm(`حذف «${s && s.name || "الأغنية"}» من الخادم؟`)) return;
      if (open && open.id === d.dataset.del) close();
      try { await fetch(API + "/" + d.dataset.del, { method: "DELETE" }); } catch (x) { msg("الخادم لا يجيب. أعِد المحاولة."); }
      refresh();
    }
  });

  // ---------- Ouvrir une chanson ----------
  function close() { pause(); open = null; $("st-out").hidden = true; Object.values(el).forEach((a) => { a.removeAttribute("src"); a.load(); }); }
  async function show(id) {
    const s = songs.find((x) => x.id === id); if (!s) return;
    let n;
    try { const r = await fetch(`${API}/${id}/notes`); n = (await r.json()).notes; if (!n) throw 0; } catch (e) { msg("تعذّر تحميل نغمات هذه الأغنية. أعِد المحاولة."); return; }
    close(); msg("");
    open = { id, name: s.name, dur: s.dur, n, notes: n.notes, t: 0, view: 0, follow: true };
    el.voice.src = `${API}/${id}/voice`; el.music.src = `${API}/${id}/music`;
    const cs = n.notes.map((x) => x[2]).sort((a, b) => a - b);
    open.lo = (cs.length ? cs[Math.floor(cs.length * .01)] : 6000) - 150;
    open.hi = (cs.length ? cs[Math.floor((cs.length - 1) * .99)] : 7200) + 200;
    // clavier du piano roll : du plus grave au plus aigu, bornes sur des touches entières
    open.k0 = cs.length ? Math.floor(cs[0] / 100) - 1 : 59; open.k1 = cs.length ? Math.ceil(cs[cs.length - 1] / 100) + 1 : 72;
    // lignes du graphe : seulement les notes réellement chantées (0,5 % du temps, 1,5 % pour un quart de ton)
    const use = {}; let tot = 0;
    n.notes.forEach(([a, b, c]) => { const k = mod(c, 1200); use[k] = (use[k] || 0) + b - a; tot += b - a; });
    open.lines = Object.keys(use).map(Number).filter((k) => use[k] / tot > (isQt(k) ? .015 : .005));
    const top = Object.entries(use).sort((a, b) => b[1] - a[1]).slice(0, 7);
    $("st-name").textContent = s.name || "أغنية";
    $("st-sum").innerHTML = n.notes.length ? `أكثر النغمات غناءً: ${top.map(([k, v]) => `<span class="chip ${isQt(+k) ? "qt" : ""}">${esc(nameOf(+k))} <bdi>${Math.round(v / tot * 100)}٪</bdi></span>`).join(" ")} <span class="lab-sm">لا = <bdi>${n.a4}</bdi> هرتز</span>` : "لا يوجد غناء واضح في هذه الأغنية.";
    $("st-seq").innerHTML = n.notes.map(([a, b, c, d], i) => `<button type="button" dir="rtl" data-i="${i}" class="${isQt(c) ? "qt" : ""}${b - a < .15 ? " sm" : ""}" title="${fmt(a)} · ${Math.round((b - a) * 100) / 100} ث">${esc(nameOf(c))}</button>`).join("");
    chips = Array.from($("st-seq").children); lit = -1;
    $("st-out").hidden = false;
    renderList(); draw(); now();
    $("st-out").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- Export : fichier MIDI et liste des notes ----------
  // notes = [début s, fin s, cents depuis le do -1 (MIDI 0)] ; quart de ton = pitch bend +50 cents (plage ±2 demi-tons)
  function midiBlob(notes) {
    const TPQ = 480, TPS = TPQ * 2; // 120 BPM : 960 ticks par seconde
    const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
    const ev = [];
    const add = (t, bytes) => ev.push({ t: Math.max(0, Math.round(t * TPS)), bytes, o: ev.length });
    add(0, [0xB0, 101, 0]); add(0, [0xB0, 100, 0]); add(0, [0xB0, 6, 2]); add(0, [0xB0, 38, 0]); // plage du pitch bend : ±2
    add(0, [0xC0, 52]); // chœur « aahs » : une voix tenue
    let bend = 8192, prevEnd = 0;
    for (const [a0, b, c] of notes) {
      const a = Math.max(a0, prevEnd), q = Math.round(c / 50) * 50, key = Math.floor(q / 100), pb = 8192 + Math.round((q - key * 100) / 200 * 8192);
      if (key < 0 || key > 127 || b - a < .02) continue;
      if (pb !== bend) { add(a, [0xE0, pb & 127, pb >> 7]); bend = pb; }
      add(a, [0x90, key, 96]); add(b, [0x80, key, 0]); prevEnd = b;
    }
    ev.sort((x, y) => x.t - y.t || (x.bytes[0] === 0x80 ? -1 : y.bytes[0] === 0x80 ? 1 : x.o - y.o));
    const name = Array.from(new TextEncoder().encode("Voix"));
    const trk = [0, 0xFF, 0x03, name.length, ...name, 0, 0xFF, 0x51, 3, 0x07, 0xA1, 0x20];
    let last = 0;
    for (const e of ev) { trk.push(...vlq(e.t - last), ...e.bytes); last = e.t; }
    trk.push(0, 0xFF, 0x2F, 0);
    const u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
    const bytes = [0x4D, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, TPQ >> 8, TPQ & 255, 0x4D, 0x54, 0x72, 0x6B, ...u32(trk.length), ...trk];
    return new Blob([new Uint8Array(bytes)], { type: "audio/midi" });
  }
  const label = (c) => nameOf(c) + octOf(c);
  function notesText(o) {
    return `نغمات المغنّي: ${o.name || "أغنية"}\nلا = ${o.n.a4} هرتز · ½♭ = ربع تون\n\nالوقت\tالنغمة\tالمدّة\n`
      + o.notes.map(([a, b, c]) => `${fmt(a)}.${String(Math.floor((a % 1) * 10))}\t${label(c)}\t${(b - a).toFixed(2)} ث`).join("\n") + "\n";
  }
  function save(blob, ext) {
    const a = document.createElement("a"), base = String(open.name || "chanson").replace(/[\\/:*?"<>|]+/g, " ").trim() || "chanson";
    a.href = URL.createObjectURL(blob); a.download = base + " - voix." + ext;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  $("st-mid").addEventListener("click", () => { if (open && open.notes.length) save(midiBlob(open.notes), "mid"); });
  $("st-txt").addEventListener("click", () => { if (open && open.notes.length) save(new Blob(["\ufeff" + notesText(open)], { type: "text/plain;charset=utf-8" }), "txt"); });
  $("st-copy").addEventListener("click", async () => {
    if (!open || !open.notes.length) return;
    try { await navigator.clipboard.writeText(open.notes.map(([, , c]) => label(c)).join(" ")); $("st-exp-msg").textContent = "نُسخت النغمات: الصقها حيث تريد."; }
    catch (e) { $("st-exp-msg").textContent = "تعذّر النسخ: استعمل زر الملف النصّي."; }
  });

  // ---------- Lecture : voix seule / musique seule ----------
  const time = () => (track ? el[track].currentTime : open ? open.t : 0);
  function buttons() {
    $("st-voice").textContent = track === "voice" ? "⏸ إيقاف الصوت" : "▶ الصوت وحده";
    $("st-music").textContent = track === "music" ? "⏸ إيقاف الموسيقى" : "▶ الموسيقى وحدها";
    $("st-voice2").textContent = $("st-voice").textContent; $("st-voice2").setAttribute("aria-pressed", String(track === "voice"));
    $("st-voice").setAttribute("aria-pressed", String(track === "voice")); $("st-music").setAttribute("aria-pressed", String(track === "music"));
  }
  function pause() {
    if (track && open) open.t = el[track].currentTime;
    track = null; cancelAnimationFrame(raf);
    Object.values(el).forEach((a) => a.pause()); buttons();
  }
  async function play(k) {
    if (!open) return;
    const id = open.id;
    if (window.Labo) window.Labo.stop();
    pause();
    const a = el[k];
    if (open.dur && open.t > open.dur - .3) open.t = 0;
    track = k; open.follow = true; buttons();
    try { a.currentTime = open.t; await a.play(); } catch (e) {
      if (track === k && e.name !== "AbortError") { track = null; buttons(); msg("تعذّر تشغيل المقطع. أعِد المحاولة."); }
      return;
    }
    if (!open || open.id !== id || track !== k) return;
    const tick = () => { if (track !== k) return; draw(); now(); raf = requestAnimationFrame(tick); };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  ["voice", "music"].forEach((k) => {
    $("st-" + k).addEventListener("click", () => { if (track === k) { pause(); draw(); now(); } else play(k); });
    el[k].addEventListener("ended", () => { if (track === k) { pause(); open.t = 0; draw(); now(); } });
  });
  $("st-voice2").addEventListener("click", () => $("st-voice").click());
  function seek(t) {
    if (!open) return;
    open.t = Math.max(0, Math.min(open.dur || t, t));
    if (track) el[track].currentTime = open.t;
    draw(); now();
  }

  // note en cours : affichage en grand et dans la suite des notes
  let chips = [], lit = -1;
  function noteAt(t) {
    const N = open.notes; let lo = 0, hi = N.length - 1, r = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (N[m][0] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
    return r;
  }
  let shown = "";
  function now() {
    if (!open) return;
    const t = time(), i = noteAt(t), nt = i >= 0 && t < open.notes[i][1] ? open.notes[i] : null;
    const h = nt ? `<b class="${isQt(nt[2]) ? "qt" : ""}">${esc(nameOf(nt[2]))}<sub dir="ltr">${octOf(nt[2])}</sub></b><span>${isQt(nt[2]) ? "ربع تون · " : ""}${Math.abs(nt[3]) < 8 ? "مضبوطة" : `${nt[3] > 0 ? "أعلى" : "أخفض"} بـ<bdi>${Math.abs(nt[3])}</bdi> سنت`}</span>` : "<b>–</b><span>لا غناء هنا</span>";
    const all = h + fmt(t);
    if (all !== shown) { shown = all; $("st-now").innerHTML = `${h}<bdi class="st-t">${fmt(t)} / ${fmt(open.dur)}</bdi>`; }
    if (i !== lit) {
      if (chips[lit]) chips[lit].classList.remove("on");
      lit = i;
      if (chips[i]) { chips[i].classList.add("on"); const box = $("st-seq"); box.scrollLeft = chips[i].offsetLeft - box.clientWidth / 2 + chips[i].offsetWidth / 2; }
    }
  }
  $("st-seq").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; open.follow = true; seek(open.notes[+b.dataset.i][0] + .005); if (!track) play("voice"); });

  // ---------- Graphe : le temps de gauche à droite, la hauteur de bas en haut ----------
  const cv = $("st-roll"), ov = $("st-ov"), L = 50, H = 360;
  let span = 8;             // secondes visibles
  function setup(c, h) {
    const w = c.clientWidth || 600, r = window.devicePixelRatio || 1;
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const g = c.getContext("2d"); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w];
  }
  const maxView = () => Math.max(0, (open.dur || 0) - span * .8);
  function draw() {
    if (!open || $("st-out").hidden) return;
    const S = open, [g, w] = setup(cv, H), t = time();
    if (S.follow) S.view = Math.max(0, Math.min(maxView(), t - span * .35));
    const v0 = S.view, v1 = v0 + span, X = (s) => L + (s - v0) / span * (w - L), Y = (c) => H - 22 - (c - S.lo) / (S.hi - S.lo) * (H - 34);
    const rowH = Math.max(9, Math.min(20, Math.abs(Y(0) - Y(100)) * .8));
    g.direction = "rtl"; g.textBaseline = "middle"; g.font = "700 12px Cairo, sans-serif";
    // une ligne par note chantée ; quarts de ton en pointillé doré
    let lastY = 1e9;
    for (let c = Math.ceil(S.lo / 50) * 50; c <= S.hi; c += 50) {
      if (!S.lines.includes(mod(c, 1200))) continue;
      const y = Y(c), q = isQt(c);
      g.strokeStyle = q ? "rgba(214,160,0,.75)" : "rgba(43,27,14,.18)"; g.lineWidth = 1; g.setLineDash(q ? [4, 4] : []);
      g.beginPath(); g.moveTo(L, y); g.lineTo(w, y); g.stroke(); g.setLineDash([]);
      if (lastY - y >= 11) { g.fillStyle = q ? "#8a6500" : "#5C4630"; g.textAlign = "right"; g.fillText(nameOf(c), L - 6, y); lastY = y; }
    }
    g.save(); g.beginPath(); g.rect(L, 0, w - L, H - 20); g.clip();
    // notes
    let i = Math.max(0, noteAt(v0));
    const vis = [];
    for (; i < S.notes.length && S.notes[i][0] < v1; i++) if (S.notes[i][1] > v0) vis.push(S.notes[i]);
    for (const [a, b, c] of vis) {
      const x = X(a), y = Y(c), ww = Math.max(3, X(b) - x - 1), on = t >= a && t < b;
      g.fillStyle = on ? "#E63946" : isQt(c) ? "#F7C948" : "#F4A261"; g.strokeStyle = "#2B1B0E"; g.lineWidth = on ? 2 : 1;
      g.beginPath(); if (g.roundRect) g.roundRect(x, y - rowH / 2, ww, rowH, 4); else g.rect(x, y - rowH / 2, ww, rowH); g.fill(); g.stroke();
    }
    // hauteur exacte de la voix
    const f = S.n.f0, fps = S.n.fps;
    g.strokeStyle = "#1565A8"; g.lineWidth = 1.6; g.beginPath(); let pen = false;
    for (let k = Math.max(0, Math.floor(v0 * fps)); k < Math.min(f.length, v1 * fps + 1); k++) { if (f[k] === null) { pen = false; continue; } if (pen) g.lineTo(X(k / fps), Y(f[k])); else g.moveTo(X(k / fps), Y(f[k])); pen = true; }
    g.stroke();
    // noms des notes, au-dessus des blocs, sans se chevaucher
    g.textAlign = "center"; g.font = "800 14px Cairo, sans-serif"; g.lineWidth = 3.5; g.lineJoin = "round";
    const boxes = [];
    for (const [a, b, c] of vis.slice().sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))) {
      const s = nameOf(c), tw = g.measureText(s).width, x = Math.max(L + tw / 2 + 2, (X(a) + X(b)) / 2), y = Math.max(9, Y(c) - rowH / 2 - 10);
      if (boxes.some((o) => Math.abs(o[0] - x) < (o[2] + tw) / 2 + 3 && Math.abs(o[1] - y) < 15)) continue;
      boxes.push([x, y, tw]);
      g.strokeStyle = "#FFFDF7"; g.strokeText(s, x, y); g.fillStyle = t >= a && t < b ? "#B71C2C" : "#2B1B0E"; g.fillText(s, x, y);
    }
    if (t >= v0 && t <= v1) { g.fillStyle = "#E63946"; g.fillRect(X(t) - 1, 0, 2, H); }
    g.restore();
    // temps
    g.direction = "ltr"; g.fillStyle = "#5C4630"; g.font = "700 11px Barlow, sans-serif"; g.textAlign = "center";
    const st = span <= 5 ? 1 : span <= 12 ? 2 : 5;
    for (let s = Math.ceil(v0 / st) * st; s < v1; s += st) if (X(s) > L + 10) g.fillText(fmt(s), X(s), H - 9);
    drawOv(t); drawPiano(t);
  }
  function drawOv(t) {
    const S = open, [g, w] = setup(ov, 56), X = (s) => s / S.dur * w, Y = (c) => 50 - (c - S.lo) / (S.hi - S.lo) * 44;
    g.fillStyle = "rgba(247,201,72,.45)"; g.fillRect(X(S.view), 0, Math.max(4, X(span)), 56);
    for (const [a, b, c] of S.notes) { g.fillStyle = isQt(c) ? "#B8860B" : "#2B1B0E"; g.fillRect(X(a), Y(c) - 1, Math.max(1, X(b) - X(a)), 2); }
    g.fillStyle = "#E63946"; g.fillRect(X(t) - 1, 0, 2, 56);
  }

  // ---------- Piano roll : une ligne par touche, une barre par note, un quart de ton à cheval sur deux touches ----------
  const pv = $("st-piano"), PL = 78;
  let pspan = innerWidth < 640 ? 2.5 : 5;
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod(m, 12));
  function drawPiano(t) {
    const r = pv.getBoundingClientRect();
    if (track && (r.bottom < 0 || r.top > innerHeight)) return;   // hors de l'écran : rien à dessiner
    const S = open, n = S.k1 - S.k0 + 1, row = Math.max(17, Math.min(26, 520 / n)), h = Math.round(n * row + 22);
    if (pv.style.height !== h + "px") pv.style.height = h + "px";
    const [g, w] = setup(pv, h), v0 = S.follow ? Math.max(0, t - pspan * .3) : S.view, v1 = v0 + pspan;
    const X = (s) => PL + (s - v0) / pspan * (w - PL), Y = (c) => (S.k1 + .5 - c / 100) * row;
    const cur = noteAt(t), on = cur >= 0 && t < S.notes[cur][1] ? S.notes[cur] : null;
    g.direction = "rtl"; g.textBaseline = "middle";
    // lignes : claires pour les touches blanches, foncées pour les noires
    for (let m = S.k0; m <= S.k1; m++) {
      const y = Y(m * 100) - row / 2;
      g.fillStyle = isBlack(m) ? "#EADBBD" : "#FFFDF7"; g.fillRect(PL, y, w - PL, row);
      g.fillStyle = mod(m, 12) === 0 ? "rgba(43,27,14,.5)" : "rgba(43,27,14,.14)"; g.fillRect(PL, y + row - 1, w - PL, 1);
    }
    const st = pspan <= 6 ? 1 : pspan <= 12 ? 2 : 5;
    for (let s = Math.ceil(v0 / st) * st; s < v1; s += st) { g.fillStyle = "rgba(43,27,14,.13)"; g.fillRect(X(s), 0, 1, h - 22); }
    g.strokeStyle = "rgba(190,135,0,.85)"; g.lineWidth = 1; g.setLineDash([5, 4]);
    for (let c = S.k0 * 100 + 50; c < S.k1 * 100; c += 100) if (S.lines.includes(mod(c, 1200))) { g.beginPath(); g.moveTo(PL, Y(c)); g.lineTo(w, Y(c)); g.stroke(); }
    g.setLineDash([]);
    // barres
    g.save(); g.beginPath(); g.rect(PL, 0, w - PL, h - 22); g.clip();
    const vis = [];
    for (let i = Math.max(0, noteAt(v0)); i < S.notes.length && S.notes[i][0] < v1; i++) if (S.notes[i][1] > v0) vis.push(S.notes[i]);
    const bh = row * .8, taken = vis.map(([a, b, c]) => [X(a), Y(c) - bh / 2, Math.max(4, X(b) - X(a) - 1), bh]);
    vis.forEach((o, i) => {
      const [x, y, ww] = taken[i];
      const q = isQt(o[2]);   // un quart de ton reste jaune même pendant qu'il sonne : seul son contour rougit
      g.fillStyle = q ? "#F7C948" : o === on ? "#E63946" : "#F4A261"; g.strokeStyle = q && o === on ? "#E63946" : "#2B1B0E"; g.lineWidth = o === on ? (q ? 4 : 2) : 1;
      g.beginPath(); if (g.roundRect) g.roundRect(x, y, ww, bh, Math.min(4, ww / 2)); else g.rect(x, y, ww, bh); g.fill(); g.stroke();
    });
    // nom de chaque note : dans la barre si elle est assez longue, sinon juste au-dessus ou au-dessous, au premier endroit libre
    g.textAlign = "center"; g.lineJoin = "round";
    const hit = (p, q) => p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3];
    const put = (s, x, y, f, red, halo) => { g.font = `800 ${f}px Cairo, sans-serif`; if (halo) { g.lineWidth = 3; g.strokeStyle = "#FFFDF7"; g.strokeText(s, x, y); } g.fillStyle = red; g.fillText(s, x, y); };
    vis.map((o, i) => [o, taken[i], i]).sort((p, q) => q[1][2] - p[1][2]).forEach(([o, [x, y, ww], i]) => {
      const s = nameOf(o[2]), big = Math.min(15, row * .72); g.font = `800 ${big}px Cairo, sans-serif`;
      const tw = g.measureText(s).width, x0 = Math.max(x, PL), mid = y + bh / 2;
      if (x + ww - x0 >= tw + 6) { put(s, (x0 + x + ww) / 2, mid + 1, big, o === on && !isQt(o[2]) ? "#fff" : "#2B1B0E"); return; }
      const cx = x + ww / 2, up = -bh / 2 - 7, dn = bh / 2 + 8; let best = null;
      place: for (const f of [13, 11]) {
        const fw = tw * f / big;
        for (const dy of [up, dn, up - 13, dn + 13, up - 26, dn + 26, up - 39, dn + 39]) for (const dx of [0, fw * .45, -fw * .45]) {
          const b = [cx + dx - fw / 2, mid + dy - 6, fw, 12];
          if (b[1] < 0 || b[1] + 12 > h - 22) continue;
          if (!best) best = [b, f, dx, dy];
          if (!taken.some((q, k) => k !== i && hit(b, q))) { best = [b, f, dx, dy]; break place; }
        }
      }
      const [b, f, dx, dy] = best; taken.push(b);
      if (Math.abs(dy) > bh / 2 + 9) { g.strokeStyle = "rgba(43,27,14,.55)"; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, mid + Math.sign(dy) * bh / 2); g.lineTo(cx + dx, mid + dy - Math.sign(dy) * 6); g.stroke(); }
      put(s, cx + dx, mid + dy, f, o === on ? "#B71C2C" : "#2B1B0E", true);
    });
    if (t >= v0 && t <= v1) { g.fillStyle = "#E63946"; g.fillRect(X(t) - 1, 0, 2, h); }
    g.restore();
    // clavier à gauche ; la touche à jouer s'allume, les deux voisines pour un quart de ton
    g.textAlign = "right";
    for (let m = S.k0; m <= S.k1; m++) {
      const y = Y(m * 100) - row / 2, k = isBlack(m), d = on ? Math.abs(on[2] / 100 - m) : 9, lit = d < .6;
      g.fillStyle = "#FFFDF7"; g.fillRect(0, y, PL, row);
      if (k) { g.fillStyle = "#2B1B0E"; g.fillRect(0, y, PL - 18, row); }
      if (lit) { g.fillStyle = d > .1 ? "#F7C948" : "#E63946"; g.fillRect(0, y, k ? PL - 18 : PL, row); }
      g.fillStyle = "#2B1B0E"; g.fillRect(k ? PL - 18 : 0, k ? y + row / 2 : y + row - 1, k ? 18 : PL, 1);
      g.font = `${k ? 700 : 800} ${k ? 11 : 13}px Cairo, sans-serif`; g.fillStyle = lit ? (d > .1 ? "#2B1B0E" : "#fff") : k ? "#FFF8EC" : "#2B1B0E";
      g.fillText(nameOf(m * 100), k ? PL - 24 : PL - 6, y + row / 2 + 1);
      if (mod(m, 12) === 0) { g.direction = "ltr"; g.textAlign = "left"; g.font = "700 11px Barlow, sans-serif"; g.fillText(String(m / 12 - 1), 6, y + row / 2 + 1); g.direction = "rtl"; g.textAlign = "right"; }
    }
    g.fillStyle = "#2B1B0E"; g.fillRect(PL - 1, 0, 2, h - 22);
    g.direction = "ltr"; g.fillStyle = "#5C4630"; g.font = "700 11px Barlow, sans-serif"; g.textAlign = "center";
    for (let s = Math.ceil(v0 / st) * st; s < v1; s += st) if (X(s) > PL + 10) g.fillText(fmt(s), X(s), h - 10);
  }

  // glisser pour se déplacer, toucher pour aller à un instant
  function gestures(c, left, sp, from) {
    let drag = null;
    c.addEventListener("pointerdown", (e) => { if (!open) return; drag = { x: e.clientX, v: from(), moved: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener("pointermove", (e) => {
      if (!drag || !open) return;
      const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) drag.moved = true;
      if (drag.moved) { open.follow = false; open.view = Math.max(0, Math.min(maxView(), drag.v - dx / (c.clientWidth - left) * sp())); draw(); }
    });
    c.addEventListener("pointerup", (e) => {
      if (!drag || !open) return; const d = drag; drag = null;
      if (!d.moved) { const x = e.clientX - c.getBoundingClientRect().left; if (x > left) seek(from() + (x - left) / (c.clientWidth - left) * sp()); }
    });
    c.addEventListener("pointercancel", () => { drag = null; });
  }
  gestures(cv, L, () => span, () => open.view);
  gestures(pv, PL, () => pspan, () => (open.follow ? Math.max(0, time() - pspan * .3) : open.view));
  ov.addEventListener("click", (e) => { if (!open) return; const r = ov.getBoundingClientRect(); open.follow = true; seek((e.clientX - r.left) / r.width * open.dur); });
  const zoom = (k) => { span = Math.max(3, Math.min(30, span * k)); draw(); };
  const pzoom = (k) => { pspan = Math.max(2, Math.min(15, pspan * k)); draw(); };
  $("st-pin").addEventListener("click", () => pzoom(1 / 1.4));
  $("st-pout").addEventListener("click", () => pzoom(1.4));
  $("st-in").addEventListener("click", () => zoom(1 / 1.5));
  $("st-outz").addEventListener("click", () => zoom(1.5));
  window.addEventListener("resize", draw);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("labo").hidden && ready) refresh(); });

  window.Stems = { offer, pause: () => { if (track) { pause(); draw(); } }, refresh, get open() { return open; } };
  // premier contact avec le serveur seulement quand le Labo est affiché
  const lab = $("labo"), first = () => { if (!lab.hidden) { ob.disconnect(); refresh(); } };
  const ob = new MutationObserver(first); ob.observe(lab, { attributes: true, attributeFilter: ["hidden"] }); first();
})();
