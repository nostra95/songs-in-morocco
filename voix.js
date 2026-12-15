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
    view: store.get("view", "path"),  // « path » : parcours · « voc » : onglet Vocalise
    path: store.get("path", "warm"),
    track: store.get("track", "high"), // parcours affiché dans l'onglet Vocalise
  };
  if (!byId(st.preset)) st.preset = "bari";
  function save() {
    store.set("preset2", st.preset); store.set("low", st.low); store.set("high", st.high);
    store.set("timbre3", st.timbre); store.set("tempo", st.tempo); store.set("mode", st.mode); store.set("stretch", st.stretch); store.set("exhale", st.exhale);
    store.set("view", st.view); store.set("path", st.path); store.set("track", st.track);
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
  $("timbre").addEventListener("change", (e) => { st.timbre = e.target.value; save(); renderStages();
    // Si l'exercice en cours utilise l'instrument par défaut, il change aussi tout de suite
    const rx = running && ALL.find((x) => x.id === running); if (rx && MUSICAL(rx)) setLiveInst(exSet(rx).inst); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; save();
    // Si l'exercice en cours utilise la vitesse par défaut, elle change aussi tout de suite
    const rx = running && ALL.find((x) => x.id === running); if (rx && MUSICAL(rx)) setLiveTempo(exSet(rx).tempo); });
  $("mode-call").addEventListener("click", () => setMode("call"));
  $("mode-along").addEventListener("click", () => setMode("along"));
  $("notation").addEventListener("change", (e) => { ar = e.target.checked; fillRange(); renderStages(); showVT(); });
  // Onglets « المسارات » / « فوكاليز » et choix du parcours
  document.querySelectorAll("[data-view]").forEach((b) => b.addEventListener("click", () => {
    if (st.view === b.dataset.view) return;
    abortSession(); st.view = b.dataset.view; openId = undefined; save(); renderStages();
  }));
  $("path").addEventListener("change", (e) => { abortSession(); st.path = e.target.value; openId = undefined; save(); renderStages(); });
  // Onglet Vocalise : choix du parcours (aigus, médium, graves) et remise à zéro
  $("path-head").addEventListener("click", (e) => {
    const t = e.target.closest("[data-track]");
    if (t) { if (t.dataset.track !== st.track) { abortSession(); st.track = t.dataset.track; openId = undefined; save(); renderStages(); } return; }
    const r = e.target.closest("[data-reset]");
    if (r && confirm(`إعادة مسار «${TRACKS[r.dataset.reset].name}» من المستوى الأول؟ نتائجك في «سجلّي» تبقى محفوظة.`)) {
      const ps = pstate(), ids = TRACKS[r.dataset.reset].ids;
      ps.passed = ps.passed.filter((x) => !ids.includes(x)); ps.skipped = ps.skipped.filter((x) => !ids.includes(x));
      saveP(ps); openId = undefined; renderStages();
    }
  });

  // ---------- التمارين ----------
  const STAGES = [
    { t: "الإحماء", d: "إيقاظ الجسم والنَّفَس قبل أيّ نغمة.", ex: [
      { id: "corps", n: 1, why: "يزيل التوتّر من الفكّ والرقبة والكتفين. الأحبال الصوتية تعمل داخل هذه العضلات: إذا كانت مشدودة، انشدّ الصوت معها وضاقت الطبقات العالية.", demo: "sigh", voice: { v: "a", fx: "breathy" },
        title: "الجسم والفكّ", dur: "2 د", kind: "timer", secs: 120, tags: ["بدون صوت"],
        how: ["دحرج كتفيك إلى الخلف ببطء، 5 مرات.", "دلّك خدّيك براحتي يديك من الأعلى إلى الأسفل والفم مفتوح قليلاً: يتدلّى الفكّ وحده.", "تثاءب وأنت تتنهّد «هااا» من الأعلى إلى الأسفل، 3 مرات.", "أخرج لسانك 5 ثوانٍ ثم أدخله، 3 مرات."],
        good: "الفكّ يسقط وحده والكتفان منخفضان.", bad: "تضغط على أسنانك: دلّك 30 ثانية أخرى." },
      { id: "souffle", n: 2, why: "يعلّمك التنفّس المنخفض (البطن والأضلاع) والزفير المنتظم. النَّفَس هو وقود الصوت: زفير ثابت يعطي نغمة ثابتة، ونَفَس طويل يعطي جُملاً طويلة بلا اختناق.", demo: "breath",
        title: "التنفّس 4-7-10", dur: "3 د", kind: "breath", tags: ["بدون صوت", "النَّفَس"],
        how: ["قف أو اجلس مستقيماً، يد على البطن والأخرى على الأضلاع.", "شهيق من الأنف 4 ثوانٍ: ينفتح البطن والأضلاع، ولا يرتفع الكتفان.", "احبس النَّفَس 7 ثوانٍ دون شدّ الحلق: الصدر مفتوح والكتفان مسترخيان.", "ازفر على «سسسس» بانتظام: 10 ثوانٍ، ثم 12 أو 15 عندما يصبح ذلك سهلاً."],
        good: "«السين» ثابت حتى آخر ثانية.", bad: "يضعف في النهاية أو تشعر بدوخة: عُد إلى 10 ثوانٍ وتنفّس بشكل عادي بين الدورات." },
      { id: "trille", n: 3, why: "يوقظ الصوت بلطف. الشفاه المهتزّة تصنع ضغطاً خفيفاً معاكساً يحمي الأحبال ويوازن النَّفَس، فيصعد الصوت وينزل بلا جهد. هو أوّل تمرين في كل حصّة.", voice: { v: "u", fx: "trill" },
        title: "اهتزاز الشفاه «بررر»", dur: "3 د", kind: "notes", steps: [0, 2, 4, 5, 7, 5, 4, 2, 0], tags: ["الشفاه", "5 نغمات"],
        how: ["شفاه مرتخية، اجعلها تهتزّ مثل محرّك: «بررررر».", "غنِّ النغمات الخمس على هذا «البررر» دون أن يتوقّف الاهتزاز.", "يصعد النموذج في كل تكرار حتى سقفك، ثم ينزل."],
        good: "الشفاه تهتزّ حتى الأعلى بلا جهد.", bad: "تتوقّف الشفاه: ضع إصبعين تحت الخدّين لرفعهما، أو اجعلها «ررر» باللسان." },
      { id: "paille", n: 4, why: "القشّة تعيد جزءاً من الهواء نحو الحنجرة، فتتقارب الأحبال بلا ضغط. أفضل تمرين لتليين صوت متعب، ولعبور الطبقات من الأسفل إلى الأعلى بسلاسة.", voice: { v: "u", fx: "cover" },
        title: "القشّة في كأس ماء", dur: "2 د", kind: "glide", from: 0, to: 9, back: true, tags: ["قشّة", "صفّارة"],
        how: ["قشّة في كأس ماء، مغمورة من 3 إلى 5 سم.", "قل «أوووو» في القشّة متّبعاً صفّارة النموذج: نصعد ثم ننزل.", "يجب أن تبقى الفقاعات منتظمة: لا عاصفة ولا توقّف."],
        good: "الحلق واسع ولا إحساس في الرقبة.", bad: "الفقاعات تنفجر: انفخ بقوّة أقلّ." },
    ] },
    { t: "المرونة والرنين", d: "وضع الصوت في الأمام، في «القناع»، وعبور المناطق دون انكسار.", ex: [
      { id: "mmm", n: 5, why: "يضع الصوت «في الأمام»، في القناع (الشفاه والأنف)، فيصبح أوضح وأقوى بجهد أقلّ. الرنين يعطيك الحجم بدل الدفع.", voice: { v: "m" },
        title: "الهمهمة «مممم» نحو «ما»", dur: "2 د", kind: "notes", steps: [0, 4, 7, 4, 0], tags: ["فم مغلق", "رنين"],
        how: ["الشفاه مغلقة والأسنان منفصلة، غنِّ «مممم» على النغمات الثلاث.", "ابحث عن الدغدغة في الشفاه والأنف.", "في آخر تكرار، افتح إلى «ممماااا» مع الحفاظ على تلك الدغدغة."],
        good: "الاهتزاز في الأنف والشفاه.", bad: "الاهتزاز في الحلق: ابتسم قليلاً وفكّر «إلى الأمام أكثر»." },
      { id: "ng", n: 6, why: "«نغ» يغلق مؤخّرة الفم فلا يمكنك أن تدفع. هكذا تعبر منطقة الانتقال بين صوت الصدر وصوت الرأس دون انكسار، وتتعلّم أين تقع «الطقّة» عندك.", voice: { v: "n" },
        title: "صفّارة على «نغ»", dur: "2 د", kind: "glide", from: 0, to: 12, back: true, tags: ["«نغ»", "أوكتاف"],
        how: ["انطق «نغ» كما في آخر كلمة «parking»: مؤخّرة اللسان تلامس سقف الحلق.", "اتبع الصفّارة على أوكتاف كامل، صعوداً ونزولاً، بهدوء شديد.", "دع الصوت يخفّ في الأعلى، مثل مواء قطّ صغير."],
        good: "يعبر الصوت إلى الأعلى بلا «طقّة».", bad: "ينكسر في المكان نفسه: اخفض الصوت أكثر في تلك النقطة بالضبط." },
      { id: "nay", n: 7, why: "يبني الصوت المختلط: لون أنفي لامع يجعل الأحبال تتقارب جيداً في الأعلى بدون صراخ. هو الجسر نحو النغمات العالية القويّة.", voice: { v: "e" },
        title: "«نيه نيه نيه» (الصوت المختلط)", dur: "2 د", kind: "notes", steps: [0, 4, 7, 12, 7, 4, 0], tags: ["أربيج", "صوت مختلط"],
        how: ["خذ صوتاً أنفياً ومشاكساً قليلاً، مثل طفل يغيظ صاحبه: «نيه نيه نيه».", "غنِّ الأربيج بهذا الصوت، بحجم صغير والفم قليل الانفتاح.", "في الأعلى، حافظ على الصوت رفيعاً ولامعاً بدل أن توسّعه."],
        good: "تخرج النغمة العالية لامعة وشبه بلا جهد.", bad: "أنت تصرخ: نصف القوّة، وأبقِ «نيه» أنفياً." },
    ] },
    { t: "الطبقات العالية بلا ضغط", d: "الصعود دون دفع، تثبيت النغمة، وألوان الراي والشرقي.", ex: [
      { id: "ou", n: 8, why: "ينزل صوت الرأس الخفيف إلى منطقة الصدر، فيصل بين المنطقتين ويعلّمك أن تغنّي الأعلى بخفّة. هكذا يُبنى الصوت المختلط من الأعلى.", voice: { v: "u" },
        title: "النزول على «أوو»", dur: "2 د", kind: "glide", from: 12, to: 0, back: false, tags: ["صوت الرأس", "نزول"],
        how: ["ابدأ من الأعلى بهدوء شديد، بصوت خفيف على «أوو» مثل البومة.", "انزلق حتى الأسفل دون تغيير الصوت.", "هذا صوت الرأس ينزل إلى الصدر: هكذا يُبنى الصوت المختلط."],
        good: "لا تغيير مفاجئ أثناء النزول.", bad: "ينقلب فجأة: أعِد ببطء وهدوء أكثر." },
      { id: "gue", n: 9, why: "حرف «گ» يغلق الأحبال بنظافة دون شدّ. تتعلّم القفز إلى الخامسة والأوكتاف بدقّة، بحجم صغير، دون أن ترفع رأسك.", voice: { v: "i", fx: "staccato" },
        title: "«گي گي»: الخامسة والأوكتاف", dur: "3 د", kind: "notes", steps: [0, 7, 12, 7, 0], tags: ["حرف «گ»", "أوكتاف"],
        how: ["غنِّ «گي» على كل نغمة، متقطّعة وبحجم صغير.", "حرف «گ» يغلق الأحبال الصوتية دون أن يشدّها.", "القاعدة: كلما صعدت النغمة انخفض الحجم. الذقن مستقيم."],
        good: "يخرج الأوكتاف نظيفاً وصغيراً.", bad: "يرتفع الرأس: انظر في المرآة وأبقِ عينيك على مستوى الأفق." },
      { id: "hijaz", n: 10, why: "يدرّب أذنك وصوتك على لون الحجاز (نصف درجة ثم مسافة واسعة)، الموجود في أغلب أغاني الراي والشرقي، حتى تضع كل نغمة في مكانها بالضبط.", voice: { v: "o" },
        title: "جنس الحجاز على «آ» (الراي والشرقي)", dur: "2 د", kind: "notes", steps: [0, 1, 4, 5, 7, 5, 4, 1, 0], tags: ["حجاز", "أغانيك"],
        how: ["هذا لون أغلب أغاني قائمتك: ثانية صغيرة ثم المسافة «الشرقية».", "غنِّ على «آ» مضمومة قريبة من «أو»، موصولة وبحجم صغير.", "خذ وقتك لتضع النغمة الثانية بدقّة: إنها قريبة جداً من الأولى."],
        good: "النغمات صحيحة حتى بهدوء.", bad: "النغمة الثانية عالية جداً: استمع إليها وحدها مرتين قبل الغناء." },
      { id: "messa", n: 11, why: "يدرّب التحكّم في النَّفَس: أن تكبّر الصوت وتصغّره دون أن تتغيّر النغمة. هذا أساس الغناء المعبّر، وهو ما يميّز المغنّي المتمكّن.", voice: { v: "a", dyn: [[0, .25], [.5, 1], [1, .25]] }, dynCheck: true,
        title: "تثبيت النغمة (ميسّا دي فوتشي)", dur: "3 د", kind: "hold", beats: 6, tags: ["نغمة ممدودة", "تحكّم"],
        how: ["ثبّت كل نغمة 6 عدّات على «آ».", "ابدأ هادئاً جداً، كبّر قليلاً في الوسط، ثم عُد هادئاً جداً.", "يجب ألا تتغيّر الطبقة عندما يتغيّر الحجم. تحقّق بالمُدوزِن."],
        good: "النغمة تبقى مستقيمة على المنحنى.", bad: "ترتفع النغمة عندما تكبّر: كبّر أقلّ، فالنَّفَس يخرج بسرعة." },
    ] },
    { t: "الاسترجاع", d: "اختم دائماً بهدوء، خاصّة بعد سهرة.", ex: [
      { id: "fin", n: 12, why: "يعيد الصوت إلى الراحة بعد الجهد. نزول هادئ يرخي الأحبال ويقلّل التعب في اليوم التالي، خاصّة بعد سهرة.", voice: { v: "m" },
        title: "نزول هادئ", dur: "2 د", kind: "glide", from: 7, to: 0, back: false, tags: ["«مممم» أو «بررر»", "الختام"],
        how: ["على «مممم» أو «بررر»، انزلق بهدوء من وسط صوتك نحو القرار.", "حجم منخفض جداً، مثل تنهيدة.", "اختم بتثاؤب كبير وكأس ماء."],
        good: "الصوت مرتاح والحلق مسترخٍ.", bad: "يوجد خدش: صمت صوتيّ 30 دقيقة، ماء، ولا تتنحنح." },
    ] },
  ];

  // ---------- الفوكاليز (Vocalise) : trois parcours progressifs, à valider niveau par niveau ----------
  const span = () => st.high - st.low;
  const isFemale = () => { const t = byId(st.preset); return !!t && t.sex === "f"; };
  // Zone de travail : celle du parcours de l'exercice (aigus, médium, graves), sinon celle du parcours affiché
  const TZ = {
    high: (ex) => ({ lo: st.low + Math.round(span() * .15), hi: st.high, stretch: ex.over ? st.stretch : 0 }),
    mid: () => ({ lo: st.low + Math.round(span() * .2), hi: st.low + Math.round(span() * .75), stretch: 0 }),
    low: (ex) => ({ lo: st.low - (ex.deep ? 2 : 0), hi: st.low + Math.round(span() * .5), stretch: 0, keepLo: true }),
  };
  function zone(ex) {
    if (ex && ex.track) return TZ[ex.track](ex);
    if (st.view === "path" && st.path === "warm") return { lo: st.low, hi: st.low + Math.round(span() * .75), stretch: 0 };
    if (st.view === "path" && st.path === "mid") return { lo: st.low + Math.round(span() * .15), hi: st.low + Math.round(span() * .8), stretch: 0 };
    return { lo: st.low, hi: st.high, stretch: st.stretch };
  }
  // La note de classe pc (0 = do) la plus proche de c
  const nearPc = (pc, c) => { let m = c - ((((c - pc) % 12) + 12) % 12); if (c - m > 6) m += 12; return m; };
  // Le fa de départ : le plus haut dont l'octave tient dans la zone
  function fOf(z) {
    let best = null;
    for (let f = 29; f <= 89; f += 12) if (f + 12 <= z.hi + z.stretch && f >= z.lo - 5) best = f;
    if (best === null) { best = 29; while (best < z.lo - 5) best += 12; }
    return best;
  }
  const SOLF = { 0: "o", 2: "e", 4: "i", 5: "a", 7: "o", 9: "a", 11: "i" }; // voyelle du nom de la note : دو ري مي فا صول لا سي
  const NOTE_PCS = [0, 2, 4, 5, 7, 9, 11];
  // Briques de motifs (temps en battements)
  const arp = (b, offs, o = {}) => offs.map((s, i) => {
    const last = i === offs.length - 1;
    return Object.assign({ t: i, d: last ? (o.last || 2) * .95 : o.stac ? .45 : .95, m: b + s, sustain: !o.stac || last }, o.ev);
  });
  const gl = (t, d, m, m2, ev) => Object.assign({ t, d, m, m2, glide: true }, ev);
  const hold = (t, d, m, ev) => Object.assign({ t, d, m, sustain: true }, ev);
  /* Toutes les notes de la zone : le motif est transposé demi-ton par demi-ton.
     offs : notes du motif par rapport à la base · mk(base) → événements
     o.dir "down" : on part du haut et on descend (graves) · o.back : retour par tons · o.step · o.from : base de départ */
  function climb(ex, offs, mk, o = {}) {
    const z = zone(ex), top = Math.max(...offs), bot = Math.min(...offs);
    let lo = z.lo - bot, hi = z.hi + z.stretch - top;
    if (hi - lo < 3) { if (z.keepLo) hi = lo + 3; else lo = hi - 3; }
    if (o.from !== undefined && o.from >= lo - 5 && o.from <= hi) lo = o.from;
    const step = o.step || 1, up = [];
    for (let b = lo; b <= hi; b += step) up.push(b);
    if (up[up.length - 1] !== hi) up.push(hi);
    let bases = o.dir === "down" ? up.slice().reverse() : up.slice();
    if (o.back && o.dir !== "down") for (let b = hi - 2; b > lo; b -= 2) bases.push(b);
    return bases.map((b) => ({ base: b, ev: mk(b) }));
  }

  const VOC_EX = [
    // ===== الطبقات العالية وصوت الرأس =====
    { id: "h-hoo", n: 13, track: "high", title: "«هوو» البومة: اكتشاف صوت الرأس", kind: "plan", pass: 65, tags: ["صوت الرأس", "انزلاق نازل", "خفيف جداً"],
      why: "قبل أن تصعد، يجب أن تجد صوت الرأس: الصوت الخفيف الذي تقلّد به البومة أو تنادي به طفلاً من بعيد. نبدأ كل انزلاق من الأعلى بخفّة وننزل، فتتعلّم الأحبال أن تكون رقيقة ومرنة في الطبقات العالية بدل أن تنشدّ.",
      how: ["قل «هوو» خفيفة كالبومة، بشيء من الهواء، والشفاه مستديرة.", "ابدأ في أعلى الانزلاق وانزل خمس درجات دون أن «تسقط» فجأة في صوت الصدر.", "كل تكرار يبدأ نصف درجة أعلى: ابقَ خفيفاً مهما صعدت.", "صوت رفيع فيه هواء؟ هذا طبيعي في البداية: هو صوت الرأس."],
      good: "الصوت يطفو خفيفاً، والحلق لا يشعر بأيّ شيء.", bad: "تشعر بشدّ أو يصير الصوت قوياً: أنت في صوت الصدر. أعد بهدوء أكبر، كأنك تهمس بالغناء.",
      voice: { v: "u", fx: "breathy" }, dir: "انزلاقات نازلة، كل مرّة نصف درجة أعلى",
      plan() { return climb(this, [0, 7], (b) => [gl(0, 3, b + 7, b)]); } },
    { id: "h-trill", n: 14, track: "high", title: "«بررر» على أوكتاف: عبور منطقة الانتقال", kind: "plan", tags: ["الشفاه", "أوكتاف", "بلا ضغط"],
      why: "منطقة الانتقال هي المكان الذي ينكسر فيه الصوت بين الصدر والرأس. اهتزاز الشفاه يمنع الدفع ويوازن ضغط الهواء، فيعبر الصوت هذه المنطقة صعوداً ونزولاً بلا «طقّة». هكذا يتعلّم جسمك الطريق قبل أن تضيف الحروف.",
      how: ["شفاه مرتخية تهتزّ «بررر». إذا توقّفت، ضع إصبعين تحت الخدّين.", "اصعد أوكتافاً كاملاً بانزلاق متّصل ثم انزل، دون أن يتوقّف الاهتزاز.", "في منطقة الانتقال خفّف الهواء قليلاً بدل أن تزيده.", "كل تكرار يبدأ نصف درجة أعلى."],
      good: "الاهتزاز مستمرّ من الأسفل إلى الأعلى، بلا انقطاع.", bad: "تتوقّف الشفاه في الأعلى: هواء أقلّ، أو بدّل إلى «ررر» باللسان.",
      voice: { v: "u", fx: "trill" }, dir: "صفّارة أوكتاف، كل مرّة نصف درجة أعلى",
      plan() { return climb(this, [0, 12], (b) => [gl(0, 3, b, b + 12), gl(3, 3, b + 12, b)]); } },
    { id: "h-ng", n: 15, track: "high", title: "«نغ» على الأربيج: صعود بلا دفع", kind: "plan", tags: ["«نغ»", "أربيج أوكتاف", "رنين"],
      why: "«نغ» يغلق مؤخّرة الفم باللسان، فلا يستطيع الهواء أن يندفع ولا الحلق أن ينقبض. الصوت يذهب إلى الأنف والوجه: هذا هو الإحساس الذي نريده في الطبقات العالية، رنين في الأمام لا ضغط في الحلق.",
      how: ["انطق «نغ» كآخر كلمة «parking»: مؤخّرة اللسان على سقف الحلق، والفم مفتوح قليلاً.", "غنِّ الأربيج 1-3-5-8-5-3-1 على «نغ» موصولة.", "في الأعلى فكّر «أصغر وأمامي أكثر»، لا «أقوى».", "نصعد نصف درجة في كل تكرار حتى سقفك، ثم نعود."],
      good: "الاهتزاز في الأنف والوجنتين حتى في أعلى الأربيج.", bad: "يصير الصوت مخنوقاً أو تشعر بألم: افتح الفكّ قليلاً وخفّف الحجم.",
      voice: { v: "n" }, dir: "صعوداً نصف درجة بنصف درجة، ثم عودة",
      plan() { return climb(this, [0, 12], (b) => arp(b, [0, 4, 7, 12, 7, 4, 0]), { back: true }); } },
    { id: "ouhfa", n: 16, track: "high", title: "«أووه» بحلق مفتوح: من فا إلى فا ثم أعلى", kind: "plan", inst: "piano", tags: ["حلق مفتوح", "سلّم كبير", "«أووه»"],
      why: "يفتح الحلق ويخفض الحنجرة («الحلق المنتفخ» كما في بداية التثاؤب)، ويجمع الصوت في «أووه» مستديرة، فتصعد بصوت ممتلئ دون أن يضيق الحلق. يبدأ من فا إلى فا (على البيانو كلها مفاتيح بيضاء ما عدا سي بيمول)، ثم يصعد السلّم نصف درجة في كل تكرار.",
      how: ["الشفاه مستديرة وشبه مغلقة، كأنك تقول «أووه» في الداخل. الأسنان منفصلة.", "افتح الحلق كبداية تثاؤب: واسع و«منتفخ»، والحنجرة منخفضة قليلاً.", "اصعد السلّم نغمة نغمة، موصولة، وثبّت النغمة العالية 3 عدّات، ثم انزلق نزولاً بهدوء.", "التكرار الأول: فا صول لا سي بيمول دو ري مي فا. بعده يصعد كل شيء نصف درجة."],
      good: "الصوت مستدير ومتساوٍ من الأسفل إلى الأعلى، والحلق لا يضيق.", bad: "يضيق الحلق في الأعلى أو يصير الصوت «مخنوقاً»: لا تبالغ في نفخ الحلق، خفّف الحجم وابقَ على «أوو» صغيرة.",
      voice: { v: "u", fx: "cover" }, dir: "من فا إلى فا، ثم السلّم نفسه نصف درجة أعلى في كل تكرار",
      plan() {
        const sc = [0, 2, 4, 5, 7, 9, 11, 12];
        return climb(this, [0, 12], (F) => sc.map((s, i) => hold(i, i === 7 ? 3 : .95, F + s)).concat([gl(10.3, 3, F + 12, F)]), { from: fOf(zone(this)) });
      } },
    { id: "h-nay", n: 17, track: "high", over: true, title: "«نيه نيه»: الصوت المختلط", kind: "plan", tags: ["صوت مختلط", "أربيج", "لامع"],
      why: "الصوت المختلط يجمع قوّة الصدر وخفّة الرأس: هو ما يسمح بغناء النغمات العالية بصوت ممتلئ دون صراخ. «نيه» الأنفية المشاكسة تجعل الأحبال تتقارب جيداً وتضع الصوت في الأمام، فيخرج الأعلى لامعاً بجهد صغير.",
      how: ["صوت أنفي مشاكس كطفل يغيظ صاحبه: «نيه نيه نيه»، والفم قليل الانفتاح.", "غنِّ الأربيج 1-3-5-8-5-3-1، كل نغمة «نيه» واضحة.", "كلما صعدت ابقَ رفيعاً ولامعاً، والحجم صغير إلى متوسّط.", "إذا شعرت بالشدّ، ارجع إلى «نغ» في المكان نفسه ثم أعد."],
      good: "النغمة العالية تخرج لامعة وشبه بلا جهد.", bad: "أنت تصرخ: نصف القوّة، وأبقِ «نيه» أنفية وصغيرة.",
      voice: { v: "e" }, dir: "صعوداً حتى سقفك وفوقه قليلاً، ثم عودة",
      plan() { return climb(this, [0, 12], (b) => arp(b, [0, 4, 7, 12, 7, 4, 0]), { back: true }); } },
    { id: "h-gee", n: 18, track: "high", over: true, title: "«گي»: قفزة الأوكتاف بصوت صغير", kind: "plan", tags: ["قفزة أوكتاف", "متقطّع", "دقّة"],
      why: "الأغاني تطلب أن تقفز إلى النغمة العالية مباشرة، لا أن تتسلّق إليها. حرف «گ» يغلق الأحبال بنظافة دون شدّ، والصوت المتقطّع يمنعك من الدفع: تصل إلى النغمة العالية صغيرة ودقيقة، ثم تكبّرها لاحقاً.",
      how: ["«گي» قصيرة ونظيفة على كل نغمة، كضحكة صغيرة.", "1 ثم 8 (قفزة أوكتاف) ثم 5 و3 و1: الذقن مستقيم قبل القفزة.", "كلما صعدت النغمة صغّر الحجم: الدقّة أولاً، والقوّة بعدها.", "اسمع النغمة العالية في رأسك قبل أن تغنّيها."],
      good: "النغمة العالية تخرج في مكانها من أوّل مرّة، صغيرة ونظيفة.", bad: "ترفع رأسك أو تنزلق إلى النغمة: انظر في المرآة وأبقِ عينيك على مستوى الأفق.",
      voice: { v: "i", fx: "staccato" }, dir: "صعوداً نصف درجة بنصف درجة، ثم عودة",
      plan() { return climb(this, [0, 12], (b) => arp(b, [0, 12, 7, 4, 0], { stac: true }), { back: true }); } },
    { id: "sol4", n: 19, track: "high", over: true, title: "الوصول إلى صول 4 (G4) · صول 5 للنساء", kind: "plan", pass: 65, tags: ["نغمة الهدف", "«نيه» ثم «أوو»", "نصف درجة بنصف درجة"],
      why: "صول 4 (G4) هي النغمة التي ينكسر عندها صوت كثير من الرجال أو يتحوّل إلى صراخ، وهي في قلب أغاني الراي والشعبي. نقترب منها نصف درجة بنصف درجة بأربيج خفيف، ثم نثبّتها بالصوت المختلط بلا دفع. للنساء الهدف صول 5.",
      how: ["غنِّ الأربيج «نيه نيه نيه» بصوت أنفي لامع وحجم صغير، ويصعد نصف درجة في كل تكرار.", "في آخر تكرار للصعود تلمس نغمة الهدف في أعلى الأربيج: لا ترفع الحجم ولا الذقن.", "بعدها انزلق على «أوو» حتى نغمة الهدف وثبّتها 3 عدّات، خفيفة ومستديرة.", "ثم انزل بهدوء لترتاح."],
      good: "نغمة الهدف تخرج صغيرة ولامعة، والرقبة مسترخية.", bad: "تنكسر أو تصرخ: اخفض الحجم إلى النصف، ضيّق الحرف نحو «أوو»، وأعد مستوى «نيه» قبل هذا.",
      voice: { v: "e" }, dir: "صعوداً حتى نغمة الهدف، ثم تثبيتها، ثم نزول",
      plan() {
        const G = isFemale() ? 79 : 67, z = zone(this), out = [];
        for (let b = Math.min(z.lo, G - 13); b <= G - 7; b++) out.push({ base: b, ev: arp(b, [0, 4, 7, 4, 0]) });
        out.push({ base: G - 7, ev: [gl(0, 2, G - 7, G, { v: "u" }), hold(2, 3, G, { v: "u", hints: [[0, "ثبّت نغمة الهدف، خفيفة ✓"]] })] });
        out.push({ base: G - 7, ev: [gl(0, 3, G, G - 7, { v: "u" })] });
        return out;
      } },
    { id: "h-hold", n: 20, track: "high", over: true, title: "تثبيت النغمة العالية: «آه» تصير «أوه»", kind: "plan", pass: 65, tags: ["نغمة عالية ممدودة", "تعديل الحرف", "مستوى متقدّم"],
      why: "المستوى الأخير: أن تثبّت نغمة عالية بصوت كامل وجميل. سرّ المغنّين المحترفين هو «تعديل الحرف»: في الأعلى تتحوّل «آه» المفتوحة إلى «أوه» أضيق، فيبقى الحلق مفتوحاً والصوت مستديراً بدل أن يصير صراخاً.",
      how: ["اصعد 1-3-5 على «آه» مرتاحة، ثم القفزة إلى الأوكتاف.", "على النغمة العالية ابدأ بـ«آه» ثم ضيّقها تدريجياً نحو «أوه»: الشفاه تستدير قليلاً والفكّ لا يرتفع.", "ثبّتها 4 عدّات بحجم متوسّط، ثم انزلق نزولاً بخفّة.", "لا تعمل هذا المستوى إذا كان صوتك متعباً اليوم."],
      good: "النغمة العالية ثابتة، مستديرة، وبلا توتّر في الرقبة.", bad: "يرتفع الفكّ أو تشتدّ الرقبة: أعد المستوى السابق اليوم، وعد إلى هذا غداً.",
      voice: { v: "a" }, dir: "صعوداً حتى سقفك وفوقه قليلاً",
      plan() {
        return climb(this, [0, 12], (b) => arp(b, [0, 4, 7], { last: 1 }).concat([
          hold(3, 4, b + 12, { v: [[0, "a"], [.35, "o"]], hints: [[0, "«آه»…"], [.35, "ضيّقها نحو «أوه» ✓"]] }), gl(7.2, 2.5, b + 12, b, { v: "o" })]));
      } },

    // ===== الوسط =====
    { id: "m-hum", n: 21, track: "mid", title: "همهمة «مممم» على خمس نغمات", kind: "plan", tags: ["رنين", "فم مغلق", "خمس نغمات"],
      why: "الهمهمة تضع الصوت في «القناع» (الشفاه والأنف والوجنتين) بلا أيّ ضغط. في الوسط، هذا الرنين هو ما يجعل الصوت ممتلئاً وواضحاً دون أن تكبّر الحجم بالقوّة.",
      how: ["الشفاه مغلقة برفق، الأسنان منفصلة، واللسان مرتاح.", "غنِّ 1-2-3-4-5-4-3-2-1 على «مممم» موصولة.", "ابحث عن الدغدغة في الشفاه والأنف. إذا شعرت بها في الحلق، ابتسم قليلاً.", "نصعد نصف درجة في كل تكرار عبر وسط صوتك كلّه."],
      good: "الشفاه والأنف يهتزّان، والصوت سهل.", bad: "الاهتزاز في الحلق: فكّر «إلى الأمام أكثر» وخفّف الحجم.",
      voice: { v: "m" }, dir: "عبر كل وسط صوتك، نصف درجة بنصف درجة",
      plan() { return climb(this, [0, 7], (b) => arp(b, [0, 2, 4, 5, 7, 5, 4, 2, 0])); } },
    { id: "doredo", n: 22, track: "mid", title: "دو ري دو، ري مي ري… صعوداً", kind: "plan", tags: ["دقّة", "درجات متجاورة", "سلّم دو"],
      why: "يدرّب الدقّة على المسافات الصغيرة، وهي أكثر ما يخطئ فيه المغنّي. كل خطوة تذهب إلى النغمة المجاورة وتعود، فتتعلّم الأذن والصوت الفرق بين الدرجة الكاملة (دو ري) ونصف الدرجة (مي فا، سي دو).",
      how: ["غنِّ أسماء النغمات: «دو ري دو»، ثم «ري مي ري»، ثم «مي فا مي»… في كل مرّة نصعد درجة في سلّم دو.", "انتبه إلى «مي فا» و«سي دو»: هما أقرب (نصف درجة)، فلا تبالغ في الصعود.", "النغمة الثالثة تعود بالضبط إلى الأولى: استمع إليها قبل أن تغنّي.", "صوت متوسّط، موصول، والفم مرتاح."],
      good: "تعود إلى النغمة الأولى بالضبط في كل مرّة.", bad: "تنخفض النغمات مع الصعود: خذ نَفَساً أعمق، وارفع الحاجبين قليلاً (ابتسامة داخلية).",
      voice: { v: "a" }, dir: "درجة بعد درجة عبر كل وسط صوتك",
      plan() {
        const z = zone(this), top = z.hi, deg = [0, 2, 4, 5, 7, 9, 11];
        const note = (k) => Math.floor(k / 7) * 12 + deg[((k % 7) + 7) % 7];
        let C = 0; while (C + 12 <= z.lo) C += 12;
        let k = 0; while (C + note(k) < z.lo - 1) k++;
        const v = (m) => SOLF[((m % 12) + 12) % 12] || "a", out = [];
        for (; out.length < 14; k++) {
          const a = C + note(k), b = C + note(k + 1);
          if (b > top && out.length >= 4) break;
          out.push({ base: a, ev: [hold(0, .95, a, { v: v(a) }), hold(1, .95, b, { v: v(b) }), hold(2, 1.9, a, { v: v(a) })] });
        }
        return out;
      } },
    { id: "m-arp", n: 23, track: "mid", title: "«ما»: الربط والصوت الممتلئ", kind: "plan", tags: ["ربط (legato)", "أربيج", "«ما»"],
      why: "الوسط هو المكان الذي تغنّي فيه أغلب الأغنية. هنا نبني صوتاً ممتلئاً وموصولاً: النغمات تتّصل كخيط واحد، والحرف «آ» يبقى بنفس اللون من الأسفل إلى الأعلى.",
      how: ["«ما» في البداية ثم «آ» موصولة على 1-3-5-3-1، والنغمة الأخيرة ممدودة.", "لا تقطع الصوت بين النغمات: انتقل كأنك تنزلق قليلاً.", "حجم متوسّط ومريح، والفكّ يسقط وحده على «آ».", "نصعد نصف درجة في كل تكرار."],
      good: "خيط صوت واحد بلا فجوات، ونفس اللون في كل النغمات.", bad: "يتقطّع الصوت أو يتغيّر لونه: أبطئ السرعة، وفكّر في «آ» أكثر استدارة.",
      voice: { v: "a" }, dir: "عبر كل وسط صوتك، نصف درجة بنصف درجة",
      plan() { return climb(this, [0, 7], (b) => arp(b, [0, 4, 7, 4, 0], { last: 3 })); } },
    { id: "voyelles", n: 24, track: "mid", noteSel: true, inst: "voice", title: "آه، أوه، إي، إيه: الصوت نفسه مع كل حرف", kind: "plan", tags: ["حروف متحرّكة", "رنين", "نغمة ثابتة"],
      why: "يعلّمك أن تغيّر شكل الفم (الحرف المتحرّك) دون أن تتغيّر النغمة ولا لون الصوت. في الأغاني تتغيّر الحروف باستمرار: إذا بقي الصوت في مكانه مع كل حرف، صار الغناء متساوياً وواضحاً.",
      how: ["اختر نغمة البداية في «الإعدادات» (دو، ري، مي…): بعدها نصعد نصف درجة في كل تكرار.", "ثبّت النغمة وغيّر شكل الفم دون توقّف: «آه» (فم مفتوح) ← «أوه» (شفاه مستديرة) ← «إي» (ابتسامة) ← «إيه» (بين الاثنين).", "النغمة والحجم لا يتغيّران: فقط الشفاه واللسان يتحرّكان، والفكّ مسترخٍ.", "على «إي» لا تضيّق الحلق: أبقِ الداخل واسعاً كأنك تقول «آه»."],
      good: "الإبرة ثابتة مع كل الحروف، والصوت بنفس اللون.", bad: "النغمة تقفز عند «إي» أو «أوه»: غيّر الحرف أبطأ، وأبقِ الفكّ ساكناً.",
      voice: { v: "a" }, dir: "من النغمة المختارة صعوداً عبر وسط صوتك",
      plan() {
        const V = [[0, "a"], [.25, "u"], [.5, "i"], [.75, "e"]], z = zone(this);
        return climb(this, [0], (m) => [hold(0, 8, m, { v: V, hints: V.map(([u, w]) => [u, `الآن: «${Voice.VOWELS[w]}»`]) })], { from: nearPc(exSet(this).note, z.lo + 2) });
      } },
    { id: "diaf", n: 25, track: "mid", inst: "voice", dynCheck: true, title: "الحجاب الحاجز: تكبير ثم تصغير على نغمة واحدة", kind: "plan", tags: ["نَفَس", "حجم الصوت", "نغمة ثابتة"],
      why: "يقوّي التحكّم في النَّفَس بالحجاب الحاجز وعضلات البطن: تكبّر الصوت ثم تصغّره ببطء وبشكل متّصل، والنغمة لا تتحرّك. هكذا تتعلّم أن الحجم يأتي من النَّفَس، لا من شدّ الحلق.",
      how: ["يد على البطن. خذ نَفَساً منخفضاً: البطن والأضلاع تنفتح، والكتفان لا يرتفعان.", "ابدأ النغمة على «آه» بهدوء شديد، ثم كبّرها شيئاً فشيئاً حتى منتصف النغمة: البطن يدعم الصوت.", "ثم صغّرها ببطء، دون توقّف، حتى تكاد تكون همساً.", "النغمة تبقى في مكانها: لا ترتفع عندما تكبّر، ولا تنخفض عندما تصغّر."],
      good: "حجم يتغيّر كالموجة، والإبرة ثابتة في الوسط.", bad: "النغمة ترتفع عندما تكبّر أو تنخفض في النهاية: كبّر أقلّ، وابقَ داعماً بالبطن حتى آخر الصوت.",
      voice: { v: "a" }, dir: "موجة واحدة على كل نغمة، عبر وسط صوتك",
      plan() { return climb(this, [0], (m) => [hold(0, 8, m, { dyn: [[0, .15], [.5, 1], [1, .12]], hints: [[0, "كبّر الصوت تدريجياً ↗"], [.5, "صغّره تدريجياً ↘"]] })]); } },
    { id: "vib", n: 26, track: "mid", inst: "voice", pass: 65, title: "مستقيمة ← فيبراتو، ثم فيبراتو ← مستقيمة", kind: "plan", tags: ["فيبراتو", "نغمة ممدودة", "مستوى متقدّم"],
      why: "يعلّمك أن تتحكّم في الفيبراتو بدل أن يتحكّم فيك: تبدأ النغمة مستقيمة وصحيحة، ثم تتركها تتموّج بانتظام حول النغمة نفسها، ثم تعيدها مستقيمة. الفيبراتو الصحيح يأتي من نَفَس حرّ وحلق مسترخٍ، لا من هزّ الفكّ أو البطن.",
      how: ["الجزء الأول: ثبّت النغمة على «آه» مستقيمة تماماً، ثم اتركها تتموّج شيئاً فشيئاً حتى يصير فيبراتو منتظماً (حوالي 5 تموّجات في الثانية).", "الجزء الثاني، بعد نَفَس صغير: ابدأ بالفيبراتو ثم أوقفه تدريجياً حتى تعود النغمة مستقيمة.", "التموّج يبقى حول النغمة نفسها: لا يصعد ولا ينزل. المقيّم يقبل تموّجاً صغيراً.", "الفكّ واللسان والبطن ساكنة: الفيبراتو «يحدث» وحده عندما يكون النَّفَس حرّاً."],
      good: "الانتقال بين المستقيم والفيبراتو ناعم، والنغمة صحيحة طوال الوقت.", bad: "الفيبراتو سريع ومرتجف أو واسع جداً: أرخِ الحلق، خفّف الحجم، وجرّب على نغمة أخفض.",
      voice: { v: "a" }, dir: "عبر وسط صوتك، كل درجة كاملة",
      plan() {
        return climb(this, [0], (m) => [
          hold(0, 6, m, { tol: 60, vib: [[0, 0], [.35, 0], [.65, 45], [1, 45]], hints: [[0, "مستقيمة تماماً"], [.35, "أدخل الفيبراتو تدريجياً"], [.65, "فيبراتو منتظم"]] }),
          hold(7, 6, m, { tol: 60, vib: [[0, 45], [.35, 45], [.65, 0], [1, 0]], hints: [[0, "فيبراتو منتظم"], [.35, "أوقفه تدريجياً"], [.65, "مستقيمة تماماً"]] }),
        ], { step: 2 });
      } },

    // ===== القرار وصوت الصدر =====
    { id: "c-sigh", n: 27, track: "low", pass: 60, title: "تنهيدة «هااا» نحو القرار", kind: "plan", tags: ["إرخاء", "انزلاق نازل", "صوت الصدر"],
      why: "الطبقات المنخفضة تحتاج حنجرة منخفضة وحلقاً مرتخياً. التنهيدة بعد التثاؤب تفعل ذلك تلقائياً، فتصل إلى القرار بصوت دافئ بدل صوت مضغوط أو مبحوح.",
      how: ["تثاءب نصف تثاؤب، ثم تنهّد «هااا» من فوق إلى تحت كأنك متعب جداً.", "اترك الصوت ينزل وحده خمس درجات، بلا دفع.", "يد على الصدر: في الأسفل تشعر بالاهتزاز تحت يدك.", "كل تكرار يبدأ نصف درجة أخفض."],
      good: "الصوت دافئ ومرتاح حتى أسفل الانزلاق.", bad: "تشعر بخشخشة أو ضغط في الأسفل: توقّف قبل ذلك بنغمة، وأضف هواء أكثر.",
      voice: { v: "a", fx: "breathy" }, dir: "انزلاقات نازلة، كل مرّة نصف درجة أخفض",
      plan() { return climb(this, [0, 7], (b) => [gl(0, 3, b + 7, b)], { dir: "down" }); } },
    { id: "c-hum", n: 28, track: "low", title: "«مم-هم»: رنين الصدر", kind: "plan", tags: ["رنين الصدر", "همهمة", "3-2-1"],
      why: "يجعلك تشعر بصوت الصدر الحقيقي: الاهتزاز في عظم الصدر. هذا الرنين هو ما يعطي القرار عمقه وقوّته دون أن تضغط على الحلق.",
      how: ["يد مسطّحة على عظم الصدر.", "غنِّ 3-2-1 نزولاً على «مممم»، كأنك توافق أحداً بـ«مم-هم» مقتنعاً.", "الصوت بمستوى الكلام: دافئ وغير مضغوط.", "كل تكرار أخفض بنصف درجة حتى أسفل مداك المريح."],
      good: "تشعر بالاهتزاز تحت يدك، والحلق مرتاح.", bad: "الصوت يضعف في الأسفل: لا تدفع، ابقَ بمستوى الكلام وخذ نَفَساً قبل كل تكرار.",
      voice: { v: "m" }, dir: "نزولاً نصف درجة بنصف درجة",
      plan() { return climb(this, [0, 4], (b) => arp(b, [4, 2, 0]), { dir: "down" }); } },
    { id: "c-yah", n: 29, track: "low", title: "«يا يا يا»: صوت الكلام يغنّي", kind: "plan", tags: ["صوت الصدر", "متقطّع", "مستوى الكلام"],
      why: "صوت الصدر الصحّي قريب جداً من صوت الكلام. «يا» القصيرة الواضحة تجمع الأحبال بقوّة طبيعية، فتبني صوتاً منخفضاً واضحاً ومسموعاً بلا خشخشة.",
      how: ["قل «يا» كما تنادي صديقاً في الغرفة، ثم غنِّها: 1-3-5-3-1.", "كل «يا» قصيرة ونظيفة، والبطن يعطي دفعة صغيرة.", "لا تخفض الذقن نحو الصدر لتصل إلى الأسفل: الرأس مستقيم.", "نصعد نصف درجة في كل تكرار في النصف الأسفل من صوتك."],
      good: "كل «يا» واضحة وقوية، دون أن تؤلم.", bad: "تتعب بسرعة أو يُبحّ الصوت: «يا» أخفّ، كأنك تتكلّم لا تصرخ.",
      voice: { v: "a", fx: "staccato" }, dir: "في النصف الأسفل من صوتك، نصف درجة بنصف درجة",
      plan() { return climb(this, [0, 7], (b) => arp(b, [0, 4, 7, 4, 0], { stac: true })); } },
    { id: "c-desc", n: 30, track: "low", title: "النزول إلى القرار على «أوه»", kind: "plan", tags: ["سلّم نازل", "صوت الصدر", "حلق مفتوح"],
      why: "ينقل الصوت من الوسط إلى الأسفل دون أن يفقد جودته. كثير من المغنّين «يسقطون» في القرار فيصير الصوت ضعيفاً أو مبحوحاً. هنا تتعلّم أن تبقى مسنوداً حتى آخر نغمة.",
      how: ["5-4-3-2-1 نزولاً على «أوه» مستديرة، موصولة.", "كلما نزلت لا ترخِ النَّفَس: البطن يبقى يدعم الصوت.", "النغمة الأخيرة ممدودة: ثابتة وواضحة، بلا خشخشة.", "كل تكرار أخفض بنصف درجة."],
      good: "النغمة الأخيرة واضحة ومسموعة كالأولى.", bad: "يختفي الصوت في الأسفل: لا تضغط، توقّف عند النغمة التي تبقى فيها واضحاً.",
      voice: { v: "o" }, dir: "نزولاً نصف درجة بنصف درجة",
      plan() { return climb(this, [0, 7], (b) => arp(b, [7, 5, 4, 2, 0], { last: 3 }), { dir: "down" }); } },
    { id: "c-hold", n: 31, track: "low", title: "تثبيت القرار بنغمة ممتلئة", kind: "plan", tags: ["نغمة ممدودة", "قرار", "تحكّم"],
      why: "تثبيت النغمات المنخفضة مع تكبير خفيف ثم تصغير يبني القوّة في القرار، ويعلّمك أن تحافظ على النغمة صحيحة حتى عندما تخفّ قوّة الصوت في الأسفل.",
      how: ["خذ نَفَساً منخفضاً، وثبّت النغمة 6 عدّات على «أوه».", "كبّر قليلاً حتى الوسط ثم صغّر، والنغمة لا تتحرّك.", "اشعر بالاهتزاز في الصدر، والحلق واسع.", "كل تكرار أخفض بنصف درجة."],
      good: "النغمة ثابتة وممتلئة، والإبرة في الوسط.", bad: "تنخفض النغمة في آخرها: نَفَس أعمق، وابقَ داعماً بالبطن حتى النهاية.",
      voice: { v: "o", dyn: [[0, .5], [.5, 1], [1, .45]] }, dir: "نزولاً نصف درجة بنصف درجة",
      plan() { return climb(this, [0], (m) => [hold(0, 6, m)], { dir: "down" }); } },
    { id: "c-deep", n: 32, track: "low", deep: true, pass: 60, title: "قرار عميق: الأوكتاف نزولاً", kind: "plan", tags: ["أوكتاف نازل", "أسفل المدى", "مستوى متقدّم"],
      why: "المستوى الأخير: أن تصل إلى أخفض نغماتك، وتحتها بقليل، بصوت مسموع وصحيح. الانزلاق من الأعلى يحمل معه الرنين إلى الأسفل، فيبقى القرار واضحاً بدل أن يختفي.",
      how: ["انزلق من النغمة العالية أوكتافاً كاملاً على «أوه»، ببطء.", "ثبّت النغمة السفلى 3 عدّات: صغيرة لكن واضحة.", "إذا تحوّل الصوت إلى خشخشة، توقّف عند النغمة السابقة: لا تدفع نحو الأسفل.", "التمرين ينزل نغمتين تحت مداك المضبوط، تدريجياً."],
      good: "القرار مسموع وصحيح، والحلق مرتاح.", bad: "خشخشة أو ضغط على الحنجرة: هذا حدّك اليوم. سيتّسع مع الوقت، لا بالقوّة.",
      voice: { v: "o" }, dir: "نزولاً حتى نغمتين تحت مداك",
      plan() { return climb(this, [0, 12], (b) => [gl(0, 3, b + 12, b), hold(3, 3, b)], { dir: "down" }); } },
  ];
  const ALL = STAGES.flatMap((s) => s.ex).concat(VOC_EX);
  const EX = Object.fromEntries(ALL.map((x) => [x.id, x]));
  // ---------- المسارات (parcours) : les exercices rangés selon l'objectif ----------
  const PATHS = {
    warm: { name: "الإحماء", icon: "☀", goal: "إيقاظ الجسم والنَّفَس والصوت قبل الغناء أو قبل السهرة. كل شيء بهدوء، وفي المنطقة المريحة: التمارين لا تصل إلى السقف.", when: "كل يوم قبل الغناء، وقبل كل سهرة", stages: [
      { t: "الجسم والنَّفَس", d: "قبل أيّ نغمة: نرخي العضلات ونوقظ النَّفَس.", ids: ["corps", "souffle"] },
      { t: "إيقاظ الصوت", d: "تمارين لا يستطيع فيها الصوت أن يضغط.", ids: ["trille", "paille", "mmm"] },
      { t: "تليين المدى", d: "نعبر الصوت كلّه بخفّة، من الأسفل إلى الأعلى.", ids: ["ng"] },
    ] },
    high: { name: "تطوير الطبقات العالية", icon: "▲", goal: "بناء الصوت المختلط لتصعد بلا ضغط ولا انكسار. التمارين تصل إلى سقفك وتتجاوزه قليلاً حسب «تجاوز السقف». للتقدّم خطوة بخطوة، استعمل مسار «الطبقات العالية» في «فوكاليز».", when: "3 مرات في الأسبوع بعد الإحماء، لا يومين متتاليين", stages: [
      { t: "تحضير خفيف", d: "نُدفئ الصوت قبل أن نصعد.", ids: ["trille", "paille"] },
      { t: "عبور مناطق الانتقال", d: "من صوت الصدر إلى صوت الرأس دون «طقّة».", ids: ["ng", "ou", "nay"] },
      { t: "تثبيت الطبقات العالية", d: "نغمات عالية صغيرة ونظيفة، ثم أكبر.", ids: ["gue", "ouhfa", "sol4"] },
      { t: "الاسترجاع", d: "دائماً بعد العمل في الأعلى.", ids: ["fin"] },
    ] },
    mid: { name: "تقوية الطبقات الوسطى", icon: "●", goal: "صوت ممتلئ وثابت وصحيح في المنطقة التي تغنّي فيها أغلب الأغاني. التمارين تبقى في وسط صوتك.", when: "3 مرات في الأسبوع، بالتناوب مع الطبقات العالية", stages: [
      { t: "تحضير", d: "رنين في الأمام قبل الدقّة.", ids: ["trille", "mmm"] },
      { t: "الدقّة", d: "كل نغمة في مكانها بالضبط.", ids: ["doredo", "hijaz"] },
      { t: "النَّفَس والثبات", d: "التحكّم في الحجم وفي الفيبراتو دون أن تتحرّك النغمة.", ids: ["messa", "vib"] },
      { t: "اللون والحروف", d: "الصوت نفسه مع كل حرف.", ids: ["voyelles"] },
      { t: "الاسترجاع", d: "نهاية هادئة.", ids: ["fin"] },
    ] },
  };
  // Les trois parcours progressifs de l'onglet Vocalise : on valide un niveau pour ouvrir le suivant
  const TRACKS = {
    high: { name: "الطبقات العالية وصوت الرأس", icon: "▲", goal: "الهدف الأساسي: أن تصعد إلى الطبقات العالية وتستعمل صوت الرأس والصوت المختلط بشكل صحيح، دون أن تدفع أو تؤذي صوتك. نبدأ بالخفّة، ثم نعبر منطقة الانتقال، ثم نثبّت النغمات العالية." },
    mid: { name: "الوسط", icon: "●", goal: "صوت ممتلئ وصحيح في المنطقة التي تغنّي فيها أغلب الأغنية: الرنين، الدقّة، الربط، الحروف، النَّفَس والفيبراتو." },
    low: { name: "القرار وصوت الصدر", icon: "▼", goal: "قرار دافئ ومسموع بلا خشخشة ولا ضغط: حنجرة مرتخية، رنين في الصدر، ونزول مسنود حتى أخفض نغماتك." },
  };
  Object.keys(TRACKS).forEach((k) => { TRACKS[k].ids = VOC_EX.filter((x) => x.track === k).map((x) => x.id); });
  if (!PATHS[st.path]) st.path = "warm";
  if (!TRACKS[st.track]) st.track = "high";
  // Progression : niveaux validés et niveaux passés (« sautés »). Rien n'est verrouillé :
  // le niveau en cours est le premier ni validé ni sauté, mais on peut ouvrir et chanter n'importe quel niveau.
  function pstate() {
    const s = store.get("vstate", null);
    if (s) return { passed: s.passed || [], skipped: s.skipped || [] };
    const old = store.get("vprog", {}), o = { passed: [], skipped: [] }; // ancienne progression (compteur par parcours)
    Object.keys(TRACKS).forEach((k) => o.passed.push(...TRACKS[k].ids.slice(0, old[k] || 0)));
    return o;
  }
  const saveP = (o) => store.set("vstate", o);
  const levelOf = (ex) => (ex.track ? TRACKS[ex.track].ids.indexOf(ex.id) : -1);
  function currentOf(k) { const s = pstate(); return TRACKS[k].ids.find((id) => !s.passed.includes(id) && !s.skipped.includes(id)) || null; }
  function status(ex) {
    if (!ex.track) return "free";
    const s = pstate();
    if (s.passed.includes(ex.id)) return "passed";
    if (s.skipped.includes(ex.id)) return "skipped";
    return currentOf(ex.track) === ex.id ? "current" : "upcoming";
  }
  const viewStages = () => (st.view === "voc"
    ? [{ t: TRACKS[st.track].name, d: TRACKS[st.track].goal, ids: TRACKS[st.track].ids }]
    : PATHS[st.path].stages).map((s) => Object.assign({}, s, { ex: s.ids.map((id) => EX[id]) }));
  const viewList = () => [...new Set(viewStages().flatMap((s) => s.ex))];

  // ---------- متابعة اليوم ----------
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const done = new Set(store.get("done-" + today(), []));
  function updateDone() {
    // Progression du jour dans la vue affichée (parcours choisi ou onglet Vocalise)
    const l = viewList(), n = l.filter((x) => done.has(x.id)).length;
    $("done-n").textContent = `${n} / ${l.length}`;
    $("done-bar").style.width = (l.length ? n / l.length * 100 : 0) + "%";
  }

  const topOf = (ex) => ex.kind === "notes" ? Math.max(...ex.steps) : ex.kind === "glide" ? Math.max(ex.from, ex.to) : 0;
  // Toutes les marches de l'exercice : on monte jusqu'au plafond (+ dépassement choisi), puis on redescend.
  // Au moins 5 marches en montée : si la place manque, on part un peu plus bas.
  function reps(ex) {
    const top = topOf(ex), z = zone();
    let hi = z.hi + z.stretch - top;
    let lo = ex.kind === "hold" ? z.lo + 3 : z.lo;
    if (hi - lo < 4) lo = Math.max(st.low - 4, hi - 4);
    if (hi < lo) hi = lo;
    const step = hi - lo > (ex.kind === "hold" ? 6 : 10) ? 2 : 1;
    const up = [];
    for (let r = lo; r <= hi; r += step) up.push(r);
    if (up[up.length - 1] !== hi) up.push(hi);
    if (ex.id === "fin") return up.slice().reverse(); // récupération : on ne fait que descendre
    return up.length > 1 ? up.concat(up.slice(0, -1).reverse()) : up;
  }
  // Toutes les répétitions d'un exercice : [{ base, ev: [{ t, d (en temps), m, m2, … }] }]
  function plan(ex, beat) {
    if (ex.plan) return ex.plan();
    return reps(ex).map((base) => ({ base, ev: patternEvents(ex, base, beat).map((e) => Object.assign({}, e, { t: e.t / beat, d: e.d / beat })) }));
  }
  const evTop = (ev) => Math.max(...ev.map((e) => Math.max(e.m, e.m2 === undefined ? e.m : e.m2)));
  const evLow = (ev) => Math.min(...ev.map((e) => Math.min(e.m, e.m2 === undefined ? e.m : e.m2)));
  function rangeText(ex) {
    if (ex.kind === "timer" || ex.kind === "breath") return "";
    if (ex.plan) {
      const pl = ex.plan(), lo = Math.min(...pl.map((r) => evLow(r.ev))), hi = Math.max(...pl.map((r) => evTop(r.ev))), over = hi - st.high;
      return `<p class="ex-range">${lo === hi ? `على <b>${name(lo)}</b>` : `من <b>${name(lo)}</b> إلى <b>${name(hi)}</b>`}${over > 0 ? ` <span class="over">(+${over} فوق السقف)</span>` : ""} · ${pl.length} تكرارات، ${esc(ex.dir)}</p>`;
    }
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
  const exSet = (ex) => Object.assign({ inst: ex.inst || st.timbre, tempo: st.tempo, note: 0 }, store.get("exset-" + ex.id, {}));
  const setExSet = (id, patch) => { const ex = ALL.find((x) => x.id === id); store.set("exset-" + id, Object.assign(exSet(ex), patch)); };
  const MUSICAL = (ex) => ["notes", "glide", "hold", "plan"].includes(ex.kind);
  const INSTS = () => Object.assign({}, Inst.NAMES, { voice: "صوت" });
  const NOTE_AR = ["دو", "", "ري", "", "مي", "فا", "", "صول", "", "لا", "", "سي"], NOTE_EN = ["C", "", "D", "", "E", "F", "", "G", "", "A", "", "B"];
  function exSetHTML(ex) {
    if (!MUSICAL(ex)) return "";
    const c = exSet(ex);
    return `<div class="ex-set">
        <div class="field">الآلة
          <div class="seg" role="group" aria-label="الآلة">${Object.entries(INSTS()).map(([k, v]) => `<button type="button" data-xinst="${k}" data-ex="${ex.id}" aria-pressed="${c.inst === k}">${v}</button>`).join("")}</div>
        </div>
        ${ex.noteSel ? `<label class="field">النغمة
          <select data-xnote="${ex.id}">${NOTE_PCS.map((pc) => `<option value="${pc}"${pc === c.note ? " selected" : ""}>${ar ? NOTE_AR[pc] : NOTE_EN[pc]}</option>`).join("")}</select>
        </label>` : ""}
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
    return `<details class="ex-rep">
        <summary><span class="rp-score sm ${scoreCls(e.score)}">${e.score}%</span><b>آخر نتيجة</b><span>${esc(e.date)}${e.obs.length ? ` · ${e.obs.length} ملاحظات` : " · بلا ملاحظات"}</span></summary>
        ${reportHTML(e)}
        <p class="hint">تبقى هذه النتيجة هنا حتى تسجّل هذا التمرين مرّة أخرى.</p>
      </details>`;
  }
  // ---------- العرض : cartes compactes (une seule ouverte à la fois) ----------
  let openId; // carte ouverte ; undefined = choix par défaut (le niveau en cours dans l'onglet Vocalise)
  function durMin(ex) {
    if (!MUSICAL(ex)) return parseInt(ex.dur, 10) || 2;
    const beat = 60 / exSet(ex).tempo, k = st.mode === "call" ? 2 : 1;
    const beats = plan(ex, beat).reduce((a, r) => a + evLen(r.ev) * k + 1.5, 0);
    return Math.max(1, Math.round(beats * beat / 60));
  }
  function trackHead() {
    const ps = pstate();
    return `<div class="trk-row" role="tablist" aria-label="مسارات الفوكاليز">${Object.entries(TRACKS).map(([k, T]) => {
      const n = T.ids.length, p = T.ids.filter((id) => ps.passed.includes(id)).length, sk = T.ids.filter((id) => ps.skipped.includes(id)).length;
      const cid = currentOf(k), cur = cid ? EX[cid] : null;
      return `<button type="button" class="trk" role="tab" data-track="${k}" aria-selected="${k === st.track}">
          <span class="trk-i" aria-hidden="true">${T.icon}</span>
          <span class="trk-t"><b>${esc(T.name)}</b><small>${cur ? `المستوى ${levelOf(cur) + 1} من ${n} · ${esc(cur.title)}` : sk ? `${p} معتمدة · ${sk} تخطّيتها` : "اكتمل المسار ✓"}${cur && sk ? ` · تخطّيت ${sk}` : ""}</small></span>
          <span class="trk-bar" aria-label="${p} من ${n} مستويات معتمدة"><i style="width:${p / n * 100}%"></i></span>
        </button>`;
    }).join("")}</div>
      <p class="trk-goal">${esc(TRACKS[st.track].goal)}</p>
      <details class="coach"><summary>💡 كيف تتدرّب بهذه المسارات</summary>
        <ul>
          <li>كل حصّة: مسار «الإحماء» أوّلاً، ثم <b>المستوى الحالي في كل مسار من الثلاثة</b>. هكذا تتقدّم على كل صوتك معاً: القرار والوسط والطبقات العالية.</li>
          <li>المستوى يُعتمد إذا غنّيته حتى آخره والميكروفون مفعّل، بالدقّة المطلوبة، وبلا علامات ضغط. عندها ينتقل «المستوى الحالي» إلى التالي.</li>
          <li>علقت في مستوى؟ اضغط «تخطَّ هذا المستوى» وعُد إليه لاحقاً. يمكنك أيضاً فتح أيّ مستوى وتجربته في أيّ وقت: الترتيب نصيحة، لا قفل.</li>
          <li>كل تمرين يمرّ على كل نغمات منطقته، نصف درجة بنصف درجة، ويتكيّف مع مداك («صوتك والمُدوزِن»).</li>
          <li>لا تعمل الطبقات العالية يومين متتاليين. ألم أو بحّة؟ توقّف اليوم، فالصوت يتقدّم بالراحة أيضاً.</li>
        </ul>
        <button type="button" class="btn btn-link" data-reset="${st.track}">↺ إعادة مسار «${esc(TRACKS[st.track].name)}» من البداية</button>
      </details>`;
  }
  function renderStages() {
    if ($("np-home") && $("now-play").parentElement !== $("np-home")) $("np-home").appendChild($("now-play"));
    const stages = viewStages(), list = viewList();
    const mins = list.reduce((a, x) => a + durMin(x), 0);
    document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-selected", b.dataset.view === st.view));
    $("path-bar").hidden = st.view !== "path";
    $("path").value = st.path;
    if (openId === undefined && st.view === "voc") openId = currentOf(st.track);
    if (st.view === "path") {
      const P = PATHS[st.path], z = zone();
      $("path-head").innerHTML = `<div class="ph-top"><span class="ph-icon" aria-hidden="true">${P.icon}</span><div><b>${esc(P.name)}</b><p>${esc(P.goal)}</p></div></div>
        <div class="ph-facts"><span>⏱ حوالي ${mins} دقيقة</span><span>📅 ${esc(P.when)}</span><span>🎯 المنطقة: ${name(z.lo)} ← ${name(z.hi + z.stretch)}</span></div>
        <ol class="ph-road">${stages.map((s, i) => `<li><span>${i + 1}</span>${esc(s.t)}</li>`).join("")}</ol>`;
      let k = 0;
      $("stages").innerHTML = stages.map((s, si) => `
        <div class="stage">
          <h3 class="stage-t"><span>المرحلة ${si + 1}</span>${esc(s.t)}</h3>
          <p class="stage-d">${esc(s.d)}</p>
          <div class="ex-list">${s.ex.map((x) => exCard(x, ++k)).join("")}</div>
        </div>`).join("");
    } else {
      $("path-head").innerHTML = trackHead();
      $("stages").innerHTML = `<ol class="ladder">${list.map((x, i) => `<li class="rung ${status(x)}">${exCard(x, i + 1)}</li>`).join("")}</ol>`;
    }
    $("ex-mins").textContent = `(حوالي ${mins} دقيقة)`;
    // Un exercice en cours reste marqué comme tel après un nouveau rendu des cartes
    if (running) {
      const c = $("ex-" + running), b = document.querySelector(`[data-play="${running}"]`);
      if (c) c.classList.add("playing");
      if (b) b.textContent = "■ إيقاف";
    }
    if (demo) { const db = document.querySelector(`[data-demo="${demo}"]`), c = $("ex-" + demo); if (db) db.textContent = "■ إيقاف المثال"; if (c) c.classList.add("demoing"); }
    dockPanel();
    updateDone();
  }
  function levelBox(ex) {
    const stt = status(ex), pass = ex.pass || 70, cid = currentOf(ex.track);
    const crit = `<ul><li>دقّة ${pass}% على الأقل</li><li>بلا علامات ضغط</li><li>التمرين حتى آخره، والميكروفون مفعّل</li></ul>`;
    const self = store.get("vfull-" + ex.id, false) && stt !== "passed" ? `<p>أنجزت التمرين كاملاً بدون ميكروفون. إذا غنّيته بلا ضغط ولا ألم، والنغمات صحيحة، يمكنك اعتماده بنفسك:</p>
        <button type="button" class="btn btn-link" data-selfpass="${ex.id}">✓ أنجزته جيداً، اعتمده</button>` : "";
    if (stt === "passed") return `<p class="lvl ok">✓ مستوى معتمد${BEST[ex.id] ? ` · أفضل نتيجة ${BEST[ex.id].score}%` : ""}. أعده متى شئت للمراجعة.</p>`;
    if (stt === "skipped") return `<div class="lvl skip"><b>⏭ تخطّيت هذا المستوى</b><p>عُد إليه متى شئت: إذا نجحت فيه يُعتمد تلقائياً.</p>${crit}${self}</div>`;
    if (stt === "upcoming") return `<div class="lvl next"><b>مستوى لاحق</b><p>الترتيب المنصوح به يمرّ أوّلاً بـ«${esc(EX[cid].title)}»، لكن يمكنك تجربة هذا المستوى الآن. إذا نجحت فيه يُعتمد.</p>${self}</div>`;
    return `<div class="lvl cur"><b>لاعتماد هذا المستوى</b>${crit}${self}
        <button type="button" class="btn btn-link skip-btn" data-skip="${ex.id}">⏭ تخطَّ هذا المستوى الآن</button></div>`;
  }
  function exCard(ex, num) {
    const stt = status(ex), isDone = done.has(ex.id);
    const open = openId === ex.id;
    const lbl = ex.kind === "timer" ? "▶ المؤقّت" : ex.kind === "breath" ? "▶ مرشد التنفّس" : "▶ ابدأ التمرين";
    const dl = "🎧 استمع إلى المثال";
    const cap = ex.demo ? "مثال قصير بالصوت قبل أن تبدأ." : "صوت نموذجي يغنّي التمرين كما يجب أن تفعل.";
    const badge = stt === "passed" ? "✓" : stt === "skipped" ? "⏭" : num;
    const chip = stt === "passed" ? `<span class="st-chip ok">معتمد</span>` : stt === "current" ? `<span class="st-chip cur">المستوى الحالي</span>`
      : stt === "skipped" ? `<span class="st-chip skip">تمّ تخطّيه</span>` : stt === "upcoming" ? `<span class="st-chip lock">لاحقاً</span>` : isDone ? `<span class="st-chip ok">تمّ اليوم</span>` : "";
    const best = BEST[ex.id] ? `<span class="st-chip score ${scoreCls(BEST[ex.id].score)}">🏆 ${BEST[ex.id].score}%</span>` : "";
    const c = exSet(ex);
    return `<article class="ex card glass ${stt}${isDone ? " done" : ""}${open ? " open" : ""}" id="ex-${ex.id}">
      <button type="button" class="ex-head" data-open="${ex.id}" aria-expanded="${open}" aria-controls="exb-${ex.id}">
        <span class="ex-n">${badge}</span>
        <span class="ex-tt"><b class="ex-title">${esc(ex.title)}</b><small>${ex.track ? `المستوى ${num} · ` : ""}≈ ${durMin(ex)} د · ${ex.tags.map(esc).join(" · ")}</small></span>
        <span class="ex-chips">${chip}${best}</span>
        <span class="ex-chev" aria-hidden="true">⌄</span>
      </button>
      <div class="ex-body" id="exb-${ex.id}"${open ? "" : " hidden"}>
        <p class="ex-why"><b>لماذا؟</b> ${esc(ex.why)}</p>
        ${rangeText(ex)}
        <div class="ex-cta">
          <button type="button" class="btn btn-solid" data-play="${ex.id}" data-lbl="${lbl}">${lbl}</button>
          <button type="button" class="btn btn-link demo-btn" data-demo="${ex.id}" data-lbl="${dl}">${dl}</button>
          <span class="demo-cap" id="demo-cap-${ex.id}" aria-live="polite" data-def="${cap}">${cap}</span>
        </div>
        ${ex.track ? levelBox(ex) : ""}
        ${ex.kind === "breath" ? `<div class="two breath-set">
            <label class="field">الزفير <select data-exhale>${[10, 12, 15].map((v) => `<option value="${v}"${v === st.exhale ? " selected" : ""}>${v} ثانية</option>`).join("")}</select></label>
            <p class="hint">4 شهيق · 7 حبس · ${st.exhale} زفير · 6 دورات</p>
          </div><div class="breath" id="breath" hidden><div class="ring" id="ring"><span id="ring-t">استعدّ</span></div><p id="breath-info" class="hint"></p></div>` : ""}
        ${ex.kind === "timer" ? `<p class="timer" id="timer-${ex.id}" hidden>2:00</p>` : ""}
        <details class="ex-sec" open><summary>كيف تعمله <small>${ex.how.length} خطوات</small></summary>
          <ol class="steps">${ex.how.map((h) => `<li>${esc(h)}</li>`).join("")}</ol>
          <div class="feel"><p class="ok"><b>علامة جيّدة</b>${esc(ex.good)}</p><p class="ko"><b>إذا شعرت بشدّ</b>${esc(ex.bad)}</p></div>
        </details>
        ${MUSICAL(ex) ? `<details class="ex-sec"><summary>⚙ الإعدادات <small>${INSTS()[c.inst] || ""} · السرعة ${c.tempo}${ex.noteSel ? ` · من ${ar ? NOTE_AR[c.note] : NOTE_EN[c.note]}` : ""}</small></summary>${exSetHTML(ex)}</details>` : ""}
        ${ex.kind === "breath" ? breathLine() : bestLine(ex)}
        ${lastBlock(ex)}
        ${ex.track ? "" : `<label class="done-chk"><input type="checkbox" data-done="${ex.id}"${isDone ? " checked" : ""}> تمّ اليوم</label>`}
      </div>
    </article>`;
  }

  // ---------- الصوت (نفس مبدأ «نبرة»: موجات جيبية + توافقيات) ----------
  let ctx = null, master = null, nodes = [], timers = [], running = null;
  let breathRun = null, tl = null, demo = null;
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
  // Une note d'exercice, avec l'instrument choisi ou la voix modèle (« صوت ») ; off = secondes déjà passées dans la note
  let curVoice = {};
  function playEv(e, at, off) {
    off = off || 0;
    if (curInst === "voice") { Voice.init(ctx, master); Voice.sing(Object.assign({}, curVoice, e), at, off); return; }
    const d = e.d - off;
    if (e.glide) glide(off ? e.m + (e.m2 - e.m) * off / e.d : e.m, e.m2, at, d);
    else tone(e.m, at, d, e.sustain);
  }
  const stopSounds = () => { if (window.Inst) Inst.stop(); if (window.Voice) Voice.stop(); };

  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)); };
  function stopAll() {
    timers.forEach(clearTimeout); timers = [];
    nodes.forEach((o) => { try { o.stop(); } catch (e) { /* متوقّف أصلاً */ } }); nodes = [];
    stopSounds();
    if (breathRun) saveBreath();
    document.querySelectorAll("[data-play], [data-demo]").forEach((b) => { b.textContent = b.dataset.lbl; });
    document.querySelectorAll(".ex.demoing").forEach((e) => e.classList.remove("demoing"));
    document.querySelectorAll(".demo-cap").forEach((c) => { c.textContent = c.dataset.def; });
    demo = null; demoSegs = null;
    running = null; target = null; rep = null; tl = null;
    $("now-play").hidden = true;
    dockPanel();
    $("target").textContent = "–";
    document.querySelectorAll(".ex.playing").forEach((e) => e.classList.remove("playing"));
    const br = $("breath"); if (br) br.hidden = true;
    document.querySelectorAll(".timer").forEach((t) => { t.hidden = true; });
  }
  $("np-stop").addEventListener("click", () => abortSession());
  // Le panneau « en direct » se place dans la carte de l'exercice (ou de l'exemple) en cours
  function dockPanel() {
    const np = $("now-play"), id = running || demo, body = id && $("exb-" + id);
    if (body && !body.hidden) { const cta = body.querySelector(".ex-cta"); if (cta && cta.nextSibling !== np) cta.after(np); }
    else if (np.parentElement !== $("np-home")) $("np-home").appendChild(np);
  }

  function showNow(lbl, m, info) {
    $("now-play").hidden = false;
    $("np-lbl").textContent = lbl;
    $("np-note").textContent = m === null ? "–" : name(m);
    $("np-info").textContent = info;
  }
  const endNote = (e) => (e.m2 !== undefined ? e.m2 : e.m);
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
    const cfg = exSet(ex);
    const beat0 = 60 / cfg.tempo, sec = (s) => s / beat0;
    const r = plan(ex, beat0);
    if (!r.length) { stopAll(); return; }
    curInst = cfg.inst; curVoice = ex.voice || {};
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
    // Planification « à la volée » : les positions sont en temps (battements), converties
    // en secondes juste avant de jouer, pour qu'un changement de vitesse s'applique tout de suite.
    const acts = [];
    // kind : « model » (modèle à écouter), « turn » (à toi de chanter), « along » (on chante ensemble)
    const snd = (p, e, label, info, setT, more) => acts.push(Object.assign({ p, e, label, info, setT, kind: label === "استمع" ? "model" : label === "دورك!" ? "turn" : "along" }, more));
    const at = (p, fn) => acts.push({ p, fn });
    let p = sec(.25);
    r.forEach(({ base, ev }, i) => {
      const len = evLen(ev), top = evTop(ev);
      const info = `التكرار ${i + 1} / ${r.length}`;
      if (st.mode === "call") {
        ev.forEach((e) => snd(p + e.t, e, "استمع", info, false));
        at(p, () => { listening = true; });
        p += len + .5;
        const q = p;
        ev.forEach((e) => snd(q + e.t, e, "دورك!", info, true, { silent: true }));
        snd(p, { t: 0, d: sec(.25), m: ev[0].m, sustain: false }, null, info, false, { cue: true });
        at(p, () => beginRep(i, base, ex, top));
        at(p + len + sec(.25), () => endRep());
        p += len + 1;
      } else {
        ev.forEach((e) => snd(p + e.t, e, "غنِّ", info, true));
        at(p, () => beginRep(i, base, ex, top));
        at(p + len + sec(.2), () => endRep());
        p += len + 1;
      }
    });
    at(p + sec(.1), () => finish(ex));
    acts.sort((a, b) => a.p - b.p);
    const my = tl = { acts, i: 0, t0: ctx.currentTime, p0: 0, beat: beat0, sent: [] };
    const timeOf = (q) => my.t0 + (q - my.p0) * my.beat;
    my.timeOf = timeOf;
    const tick = () => {
      if (tl !== my) return; // exercice arrêté ou relancé
      const now = ctx.currentTime;
      while (tl === my && my.i < acts.length && timeOf(acts[my.i].p) <= now + .12) {
        const a = acts[my.i++], when = Math.max(now, timeOf(a.p)), ms = (when - now) * 1000;
        if (a.fn) { later(ms, a.fn); continue; }
        const e = Object.assign({}, a.e, { d: a.e.d * (a.cue ? beat0 : my.beat) });
        a.at = when; a.dur = e.d; // moment et durée réels : la courbe de référence suit exactement le son
        if (!a.silent) {
          if (a.cue && curInst === "voice") { Inst.init(ctx, master); Inst.note("oud", e.m, when, e.d); } // top départ : un petit son pincé
          else playEv(e, when);
          // On garde les notes envoyées pour pouvoir les rejouer avec un autre instrument
          my.sent = my.sent.filter((s) => s.when + s.e.d > now); my.sent.push({ when, e });
        }
        if (a.label) later(ms, () => { showNow(a.label, endNote(e), a.info); if (a.setT) setTargetNote(e); });
      }
      if (tl === my && my.i < acts.length) setTimeout(tick, 25);
    };
    tick();
    ensureLoop();
    setLiveInst(exSet(ex).inst); // si l'instrument a changé pendant le chargement du piano
  }
  // Changement d'instrument pendant l'exercice : on coupe les notes déjà programmées et on
  // rejoue avec le nouvel instrument ce qui sonne encore (à partir de maintenant) ou va sonner.
  async function setLiveInst(inst) {
    if (!tl || !ctx || inst === curInst) return;
    const my = tl;
    if (!(await Inst.preload(inst)) || tl !== my) return; // piano introuvable : on garde l'ancien son
    curInst = inst;
    stopSounds();
    const now = ctx.currentTime;
    my.sent = my.sent.filter((s) => s.when + s.e.d > now + .05);
    my.sent.forEach(({ when, e }) => {
      if (when >= now) playEv(e, when);
      else playEv(e, now + .02, now + .02 - when);
    });
  }
  // Changement de vitesse pendant l'exercice : on ré-ancre la ligne de temps sur « maintenant »
  function setLiveTempo(bpm) {
    if (!tl || !ctx) return;
    const now = ctx.currentTime;
    tl.p0 += (now - tl.t0) / tl.beat; tl.t0 = now; tl.beat = 60 / bpm;
  }

  // ---------- المثال : écouter l'exercice chanté par la voix modèle avant de commencer ----------
  function playDemo(ex) {
    const again = demo === ex.id;
    abortSession();
    if (again) return; // second clic : on arrête l'exemple
    audio(); Voice.init(ctx, master); Inst.init(ctx, master);
    demo = ex.id;
    const btn = document.querySelector(`[data-demo="${ex.id}"]`), cap = $("demo-cap-" + ex.id), card = $("ex-" + ex.id);
    if (btn) btn.textContent = "■ إيقاف المثال";
    if (card) card.classList.add("demoing");
    // Le graphe montre l'exemple : mêmes notes, mêmes instants, mêmes glissés et vibrato que ce qu'on entend
    demoSegs = [];
    $("np-lbl").textContent = "مثال"; $("np-note").textContent = "–"; $("np-you").textContent = "–"; $("np-info").textContent = ex.title;
    $("np-fb").textContent = ""; $("np-fb").className = "np-fb"; $("np-reps").innerHTML = "";
    $("now-play").hidden = false; dockPanel(); ensureLoop();
    const t0 = ctx.currentTime + .15, say = (t, txt) => later(Math.max(0, (t - ctx.currentTime) * 1000), () => { if (demo === ex.id) { if (cap) cap.textContent = txt; $("np-fb").textContent = txt; } });
    const sing = (e, at) => { Voice.sing(e, at); demoSegs.push(seg(at, e.d, e, "model", e.vib || null)); };
    let end = t0;
    if (ex.demo === "breath") {
      // 4-7-10 en accéléré : inspiration, blocage, « sss »
      say(t0, "شهيق من الأنف… (مثال مختصر)"); Voice.breath("in", t0, 2.2);
      say(t0 + 2.3, "احبس النَّفَس، الحلق مفتوح…");
      say(t0 + 4, "ازفر على «سسسس» بانتظام…"); Voice.breath("sss", t0 + 4, 5);
      end = t0 + 9.2;
    } else if (ex.demo === "sigh") {
      // Le soupir-bâillement « haaa » du haut vers le bas
      [0, 3.2].forEach((dt, i) => {
        say(t0 + dt, `تثاؤب وتنهيدة «هااا» من الأعلى إلى الأسفل (${i + 1}/2)…`);
        sing({ m: st.high - 2, m2: st.low, glide: true, d: 2.6, v: "a", fx: "breathy", dyn: [[0, .9], [1, .3]] }, t0 + dt);
      });
      end = t0 + 6;
    } else {
      // Les premières répétitions, chantées comme il faut (voyelles, vibrato, nuances)
      const beat = 60 / exSet(ex).tempo, pl = plan(ex, beat);
      const take = pl.slice(0, evLen(pl[0].ev) < 6 ? 2 : 1);
      let t = t0;
      take.forEach((r, i) => {
        say(t, `المثال: التكرار ${i + 1}، من ${name(evLow(r.ev))}${evTop(r.ev) !== evLow(r.ev) ? ` إلى ${name(evTop(r.ev))}` : ""}…`);
        r.ev.forEach((e) => {
          const ee = Object.assign({}, ex.voice, e, { d: e.d * beat });
          sing(ee, t + e.t * beat);
          (e.hints || []).forEach(([u, h]) => say(t + (e.t + u * e.d) * beat, "المثال: " + h));
        });
        t += (evLen(r.ev) + .8) * beat;
      });
      end = t;
    }
    say(end, "انتهى المثال. دورك: اضغط «ابدأ التمرين».");
    later((end - ctx.currentTime) * 1000 + 300, () => {
      if (demo !== ex.id) return;
      demo = null; demoSegs = null;
      $("now-play").hidden = true;
      if (btn) btn.textContent = btn.dataset.lbl;
      if (card) card.classList.remove("demoing");
    });
  }
  function finish(ex) {
    const s0 = sess;
    sess = null;
    stopAll();
    done.add(ex.id); store.set("done-" + today(), [...done]);
    // Exercice de parcours fait jusqu'au bout sans micro : l'élève pourra le valider lui-même
    if (ex.track && status(ex) !== "passed" && !mic) store.set("vfull-" + ex.id, true);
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
    const nt = e.target.closest("[data-xnote]");
    if (nt) { setExSet(nt.dataset.xnote, { note: +nt.value }); if (running !== nt.dataset.xnote) renderStages(); return; }
    const x = e.target.closest("[data-exhale]");
    if (x) { st.exhale = +x.value; save(); const h = x.closest(".breath-set").querySelector(".hint"); if (h) h.textContent = `4 شهيق · 7 حبس · ${st.exhale} زفير · 6 دورات`; }
  });

  $("stages").addEventListener("input", (e) => {
    const r = e.target.closest("[data-xtempo]");
    if (!r) return;
    setExSet(r.dataset.xtempo, { tempo: +r.value });
    const v = document.querySelector(`[data-tempo-v="${r.dataset.xtempo}"]`); if (v) v.textContent = r.value;
    if (running === r.dataset.xtempo) setLiveTempo(+r.value);
  });
  $("stages").addEventListener("click", async (e) => {
    const ib = e.target.closest("[data-xinst]");
    if (ib) {
      const id = ib.dataset.ex, inst = ib.dataset.xinst;
      setExSet(id, { inst });
      ib.parentElement.querySelectorAll("[data-xinst]").forEach((x) => x.setAttribute("aria-pressed", x === ib));
      // On fait entendre l'instrument choisi sur la note de départ
      if (!running) {
        audio(); Inst.init(ctx, master); Voice.init(ctx, master);
        if (inst === "voice") Voice.sing(Object.assign({}, EX[id].voice, { m: st.low + 5, d: 1.4 }), ctx.currentTime + .05);
        else if (await Inst.preload(inst)) Inst.note(inst, st.low, ctx.currentTime + .05, 1.2);
      }
      else if (running === id) setLiveInst(inst); // le nouveau son s'applique tout de suite
      return;
    }
    const db = e.target.closest("[data-demo]");
    if (db) { playDemo(EX[db.dataset.demo]); return; }
    const ob = e.target.closest("[data-open]");
    if (ob) { const id = ob.dataset.open; openId = openId === id ? null : id; renderStages(); if (openId) $("ex-" + id).scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    const sk = e.target.closest("[data-skip]");
    if (sk) { const nx = skipLevel(EX[sk.dataset.skip]); renderStages(); if (nx) $("ex-" + nx.id).scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    const sp = e.target.closest("[data-selfpass]");
    if (sp) { const nx = passLevel(EX[sp.dataset.selfpass]); renderStages(); if (nx) $("ex-" + nx.id).scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    let b = e.target.closest("[data-play]");
    if (!b) return;
    const id = b.dataset.play, ex = ALL.find((x) => x.id === id);
    if (running === id) { abortSession(); return; }
    abortSession();
    if (openId !== id) { openId = id; renderStages(); b = document.querySelector(`[data-play="${id}"]`); }
    running = id;
    b.textContent = "■ إيقاف";
    $("ex-" + id).classList.add("playing");
    dockPanel();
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
  function beginRep(i, base, ex, top) {
    listening = false;
    rep = { i, base, ex, top: top === undefined ? base + topOf(ex) : top, frames: 0, voiced: 0, inTune: 0, sharp: 0, flat: 0, cracks: 0, prev: null, dbs: [], silentSince: performance.now() };
  }
  // Une trame d'analyse pendant ton tour : comparée à la note exacte jouée à cet instant
  function trackFrame(m, db, now, ref) {
    if (!rep || !ref) return;
    rep.frames++;
    if (m === null) { if (rep.prev !== null) rep.silentSince = now; rep.prev = null; return; }
    const dev = fold((m - ref.m) * 100);
    rep.voiced++;
    rep.dbs.push(db);
    if (Math.abs(dev) < ref.tol) rep.inTune++; // tol : marge plus large pour le vibrato
    else if (dev > 0) rep.sharp++;
    else rep.flat++;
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
    // Exercices de nuances : le volume doit monter, ce n'est pas « pousser »
    const push = !r.ex.dynCheck && high && db !== null && sess.base !== null && db > sess.base + 6;
    let flatDyn = false;
    if (r.ex.dynCheck && r.dbs.length >= 10) {
      const s = [...r.dbs].sort((x, y) => x - y), span = s[Math.floor(s.length * .9)] - s[Math.floor(s.length * .1)];
      flatDyn = span < 6;
    }
    const notes = [];
    let strain = false;
    if (r.voiced < 4) notes.push("لم أسمعك في هذا التكرار");
    else {
      if (push) { notes.push("صوتك يقوى كثيراً مع الصعود: أنت تدفع، خفّف الحجم"); strain = true; }
      if (r.cracks >= 2) { notes.push(`انكسر الصوت ${r.cracks} مرات`); strain = true; }
      if (high && vr < .4) { notes.push("لم تستطع تثبيت النغمة"); strain = true; }
      if (r.sharp > r.voiced * .45) notes.push("أعلى من النغمة في أغلب الوقت");
      else if (r.flat > r.voiced * .45) notes.push("أخفض من النغمة في أغلب الوقت");
      if (flatDyn) notes.push("الحجم لم يتغيّر تقريباً: كبّر ثم صغّر بوضوح أكثر");
    }
    const res = { score, strain, voiced: r.voiced, base: r.base, top: r.top, flatDyn, push, cracks: r.cracks, sharp: r.voiced >= 4 && r.sharp > r.voiced * .45, flat: r.voiced >= 4 && r.flat > r.voiced * .45, weak: high && vr < .4, high };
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
  function liveFeedback(v, voiced, db, now, ref) {
    if (!sess) return;
    const ok = ref && rep;
    if (!voiced || v === null) {
      $("np-you").textContent = "–"; gauge("np-needle", "np-cents", null);
      if (ok && now - rep.silentSince > 700 && rep.voiced === 0) { $("np-fb").textContent = "لا أسمعك: غنِّ الآن"; $("np-fb").className = "np-fb mid"; }
      return;
    }
    $("np-you").textContent = name(v);
    if (!ok) { gauge("np-needle", "np-cents", null); return; }
    $("np-note").textContent = name(ref.m);
    const c = fold((v - ref.m) * 100), tol = ref.tol;
    gauge("np-needle", "np-cents", c, tol);
    const high = rep.base >= st.low + (st.high - st.low) * .45;
    let msg = Math.abs(c) < tol ? "صحيح ✓ حافظ عليها" : c < 0 ? "↑ ارفع قليلاً" : "↓ اخفض قليلاً";
    let cls = Math.abs(c) < tol ? "good" : "mid";
    // Consigne du moment (voyelle, nuance, vibrato) affichée avec la justesse
    const hints = ref.g.ev.hints;
    if (hints) { let h = ""; hints.forEach(([x, t]) => { if (ref.u >= x) h = t; }); if (h) msg = h + " · " + msg; }
    if (!rep.ex.dynCheck && high && sess.base !== null && db > sess.base + 8) { msg = "خفّف! لا تدفع الصوت"; cls = "strain"; }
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
    const flatDyn = rs.filter((r) => r.flatDyn);
    if (flatDyn.length) obs.push(`الحجم بقي تقريباً ثابتاً في ${flatDyn.length} من ${rs.length} تكرارات.`);
    if (flatDyn.length) adv.push("ابدأ أهدأ مما تظنّ، وكبّر حتى منتصف النغمة فقط: الفرق بين الهادئ والقويّ يجب أن يُسمع بوضوح.");
    const firstPush = push.length ? Math.min(...push.map((r) => r.top)) : null;
    if (push.length) adv.push(`المرة القادمة، اخفض الحجم إلى النصف قبل ${name(firstPush)} وضيّق الحرف («آ» نحو «أو»). اعمل تمرين «نغ» قبل هذا التمرين.`);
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
    if (!rp) { if (se.results.length) { $("report").hidden = false; $("report").innerHTML = `<p class="hint">لم أسمع صوتاً كافياً لتقييم هذا التمرين. تأكّد من تفعيل الميكروفون ومن الغناء في «دورك!».</p>${se.ex.track && status(se.ex) !== "passed" ? `<div class="lvl-banner"><b>لم يُعتمد المستوى بعد</b><p>لم يُسمع صوتك بما يكفي. اقترب من الميكروفون وأعد التمرين.</p></div>` : ""}`; } return; }
    const d = new Date();
    const entry = { ts: d.getTime(), date: `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
      exId: se.ex.id, exTitle: se.ex.title, low: st.low, high: st.high, stretch: st.stretch, ...rp, audio: blob };
    store.set("last-" + se.ex.id, { score: rp.score, strain: rp.strain, date: `${d.getDate()}/${d.getMonth() + 1}` });
    const id = await J.add(entry);
    entry.id = id;
    LAST[entry.exId] = entry;
    if (!BEST[entry.exId] || entry.score > BEST[entry.exId].score) BEST[entry.exId] = entry;
    showReport(entry);
    levelVerdict(se, rp);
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
  // Validation d'un niveau : le suivant s'ouvre
  function passLevel(ex) {
    if (!ex || !ex.track) return null;
    const ps = pstate();
    if (!ps.passed.includes(ex.id)) ps.passed.push(ex.id);
    ps.skipped = ps.skipped.filter((x) => x !== ex.id);
    saveP(ps); store.set("vfull-" + ex.id, false);
    const nx = currentOf(ex.track);
    openId = nx;
    return nx ? EX[nx] : null;
  }
  // Passer un niveau (on bloque dessus) : il reste ouvert et pourra être validé plus tard
  function skipLevel(ex) {
    if (!ex || !ex.track) return null;
    const ps = pstate();
    if (!ps.skipped.includes(ex.id) && !ps.passed.includes(ex.id)) ps.skipped.push(ex.id);
    saveP(ps);
    const nx = currentOf(ex.track);
    openId = nx;
    return nx ? EX[nx] : null;
  }
  function levelVerdict(se, rp) {
    const ex = se.ex;
    if (!ex.track || status(ex) === "passed") return;
    const pass = ex.pass || 70, full = rp.reps.length >= Math.ceil(se.n * .8);
    let html;
    if (rp.score >= pass && !rp.strain && full) {
      const nx = passLevel(ex);
      html = `<div class="lvl-banner ok"><b>🎉 تمّ اعتماد المستوى: «${esc(ex.title)}»</b><p>${nx ? `المستوى الحالي الآن: <b>${esc(nx.title)}</b>. خذ دقيقة راحة واشرب الماء قبل أن تبدأه.` : `أكملت مسار «${esc(TRACKS[ex.track].name)}» كلّه. استمرّ في مراجعة المستويات الأخيرة.`}</p></div>`;
    } else {
      const why = [];
      if (rp.score < pass) why.push(`الدقّة ${rp.score}% والمطلوب ${pass}%`);
      if (rp.strain) why.push("ظهرت علامات ضغط");
      if (!full) why.push("لم يُسمع التمرين حتى آخره");
      html = `<div class="lvl-banner"><b>لم يُعتمد المستوى بعد</b><p>${why.join(" · ")}. هذا طبيعي: أعده بهدوء، ويمكنك خفض السرعة في «الإعدادات».</p></div>`;
    }
    $("report").insertAdjacentHTML("afterbegin", html);
    renderStages();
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

  // ---------- كشف الطبقة والعرض المباشر ----------
  // Tout est daté sur l'horloge audio (ctx.currentTime) : la référence suit exactement les notes jouées
  // (heure réelle de chaque note, glissés, vibrato de la voix modèle, changement de vitesse en direct),
  // et la voix est datée au centre de la fenêtre d'analyse du micro.
  let target = null;
  function setTargetNote(e) { target = e; $("target").textContent = name(endNote(e)); }
  let demoSegs = null; // notes de l'exemple en cours (mêmes informations que pendant l'exercice)
  const VIB_HZ = 5.6;  // fréquence du vibrato de la voix modèle (voice-synth.js)
  const outLat = () => (ctx ? (ctx.outputLatency || 0) + (ctx.baseLatency || 0) : 0);
  const micLat = () => (an ? an.fftSize / 2 / ctx.sampleRate : 0) + .01;
  const clamp01 = (u) => Math.max(0, Math.min(1, u));
  function curveAt(pts, u) {
    if (!pts || !pts.length) return 0;
    if (u <= pts[0][0]) return pts[0][1];
    for (let k = 1; k < pts.length; k++) if (u <= pts[k][0]) { const [a, va] = pts[k - 1], [b, vb] = pts[k]; return b === a ? vb : va + (vb - va) * (u - a) / (b - a); }
    return pts[pts.length - 1][1];
  }
  // Une note de référence : début/fin en temps entendu (sortie audio comprise), hauteur de départ/arrivée, vibrato
  const seg = (s, d, e, kind, vib) => ({ s: s + outLat(), e: s + d + outLat(), m: e.m, m2: e.glide && e.m2 !== undefined ? e.m2 : e.m, vib, tol: e.tol || 35, ev: e, kind });
  function refSegs(t0, t1) {
    const out = [];
    if (tl && tl.acts) {
      const voiceVib = curInst === "voice";
      for (const a of tl.acts) {
        if (!a.e || a.cue) continue;
        const s = a.at !== undefined ? a.at : tl.timeOf(a.p), d = a.dur !== undefined ? a.dur : a.e.d * tl.beat;
        if (s + outLat() > t1 || s + d + outLat() < t0) continue;
        out.push(seg(s, d, a.e, a.kind, voiceVib ? (a.e.vib || curVoice.vib || null) : null));
      }
    } else if (demoSegs) demoSegs.forEach((g) => { if (g.s < t1 && g.e > t0) out.push(g); });
    return out;
  }
  // Hauteur exacte d'une note de référence à l'instant t (glissé linéaire en demi-tons, vibrato sinusoïdal)
  function segPitch(g, t, vib) {
    const u = clamp01((t - g.s) / Math.max(.001, g.e - g.s));
    let m = g.m + (g.m2 - g.m) * u;
    if (vib && g.vib) m += curveAt(g.vib, u) / 100 * Math.sin(2 * Math.PI * VIB_HZ * (t - g.s));
    return m;
  }
  // La note que l'élève doit chanter à l'instant t (son tour, ou « chanter avec ») ; 0,15 s de marge en fin de note
  function refAt(t) {
    let best = null;
    for (const g of refSegs(t - 1, t + 1)) {
      if (g.kind === "model" || t < g.s || t > g.e + .15) continue;
      if (!best || g.s > best.s) best = g;
    }
    return best ? { m: segPitch(best, Math.min(t, best.e), false), tol: best.tol, g: best, u: clamp01((t - best.s) / (best.e - best.s)) } : null;
  }

  // YIN (comme « Nabra »), limité à la tessiture : plus rapide, donc analysé plus souvent
  function yin(b, sr, fmin, fmax) {
    const N = b.length;
    let rms = 0; for (let i = 0; i < N; i++) rms += b[i] * b[i];
    if (Math.sqrt(rms / N) < .008) return null;
    const minTau = Math.max(2, Math.floor(sr / fmax)), maxTau = Math.min(Math.ceil(sr / fmin), Math.floor(N / 2) - 1);
    const W = N - maxTau - 2, diff = new Float32Array(maxTau + 2);
    for (let tau = minTau; tau <= maxTau + 1; tau++) {
      let d = 0; for (let i = 0; i < W; i++) { const v = b[i] - b[i + tau]; d += v * v; }
      diff[tau] = d;
    }
    const cm = new Float32Array(maxTau + 2);
    let cum = 0, best = 0;
    for (let tau = minTau; tau <= maxTau + 1; tau++) { cum += diff[tau]; cm[tau] = diff[tau] * (tau - minTau + 1) / Math.max(cum, 1e-12); }
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cm[tau] < .1) { while (tau + 1 <= maxTau && cm[tau + 1] < cm[tau]) tau++; best = tau; break; }
    }
    if (!best) { let v = 1; for (let tau = minTau + 1; tau <= maxTau; tau++) if (cm[tau] < v) { v = cm[tau]; best = tau; } if (v > .2) return null; }
    // Interpolation parabolique sur la différence brute : précision bien en dessous du cent
    let tau = best;
    if (best > minTau && best < maxTau + 1) {
      const a = diff[best - 1], c0 = diff[best], c = diff[best + 1], den = a + c - 2 * c0;
      if (den > 0) tau = best + (a - c) / (2 * den);
    }
    const f = sr / tau;
    return f >= fmin && f <= fmax ? midiOf(f) : null;
  }

  let mic = null, an = null, buf = null, recent = [], frames = null;
  let vhist = []; // voix : [{ t (horloge audio), m (lissée), raw }]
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
      ensureLoop();
      return true;
    } catch (err) {
      mic = null;
      const m = "تعذّر الوصول إلى الميكروفون (" + err.message + "). افتح الموقع المنشور واسمح باستعمال الميكروفون.";
      $("tuner-msg").textContent = m; $("vt-msg").textContent = m;
      return false;
    }
  }
  $("mic").addEventListener("click", () => {
    if (mic) { mic.getTracks().forEach((t) => t.stop()); mic = null; an = null; $("mic").textContent = "تفعيل الميكروفون"; $("take-low").disabled = $("take-high").disabled = true; $("tuner-msg").textContent = "الميكروفون متوقّف."; return; }
    startMic();
  });

  // Lissage léger, fidèle : médiane de 3 + filtre rapide ; un saut de plus d'un demi-ton est suivi dès qu'il est confirmé,
  // une erreur d'octave isolée est ignorée, un trou de moins de 60 ms est comblé.
  let sm = null, pendM = null, gap = 0, last3 = [];
  function smooth(m) {
    if (m === null) { if (++gap > 3) { sm = null; last3 = []; } return sm; }
    gap = 0;
    last3.push(m); if (last3.length > 3) last3.shift();
    const md = last3.length === 3 ? [...last3].sort((a, b) => a - b)[1] : m;
    if (sm === null) { sm = md; return sm; }
    const d = md - sm;
    if (Math.abs(Math.abs(d) - 12) < .7 && Math.abs(m - sm) > 6) return sm;
    if (Math.abs(d) > 1) { if (pendM !== null && Math.abs(md - pendM) < .6) { sm = md; pendM = null; } else pendM = md; return sm; }
    pendM = null;
    sm += d * .6;
    return sm;
  }

  let lastT = 0, frameReq = 0;
  function ensureLoop() { if (!frameReq) frameReq = requestAnimationFrame(frame); }
  function frame() {
    frameReq = 0;
    const now = performance.now();
    if (mic && an && now - lastT >= 16) { lastT = now; detect(now); }
    if (demoSegs && ctx) { // pendant l'exemple : la note entendue s'affiche comme « الهدف »
      const T = ctx.currentTime, g = demoSegs.find((d) => T >= d.s && T <= d.e);
      const txt = g ? name(segPitch(g, T, false)) : "–";
      if ($("np-note").textContent !== txt) $("np-note").textContent = txt;
    }
    drawRoll($("np-trace"), true);
    drawRoll($("trace"), false);
    if (mic || tl || demoSegs) ensureLoop();
  }
  function detect(now) {
    an.getFloatTimeDomainData(buf);
    let e2 = 0; for (let i = 0; i < buf.length; i++) e2 += buf[i] * buf[i];
    const db = 20 * Math.log10(Math.sqrt(e2 / buf.length) + 1e-9);
    const fmin = Math.max(50, hz(Math.min(st.low, 48) - 10)), fmax = Math.min(1500, hz(Math.max(st.high, 67) + 15));
    const m = yin(buf, ctx.sampleRate, fmin, fmax);
    const T = ctx.currentTime - micLat();
    const ref = refAt(T);
    trackFrame(m, db, now, ref);
    if (frames) frames.push(m);
    if (m !== null) recent.push([now, m]);
    recent = recent.filter((p) => now - p[0] < 1600);
    const v = smooth(m);
    vhist.push({ t: T, m: m === null && gap > 3 ? null : v });
    while (vhist.length && vhist[0].t < T - 12) vhist.shift();
    showYou(v, ref);
    liveFeedback(v, m !== null, db, now, ref);
  }

  // Aiguille et écart en cents (± 50 cents sur toute la largeur : un cent se voit)
  function gauge(needleId, centsId, c, tol) {
    const nd = $(needleId);
    if (c === null) { nd.style.opacity = .25; if (centsId) { $(centsId).textContent = "–"; $(centsId).className = "cents-v"; } return; }
    const cc = Math.max(-50, Math.min(50, c));
    nd.style.opacity = 1;
    nd.style.left = (50 + cc) + "%";
    const cls = Math.abs(c) < tol ? "ok" : Math.abs(c) < tol * 2 ? "near" : "off";
    nd.className = "needle " + cls;
    if (centsId) { $(centsId).textContent = `${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(Math.round(c))}`; $(centsId).className = "cents-v " + cls; }
  }
  let holdMsg = 0;
  function say(t) { $("tuner-msg").textContent = t; holdMsg = performance.now() + 3000; }
  function showYou(m, ref) {
    if (m === null) { $("you").textContent = "–"; gauge("needle", "t-cents", null); return; }
    $("you").textContent = name(m);
    const r = ref ? ref.m : Math.round(m), c = fold((m - r) * 100), tol = ref ? ref.tol : 25;
    gauge("needle", "t-cents", c, tol);
    if (performance.now() < holdMsg) return;
    if (ref) { $("target").textContent = name(ref.m); $("tuner-msg").textContent = Math.abs(c) < tol ? "صحيح ✓" : c > 0 ? "أعلى من المطلوب قليلاً" : "أخفض من المطلوب قليلاً"; }
    else $("tuner-msg").textContent = `${name(m)}  ${c > 0 ? "+" : ""}${Math.round(c)} سنت`;
  }

  // ---------- Le graphe : partition défilante (style « piano roll ») ----------
  // Passé à gauche, à venir à droite, trait vertical = maintenant. Bandes = notes à chanter (épaisseur = marge de justesse),
  // bleu = modèle à écouter, or = à toi de chanter. Ta voix : verte si juste, orange si proche, rouge si loin.
  const views = new WeakMap();
  if (window.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) { this.rect(x, y, w, h); };
  const COL = { bg0: "#141826", bg1: "#1C2236", rowB: "rgba(255,255,255,.035)", rowW: "rgba(255,255,255,.065)", grid: "rgba(255,255,255,.07)", gridC: "rgba(255,255,255,.2)",
    label: "rgba(235,238,255,.55)", now: "#F7C948", model: [120, 170, 255], turn: [247, 201, 72], ok: "#38D98A", near: "#FFC24B", off: "#FF5C61", free: "#5CC8FF" };
  function drawRoll(cv, main) {
    if (!cv) return;
    const W = cv.clientWidth, H = cv.clientHeight;
    if (!W || !H || cv.offsetParent === null) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const T = ctx ? ctx.currentTime - (an ? micLat() : 0) : 0;
    const GUT = 66, PAST = 3, FUT = main ? 4.5 : 1.5, px = GUT + (W - GUT) * (PAST / (PAST + FUT));
    const x = (t) => px + (t - T) * (W - GUT) / (PAST + FUT);
    const segs = ctx ? refSegs(T - PAST, T + FUT) : [];
    const pts = vhist.filter((p) => p.t >= T - PAST - .1);
    // Échelle verticale : cadrée sur les notes visibles et la voix, au moins 7 demi-tons, glisse en douceur
    let lo = Infinity, hi = -Infinity;
    segs.forEach((s) => { lo = Math.min(lo, s.m, s.m2); hi = Math.max(hi, s.m, s.m2); });
    // la voix élargit le cadre seulement si elle reste proche des notes (un bruit lointain ne doit pas écraser l'échelle)
    const sLo = lo, sHi = hi;
    pts.forEach((p) => { if (p.m !== null && (sLo === Infinity || (p.m > sLo - 5 && p.m < sHi + 5))) { lo = Math.min(lo, p.m); hi = Math.max(hi, p.m); } });
    if (lo === Infinity) { lo = (st.low + st.high) / 2 - 3; hi = lo + 6; }
    lo -= 1.6; hi += 1.6;
    if (hi - lo < 7) { const c = (lo + hi) / 2; lo = c - 3.5; hi = c + 3.5; }
    let v = views.get(cv);
    if (!v) { v = { lo, hi }; views.set(cv, v); }
    v.lo += (lo - v.lo) * .12; v.hi += (hi - v.hi) * .12;
    const y = (m) => H - 6 - (m - v.lo) / (v.hi - v.lo) * (H - 12), rowH = (H - 12) / (v.hi - v.lo);
    // Fond et lignes de notes (touches noires plus sombres, do renforcé)
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, COL.bg1); bg.addColorStop(1, COL.bg0);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.font = `600 ${Math.max(10, Math.min(12, rowH * .6))}px Cairo, sans-serif`; g.textBaseline = "middle"; g.direction = "ltr"; g.textAlign = "left";
    const cur = refAt(T);
    for (let m = Math.floor(v.lo); m <= Math.ceil(v.hi); m++) {
      const pc = ((m % 12) + 12) % 12, black = [1, 3, 6, 8, 10].includes(pc);
      g.fillStyle = black ? COL.rowB : COL.rowW;
      g.fillRect(GUT, y(m + .5), W - GUT, rowH);
      g.strokeStyle = pc === 0 ? COL.gridC : COL.grid; g.lineWidth = 1;
      g.beginPath(); g.moveTo(GUT, y(m + .5)); g.lineTo(W, y(m + .5)); g.stroke();
      const isT = (cur && Math.round(cur.m) === m) || (!cur && demoSegs && segs.some((d) => T >= d.s && T <= d.e && Math.round(segPitch(d, T, false)) === m));
      // étiquettes : toutes si la place le permet, sinon touches blanches, sinon les do seulement (+ la note visée)
      if (isT || (rowH >= 15) || (rowH >= 9 && !black) || pc === 0) {
        if (isT) { g.fillStyle = COL.now; g.beginPath(); g.roundRect(3, y(m) - 9, GUT - 6, 18, 9); g.fill(); }
        g.fillStyle = isT ? "#1A1A1A" : black ? "rgba(235,238,255,.35)" : COL.label;
        g.fillText(name(m), 7, y(m) + 1, GUT - 12);
      }
    }
    // Notes de référence : bande = marge de justesse, trait central = hauteur exacte (glissés et vibrato compris)
    g.lineCap = "round"; g.lineJoin = "round";
    segs.forEach((s) => {
      const c = s.kind === "model" ? COL.model : COL.turn, active = T >= s.s && T <= s.e, past = s.e < T;
      const a = past ? .45 : 1;
      const path = () => {
        g.beginPath();
        const t0 = Math.max(s.s, T - PAST - .2), t1 = Math.min(s.e, T + FUT + .2), n = s.m === s.m2 && !s.vib ? 1 : Math.max(2, Math.ceil((t1 - t0) / .012));
        for (let k = 0; k <= n; k++) { const t = t0 + (t1 - t0) * k / n, yy = y(segPitch(s, t, true)); if (k) g.lineTo(x(t), yy); else g.moveTo(x(t), yy); }
      };
      path(); g.strokeStyle = `rgba(${c},${(active ? .42 : .26) * a})`; g.lineWidth = Math.max(6, rowH * s.tol / 50); g.stroke();
      path(); g.strokeStyle = `rgba(${c},${(active ? 1 : .8) * a})`; g.lineWidth = active ? 2.5 : 1.8; g.stroke();
    });
    // Voix : couleur selon l'écart à la note à chanter à cet instant
    g.lineWidth = 3.2;
    let prev = null;
    pts.forEach((p) => {
      if (p.m === null || !prev || prev.m === null || p.t - prev.t > .12) { prev = p; return; }
      const r = refAt(p.t), dev = r ? Math.abs(fold((p.m - r.m) * 100)) : null;
      g.strokeStyle = dev === null ? COL.free : dev < r.tol ? COL.ok : dev < r.tol * 2 ? COL.near : COL.off;
      g.beginPath(); g.moveTo(x(prev.t), y(prev.m)); g.lineTo(x(p.t), y(p.m)); g.stroke();
      prev = p;
    });
    // Ligne « maintenant », point de la voix et écart en cents
    g.strokeStyle = "rgba(247,201,72,.85)"; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(px, 0); g.lineTo(px, H); g.stroke();
    g.fillStyle = COL.now; g.beginPath(); g.moveTo(px - 5, 0); g.lineTo(px + 5, 0); g.lineTo(px, 6); g.fill();
    const lp = pts.length ? pts[pts.length - 1] : null;
    if (lp && lp.m !== null && T - lp.t < .15 && (lp.m > v.hi || lp.m < v.lo)) {
      // voix hors cadre : flèche au bord (trop haut / trop bas)
      const up = lp.m > v.hi, yy = up ? 4 : H - 4, d = up ? 1 : -1;
      g.fillStyle = COL.off; g.beginPath(); g.moveTo(px - 8, yy + 12 * d); g.lineTo(px + 8, yy + 12 * d); g.lineTo(px, yy); g.fill();
      g.font = "800 12px Cairo, sans-serif"; g.textAlign = "left"; g.fillText(name(lp.m), px + 12, yy + 8 * d);
    } else if (lp && lp.m !== null && T - lp.t < .15) {
      const r = refAt(lp.t), dev = r ? fold((lp.m - r.m) * 100) : null, col = dev === null ? COL.free : Math.abs(dev) < r.tol ? COL.ok : Math.abs(dev) < r.tol * 2 ? COL.near : COL.off;
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 12;
      g.beginPath(); g.arc(x(lp.t), y(lp.m), 5.5, 0, 7); g.fill(); g.shadowBlur = 0;
      if (dev !== null) {
        const txt = `${dev > 0 ? "+" : dev < 0 ? "−" : ""}${Math.abs(Math.round(dev))}¢`;
        g.font = "800 13px Cairo, sans-serif"; g.textAlign = "left";
        g.fillStyle = "rgba(20,24,38,.85)"; g.beginPath(); g.roundRect(x(lp.t) + 9, y(lp.m) - 11, g.measureText(txt).width + 12, 22, 6); g.fill();
        g.fillStyle = col; g.fillText(txt, x(lp.t) + 15, y(lp.m) + 1);
      }
    }
    if (main && !segs.length && !pts.length) {
      g.fillStyle = COL.label; g.textAlign = "center"; g.font = "600 13px Cairo, sans-serif";
      g.fillText("تظهر هنا النغمات المطلوبة وصوتك", (GUT + W) / 2, H / 2);
    }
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
  window.addEventListener("resize", () => ensureLoop());
  ensureLoop();
})();
