(async () => {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // ---------- النغمات (نفس تسمية «نبرة») ----------
  const AR = ["دو", "دو دييز", "ري", "مي بيمول", "مي", "فا", "فا دييز", "صول", "لا بيمول", "لا", "سي بيمول", "سي"];
  const EN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  let ar = $("notation").checked;
  const name = (m) => {
    const r = Math.round(m), pc = ((r % 12) + 12) % 12, oct = Math.floor(r / 12) - 1;
    return ar ? `${AR[pc]} ${oct}` : EN[pc] + oct;
  };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const midiOf = (f) => 69 + 12 * Math.log2(f / 440);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- الحفظ: على الخادم إن وُجد (يبقى حتى لو تغيّر العنوان)، وإلا في المتصفّح ----------
  const API = "api/voix/";
  const remote = { on: false, state: {}, timer: 0 };
  const localKeys = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("voix:")) o[k.slice(5)] = JSON.parse(localStorage.getItem(k)); } } catch (e) { /* */ } return o; };
  function pushState(now) {
    clearTimeout(remote.timer);
    const send = () => fetch(API + "state", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(remote.state), keepalive: true }).catch(() => {});
    if (now) send(); else remote.timer = setTimeout(send, 500);
  }
  // Code d'accès : demandé une fois par appareil (le serveur garde un cookie un an)
  function askCode() {
    return new Promise((resolve) => {
      const box = document.createElement("div");
      box.className = "gate";
      box.innerHTML = `<form class="gate-card paper" dir="rtl">
          <h2>🔒 رمز الدخول</h2>
          <p>أدخل الرمز لتصل إلى نوع صوتك ونتائجك وتسجيلاتك المحفوظة على خادمك. يُطلب مرّة واحدة على هذا الجهاز.</p>
          <input type="password" id="gate-code" autocomplete="current-password" aria-label="رمز الدخول" required>
          <p class="gate-err" id="gate-err" aria-live="polite"></p>
          <div class="actions"><button type="submit" class="btn btn-solid">دخول</button>
          <button type="button" class="btn btn-link" id="gate-skip">متابعة بدون حفظ</button></div>
        </form>`;
      document.body.appendChild(box);
      const inp = box.querySelector("#gate-code"), err = box.querySelector("#gate-err");
      inp.focus();
      box.querySelector("#gate-skip").addEventListener("click", () => { box.remove(); resolve(false); });
      box.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        err.textContent = "…";
        try {
          const r = await fetch(API + "login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: inp.value }) });
          if (r.ok) { box.remove(); resolve(true); return; }
          err.textContent = r.status === 429 ? "محاولات كثيرة: انتظر ربع ساعة ثم أعِد." : "الرمز غير صحيح.";
          inp.select();
        } catch (x) { err.textContent = "الخادم لا يجيب. أعِد المحاولة."; }
      });
    });
  }
  async function remoteInit() {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 3500);
      let r = await fetch(API + "state", { signal: ctl.signal, cache: "no-store" });
      clearTimeout(to);
      if (r.status === 401) {
        if (!(await askCode())) { remote.skipped = true; return; }
        r = await fetch(API + "state", { cache: "no-store" });
      }
      if (!r.ok) return;
      const j = await r.json();
      if (!j || !j.ok) return;
      remote.on = true;
      remote.state = j.state || {};
      if (!Object.keys(remote.state).length) { remote.state = localKeys(); if (Object.keys(remote.state).length) pushState(true); }
    } catch (e) { /* pas de serveur (GitHub Pages) : le navigateur seulement */ }
  }
  window.addEventListener("pagehide", () => { if (remote.on && remote.timer) pushState(true); });
  const store = {
    get(k, d) {
      if (remote.on) return k in remote.state ? remote.state[k] : d;
      try { const v = localStorage.getItem("voix:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set(k, v) {
      try { localStorage.setItem("voix:" + k, JSON.stringify(v)); } catch (e) { /* التخزين غير متاح */ }
      if (remote.on) { remote.state[k] = v; pushState(); }
    },
  };
  await remoteInit();
  const where = $("save-where");
  if (where) where.innerHTML = remote.on
    ? "👤 <b>ملفّ أنس</b> · 💾 كل شيء محفوظ على خادمك: نوع صوتك، إعداداتك، نتائج التمارين وتسجيلاتك. تجدها حتى لو تغيّر عنوان الموقع أو غيّرت الجهاز."
    : remote.skipped ? "💾 بدون رمز الدخول: لا شيء يُحفظ على الخادم في هذه الزيارة. أعِد تحميل الصفحة لإدخال الرمز."
    : "💾 الحفظ في هذا المتصفّح فقط (الموقع بدون خادم): استعمل دائماً نفس الجهاز ونفس العنوان.";

  // ---------- أنواع الأصوات (مدى نموذجي، و«مريح» للتمارين) ----------
  const TYPES = [
    { id: "bass", ar: "باص", sex: "m", low: 40, high: 64, speak: 41.5, comfy: [41, 60], desc: "أعمق صوت رجالي: دافئ وقويّ في القرار، والطبقات العالية تتطلّب صبراً." },
    { id: "bari", ar: "باريتون", sex: "m", low: 43, high: 67, speak: 45, comfy: [45, 64], desc: "الصوت الرجالي الأكثر انتشاراً، بين الباص والتينور. أغلب مغنّي البوب والراي في هذه المنطقة." },
    { id: "ten", ar: "تينور", sex: "m", low: 48, high: 71, speak: 48.5, comfy: [48, 69], desc: "صوت رجالي عالٍ ولامع، يصل إلى الطبقات العالية بسهولة أكبر." },
    { id: "alto", ar: "ألتو", sex: "f", low: 53, high: 77, speak: 53, comfy: [53, 72], desc: "أعمق صوت نسائي: ممتلئ ودافئ في الوسط والقرار." },
    { id: "mezzo", ar: "ميتزو سوبرانو", sex: "f", low: 57, high: 81, speak: 55.5, comfy: [56, 76], desc: "صوت نسائي متوسط، أغنى في الوسط من السوبرانو." },
    { id: "sop", ar: "سوبرانو", sex: "f", low: 60, high: 84, speak: 57.5, comfy: [60, 79], desc: "أعلى صوت نسائي: خفيف ولامع في الطبقات العالية." },
  ];
  const byId = (id) => TYPES.find((t) => t.id === id);

  // ---------- الإعدادات ----------
  const st = {
    preset: store.get("preset2", "bari"),
    low: store.get("low", 45),
    high: store.get("high", 64),
    timbre: store.get("timbre3", "piano"),
    tempo: store.get("tempo", 80),
    mode: store.get("mode", "call"),
    stretch: store.get("stretch", 2),
    exhale: store.get("exhale", 10),
  };
  if (!byId(st.preset)) st.preset = "bari";
  function save() {
    store.set("preset2", st.preset); store.set("low", st.low); store.set("high", st.high);
    store.set("timbre3", st.timbre); store.set("tempo", st.tempo); store.set("mode", st.mode); store.set("stretch", st.stretch); store.set("exhale", st.exhale);
  }
  function fillRange() {
    let a = "", b = "";
    for (let m = 36; m <= 86; m++) {
      a += `<option value="${m}"${m === st.low ? " selected" : ""}>${name(m)}</option>`;
      b += `<option value="${m}"${m === st.high ? " selected" : ""}>${name(m)}</option>`;
    }
    $("low").innerHTML = a; $("high").innerHTML = b;
  }
  $("preset").value = st.preset;
  $("timbre").value = st.timbre;
  $("stretch").value = st.stretch;
  $("stretch").addEventListener("change", (e) => { st.stretch = +e.target.value; save(); renderStages(); });
  $("tempo").value = st.tempo; $("tempo-v").textContent = st.tempo;
  const setMode = (m) => { st.mode = m; $("mode-call").setAttribute("aria-pressed", m === "call"); $("mode-along").setAttribute("aria-pressed", m === "along"); save(); };
  setMode(st.mode);
  fillRange();

  $("preset").addEventListener("change", (e) => { st.preset = e.target.value; [st.low, st.high] = byId(st.preset).comfy; fillRange(); save(); renderStages(); });
  $("low").addEventListener("change", (e) => { st.low = +e.target.value; if (st.high < st.low + 7) st.high = st.low + 7; fillRange(); save(); renderStages(); });
  $("high").addEventListener("change", (e) => { st.high = +e.target.value; if (st.high < st.low + 7) st.low = st.high - 7; fillRange(); save(); renderStages(); });
  $("timbre").addEventListener("change", (e) => { st.timbre = e.target.value; save(); renderStages(); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; save(); });
  $("mode-call").addEventListener("click", () => setMode("call"));
  $("mode-along").addEventListener("click", () => setMode("along"));
  $("notation").addEventListener("change", (e) => { ar = e.target.checked; fillRange(); renderStages(); showVT(); });

  // ---------- التمارين ----------
  const STAGES = [
    { t: "الإحماء", d: "إيقاظ الجسم والنَّفَس قبل أيّ نغمة.", ex: [
      { id: "corps", n: 1, title: "الجسم والفكّ", dur: "2 د", kind: "timer", secs: 120, tags: ["بدون صوت"],
        how: ["دحرج كتفيك إلى الخلف ببطء، 5 مرات.", "دلّك خدّيك براحتي يديك من الأعلى إلى الأسفل والفم مفتوح قليلاً: يتدلّى الفكّ وحده.", "تثاءب وأنت تتنهّد «هااا» من الأعلى إلى الأسفل، 3 مرات.", "أخرج لسانك 5 ثوانٍ ثم أدخله، 3 مرات."],
        good: "الفكّ يسقط وحده والكتفان منخفضان.", bad: "تضغط على أسنانك: دلّك 30 ثانية أخرى." },
      { id: "souffle", n: 2, title: "التنفّس 4-7-10", dur: "3 د", kind: "breath", tags: ["بدون صوت", "النَّفَس"],
        how: ["قف أو اجلس مستقيماً، يد على البطن والأخرى على الأضلاع.", "شهيق من الأنف 4 ثوانٍ: ينفتح البطن والأضلاع، ولا يرتفع الكتفان.", "احبس النَّفَس 7 ثوانٍ دون شدّ الحلق: الصدر مفتوح والكتفان مسترخيان.", "ازفر على «سسسس» بانتظام: 10 ثوانٍ، ثم 12 أو 15 عندما يصبح ذلك سهلاً."],
        good: "«السين» ثابت حتى آخر ثانية.", bad: "يضعف في النهاية أو تشعر بدوخة: عُد إلى 10 ثوانٍ وتنفّس بشكل عادي بين الدورات." },
      { id: "trille", n: 3, title: "اهتزاز الشفاه «بررر»", dur: "3 د", kind: "notes", steps: [0, 2, 4, 5, 7, 5, 4, 2, 0], tags: ["الشفاه", "5 نغمات"],
        how: ["شفاه مرتخية، اجعلها تهتزّ مثل محرّك: «بررررر».", "غنِّ النغمات الخمس على هذا «البررر» دون أن يتوقّف الاهتزاز.", "يصعد النموذج في كل تكرار حتى سقفك، ثم ينزل."],
        good: "الشفاه تهتزّ حتى الأعلى بلا جهد.", bad: "تتوقّف الشفاه: ضع إصبعين تحت الخدّين لرفعهما، أو اجعلها «ررر» باللسان." },
      { id: "paille", n: 4, title: "القشّة في كأس ماء", dur: "2 د", kind: "glide", from: 0, to: 9, back: true, tags: ["قشّة", "صفّارة"],
        how: ["قشّة في كأس ماء، مغمورة من 3 إلى 5 سم.", "قل «أوووو» في القشّة متّبعاً صفّارة النموذج: نصعد ثم ننزل.", "يجب أن تبقى الفقاعات منتظمة: لا عاصفة ولا توقّف."],
        good: "الحلق واسع ولا إحساس في الرقبة.", bad: "الفقاعات تنفجر: انفخ بقوّة أقلّ." },
    ] },
    { t: "المرونة والرنين", d: "وضع الصوت في الأمام، في «القناع»، وعبور المناطق دون انكسار.", ex: [
      { id: "mmm", n: 5, title: "الهمهمة «مممم» نحو «ما»", dur: "2 د", kind: "notes", steps: [0, 4, 7, 4, 0], tags: ["فم مغلق", "رنين"],
        how: ["الشفاه مغلقة والأسنان منفصلة، غنِّ «مممم» على النغمات الثلاث.", "ابحث عن الدغدغة في الشفاه والأنف.", "في آخر تكرار، افتح إلى «ممماااا» مع الحفاظ على تلك الدغدغة."],
        good: "الاهتزاز في الأنف والشفاه.", bad: "الاهتزاز في الحلق: ابتسم قليلاً وفكّر «إلى الأمام أكثر»." },
      { id: "ng", n: 6, title: "صفّارة على «نغ»", dur: "2 د", kind: "glide", from: 0, to: 12, back: true, tags: ["«نغ»", "أوكتاف"],
        how: ["انطق «نغ» كما في آخر كلمة «parking»: مؤخّرة اللسان تلامس سقف الحلق.", "اتبع الصفّارة على أوكتاف كامل، صعوداً ونزولاً، بهدوء شديد.", "دع الصوت يخفّ في الأعلى، مثل مواء قطّ صغير."],
        good: "يعبر الصوت إلى الأعلى بلا «طقّة».", bad: "ينكسر في المكان نفسه: اخفض الصوت أكثر في تلك النقطة بالضبط." },
      { id: "nay", n: 7, title: "«نيه نيه نيه» (الصوت المختلط)", dur: "2 د", kind: "notes", steps: [0, 4, 7, 12, 7, 4, 0], tags: ["أربيج", "صوت مختلط"],
        how: ["خذ صوتاً أنفياً ومشاكساً قليلاً، مثل طفل يغيظ صاحبه: «نيه نيه نيه».", "غنِّ الأربيج بهذا الصوت، بحجم صغير والفم قليل الانفتاح.", "في الأعلى، حافظ على الصوت رفيعاً ولامعاً بدل أن توسّعه."],
        good: "تخرج النغمة العالية لامعة وشبه بلا جهد.", bad: "أنت تصرخ: نصف القوّة، وأبقِ «نيه» أنفياً." },
    ] },
    { t: "الطبقات العالية بلا ضغط", d: "الصعود دون دفع، تثبيت النغمة، وألوان الراي والشرقي.", ex: [
      { id: "ou", n: 8, title: "النزول على «أوو»", dur: "2 د", kind: "glide", from: 12, to: 0, back: false, tags: ["صوت الرأس", "نزول"],
        how: ["ابدأ من الأعلى بهدوء شديد، بصوت خفيف على «أوو» مثل البومة.", "انزلق حتى الأسفل دون تغيير الصوت.", "هذا صوت الرأس ينزل إلى الصدر: هكذا يُبنى الصوت المختلط."],
        good: "لا تغيير مفاجئ أثناء النزول.", bad: "ينقلب فجأة: أعِد ببطء وهدوء أكثر." },
      { id: "gue", n: 9, title: "«گي گي»: الخامسة والأوكتاف", dur: "3 د", kind: "notes", steps: [0, 7, 12, 7, 0], tags: ["حرف «گ»", "أوكتاف"],
        how: ["غنِّ «گي» على كل نغمة، متقطّعة وبحجم صغير.", "حرف «گ» يغلق الأحبال الصوتية دون أن يشدّها.", "القاعدة: كلما صعدت النغمة انخفض الحجم. الذقن مستقيم."],
        good: "يخرج الأوكتاف نظيفاً وصغيراً.", bad: "يرتفع الرأس: انظر في المرآة وأبقِ عينيك على مستوى الأفق." },
      { id: "hijaz", n: 10, title: "جنس الحجاز على «آ» (الراي والشرقي)", dur: "2 د", kind: "notes", steps: [0, 1, 4, 5, 7, 5, 4, 1, 0], tags: ["حجاز", "أغانيك"],
        how: ["هذا لون أغلب أغاني قائمتك: ثانية صغيرة ثم المسافة «الشرقية».", "غنِّ على «آ» مضمومة قريبة من «أو»، موصولة وبحجم صغير.", "خذ وقتك لتضع النغمة الثانية بدقّة: إنها قريبة جداً من الأولى."],
        good: "النغمات صحيحة حتى بهدوء.", bad: "النغمة الثانية عالية جداً: استمع إليها وحدها مرتين قبل الغناء." },
      { id: "messa", n: 11, title: "تثبيت النغمة (ميسّا دي فوتشي)", dur: "3 د", kind: "hold", beats: 6, tags: ["نغمة ممدودة", "تحكّم"],
        how: ["ثبّت كل نغمة 6 عدّات على «آ».", "ابدأ هادئاً جداً، كبّر قليلاً في الوسط، ثم عُد هادئاً جداً.", "يجب ألا تتغيّر الطبقة عندما يتغيّر الحجم. تحقّق بالمُدوزِن."],
        good: "النغمة تبقى مستقيمة على المنحنى.", bad: "ترتفع النغمة عندما تكبّر: كبّر أقلّ، فالنَّفَس يخرج بسرعة." },
    ] },
    { t: "الاسترجاع", d: "اختم دائماً بهدوء، خاصّة بعد سهرة.", ex: [
      { id: "fin", n: 12, title: "نزول هادئ", dur: "2 د", kind: "glide", from: 7, to: 0, back: false, tags: ["«مممم» أو «بررر»", "الختام"],
        how: ["على «مممم» أو «بررر»، انزلق بهدوء من وسط صوتك نحو القرار.", "حجم منخفض جداً، مثل تنهيدة.", "اختم بتثاؤب كبير وكأس ماء."],
        good: "الصوت مرتاح والحلق مسترخٍ.", bad: "يوجد خدش: صمت صوتيّ 30 دقيقة، ماء، ولا تتنحنح." },
    ] },
  ];
  const ALL = STAGES.flatMap((s) => s.ex);

  // ---------- متابعة اليوم ----------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const done = new Set(store.get("done-" + today(), []));
  function updateDone() {
    $("done-n").textContent = `${done.size} / ${ALL.length}`;
    $("done-bar").style.width = (done.size / ALL.length * 100) + "%";
  }

  const topOf = (ex) => ex.kind === "notes" ? Math.max(...ex.steps) : ex.kind === "glide" ? Math.max(ex.from, ex.to) : 0;
  // Toutes les marches de l'exercice : on monte jusqu'au plafond (+ dépassement choisi), puis on redescend.
  // Au moins 5 marches en montée : si la place manque, on part un peu plus bas.
  function reps(ex) {
    const top = topOf(ex);
    let hi = st.high + st.stretch - top;
    let lo = ex.kind === "hold" ? st.low + 3 : st.low;
    if (hi - lo < 4) lo = Math.max(st.low - 4, hi - 4);
    if (hi < lo) hi = lo;
    const step = hi - lo > (ex.kind === "hold" ? 6 : 10) ? 2 : 1;
    const up = [];
    for (let r = lo; r <= hi; r += step) up.push(r);
    if (up[up.length - 1] !== hi) up.push(hi);
    if (ex.id === "fin") return up.slice().reverse(); // récupération : on ne fait que descendre
    return up.length > 1 ? up.concat(up.slice(0, -1).reverse()) : up;
  }
  function rangeText(ex) {
    if (ex.kind === "timer" || ex.kind === "breath") return "";
    const r = reps(ex), top = Math.max(...r) + topOf(ex), over = top - st.high;
    const short = topOf(ex) >= 12 && st.high - st.low < 14;
    return `<p class="ex-range">من <b>${name(Math.min(...r))}</b> إلى <b>${name(top)}</b>${over > 0 ? ` <span class="over">(+${over} فوق السقف)</span>` : ""} · ${r.length} تكرارات، ${ex.id === "fin" ? "نزولاً فقط" : "صعوداً ثم نزولاً"}</p>` +
      (short ? `<p class="ex-range warnline">مداك المضبوط أقصر من أوكتاف ونصف، فهذا التمرين يصعد قليلاً فقط. أعِد «ما نوع صوتك؟» أو ارفع السقف.</p>` : "");
  }
  function lastText(ex) {
    const l = store.get("last-" + ex.id, null);
    if (!l) return "";
    const cls = l.score >= 70 ? "good" : l.score >= 45 ? "mid" : "low";
    return `<p class="ex-last ${cls}">آخر مرة (${esc(l.date)}): <b>${l.score}%</b> نغمات صحيحة${l.strain ? ` · ${l.strain} علامات ضغط` : " · بلا علامات ضغط"}</p>`;
  }
  // Réglages propres à chaque exercice : instrument et vitesse (sinon les valeurs par défaut)
  const exSet = (ex) => Object.assign({ inst: st.timbre, tempo: st.tempo }, store.get("exset-" + ex.id, {}));
  const setExSet = (id, patch) => { const ex = ALL.find((x) => x.id === id); store.set("exset-" + id, Object.assign(exSet(ex), patch)); };
  const MUSICAL = (ex) => ["notes", "glide", "hold"].includes(ex.kind);
  function exSetHTML(ex) {
    if (!MUSICAL(ex)) return "";
    const c = exSet(ex);
    return `<div class="ex-set">
        <div class="field">الآلة
          <div class="seg" role="group" aria-label="الآلة">${Object.keys(Inst.NAMES).map((k) => `<button type="button" data-xinst="${k}" data-ex="${ex.id}" aria-pressed="${c.inst === k}">${Inst.NAMES[k]}</button>`).join("")}</div>
        </div>
        <label class="field">السرعة <span class="out-v" data-tempo-v="${ex.id}">${c.tempo}</span>
          <input type="range" min="40" max="140" step="5" value="${c.tempo}" data-xtempo="${ex.id}" aria-label="السرعة">
        </label>
      </div>`;
  }

  // آخر نتيجة وأفضل نتيجة لكل تمرين (من السجلّ): تبقى ظاهرة حتى التسجيل التالي
  let LAST = {}, BEST = {};
  async function loadLast() {
    LAST = {}; BEST = {};
    (await J.all()).forEach((e) => {
      if (!LAST[e.exId]) LAST[e.exId] = e;
      if (!BEST[e.exId] || e.score > BEST[e.exId].score) BEST[e.exId] = e;
    });
  }
  function bestLine(ex) {
    const b = BEST[ex.id];
    if (!b) return "";
    const l = LAST[ex.id];
    return `<p class="ex-best"><span class="trophy">🏆</span> أفضل نتيجة: <b>${b.score}%</b> <small>(${esc(String(b.date).split(" ")[0])})</small>${l && l !== b ? ` · آخر مرة: <b>${l.score}%</b>` : l === b ? " · وهي آخر نتيجة 🎉" : ""}</p>`;
  }
  // Respiration : pas de micro, on garde la durée du souffle et les cycles faits
  function breathLine() {
    const last = store.get("breath-last", null), best = store.get("breath-best", null);
    if (!last) return "";
    return `<p class="ex-best"><span class="trophy">🏆</span> أفضل: زفير <b>${best.exhale} ث</b> على <b>${best.cycles}/6</b> دورات <small>(${esc(best.date)})</small> · آخر مرة: زفير ${last.exhale} ث، ${last.cycles}/6 دورات <small>(${esc(last.date)})</small></p>`;
  }
  function lastBlock(ex) {
    const e = LAST[ex.id];
    if (!e) return lastText(ex);
    return `<details class="ex-rep" open>
        <summary><span class="rp-score sm ${scoreCls(e.score)}">${e.score}%</span><b>آخر نتيجة</b><span>${esc(e.date)}${e.obs.length ? ` · ${e.obs.length} ملاحظات` : " · بلا ملاحظات"}</span></summary>
        ${reportHTML(e)}
        <p class="hint">تبقى هذه النتيجة هنا حتى تسجّل هذا التمرين مرّة أخرى.</p>
      </details>`;
  }
  function renderStages() {
    $("stages").innerHTML = STAGES.map((s, si) => `
      <div class="stage">
        <h3 class="stage-t"><span>المرحلة ${si + 1}</span>${esc(s.t)}</h3>
        <p class="stage-d">${esc(s.d)}</p>
        <div class="ex-list">${s.ex.map(exCard).join("")}</div>
      </div>`).join("");
    updateDone();
  }
  function exCard(ex) {
    const isDone = done.has(ex.id);
    const lbl = ex.kind === "timer" ? "▶ المؤقّت" : ex.kind === "breath" ? "▶ مرشد التنفّس" : "▶ شغّل النموذج";
    return `<article class="ex card glass${isDone ? " done" : ""}" id="ex-${ex.id}">
      <div class="ex-head">
        <span class="ex-n">${ex.n}</span>
        <div class="ex-tt"><h4>${esc(ex.title)}</h4><p>${esc(ex.dur)} · ${ex.tags.map(esc).join(" · ")}</p></div>
      </div>
      ${rangeText(ex)}
      <ol class="steps">${ex.how.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>
      <div class="feel"><p class="ok"><b>علامة جيّدة</b>${esc(ex.good)}</p><p class="ko"><b>إذا شعرت بشدّ</b>${esc(ex.bad)}</p></div>
      ${ex.kind === "breath" ? `<div class="two breath-set">
          <label class="field">الزفير <select data-exhale>${[10, 12, 15].map((v) => `<option value="${v}"${v === st.exhale ? " selected" : ""}>${v} ثانية</option>`).join("")}</select></label>
          <p class="hint">4 شهيق · 7 حبس · ${st.exhale} زفير · 6 دورات</p>
        </div><div class="breath" id="breath" hidden><div class="ring" id="ring"><span id="ring-t">استعدّ</span></div><p id="breath-info" class="hint"></p></div>` : ""}
      ${ex.kind === "timer" ? `<p class="timer" id="timer-${ex.id}" hidden>2:00</p>` : ""}
      ${ex.kind === "breath" ? breathLine() : bestLine(ex)}
      ${exSetHTML(ex)}
      ${lastBlock(ex)}
      <div class="actions">
        <button type="button" class="btn btn-solid" data-play="${ex.id}" data-lbl="${lbl}">${lbl}</button>
        <label class="done-chk"><input type="checkbox" data-done="${ex.id}"${isDone ? " checked" : ""}> تمّ اليوم</label>
      </div>
    </article>`;
  }

  // ---------- الصوت (نفس مبدأ «نبرة»: موجات جيبية + توافقيات) ----------
  let ctx = null, master = null, nodes = [], timers = [], running = null;
  let breathRun = null;
  function audio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  // Sons : les instruments de « Nabra » (instruments.js), choisis pour chaque exercice
  let curInst = "piano";
  const tone = (m, at, dur, sustain) => { Inst.init(ctx, master); if (sustain) Inst.sustain(curInst, m, at, dur); else Inst.note(curInst, m, at, dur); };
  const glide = (m1, m2, at, dur) => { Inst.init(ctx, master); Inst.slide(curInst, m1, m2, at, dur); };

  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
  function stopAll() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach((o) => { try { o.stop(); } catch (e) { /* متوقّف أصلاً */ } }); nodes = [];
    if (window.Inst) Inst.stop();
    if (breathRun) saveBreath();
    document.querySelectorAll("[data-play]").forEach((b) => { b.textContent = b.dataset.lbl; });
    running = null; target = null; rep = null;
    $("now-play").hidden = true;
    $("target").textContent = "–";
    document.querySelectorAll(".ex.playing").forEach((e) => e.classList.remove("playing"));
    const br = $("breath"); if (br) br.hidden = true;
    document.querySelectorAll(".timer").forEach((t) => { t.hidden = true; });
  }
  $("np-stop").addEventListener("click", () => abortSession());

  function showNow(lbl, m, info) {
    $("now-play").hidden = false;
    $("np-lbl").textContent = lbl;
    $("np-note").textContent = m === null ? "–" : name(m);
    $("np-info").textContent = info;
  }
  const endNote = (e) => (e.m2 !== undefined ? e.m2 : e.m);
  function schedule(events, t0, label, info, setT) {
    events.forEach((e) => {
      if (e.glide) glide(e.m, e.m2, t0 + e.t, e.d); else tone(e.m, t0 + e.t, e.d, e.sustain);
      later(Math.max(0, (t0 + e.t - ctx.currentTime) * 1000), () => { showNow(label, endNote(e), info); if (setT) setTargetNote(e); });
    });
  }
  function targetsOnly(events, t0, info) {
    events.forEach((e) => {
      later(Math.max(0, (t0 + e.t - ctx.currentTime) * 1000), () => { showNow("دورك!", endNote(e), info); setTargetNote(e); });
    });
  }
  function patternEvents(ex, base, beat) {
    if (ex.kind === "notes") return ex.steps.map((s, i) => ({ t: i * beat, d: (i === ex.steps.length - 1 ? 2 : 1) * beat * .95, m: base + s, sustain: true }));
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

  async function runExercise(ex) {
    audio();
    const r = reps(ex);
    if (!r.length) { stopAll(); return; }
    const cfg = exSet(ex);
    curInst = cfg.inst;
    Inst.init(ctx, master);
    if (curInst === "piano") {
      $("np-fb").textContent = "جارٍ تحميل أصوات البيانو…";
      $("now-play").hidden = false;
      const ok = await Inst.preload("piano");
      if (running !== ex.id) return;
      if (!ok) { curInst = "oud"; $("np-fb").textContent = "تعذّر تحميل البيانو: سأعزف بالعود."; }
    }
    sess = { ex, results: [], strainRun: 0, base: null, n: r.length, rec: null, chunks: [] };
    $("report").hidden = true;
    $("np-reps").innerHTML = "";
    $("np-fb").textContent = mic ? "استمع أولاً، ثم غنِّ عندما يظهر «دورك!»." : "جارٍ تشغيل الميكروفون… ضع السمّاعات لتحصل على تقييم دقيق.";
    if (mic) startRec(sess);
    else startMic().then((ok) => { if (!ok) $("np-fb").textContent = "بدون ميكروفون: التمرين يعمل، لكن بلا تقييم ولا تسجيل. افتح الموقع المنشور واسمح بالميكروفون."; else if (sess) { $("np-fb").textContent = "الميكروفون جاهز. استمع، ثم غنِّ عندما يظهر «دورك!»."; startRec(sess); } });
    const beat = 60 / cfg.tempo;
    let t = ctx.currentTime + .25;
    r.forEach((base, i) => {
      const ev = patternEvents(ex, base, beat), len = evLen(ev);
      const info = `التكرار ${i + 1} / ${r.length}`;
      if (st.mode === "call") {
        schedule(ev, t, "استمع", info, false);
        later(Math.max(0, (t - ctx.currentTime) * 1000), () => { listening = true; });
        t += len + beat * .5;
        targetsOnly(ev, t, info);
        tone(base, t, .25, false);
        later(Math.max(0, (t - ctx.currentTime) * 1000), () => beginRep(i, base, ex));
        later(Math.max(0, (t + len + .25 - ctx.currentTime) * 1000), () => endRep());
        t += len + beat;
      } else {
        schedule(ev, t, "غنِّ", info, true);
        later(Math.max(0, (t - ctx.currentTime) * 1000), () => beginRep(i, base, ex));
        later(Math.max(0, (t + len + .2 - ctx.currentTime) * 1000), () => endRep());
        t += len + beat;
      }
    });
    later((t - ctx.currentTime) * 1000 + 100, () => finish(ex));
  }
  function finish(ex) {
    const s0 = sess;
    sess = null;
    stopAll();
    done.add(ex.id); store.set("done-" + today(), [...done]);
    if (s0 && s0.ex === ex) closeSession(s0);
    renderStages();
    updateDone();
  }
  // Arrêt avant la fin : on garde quand même le rapport de ce qui a été chanté
  function abortSession() { const s0 = sess; sess = null; stopAll(); if (s0) closeSession(s0); }
  function runTimer(ex) {
    const el = $("timer-" + ex.id); el.hidden = false;
    const end = Date.now() + ex.secs * 1000;
    const tick = () => {
      const s = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
      if (s <= 0) { finish(ex); return; }
      later(250, tick);
    };
    tick();
  }
  function saveBreath() {
    const b = breathRun; breathRun = null;
    if (!b || b.cycles < 1) return;
    const d = new Date(), date = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    const entry = { exhale: b.exhale, cycles: b.cycles, date };
    store.set("breath-last", entry);
    const best = store.get("breath-best", null);
    // Meilleur : le souffle le plus long, puis le plus de cycles
    if (!best || b.exhale > best.exhale || (b.exhale === best.exhale && b.cycles > best.cycles)) store.set("breath-best", entry);
    setTimeout(renderStages, 0);
  }
  function runBreath(ex) {
    const box = $("breath"), ring = $("ring"), txt = $("ring-t"), info = $("breath-info");
    box.hidden = false;
    breathRun = { exhale: st.exhale, cycles: 0 };
    const phases = [["in", "شهيق", 4, "شهيق من الأنف"], ["hold", "احبس", 7, "احبس النَّفَس، الحلق مفتوح والكتفان مسترخيان"], ["out", "سسسس", st.exhale, "ازفر على «سسس» بانتظام"]];
    const CYC = 6;
    let t = 0;
    for (let c = 0; c < CYC; c++) {
      phases.forEach(([cls, lbl, sec, tip]) => {
        later(t * 1000, () => { ring.className = "ring " + cls; ring.style.setProperty("--d", sec + "s"); info.textContent = `الدورة ${c + 1} / ${CYC}: ${tip} (${sec} ث)`; });
        for (let k = 0; k < sec; k++) later((t + k) * 1000, () => { txt.textContent = `${lbl} ${sec - k}`; });
        t += sec;
      });
      later(t * 1000, () => { if (breathRun) breathRun.cycles = c + 1; ring.className = "ring"; txt.textContent = "تنفّس عادي"; info.textContent = "نَفَسان عاديّان قبل الدورة التالية"; });
      t += 4;
    }
    later(t * 1000, () => finish(ex));
  }
  $("stages").addEventListener("change", (e) => {
    const x = e.target.closest("[data-exhale]");
    if (x) { st.exhale = +x.value; save(); const h = x.closest(".breath-set").querySelector(".hint"); if (h) h.textContent = `4 شهيق · 7 حبس · ${st.exhale} زفير · 6 دورات`; }
  });

  $("stages").addEventListener("input", (e) => {
    const r = e.target.closest("[data-xtempo]");
    if (!r) return;
    setExSet(r.dataset.xtempo, { tempo: +r.value });
    const v = document.querySelector(`[data-tempo-v="${r.dataset.xtempo}"]`); if (v) v.textContent = r.value;
  });
  $("stages").addEventListener("click", async (e) => {
    const ib = e.target.closest("[data-xinst]");
    if (ib) {
      const id = ib.dataset.ex, inst = ib.dataset.xinst;
      setExSet(id, { inst });
      ib.parentElement.querySelectorAll("[data-xinst]").forEach((x) => x.setAttribute("aria-pressed", x === ib));
      // On fait entendre l'instrument choisi sur la note de départ
      if (!running) { audio(); Inst.init(ctx, master); if (await Inst.preload(inst)) Inst.note(inst, st.low, ctx.currentTime + .05, 1.2); }
      return;
    }
    const b = e.target.closest("[data-play]");
    if (!b) return;
    const id = b.dataset.play, ex = ALL.find((x) => x.id === id);
    if (running === id) { abortSession(); return; }
    abortSession();
    running = id;
    b.textContent = "■ إيقاف";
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

  // ---------- التقييم المباشر أثناء دورك ----------
  let sess = null, rep = null, listening = false;
  const fold = (c) => { c = c % 1200; if (c > 600) c -= 1200; if (c < -600) c += 1200; return c; }; // نفس النغمة بأوكتاف آخر تُحسب صحيحة
  function beginRep(i, base, ex) {
    listening = false;
    rep = { i, base, ex, frames: 0, voiced: 0, inTune: 0, sharp: 0, flat: 0, cracks: 0, prev: null, dbs: [], silentSince: performance.now() };
  }
  function trackFrame(m, db, now) {
    if (!rep || !target || now > targetEnd + 150) return;
    rep.frames++;
    if (m === null) { if (rep.prev !== null) rep.silentSince = now; rep.prev = null; return; }
    const dev = fold((m - targetMidi(now)) * 100);
    rep.voiced++;
    rep.dbs.push(db);
    if (Math.abs(dev) < 35) rep.inTune++; else if (dev > 0) rep.sharp++; else rep.flat++;
    if (rep.prev !== null && Math.abs(rep.prev) < 60 && Math.abs(dev) > 250) rep.cracks++;
    rep.prev = dev;
    rep.lastDev = dev; rep.lastDb = db;
  }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  function endRep() {
    if (!rep || !sess) { rep = null; return; }
    const r = rep; rep = null;
    if (!mic) return;
    const vr = r.frames ? r.voiced / r.frames : 0;
    const score = r.voiced ? Math.round(r.inTune / r.voiced * 100) : 0;
    const db = med(r.dbs);
    const high = r.base >= st.low + (st.high - st.low) * .45;
    if (sess.base === null && db !== null && r.i <= 1) sess.base = db;
    const push = high && db !== null && sess.base !== null && db > sess.base + 6;
    const notes = [];
    let strain = false;
    if (r.voiced < 4) notes.push("لم أسمعك في هذا التكرار");
    else {
      if (push) { notes.push("صوتك يقوى كثيراً مع الصعود: أنت تدفع، خفّف الحجم"); strain = true; }
      if (r.cracks >= 2) { notes.push(`انكسر الصوت ${r.cracks} مرات`); strain = true; }
      if (high && vr < .4) { notes.push("لم تستطع تثبيت النغمة"); strain = true; }
      if (r.sharp > r.voiced * .45) notes.push("أعلى من النغمة في أغلب الوقت");
      else if (r.flat > r.voiced * .45) notes.push("أخفض من النغمة في أغلب الوقت");
    }
    const res = { score, strain, voiced: r.voiced, base: r.base, top: r.base + topOf(r.ex), push, cracks: r.cracks, sharp: r.voiced >= 4 && r.sharp > r.voiced * .45, flat: r.voiced >= 4 && r.flat > r.voiced * .45, weak: high && vr < .4, high };
    sess.results.push(res);
    const cls = r.voiced < 4 ? "none" : strain ? "strain" : score >= 70 ? "good" : score >= 45 ? "mid" : "low";
    $("np-reps").insertAdjacentHTML("beforeend", `<span class="rchip ${cls}" title="${esc(notes.join(" · "))}">${r.i + 1}<b>${r.voiced < 4 ? "–" : score + "%"}</b></span>`);
    const head = r.voiced < 4 ? "" : score >= 70 ? `ممتاز: ${score}% من الوقت على النغمة.` : score >= 45 ? `جيّد: ${score}% على النغمة.` : `${score}% فقط على النغمة.`;
    $("np-fb").textContent = [head, ...notes].filter(Boolean).join(" · ");
    $("np-fb").className = "np-fb " + cls;
    // التعب: هبوط واضح مقارنة بأوّل التكرارات
    const rs = sess.results.filter((x) => x.voiced >= 4);
    if (rs.length >= 6) {
      const a = rs.slice(0, 3).reduce((s, x) => s + x.score, 0) / 3, b = rs.slice(-3).reduce((s, x) => s + x.score, 0) / 3;
      if (a - b > 25) $("np-fb").textContent += " · الدقّة تنخفض: علامة تعب، فكّر في استراحة قصيرة.";
    }
    sess.strainRun = strain ? sess.strainRun + 1 : 0;
    if (sess.strainRun >= 2) $("np-fb").textContent += " · علامات ضغط متكرّرة: خفّف الحجم كثيراً في التكرارات القادمة.";
  }
  function liveFeedback(sm, voiced, db, now) {
    if (!sess) return;
    const ok = target && now < targetEnd && rep;
    const needle = $("np-needle");
    if (listening && !rep) { $("np-you").textContent = "–"; needle.style.opacity = .25; return; }
    if (!voiced || sm === null) {
      $("np-you").textContent = "–"; needle.style.opacity = .25;
      if (ok && now - rep.silentSince > 700 && rep.voiced === 0) { $("np-fb").textContent = "لا أسمعك: غنِّ الآن"; $("np-fb").className = "np-fb mid"; }
      return;
    }
    $("np-you").textContent = name(sm);
    if (!ok) return;
    const c = Math.max(-100, Math.min(100, fold((sm - targetMidi(now)) * 100)));
    needle.style.opacity = 1;
    needle.style.left = (50 + c / 2) + "%";
    needle.classList.toggle("ok", Math.abs(c) < 35);
    const high = rep.base >= st.low + (st.high - st.low) * .45;
    let msg = Math.abs(c) < 35 ? "صحيح ✓ حافظ عليها" : c < 0 ? "↑ ارفع قليلاً" : "↓ اخفض قليلاً";
    let cls = Math.abs(c) < 35 ? "good" : "mid";
    if (high && sess.base !== null && db > sess.base + 8) { msg = "خفّف! لا تدفع الصوت"; cls = "strain"; }
    $("np-fb").textContent = msg; $("np-fb").className = "np-fb " + cls;
  }

  // ---------- التسجيل ----------
  function startRec(se) {
    if (!mic || !window.MediaRecorder || se.rec) return;
    try {
      const rec = new MediaRecorder(mic);
      rec.ondataavailable = (e) => { if (e.data && e.data.size) se.chunks.push(e.data); };
      rec.start(1000);
      se.rec = rec;
    } catch (e) { se.rec = null; }
  }
  function stopRec(se) {
    return new Promise((res) => {
      if (!se.rec || se.rec.state === "inactive") { res(se.chunks.length ? new Blob(se.chunks, { type: se.chunks[0].type }) : null); return; }
      se.rec.onstop = () => res(se.chunks.length ? new Blob(se.chunks, { type: se.chunks[0].type || "audio/webm" }) : null);
      try { se.rec.stop(); } catch (e) { res(null); }
    });
  }

  // ---------- التقرير ----------
  const list = (a) => [...new Set(a)].map(name).join("، ");
  function buildReport(se, prev) {
    const rs = se.results.filter((r) => r.voiced >= 4);
    if (!rs.length) return null;
    const score = Math.round(rs.reduce((a, r) => a + r.score, 0) / rs.length);
    const clean = rs.filter((r) => r.score >= 60 && !r.strain);
    const maxOk = clean.length ? Math.max(...clean.map((r) => r.top)) : null;
    const strainRs = rs.filter((r) => r.strain);
    const good = [], obs = [], adv = [];
    if (score >= 70) good.push(`دقّة عالية: ${score}% من الوقت على النغمة.`);
    else if (score >= 45) good.push(`دقّة متوسّطة: ${score}% من الوقت على النغمة، وهي تتحسّن بالتكرار.`);
    if (!strainRs.length) good.push("لا علامات ضغط طوال التمرين.");
    if (maxOk !== null) good.push(maxOk > st.high ? `وصلت بصوت نظيف إلى ${name(maxOk)}، فوق سقفك (${name(st.high)}).` : `أعلى نغمة نظيفة: ${name(maxOk)}.`);
    if (prev && typeof prev.score === "number") {
      const d = score - prev.score;
      if (d >= 5) good.push(`تحسّن بـ ${d}% مقارنة بآخر مرة.`);
      else if (d <= -10) obs.push(`أقلّ بـ ${-d}% من آخر مرة: ربما تعب اليوم.`);
    }
    const push = rs.filter((r) => r.push), cracks = rs.filter((r) => r.cracks >= 2), weak = rs.filter((r) => r.weak);
    const flatHi = rs.filter((r) => r.flat && r.high), sharpAny = rs.filter((r) => r.sharp), lowSc = rs.filter((r) => r.score < 45);
    if (push.length) obs.push(`دفعت الصوت عند: ${list(push.map((r) => r.top))}.`);
    if (cracks.length) obs.push(`انكسر الصوت عند: ${list(cracks.map((r) => r.top))}.`);
    if (weak.length) obs.push(`لم تثبت النغمة عند: ${list(weak.map((r) => r.top))}.`);
    if (flatHi.length) obs.push(`أخفض من النغمة في الطبقات العالية (${list(flatHi.map((r) => r.top))}).`);
    if (sharpAny.length) obs.push(`أعلى من النغمة عند: ${list(sharpAny.map((r) => r.top))}.`);
    if (lowSc.length && !push.length && !cracks.length) obs.push(`دقّة ضعيفة عند: ${list(lowSc.map((r) => r.top))}.`);
    const firstPush = push.length ? Math.min(...push.map((r) => r.top)) : null;
    if (push.length) adv.push(`المرة القادمة، اخفض الحجم إلى النصف قبل ${name(firstPush)} وضيّق الحرف («آ» نحو «أو»). اعمل التمرين 6 «نغ» قبل هذا التمرين.`);
    if (cracks.length) adv.push(`الانكسار يحدث في منطقة الانتقال (${name(Math.min(...cracks.map((r) => r.top)))}): مرّ عليها بصفّارة «نغ» بطيئة وبصوت خفيف جداً، 5 مرات.`);
    if (flatHi.length) adv.push("النغمة تنخفض في الأعلى: غالباً نقص في النَّفَس. خذ نفَساً أعمق قبل كل تكرار عالٍ، وتمرّن على 4-7-10.");
    if (sharpAny.length) adv.push("تميل إلى أعلى من النغمة: أرخِ الفكّ والكتفين وغنِّ أخفّ.");
    if (weak.length) adv.push("لم تكمل النغمات العالية: خذ نفَساً قبل التكرار، واختر سرعة أبطأ.");
    if (!strainRs.length && score >= 70 && maxOk !== null && maxOk >= st.high + st.stretch - 1) adv.push("ممتاز: يمكنك رفع «تجاوز السقف» نصف درجة في المرة القادمة.");
    if (!strainRs.length && score < 45) adv.push("ركّز على الاستماع: استعمل «استمع ثم كرّر» واخفض السرعة إلى 60.");
    if (!adv.length) adv.push("استمرّ هكذا: أعد هذا التمرين غداً بنفس الإعدادات.");
    return { score, maxOk, strain: strainRs.length, good, obs, adv, reps: rs.map((r) => ({ top: r.top, score: r.score, strain: r.strain })) };
  }
  async function closeSession(se) {
    const blob = await stopRec(se);
    const prev = (await J.all()).find((e) => e.exId === se.ex.id) || null;
    const rp = buildReport(se, prev);
    if (!rp) { if (se.results.length) { $("report").hidden = false; $("report").innerHTML = `<p class="hint">لم أسمع صوتاً كافياً لتقييم هذا التمرين. تأكّد من تفعيل الميكروفون ومن الغناء في «دورك!».</p>`; } return; }
    const d = new Date();
    const entry = { ts: d.getTime(), date: `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
      exId: se.ex.id, exTitle: se.ex.title, low: st.low, high: st.high, stretch: st.stretch, ...rp, audio: blob };
    store.set("last-" + se.ex.id, { score: rp.score, strain: rp.strain, date: `${d.getDate()}/${d.getMonth() + 1}` });
    const id = await J.add(entry);
    entry.id = id;
    LAST[entry.exId] = entry;
    if (!BEST[entry.exId] || entry.score > BEST[entry.exId].score) BEST[entry.exId] = entry;
    showReport(entry);
    renderJournal();
    renderStages();
  }
  const scoreCls = (v) => (v >= 70 ? "good" : v >= 45 ? "mid" : "low");
  function reportHTML(e, full) {
    if (e.audio && !e._url) e._url = URL.createObjectURL(e.audio);
    const url = e._url || e.audioUrl || null;
    const type = e.audio ? e.audio.type : e.audioType || "";
    const ext = /mp4|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
    return `<div class="rp-head">
        <span class="rp-score ${scoreCls(e.score)}">${e.score}%</span>
        <div><b>${esc(e.exTitle)}</b><span>${esc(e.date)}${e.maxOk !== null ? ` · أعلى نغمة نظيفة: ${esc(name(e.maxOk))}` : ""}${e.strain ? ` · ${e.strain} علامات ضغط` : ""}</span></div>
      </div>
      <div class="rp-bars" dir="ltr">${e.reps.map((r) => `<i class="${r.strain ? "strain" : scoreCls(r.score)}" style="height:${Math.max(8, r.score)}%" title="${esc(name(r.top))}: ${r.score}%"></i>`).join("")}</div>
      <div class="rp-cols">
        ${e.good.length ? `<div class="rp-col ok"><b>علامات جيّدة</b><ul>${e.good.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        ${e.obs.length ? `<div class="rp-col ko"><b>ملاحظات</b><ul>${e.obs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>` : ""}
        <div class="rp-col adv"><b>نصائح للتحسّن</b><ul>${e.adv.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
      </div>
      ${url ? `<div class="rp-audio"><audio controls preload="metadata" src="${url}"></audio><a class="btn btn-link" href="${url}" download="voix-${esc(e.exId)}-${e.ts}.${ext}">⬇ تنزيل التسجيل</a></div>` : `<p class="hint">بدون تسجيل صوتي لهذه الحصّة.</p>`}
      ${full ? "" : ""}`;
  }
  function showReport(e) {
    const el = $("report");
    el.hidden = false;
    el.innerHTML = `<div class="row-between"><h3 class="sub-title">تقرير التمرين</h3><button type="button" class="btn btn-link" id="rp-close">إغلاق</button></div>` + reportHTML(e) +
      `<p class="hint">التقييم يعتمد على الطبقة وقوّة الصوت فقط. الألم أو الخدش أو البحّة أهمّ من أيّ رقم: عندها توقّف.</p>`;
    $("rp-close").addEventListener("click", () => { el.hidden = true; });
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- السجلّ (IndexedDB) ----------
  const JL = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res) => {
        try {
          const rq = indexedDB.open("voix-journal", 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore("sessions", { keyPath: "id", autoIncrement: true });
          rq.onsuccess = () => { this.db = rq.result; res(this.db); };
          rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    async tx(mode, fn) {
      const db = await this.open();
      if (!db) return null;
      return new Promise((res) => {
        try {
          const t = db.transaction("sessions", mode), os = t.objectStore("sessions");
          const rq = fn(os);
          rq.onsuccess = () => res(rq.result); rq.onerror = () => res(null);
        } catch (e) { res(null); }
      });
    },
    add(e) { return this.tx("readwrite", (os) => os.add(e)); },
    del(id) { return this.tx("readwrite", (os) => os.delete(id)); },
    async all() { const r = await this.tx("readonly", (os) => os.getAll()); return (r || []).sort((a, b) => b.ts - a.ts); },
  };
  const JR = {
    cache: null,
    async all() {
      if (this.cache) return this.cache;
      try {
        const j = await (await fetch(API + "sessions", { cache: "no-store" })).json();
        this.cache = (j.sessions || []).map((e) => ({ ...e, audioUrl: e.hasAudio ? `${API}sessions/${e.id}/audio` : null })).sort((a, b) => b.ts - a.ts);
      } catch (err) { return []; }
      return this.cache;
    },
    async add(e) {
      const { audio, _url, ...meta } = e;
      const r = await fetch(API + "sessions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(meta) });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      let ok = false;
      if (audio && audio.size) {
        const ct = (audio.type || "audio/webm").split(";")[0];
        try { ok = (await fetch(`${API}sessions/${j.id}/audio`, { method: "PUT", headers: { "Content-Type": ct }, body: audio })).ok; } catch (err) { ok = false; }
      }
      this.cache = null;
      return { id: j.id, audioOk: ok };
    },
    async del(id) { await fetch(`${API}sessions/${id}`, { method: "DELETE" }); this.cache = null; },
  };
  const J = {
    all: () => (remote.on ? JR.all() : JL.all()),
    async add(e) {
      if (!remote.on) return JL.add(e);
      try { const r = await JR.add(e); if (r.audioOk) e.audioUrl = `${API}sessions/${r.id}/audio`; return r.id; } catch (err) { return JL.add(e); }
    },
    del: (id) => (remote.on ? JR.del(id) : JL.del(id)),
  };
  // Première connexion au serveur : on y copie l'historique déjà gardé dans ce navigateur
  async function migrateJournal() {
    if (!remote.on || store.get("journal-migrated", false)) return;
    const local = await JL.all();
    if (local.length && !(await JR.all()).length) {
      for (const e of local.slice().reverse()) { const { id, ...rest } = e; try { await JR.add(rest); } catch (err) { return; } }
    }
    store.set("journal-migrated", true);
  }
  $("j-filter").innerHTML += ALL.filter((e) => e.kind !== "timer" && e.kind !== "breath").map((e) => `<option value="${e.id}">${e.n}. ${esc(e.title)}</option>`).join("");
  $("j-filter").addEventListener("change", renderJournal);
  async function renderJournal() {
    const f = $("j-filter").value;
    const all = (await J.all()).filter((e) => !f || e.exId === f);
    if (!all.length) { $("journal").innerHTML = `<p class="hint">لا توجد حصص بعد: شغّل تمريناً والميكروفون مفعّل.</p>`; $("j-trend").innerHTML = ""; return; }
    // منحنى التقدّم (آخر 20 حصّة، من الأقدم إلى الأحدث)
    const pts = all.slice(0, 20).reverse();
    const W = 600, H = 120, x = (i) => 30 + i * ((W - 50) / Math.max(1, pts.length - 1)), y = (v) => H - 18 - v / 100 * (H - 34);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="تطوّر النتيجة"><rect width="${W}" height="${H}" rx="12" fill="#FFFDF7"/>`;
    [0, 50, 100].forEach((v) => { svg += `<line x1="30" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(43,27,14,.12)"/><text x="4" y="${y(v) + 4}" font-size="11" fill="#5C4630">${v}%</text>`; });
    svg += `<polyline fill="none" stroke="#E63946" stroke-width="3" points="${pts.map((p, i) => `${x(i)},${y(p.score)}`).join(" ")}"/>`;
    pts.forEach((p, i) => { svg += `<circle cx="${x(i)}" cy="${y(p.score)}" r="5" fill="${p.strain ? "#E63946" : "#2E8B3A"}" stroke="#2B1B0E"/>`; });
    $("j-trend").innerHTML = pts.length > 1 ? `<div class="j-chart" dir="ltr">${svg}</svg></div><p class="hint">النقاط الخضراء: بلا ضغط · الحمراء: مع علامات ضغط.</p>` : "";
    $("journal").innerHTML = all.map((e) => `<details class="j-item">
        <summary><span class="rp-score sm ${scoreCls(e.score)}">${e.score}%</span><b>${esc(e.exTitle)}</b><span>${esc(e.date)}</span>${e.strain ? `<span class="j-strain">${e.strain} ضغط</span>` : ""}</summary>
        <div class="j-body">${reportHTML(e)}<button type="button" class="btn btn-link j-del" data-del="${e.id}">حذف هذه الحصّة</button></div>
      </details>`).join("");
  }
  $("journal").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]");
    if (!b) return;
    if (b.dataset.sure !== "1") { b.dataset.sure = "1"; b.textContent = "اضغط مرّة أخرى للتأكيد"; return; }
    await J.del(+b.dataset.del);
    await loadLast();
    renderJournal();
    renderStages();
  });

  // ---------- كشف الطبقة (YIN، كما في «نبرة») ----------
  let target = null, targetEnd = 0;
  function setTargetNote(e) { target = e; targetEnd = performance.now() + e.d * 1000; $("target").textContent = name(endNote(e)); }
  function yin(buf, sr) {
    const N = buf.length;
    let rms = 0; for (let i = 0; i < N; i++) rms += buf[i] * buf[i];
    if (Math.sqrt(rms / N) < .01) return null;
    const minTau = Math.max(2, Math.floor(sr / 1100)), maxTau = Math.min(Math.floor(sr / 65), Math.floor(N / 2) - 1);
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
    let tau = best;
    if (best > minTau && best < maxTau) {
      const a = cm[best - 1], b = cm[best], c = cm[best + 1], den = a + c - 2 * b;
      if (den > 0) tau = best + (a - c) / (2 * den);
    }
    const f = sr / tau;
    return f >= 65 && f <= 1100 ? midiOf(f) : null;
  }

  let mic = null, an = null, buf = null, hist = [], recent = [], frames = null;
  async function startMic() {
    if (mic) return true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("الميكروفون غير متاح هنا");
      audio();
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const src = ctx.createMediaStreamSource(mic);
      an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an);
      buf = new Float32Array(an.fftSize);
      $("mic").textContent = "إيقاف الميكروفون";
      $("take-low").disabled = $("take-high").disabled = false;
      $("tuner-msg").textContent = "غنِّ «آ» ممدودة…";
      loop();
      return true;
    } catch (err) {
      mic = null;
      const m = "تعذّر الوصول إلى الميكروفون (" + err.message + "). افتح الموقع المنشور واسمح باستعمال الميكروفون.";
      $("tuner-msg").textContent = m; $("vt-msg").textContent = m;
      return false;
    }
  }
  $("mic").addEventListener("click", () => {
    if (mic) { mic.getTracks().forEach((t) => t.stop()); mic = null; $("mic").textContent = "تفعيل الميكروفون"; $("take-low").disabled = $("take-high").disabled = true; $("tuner-msg").textContent = "الميكروفون متوقّف."; return; }
    startMic();
  });

  let lastT = 0;
  function loop() {
    if (!mic) return;
    const now = performance.now();
    if (now - lastT > 50) {
      lastT = now;
      an.getFloatTimeDomainData(buf);
      let e2 = 0; for (let i = 0; i < buf.length; i++) e2 += buf[i] * buf[i];
      const db = 20 * Math.log10(Math.sqrt(e2 / buf.length) + 1e-9);
      const m = yin(buf, ctx.sampleRate);
      trackFrame(m, db, now);
      if (frames) frames.push(m);
      if (m !== null) recent.push([now, m]);
      recent = recent.filter((p) => now - p[0] < 1600);
      const last5 = recent.slice(-5).map((p) => p[1]).sort((a, b) => a - b);
      const sm = last5.length >= 3 ? last5[Math.floor(last5.length / 2)] : null;
      hist.push([now, m === null ? null : sm, target && now < targetEnd ? targetMidi(now) : null]);
      hist = hist.filter((p) => now - p[0] < 8000);
      showYou(sm, m !== null);
      liveFeedback(sm, m !== null, db, now);
      drawTrace(now);
      if (!$("now-play").hidden) drawTrace(now, "np-trace");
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
    const now = performance.now();
    const ref = target && now < targetEnd ? targetMidi(now) : Math.round(m);
    let c = (m - ref) * 100; c = Math.max(-100, Math.min(100, c));
    needle.style.opacity = 1;
    needle.style.left = (50 + c / 2) + "%";
    needle.classList.toggle("ok", Math.abs(c) < 25);
    if (now < holdMsg) return;
    if (target && now < targetEnd) $("tuner-msg").textContent = Math.abs(c) < 25 ? "صحيح ✓" : c > 0 ? "أعلى من المطلوب قليلاً" : "أخفض من المطلوب قليلاً";
    else $("tuner-msg").textContent = `${name(m)}  ${c > 0 ? "+" : ""}${Math.round(c)} سنت`;
  }
  function drawTrace(now, id) {
    const cv = $(id || "trace"), W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    if (cv.width !== W * 2) { cv.width = W * 2; cv.height = H * 2; }
    const g = cv.getContext("2d");
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    const lo = st.low - 3, hi = st.high + 3;
    const y = (m) => H - 8 - (m - lo) / (hi - lo) * (H - 16);
    const x = (t) => 54 + (W - 54) * (1 - (now - t) / 8000);
    g.font = "600 11px Cairo, sans-serif"; g.fillStyle = "#5C4630";
    g.direction = "ltr"; g.textAlign = "left";
    for (let m = Math.ceil(lo); m <= hi; m++) {
      const pc = ((m % 12) + 12) % 12;
      if (pc !== 0 && pc !== 7) continue;
      g.strokeStyle = "rgba(43,27,14,.15)"; g.beginPath(); g.moveTo(54, y(m)); g.lineTo(W, y(m)); g.stroke();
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
    if (m === null) { say("الصوت غير كافٍ: ثبّت النغمة ثانيتين ثم أعِد المحاولة."); return; }
    st.low = Math.min(m + 2, st.high - 7); fillRange(); save(); renderStages();
    say(`سُجّل القرار: ${name(m)}. بداية التمارين: ${name(st.low)}.`);
  });
  $("take-high").addEventListener("click", () => {
    const m = stableNote();
    if (m === null) { say("الصوت غير كافٍ: ثبّت النغمة ثانيتين ثم أعِد المحاولة."); return; }
    st.high = Math.max(m, st.low + 7); fillRange(); save(); renderStages();
    say(`السقف الآن: ${name(st.high)}.`);
  });

  // ---------- اختبار نوع الصوت ----------
  // vt : résultat enregistré (ne change qu'à la fin d'un nouveau test complet) ; pend : mesures du test en cours
  const vt = Object.assign({ sex: "m", speak: null, low: null, high: null, type: null, date: null }, store.get("vt", {}));
  let pend = Object.assign({ speak: null, low: null, high: null }, store.get("vt-pend", {}));
  const full = (o) => o.speak !== null && o.low !== null && o.high !== null;
  if (!vt.type) {
    if (full(vt)) { vt.type = classify(vt)[0].t.id; vt.date = vt.date || "—"; store.set("vt", vt); }
    else if (vt.speak !== null || vt.low !== null || vt.high !== null) {
      ["speak", "low", "high"].forEach((k) => { if (pend[k] === null) pend[k] = vt[k]; vt[k] = null; });
      store.set("vt", vt); store.set("vt-pend", pend);
    }
  }
  const pendCount = () => ["speak", "low", "high"].filter((k) => pend[k] !== null).length;
  const setSex = (s) => { vt.sex = s; if (vt.type && full(vt)) vt.type = classify(vt)[0].t.id; store.set("vt", vt); showVT(); };
  document.querySelectorAll("[data-sex]").forEach((b) => b.addEventListener("click", () => setSex(b.dataset.sex)));

  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  // قيم ثابتة: نافذة من 9 إطارات (~0.45 ث) كلها مسموعة ولا تتجاوز درجة واحدة
  function stableValues(fr) {
    const out = [];
    for (let i = 0; i + 9 <= fr.length; i++) {
      const w = fr.slice(i, i + 9);
      if (w.some((v) => v === null)) continue;
      if (Math.max(...w) - Math.min(...w) > 1) continue;
      out.push(median(w));
    }
    return out;
  }
  let measuring = null;
  async function measure(kind, btn) {
    if (measuring) return;
    if (!(await startMic())) return;
    stopAll();
    measuring = kind;
    frames = [];
    document.querySelectorAll("[data-measure]").forEach((b) => { b.disabled = true; });
    btn.classList.add("rec");
    const t0 = performance.now();
    const tick = () => {
      const left = Math.max(0, 6 - Math.floor((performance.now() - t0) / 1000));
      btn.textContent = left > 0 ? `● ${left}…` : "…";
      if (left > 0) { later(200, tick); return; }
      const fr = frames; frames = null; measuring = null;
      btn.classList.remove("rec");
      document.querySelectorAll("[data-measure]").forEach((b) => { b.disabled = false; b.textContent = "● سجّل 6 ثوانٍ"; });
      const voiced = fr.filter((v) => v !== null);
      let val = null;
      if (kind === "speak") val = voiced.length >= 12 ? median(voiced) : null;
      else {
        const s = stableValues(fr);
        if (s.length) val = kind === "low" ? Math.min(...s) : Math.max(...s);
      }
      if (val === null) { $("vt-msg").textContent = kind === "speak" ? "لم أسمع كلاماً كافياً: تكلّم بصوت أعلى قليلاً وأعِد." : "لم أجد نغمة ثابتة: ثبّت النغمة ثانيتين على الأقل وأعِد."; return; }
      pend[kind] = Math.round(val * 10) / 10;
      if (full(pend)) {
        const d = new Date();
        Object.assign(vt, pend, { type: classify(pend)[0].t.id, date: `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` });
        pend = { speak: null, low: null, high: null };
        store.set("vt", vt);
        $("vt-msg").textContent = "اكتمل الاختبار: هذه نتيجتك الجديدة. تبقى محفوظة حتى تعيد الاختبار كاملاً.";
      } else {
        const left = 3 - pendCount();
        $("vt-msg").textContent = `تمّ. بقي ${left === 1 ? "قياس واحد" : "قياسان"} ليظهر نوع صوتك${vt.type ? " الجديد (النتيجة السابقة تبقى حتى ذلك الحين)" : ""}.`;
      }
      store.set("vt-pend", pend);
      showVT();
    };
    tick();
  }
  document.querySelectorAll("[data-measure]").forEach((b) => b.addEventListener("click", () => measure(b.dataset.measure, b)));

  function classify(v) {
    v = v || vt;
    const cands = TYPES.filter((t) => vt.sex === "x" || t.sex === vt.sex);
    return cands.map((t) => {
      let s = 0, w = 0;
      if (v.low !== null) { s += 2 * Math.abs(v.low - t.low); w += 2; }
      if (v.speak !== null) { s += 1.5 * Math.abs(v.speak - t.speak); w += 1.5; }
      if (v.high !== null) { const d = v.high - t.high; s += (d < 0 ? .5 : 1) * Math.abs(d); w += 1; }
      return { t, score: w ? s / w : 99 };
    }).sort((a, b) => a.score - b.score);
  }
  function showVT() {
    document.querySelectorAll("[data-sex]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.sex === vt.sex));
    const fmt = (m, sp) => m === null ? "–" : sp ? `${Math.round(hz(m))} هرتز · ${name(m)}` : name(m);
    // Pendant un nouveau test : les nouvelles mesures ; sinon : celles du dernier test complet
    const src = pendCount() ? pend : vt;
    $("vt-speak").textContent = fmt(src.speak, true);
    $("vt-low").textContent = fmt(src.low);
    $("vt-high").textContent = fmt(src.high);
    document.querySelectorAll(".vt-step").forEach((el) => el.classList.toggle("pending", !!pendCount() && pend[el.dataset.step] === null));
    const prog = $("vt-progress");
    if (prog) {
      const n = pendCount();
      prog.hidden = !n;
      prog.innerHTML = n ? `اختبار جديد: <b>${n} / 3</b> قياسات. ${vt.type ? "النتيجة السابقة تبقى حتى تكمل الثلاثة." : "يظهر نوع صوتك بعد القياسات الثلاثة."} <button type="button" class="btn btn-link" id="vt-cancel">إلغاء الاختبار الجديد</button>` : "";
      const c = $("vt-cancel");
      if (c) c.addEventListener("click", () => { pend = { speak: null, low: null, high: null }; store.set("vt-pend", pend); $("vt-msg").textContent = ""; showVT(); });
    }
    if (!vt.type || !full(vt)) {
      $("vt-result").hidden = true;
      if (!pendCount() && !$("vt-msg").textContent) $("vt-msg").textContent = "سجّل القياسات الثلاثة (الكلام، أخفض نغمة، أعلى نغمة) ليظهر نوع صوتك.";
      return;
    }
    const res = classify(vt), best = { t: byId(vt.type) || res[0].t }, second = res.find((r) => r.t.id !== best.t.id);
    const bestScore = (res.find((r) => r.t.id === best.t.id) || res[0]).score;
    $("vt-result").hidden = false;
    $("vt-type").textContent = best.t.ar;
    $("vt-date").textContent = vt.date ? `آخر اختبار كامل: ${vt.date}` : "";
    $("vt-second").textContent = second && second.score - bestScore < 1.2 ? `أو ${second.t.ar} (قريب جداً)` : "";
    const span = vt.high !== null ? Math.round(vt.high - vt.low) : null;
    $("vt-desc").textContent = best.t.desc + (span !== null ? ` مداك المقيس: من ${name(vt.low)} إلى ${name(vt.high)}، أي ${span} نصف درجة (${(span / 12).toFixed(1)} أوكتاف).` : "");
    drawVT(best.t.id);
  }
  function drawVT(bestId) {
    const svg = $("vt-svg"), W = 640, rowH = 30, top = 26, H = top + TYPES.length * rowH + 34;
    const lo = 38, hi = 86, x = (m) => 96 + (m - lo) / (hi - lo) * (W - 108);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="14" fill="#FFFDF7"/>`;
    for (let m = 40; m <= 84; m += 12) {
      s += `<line x1="${x(m)}" y1="${top - 6}" x2="${x(m)}" y2="${H - 30}" stroke="rgba(43,27,14,.15)"/>`;
      s += `<text x="${x(m)}" y="${H - 12}" text-anchor="middle" font-size="12" font-family="Cairo, sans-serif" font-weight="700" fill="#5C4630">${esc(name(m))}</text>`;
    }
    TYPES.forEach((t, i) => {
      const y = top + i * rowH, on = t.id === bestId;
      s += `<text x="88" y="${y + 19}" text-anchor="end" font-size="14" font-family="Cairo, sans-serif" font-weight="${on ? 800 : 600}" fill="${on ? "#B71C2C" : "#2B1B0E"}">${esc(t.ar)}</text>`;
      s += `<rect x="${x(t.low)}" y="${y + 6}" width="${x(t.high) - x(t.low)}" height="16" rx="8" fill="${on ? "#F7C948" : "#F3E1BC"}" stroke="#2B1B0E" stroke-width="${on ? 2.5 : 1.5}"/>`;
    });
    if (vt.low !== null) {
      const hiM = vt.high !== null ? vt.high : vt.low + .5;
      s += `<rect x="${x(vt.low)}" y="${top - 4}" width="${Math.max(4, x(hiM) - x(vt.low))}" height="${TYPES.length * rowH + 4}" rx="6" fill="rgba(230,57,70,.16)" stroke="#E63946" stroke-width="2.5" stroke-dasharray="6 4"/>`;
      s += `<text x="${(x(vt.low) + x(hiM)) / 2}" y="${top - 9}" text-anchor="middle" font-size="12" font-family="Cairo, sans-serif" font-weight="800" fill="#E63946">مداك</text>`;
    }
    if (vt.speak !== null) s += `<line x1="${x(vt.speak)}" y1="${top - 2}" x2="${x(vt.speak)}" y2="${top + TYPES.length * rowH}" stroke="#2B1B0E" stroke-width="2" stroke-dasharray="2 4"/>`;
    svg.innerHTML = s;
  }
  $("vt-apply").addEventListener("click", () => {
    const best = byId(vt.type) || classify(vt)[0].t;
    st.preset = best.id; $("preset").value = best.id;
    st.low = vt.low !== null ? Math.round(vt.low) + 2 : best.comfy[0];
    st.high = vt.high !== null ? Math.round(vt.high) : best.comfy[1];
    if (st.high < st.low + 7) st.high = st.low + 7;
    fillRange(); save(); renderStages();
    $("vt-msg").textContent = `تمّ: ${best.ar}، التمارين من ${name(st.low)} إلى ${name(st.high)}.`;
  });

  await migrateJournal();
  await loadLast();
  renderStages();
  showVT();
  renderJournal();
  window.addEventListener("resize", () => { if (!mic) drawTrace(performance.now()); });
  drawTrace(performance.now());
})();
