(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // ---------- Notes ----------
  const FR = ["Do", "Do#", "Ré", "Mib", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "Sib", "Si"];
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  let fr = $("notation").checked;
  // Convention française : La3 = 440 Hz (= A4)
  const name = (m) => {
    const r = Math.round(m), pc = ((r % 12) + 12) % 12, oct = Math.floor(r / 12) - 1;
    return fr ? FR[pc] + (oct - 1) : EN[pc] + oct;
  };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const midiOf = (f) => 69 + 12 * Math.log2(f / 440);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const store = {
    get(k, d) { try { const v = localStorage.getItem("voix:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("voix:" + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  };

  // ---------- Réglages ----------
  const PRESETS = { bar: [45, 64], ten: [48, 69], high: [53, 74] }; // La1–Mi3, Do2–La3, Fa2–Ré4 (notation française)
  const st = {
    preset: store.get("preset", "bar"),
    low: store.get("low", 45),
    high: store.get("high", 64),
    timbre: store.get("timbre", "piano"),
    tempo: store.get("tempo", 80),
    mode: store.get("mode", "call"),
  };

  function fillRange() {
    const lo = $("low"), hi = $("high");
    let a = "", b = "";
    for (let m = 36; m <= 84; m++) {
      a += `<option value="${m}"${m === st.low ? " selected" : ""}>${name(m)}</option>`;
      b += `<option value="${m}"${m === st.high ? " selected" : ""}>${name(m)}</option>`;
    }
    lo.innerHTML = a; hi.innerHTML = b;
  }
  function save() { Object.entries(st).forEach(([k, v]) => store.set(k, v)); }
  $("preset").value = st.preset;
  $("timbre").value = st.timbre;
  $("tempo").value = st.tempo; $("tempo-v").textContent = st.tempo;
  const setMode = (m) => { st.mode = m; $("mode-call").setAttribute("aria-pressed", m === "call"); $("mode-along").setAttribute("aria-pressed", m === "along"); save(); };
  setMode(st.mode);
  fillRange();

  $("preset").addEventListener("change", (e) => { st.preset = e.target.value; [st.low, st.high] = PRESETS[st.preset]; fillRange(); save(); renderStages(); });
  $("low").addEventListener("change", (e) => { st.low = +e.target.value; if (st.high < st.low + 7) { st.high = st.low + 7; } fillRange(); save(); renderStages(); });
  $("high").addEventListener("change", (e) => { st.high = +e.target.value; if (st.high < st.low + 7) { st.low = st.high - 7; } fillRange(); save(); renderStages(); });
  $("timbre").addEventListener("change", (e) => { st.timbre = e.target.value; save(); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; save(); });
  $("mode-call").addEventListener("click", () => setMode("call"));
  $("mode-along").addEventListener("click", () => setMode("along"));
  $("notation").addEventListener("change", (e) => { fr = e.target.checked; fillRange(); renderStages(); });

  // ---------- Exercices ----------
  // kind: notes (offsets en demi-tons) | glide (from → to) | hold (note tenue) | breath | timer
  const STAGES = [
    { t: "Échauffement", d: "Réveiller le corps et le souffle avant la moindre note.", ex: [
      { id: "corps", n: 1, title: "Corps et mâchoire", dur: "2 min", kind: "timer", secs: 120, tags: ["Sans voix"],
        how: ["Roule les épaules vers l'arrière, 5 fois, lentement.", "Masse les joues avec les paumes, du haut vers le bas, bouche entrouverte : la mâchoire pend.", "Bâille en soupirant « haaa » du haut vers le bas, 3 fois.", "Sors la langue 5 secondes, rentre-la, 3 fois."],
        good: "La mâchoire tombe toute seule, les épaules sont basses.", bad: "Tu serres les dents : masse encore 30 secondes." },
      { id: "souffle", n: 2, title: "Respiration : ssss", dur: "3 min", kind: "breath", tags: ["Sans voix", "Souffle"],
        how: ["Debout, une main sur le ventre, l'autre sur les côtes.", "Inspire par le nez pendant 4 temps : le ventre et les côtes s'ouvrent, les épaules ne montent pas.", "Souffle sur « sssss » le plus régulièrement possible. Le guide allonge l'expiration à chaque tour."],
        good: "Le « sss » reste égal du début à la fin.", bad: "Il faiblit à la fin : raccourcis l'expiration, ne vide pas tout." },
      { id: "trille", n: 3, title: "Trilles des lèvres « brrr »", dur: "3 min", kind: "notes", steps: [0, 2, 4, 5, 7, 5, 4, 2, 0], tags: ["Lèvres", "5 notes"],
        how: ["Lèvres souples, fais-les vibrer comme un moteur : « brrrr ».", "Chante les 5 notes sur ce « brrr », sans jamais arrêter la vibration.", "Le modèle monte à chaque répétition jusqu'à ton plafond, puis redescend."],
        good: "Les lèvres vibrent jusqu'en haut sans effort.", bad: "Les lèvres s'arrêtent : pose deux doigts sous les joues pour les soulever, ou fais « rrrr » avec la langue." },
      { id: "paille", n: 4, title: "Paille dans un verre d'eau", dur: "2 min", kind: "glide", from: 0, to: 9, back: true, tags: ["Paille", "Sirène"],
        how: ["Une paille dans un verre d'eau, plongée de 3 à 5 cm.", "Fais « ouuu » dans la paille en suivant la sirène du modèle : on monte, on redescend.", "Les bulles doivent rester régulières, ni tempête ni arrêt."],
        good: "Gorge large, aucune sensation dans la nuque.", bad: "Les bulles explosent : souffle moins fort." },
    ] },
    { t: "Souplesse et résonance", d: "Placer la voix devant, dans le masque, et passer les registres sans cassure.", ex: [
      { id: "mmm", n: 5, title: "Humming « mmm » vers « ma »", dur: "2 min", kind: "notes", steps: [0, 4, 7, 4, 0], tags: ["Bouche fermée", "Résonance"],
        how: ["Lèvres fermées, dents séparées, chante « mmm » sur les 3 notes.", "Cherche le chatouillement sur les lèvres et le nez.", "Sur la dernière répétition, ouvre en « mmmaaa » en gardant ce chatouillement."],
        good: "Ça vibre dans le nez et les lèvres.", bad: "Ça vibre dans la gorge : souris légèrement et pense « plus devant »." },
      { id: "ng", n: 6, title: "Sirène sur « ng »", dur: "2 min", kind: "glide", from: 0, to: 12, back: true, tags: ["« ng »", "Octave"],
        how: ["Fais le son « ng » de « parking » : l'arrière de la langue touche le palais.", "Suis la sirène sur une octave, en montant et en redescendant, très doucement.", "Laisse la voix s'alléger en haut, comme un petit miaulement."],
        good: "La voix passe en haut sans « clac ».", bad: "Elle casse au même endroit : baisse encore le volume à cet endroit précis." },
      { id: "nay", n: 7, title: "« Nè nè nè » (voix mixte)", dur: "2 min", kind: "notes", steps: [0, 4, 7, 12, 7, 4, 0], tags: ["Arpège", "Voix mixte"],
        how: ["Prends un son un peu nasillard et moqueur, comme un enfant qui taquine : « nè nè nè ».", "Chante l'arpège avec ce son, volume petit, bouche peu ouverte.", "En haut, garde le son fin et brillant au lieu de l'élargir."],
        good: "L'aigu sort brillant, presque sans effort.", bad: "Tu cries : moitié moins fort, et garde le « nè » bien nasal." },
    ] },
    { t: "Aigus sans forcer", d: "Monter sans pousser, tenir une note, et chanter les couleurs du rai et du cherqi.", ex: [
      { id: "ou", n: 8, title: "Descente sur « ou »", dur: "2 min", kind: "glide", from: 12, to: 0, back: false, tags: ["Voix de tête", "Descente"],
        how: ["Commence en haut, très doucement, en voix légère sur « ou » (comme un hibou).", "Laisse glisser jusqu'en bas sans changer de son.", "C'est la voix de tête qui descend dans la poitrine : c'est comme ça qu'on construit la voix mixte."],
        good: "Pas de changement brutal en descendant.", bad: "Ça bascule d'un coup : recommence plus lentement, plus doucement." },
      { id: "gue", n: 9, title: "« Gué gué » : quinte et octave", dur: "3 min", kind: "notes", steps: [0, 7, 12, 7, 0], tags: ["Consonne G", "Octave"],
        how: ["Chante « gué » sur chaque note, détaché, petit volume.", "Le « g » ferme les cordes vocales sans les serrer.", "Règle : plus la note monte, plus le volume baisse. Menton droit."],
        good: "L'octave sort nette et petite.", bad: "La tête monte : regarde-toi dans un miroir et garde les yeux à l'horizontale." },
      { id: "hijaz", n: 10, title: "Le hijaz sur « a » (rai et cherqi)", dur: "2 min", kind: "notes", steps: [0, 1, 4, 5, 7, 5, 4, 1, 0], tags: ["Hijaz", "Ton répertoire"],
        how: ["C'est la couleur de la plupart des chansons de ta setlist : seconde courte, puis l'intervalle « oriental ».", "Chante sur « a » fermé (presque « o »), legato, petit volume.", "Prends le temps de bien placer la 2e note : elle est très proche de la première."],
        good: "Les notes sont justes même en douceur.", bad: "La 2e note est trop haute : écoute-la seule deux fois avant de chanter." },
      { id: "messa", n: 11, title: "Tenir une note (messa di voce)", dur: "3 min", kind: "hold", beats: 6, span: 7, tags: ["Note tenue", "Contrôle"],
        how: ["Tiens chaque note 6 temps sur « a ».", "Pars très doux, gonfle un peu au milieu, et reviens très doux.", "La hauteur ne doit pas bouger quand le volume change. Vérifie avec l'accordeur."],
        good: "La note reste droite sur la courbe.", bad: "La note monte quand tu gonfles : gonfle moins, le souffle part trop vite." },
    ] },
    { t: "Récupération", d: "Toujours finir en douceur, surtout après une soirée.", ex: [
      { id: "fin", n: 12, title: "Descentes douces", dur: "2 min", kind: "glide", from: 7, to: 0, back: false, tags: ["« mmm » ou « brrr »", "Fin"],
        how: ["Sur « mmm » ou « brrr », glisse doucement du milieu de ta voix vers le grave.", "Volume très bas, comme un soupir.", "Termine par un grand bâillement et un verre d'eau."],
        good: "La voix est posée, la gorge détendue.", bad: "Ça gratte : silence vocal 30 minutes, de l'eau, pas de raclement." },
    ] },
  ];
  const ALL = STAGES.flatMap((s) => s.ex);

  // ---------- Suivi du jour ----------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  let done = new Set(store.get("done-" + today(), []));
  function updateDone() {
    $("done-n").textContent = `${done.size} / ${ALL.length}`;
    $("done-bar").style.width = (done.size / ALL.length * 100) + "%";
  }

  // Répétitions d'un exercice, de la note de départ jusqu'au plafond
  function reps(ex) {
    const top = ex.kind === "notes" ? Math.max(...ex.steps) : ex.kind === "glide" ? Math.max(ex.from, ex.to) : ex.kind === "hold" ? 0 : 0;
    const lo = ex.kind === "hold" ? st.low + 3 : st.low;
    const hi = st.high - top;
    const up = [];
    const step = ex.kind === "hold" ? 2 : hi - lo > 8 ? 2 : 1; // ton par ton si la tessiture est large
    for (let r = lo; r <= hi; r += step) up.push(r);
    if (up.length && up[up.length - 1] !== hi && hi >= lo) up.push(hi); // toujours finir au plafond
    if (ex.kind === "notes" && up.length > 2) return up.concat(up.slice(0, -1).reverse());
    return up;
  }
  function rangeText(ex) {
    if (ex.kind === "timer" || ex.kind === "breath") return "";
    const r = reps(ex);
    if (!r.length) return `<p class="ex-range warnline">Ta tessiture est trop courte pour cet exercice : baisse la note de départ ou monte le plafond.</p>`;
    const top = ex.kind === "notes" ? Math.max(...ex.steps) : ex.kind === "glide" ? Math.max(ex.from, ex.to) : 0;
    return `<p class="ex-range">De <b>${name(Math.min(...r))}</b> à <b>${name(Math.max(...r) + top)}</b> · ${r.length} répétitions</p>`;
  }

  function renderStages() {
    $("stages").innerHTML = STAGES.map((s, si) => `
      <div class="stage">
        <h3 class="stage-t"><span>Étape ${si + 1}</span>${esc(s.t)}</h3>
        <p class="stage-d">${esc(s.d)}</p>
        <div class="ex-list">${s.ex.map(exCard).join("")}</div>
      </div>`).join("");
    updateDone();
  }
  function exCard(ex) {
    const isDone = done.has(ex.id);
    const playLbl = ex.kind === "timer" ? "▶ Minuteur" : ex.kind === "breath" ? "▶ Guide respiration" : "▶ Jouer le modèle";
    return `<article class="ex card glass${isDone ? " done" : ""}" id="ex-${ex.id}">
      <div class="ex-head">
        <span class="ex-n">${ex.n}</span>
        <div class="ex-tt"><h4>${esc(ex.title)}</h4><p>${esc(ex.dur)} · ${ex.tags.map(esc).join(" · ")}</p></div>
      </div>
      ${rangeText(ex)}
      <ol class="steps">${ex.how.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>
      <div class="feel"><p class="ok"><b>Bon signe</b>${esc(ex.good)}</p><p class="ko"><b>Si ça serre</b>${esc(ex.bad)}</p></div>
      ${ex.kind === "breath" ? `<div class="breath" id="breath" hidden><div class="ring" id="ring"><span id="ring-t">Prêt</span></div><p id="breath-info" class="hint"></p></div>` : ""}
      ${ex.kind === "timer" ? `<p class="timer" id="timer-${ex.id}" hidden>2:00</p>` : ""}
      <div class="actions">
        <button type="button" class="btn btn-solid" data-play="${ex.id}">${playLbl}</button>
        <label class="done-chk"><input type="checkbox" data-done="${ex.id}"${isDone ? " checked" : ""}> Fait aujourd'hui</label>
      </div>
    </article>`;
  }

  // ---------- Audio (même principe que Nabra : sinus + harmoniques) ----------
  let ctx = null, master = null, nodes = [], timers = [], running = null;
  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  const SPEC = { piano: [1, .52, .26, .13, .08], oud: [1, .62, .24, .11, .055] };
  function voice(at, dur, freqFn, sustain) {
    const env = ctx.createGain();
    const atk = st.timbre === "piano" ? .01 : .02;
    env.gain.setValueAtTime(.0001, at);
    env.gain.exponentialRampToValueAtTime(.16, at + atk);
    if (sustain) {
      env.gain.setValueAtTime(.12, at + Math.max(atk + .05, dur - .15));
      env.gain.exponentialRampToValueAtTime(.0008, at + dur);
    } else {
      env.gain.exponentialRampToValueAtTime(st.timbre === "piano" ? .05 : .03, at + Math.min(dur, .35));
      env.gain.exponentialRampToValueAtTime(.0008, at + dur);
    }
    env.connect(master);
    SPEC[st.timbre].forEach((amp, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; freqFn(o.frequency, i + 1);
      g.gain.value = amp / (1 + i * .22);
      o.connect(g).connect(env); o.start(at); o.stop(at + dur + .05);
      nodes.push(o);
    });
  }
  const tone = (m, at, dur, sustain) => voice(at, dur, (f, k) => f.setValueAtTime(hz(m) * k, at), sustain);
  const glide = (m1, m2, at, dur) => voice(at, dur, (f, k) => { f.setValueAtTime(hz(m1) * k, at + .05); f.exponentialRampToValueAtTime(hz(m2) * k, at + dur - .1); }, true);

  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function stopAll() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); nodes = [];
    if (running) { const b = document.querySelector(`[data-play="${running}"]`); if (b) b.textContent = b.dataset.lbl || b.textContent; }
    running = null; target = null;
    $("now-play").hidden = true;
    $("target").textContent = "–";
    document.querySelectorAll(".ex.playing").forEach((e) => e.classList.remove("playing"));
  }
  $("np-stop").addEventListener("click", stopAll);

  function showNow(lbl, m, info) {
    $("now-play").hidden = false;
    $("np-lbl").textContent = lbl;
    $("np-note").textContent = m === null ? "–" : name(m);
    $("np-info").textContent = info;
  }

  // Planifie une séquence ; renvoie sa durée en secondes.
  // events: [{t, d, m, m2?, glide?, sustain?}] relatifs au début
  function schedule(events, t0, label, info, setTarget) {
    events.forEach((e) => {
      if (e.glide) glide(e.m, e.m2, t0 + e.t, e.d); else tone(e.m, t0 + e.t, e.d, e.sustain);
      const delay = (t0 + e.t - ctx.currentTime) * 1000;
      later(Math.max(0, delay), () => { showNow(label, e.m2 !== undefined ? e.m2 : e.m, info); if (setTarget) setTargetNote(e); });
    });
  }
  function targetsOnly(events, t0, info) {
    events.forEach((e) => {
      later(Math.max(0, (t0 + e.t - ctx.currentTime) * 1000), () => { showNow("À toi !", e.m2 !== undefined ? e.m2 : e.m, info); setTargetNote(e); });
    });
  }

  function patternEvents(ex, base, beat) {
    if (ex.kind === "notes") {
      return ex.steps.map((s, i) => ({ t: i * beat, d: (i === ex.steps.length - 1 ? 2 : 1) * beat * .95, m: base + s, sustain: true }));
    }
    if (ex.kind === "glide") {
      const len = Math.max(2.2, Math.abs(ex.to - ex.from) * beat * .45);
      const ev = [{ t: 0, d: len, m: base + ex.from, m2: base + ex.to, glide: true }];
      if (ex.back) ev.push({ t: len, d: len, m: base + ex.to, m2: base + ex.from, glide: true });
      return ev;
    }
    if (ex.kind === "hold") return [{ t: 0, d: ex.beats * beat, m: base, sustain: true }];
    return [];
  }
  const evLen = (ev) => ev.reduce((a, e) => Math.max(a, e.t + e.d), 0);

  function runExercise(ex) {
    audio();
    const r = reps(ex);
    if (!r.length) return;
    const beat = 60 / st.tempo;
    let t = ctx.currentTime + .25;
    r.forEach((base, i) => {
      const ev = patternEvents(ex, base, beat);
      const len = evLen(ev);
      const info = `Répétition ${i + 1} / ${r.length}`;
      if (st.mode === "call") {
        schedule(ev, t, "Écoute", info, false);
        t += len + beat * .5;
        targetsOnly(ev, t, info);
        tone(base, t, .25, false); // petit repère de départ
        t += len + beat;
      } else {
        schedule(ev, t, "Chante", info, true);
        t += len + beat;
      }
    });
    later((t - ctx.currentTime) * 1000 + 100, () => { finish(ex); });
  }
  function finish(ex) {
    stopAll();
    done.add(ex.id); store.set("done-" + today(), [...done]);
    const box = document.querySelector(`[data-done="${ex.id}"]`); if (box) box.checked = true;
    const card = $("ex-" + ex.id); if (card) card.classList.add("done");
    updateDone();
  }

  // Minuteur
  function runTimer(ex) {
    const el = $("timer-" + ex.id); el.hidden = false;
    const end = Date.now() + ex.secs * 1000;
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      if (s <= 0) { el.hidden = true; finish(ex); return; }
      later(250, tick);
    };
    tick();
  }
  // Guide respiration : 5 tours, inspire 4 s, « sss » de 8 à 16 s
  function runBreath(ex) {
    const box = $("breath"), ring = $("ring"), txt = $("ring-t"), info = $("breath-info");
    box.hidden = false;
    let t = 0;
    for (let c = 0; c < 5; c++) {
      const out = 8 + c * 2;
      later(t * 1000, () => { ring.className = "ring in"; ring.style.setProperty("--d", "4s"); txt.textContent = "Inspire"; info.textContent = `Tour ${c + 1} / 5 : inspire par le nez, 4 secondes`; });
      t += 4;
      later(t * 1000, () => { ring.className = "ring out"; ring.style.setProperty("--d", out + "s"); txt.textContent = "ssss…"; info.textContent = `Souffle sur « sss » pendant ${out} secondes, régulier`; });
      t += out;
      later(t * 1000, () => { ring.className = "ring"; txt.textContent = "Pause"; });
      t += 2;
    }
    later(t * 1000, () => { box.hidden = true; finish(ex); });
  }

  $("stages").addEventListener("click", (e) => {
    const b = e.target.closest("[data-play]");
    if (!b) return;
    const id = b.dataset.play, ex = ALL.find((x) => x.id === id);
    if (running === id) { stopAll(); return; }
    stopAll();
    running = id;
    b.dataset.lbl = b.textContent;
    b.textContent = "■ Arrêter";
    $("ex-" + id).classList.add("playing");
    if (ex.kind === "timer") runTimer(ex);
    else if (ex.kind === "breath") runBreath(ex);
    else runExercise(ex);
  });
  $("stages").addEventListener("change", (e) => {
    const c = e.target.closest("[data-done]");
    if (!c) return;
    const id = c.dataset.done;
    if (c.checked) done.add(id); else done.delete(id);
    store.set("done-" + today(), [...done]);
    $("ex-" + id).classList.toggle("done", c.checked);
    updateDone();
  });

  // ---------- Accordeur (YIN, comme dans Nabra) ----------
  let target = null, targetEnd = 0;
  function setTargetNote(e) {
    target = e; targetEnd = performance.now() + e.d * 1000;
    $("target").textContent = name(e.m2 !== undefined ? e.m2 : e.m);
  }
  function yin(buf, sr) {
    const N = buf.length;
    let rms = 0; for (let i = 0; i < N; i++) rms += buf[i] * buf[i];
    if (Math.sqrt(rms / N) < .01) return null;
    const minTau = Math.max(2, Math.floor(sr / 1100)), maxTau = Math.min(Math.floor(sr / 70), Math.floor(N / 2) - 1);
    const diff = new Float32Array(maxTau + 1);
    for (let tau = minTau; tau <= maxTau; tau++) {
      let d = 0; for (let i = 0; i < N - maxTau; i++) { const v = buf[i] - buf[i + tau]; d += v * v; }
      diff[tau] = d;
    }
    const cm = new Float32Array(maxTau + 1);
    let cum = 0, best = 0;
    for (let tau = minTau; tau <= maxTau; tau++) { cum += diff[tau]; cm[tau] = diff[tau] * tau / Math.max(cum, 1e-12); }
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cm[tau] < .12) { while (tau + 1 <= maxTau && cm[tau + 1] < cm[tau]) tau++; best = tau; break; }
    }
    if (!best) { let v = 1; for (let tau = minTau; tau <= maxTau; tau++) if (cm[tau] < v) { v = cm[tau]; best = tau; } if (v > .18) return null; }
    // interpolation parabolique sur la fonction normalisée
    let tau = best;
    if (best > minTau && best < maxTau) {
      const a = cm[best - 1], b = cm[best], c = cm[best + 1], den = a + c - 2 * b;
      if (den > 0) tau = best + (a - c) / (2 * den);
    }
    const f = sr / tau;
    return f >= 70 && f <= 1100 ? midiOf(f) : null;
  }

  let mic = null, an = null, buf = null, hist = [], recent = [];
  $("mic").addEventListener("click", async () => {
    if (mic) { mic.getTracks().forEach((t) => t.stop()); mic = null; $("mic").textContent = "Activer le micro"; $("take-low").disabled = $("take-high").disabled = true; $("tuner-msg").textContent = "Micro coupé."; return; }
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("micro indisponible ici");
      audio();
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const src = ctx.createMediaStreamSource(mic);
      an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
      buf = new Float32Array(an.fftSize);
      $("mic").textContent = "Couper le micro";
      $("take-low").disabled = $("take-high").disabled = false;
      $("tuner-msg").textContent = "Chante un « a » tenu…";
      loop();
    } catch (err) {
      mic = null;
      $("tuner-msg").textContent = "Le micro n'est pas accessible (" + err.message + "). Ouvre le site en ligne et autorise le micro.";
    }
  });

  let lastT = 0;
  function loop() {
    if (!mic) return;
    const now = performance.now();
    if (now - lastT > 60) {
      lastT = now;
      an.getFloatTimeDomainData(buf);
      const m = yin(buf, ctx.sampleRate);
      if (m !== null) recent.push([now, m]);
      recent = recent.filter((p) => now - p[0] < 1600);
      const last5 = recent.slice(-5).map((p) => p[1]).sort((a, b) => a - b);
      const sm = last5.length >= 3 ? last5[Math.floor(last5.length / 2)] : null;
      hist.push([now, m === null ? null : sm, target && now < targetEnd ? targetMidi(now) : null]);
      hist = hist.filter((p) => now - p[0] < 8000);
      showYou(sm, m !== null);
      drawTrace(now);
    }
    requestAnimationFrame(loop);
  }
  function targetMidi(now) {
    if (!target) return null;
    if (target.m2 === undefined) return target.m;
    const p = 1 - Math.max(0, Math.min(1, (targetEnd - now) / (target.d * 1000)));
    return target.m + (target.m2 - target.m) * p;
  }
  let holdMsg = 0;
  function say(t) { $("tuner-msg").textContent = t; holdMsg = performance.now() + 3000; }
  function showYou(m, voiced) {
    const needle = $("needle");
    if (!voiced || m === null) { $("you").textContent = "–"; needle.style.opacity = .25; return; }
    $("you").textContent = name(m);
    const ref = target && performance.now() < targetEnd ? targetMidi(performance.now()) : Math.round(m);
    let c = (m - ref) * 100; c = Math.max(-100, Math.min(100, c));
    needle.style.opacity = 1;
    needle.style.left = (50 + c / 2) + "%";
    needle.classList.toggle("ok", Math.abs(c) < 25);
    if (performance.now() < holdMsg) return;
    if (target && performance.now() < targetEnd) {
      $("tuner-msg").textContent = Math.abs(c) < 25 ? "Juste ✓" : c > 0 ? "Un peu trop haut" : "Un peu trop bas";
    } else {
      $("tuner-msg").textContent = `${name(m)} ${c > 0 ? "+" : ""}${Math.round(c)} cents`;
    }
  }
  function drawTrace(now) {
    const cv = $("trace"), W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== W * 2) { cv.width = W * 2; cv.height = H * 2; }
    const g = cv.getContext("2d");
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    const lo = st.low - 3, hi = st.high + 3;
    const y = (m) => H - 8 - (m - lo) / (hi - lo) * (H - 16);
    const x = (t) => W - (now - t) / 8000 * W;
    g.font = "11px Barlow, sans-serif"; g.fillStyle = "#5C4630";
    for (let m = Math.ceil(lo); m <= hi; m++) {
      if (((m % 12) + 12) % 12 !== 0 && ((m % 12) + 12) % 12 !== 7) continue;
      g.strokeStyle = "rgba(43,27,14,.15)"; g.beginPath(); g.moveTo(34, y(m)); g.lineTo(W, y(m)); g.stroke();
      g.fillText(name(m), 2, y(m) + 4);
    }
    const line = (idx, color, w) => {
      g.strokeStyle = color; g.lineWidth = w; g.lineCap = "round"; g.beginPath();
      let pen = false;
      hist.forEach((p) => { const v = p[idx]; if (v === null) { pen = false; return; } if (!pen) { g.moveTo(x(p[0]), y(v)); pen = true; } else g.lineTo(x(p[0]), y(v)); });
      g.stroke();
    };
    line(2, "rgba(247,201,72,.9)", 8);
    line(1, "#E63946", 3);
  }

  function stableNote() {
    const vals = recent.filter((p) => performance.now() - p[0] < 1500).map((p) => p[1]).sort((a, b) => a - b);
    if (vals.length < 8) return null;
    return Math.round(vals[Math.floor(vals.length / 2)]);
  }
  $("take-low").addEventListener("click", () => {
    const m = stableNote();
    if (m === null) { say("Pas assez de son : tiens la note 2 secondes, puis réessaie."); return; }
    st.low = Math.min(m + 2, st.high - 7); fillRange(); save(); renderStages();
    say(`Grave noté : ${name(m)}. Départ des exercices réglé sur ${name(st.low)}.`);
  });
  $("take-high").addEventListener("click", () => {
    const m = stableNote();
    if (m === null) { say("Pas assez de son : tiens la note 2 secondes, puis réessaie."); return; }
    st.high = Math.max(m, st.low + 7); fillRange(); save(); renderStages();
    say(`Plafond réglé sur ${name(st.high)}.`);
  });

  renderStages();
  window.addEventListener("resize", () => { if (!mic) drawTrace(performance.now()); });
  drawTrace(performance.now());
})();
