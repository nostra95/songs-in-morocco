/* Page Oreille : quiz notes / accords (guitare, piano, oud, qanoun) et quiz maqamat
   (extraits générés au quart de ton près, puis chansons connues intégrées depuis YouTube). */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem("oreille:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("oreille:" + k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  };
  const rnd = (n) => Math.floor(Math.random() * n);
  const pick = (a) => a[rnd(a.length)];
  const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const mod = (x, n) => ((x % n) + n) % n;

  // ---------- Réglages ----------
  const st = {
    tab: store.get("tab", "nc"),
    mode: store.get("mode", { nc: "notes", mq: "gen" }),
    level: store.get("level", { notes: 1, chords: 1, gen: 1, songs: 1 }),
    inst: store.get("inst", { notes: "piano", chords: "guitar", gen: "oud" }),
    genre: store.get("genre", "all"),
    fr: store.get("fr", true),
  };
  const save = () => ["tab", "mode", "level", "inst", "genre", "fr"].forEach((k) => store.set(k, st[k]));
  const stats = store.get("stats", {}); // clé « mode:niveau » → { best, passes }
  const allTime = store.get("all", { ok: 0, n: 0, best: 0 });

  // ---------- Audio ----------
  let ctx = null, master = null;
  async function audio(inst) {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") await ctx.resume();
    Inst.init(ctx, master);
    if (inst === "piano") await Inst.preload("piano");
    return ctx;
  }
  const INSTS = { guitar: "غيتار", piano: "بيانو", oud: "عود", qanun: "قانون" };
  let playId = 0;
  function stopSound() { playId++; if (ctx) Inst.stop(); }

  // ---------- Noms ----------
  const N_FR = ["دو", "دو♯", "ري", "مي♭", "مي", "فا", "فا♯", "صول", "صول♯", "لا", "سي♭", "سي"];
  const N_EN = ["C", "C♯", "D", "E♭", "E", "F", "F♯", "G", "G♯", "A", "B♭", "B"];
  const pcName = (pc) => (st.fr ? N_FR : N_EN)[mod(pc, 12)];
  const pcBoth = (pc) => `${N_FR[mod(pc, 12)]} (${N_EN[mod(pc, 12)]})`;
  const NAT = [0, 2, 4, 5, 7, 9, 11];

  // ---------- Accords ----------
  const Q = {
    maj: { iv: [0, 4, 7], sym: "", fr: "ماجور", why: "الأساس + ثالثة كبيرة (4 أنصاف تون) + خامسة: ثابت ومضيء." },
    min: { iv: [0, 3, 7], sym: "m", fr: "مينور", why: "الأساس + ثالثة صغيرة (3 أنصاف تون) + خامسة: أقتم، حزين." },
    dim: { iv: [0, 3, 6], sym: "dim", fr: "ناقص (°)", why: "ثالثتان صغيرتان متراكبتان، وخامسة ناقصة: متوتّر جداً، يريد أن يُحلّ." },
    aug: { iv: [0, 4, 8], sym: "aug", fr: "زائد (+)", why: "ثالثتان كبيرتان متراكبتان، وخامسة زائدة: عائم، كأنه معلَّق." },
    dom7: { iv: [0, 4, 7, 10], sym: "7", fr: "سابعة (7)", why: "أكورد ماجور + سابعة صغيرة: توتّر الدرجة المسيطرة التي تنادي الأكورد التالي (E7 قبل Am)." },
    maj7: { iv: [0, 4, 7, 11], sym: "maj7", fr: "ماجور سابعة (maj7)", why: "أكورد ماجور + سابعة كبيرة (نصف تون تحت الأوكتاف): ناعم، حالم، بلون الجاز." },
    m7: { iv: [0, 3, 7, 10], sym: "m7", fr: "مينور سابعة (m7)", why: "أكورد مينور + سابعة صغيرة: مينور ليّن ومرن، بلون السول." },
    sus2: { iv: [0, 2, 7], sym: "sus2", fr: "Sus2", why: "بلا ثالثة، وثانية مكانها: مفتوح، لا ماجور ولا مينور." },
    sus4: { iv: [0, 5, 7], sym: "sus4", fr: "Sus4", why: "بلا ثالثة، ورابعة مكانها: معلَّق، «ينتظر» النزول إلى الثالثة." },
  };
  const chordName = (root, q) => `${pcName(root)}${st.fr && Q[q].sym ? " " : ""}${Q[q].sym}`;
  // Tonalité de La mineur : les accords des grilles Am – G – F – E de la setlist
  const KEY_AM = [
    { r: 9, q: "min", deg: "i", fn: "أكورد الاستقرار (القرار): كل شيء يعود إليه." },
    { r: 2, q: "min", deg: "iv", fn: "الدرجة الرابعة المينور: تبتعد بهدوء عن Am." },
    { r: 4, q: "maj", deg: "V", fn: "الدرجة المسيطرة الماجور (صول# = الحسّاسة): تنادي العودة إلى Am. هو أكورد E في تسلسلاتك Am – G – F – E." },
    { r: 4, q: "dom7", deg: "V7", fn: "الدرجة المسيطرة مع السابعة: توتّر أكبر نحو Am." },
    { r: 7, q: "maj", deg: "VII", fn: "تون تحت Am: النزول Am – G – F – E يبدأ به." },
    { r: 5, q: "maj", deg: "VI", fn: "الأكورد الماجور على السادسة: دافئ، يمهّد غالباً لأكورد E." },
    { r: 0, q: "maj", deg: "III", fn: "الماجور النسبي لـ Am: لون دو ماجور نفسه، أكثر إشراقاً." },
  ];

  // ---------- Maqamat ----------
  const MQ = SD.MAQAMAT; // clé → [arabe, latin, degrés en cents]
  const MAIN8 = ["rast", "bayati", "hijaz", "nahawand", "kurd", "saba", "sikah", "ajam"];
  const ALL = Object.keys(MQ);
  const FAMILY = { rast: "rast", mahur: "rast", suznak: "rast", bayati: "bayati", bayati_shuri: "bayati", hijaz: "hijaz", hijazkar: "hijaz", hijazkar_kurd: "kurd",
    nahawand: "nahawand", nahawand_h: "nahawand", kurd: "kurd", saba: "saba", sikah: "sikah", huzam: "sikah", ajam: "ajam", jiharkah: "ajam", nikriz: "nikriz", nawa_athar: "nikriz", athar_kurd: "nikriz" };
  // Qarar traditionnel (cents au-dessus de Do)
  const HOME = { rast: 0, mahur: 0, suznak: 0, bayati: 200, bayati_shuri: 200, hijaz: 200, hijazkar: 0, hijazkar_kurd: 0,
    nahawand: 0, nahawand_h: 0, kurd: 200, saba: 200, sikah: 350, huzam: 350, ajam: 1000, jiharkah: 500, nikriz: 0, nawa_athar: 0, athar_kurd: 0 };
  const SIG = {
    rast: "ثالثة «بين بين» (على دو: دو ري مي½♭ فا): لا كبيرة ولا صغيرة، دافئة ونبيلة. والجنس نفسه يعود على الخامسة، بسابعة نصف بيمول هي أيضاً.",
    mahur: "راست في الأسفل (ثالثة نصف بيمول)، لكن بسابعة كبيرة حقيقية في الأعلى: أكثر إشراقاً من الراست.",
    suznak: "راست في الأسفل وحجاز على الخامسة (على دو: صول لا♭ سي دو): بداية دافئة، ثم صعود شرقي جداً.",
    bayati: "ثانية قصيرة من ثلاثة أرباع التون في البداية (على ري: ري مي½♭ فا صول): مينور رقيق وشرقي. ويحبّ اللحن أن يرتكز على الرابعة.",
    bayati_shuri: "بياتي في الأسفل، ثم حجاز على الرابعة: الخامسة منخفضة، مؤثّر جداً.",
    hijaz: "قفزة كبيرة من تون ونصف بين النغمتين الثانية والثالثة (على ري: ري مي♭ فا# صول): أشهر لون «شرقي»، متوتّر وحنون.",
    hijazkar: "جنسا حجاز أحدهما فوق الآخر (على دو: دو ري♭ مي فا / صول لا♭ سي دو): الثانية الزائدة في الأسفل وفي الأعلى.",
    hijazkar_kurd: "كرد في الأسفل (على دو: دو ري♭ مي♭ فا)، وحجاز في الأعلى (صول لا♭ سي دو): قاتم، ثم صعود لامع نحو الجواب.",
    nahawand: "السلّم المينور (على دو: دو ري مي♭ فا صول لا♭ سي♭)، غالباً بسابعة مرفوعة في الصعود: لون رومانسي، قريب من المينور الغربي.",
    nahawand_h: "المينور الهارموني: الحسّاسة (سي على دو) تصنع قفزة تون ونصف مع السادسة، وتقود بقوة إلى القرار.",
    kurd: "نصف تون فوق القرار مباشرة (على ري: ري مي♭ فا صول): مينور قاتم ورقيق، بلا ربع تون. المقام الغالب في الأغنية العربية الحديثة.",
    saba: "رابعة منخفضة (على ري: ري مي½♭ فا صول♭): يبدو اللحن كأنه يسقط درجة لحظة يهمّ بالصعود. أحزن المقامات، ولا يصعد كثيراً.",
    sikah: "القرار نفسه ربع تون (مي½♭): نغمة الاستقرار تُسمع «بين بين». حاضر بقوة في الطرب والإنشاد الديني.",
    huzam: "سيكاه في الأسفل (قرار بربع تون)، ثم حجاز على الثالثة: ربع التون والثانية الزائدة معاً، شديد التلوين.",
    ajam: "السلّم الماجور (على سي♭: سي♭ دو ري مي♭ فا صول لا): مضيء، احتفالي، بلا ربع تون.",
    jiharkah: "ماجور، لكن بسابعة نصف بيمول: ماجور «شرقي»، مغلَّف قليلاً في الأعلى.",
    nikriz: "ثانية زائدة بين الثالثة والرابعة (على دو: دو ري مي♭ فا# صول): حاضر بقوة في الموسيقى الشعبية.",
    nawa_athar: "نكريز في الأسفل وحجاز في الأعلى: ثانيتان زائدتان، درامي جداً.",
    athar_kurd: "كرد على القرار ثم رابعة زائدة: قاتم ودرامي، نادر.",
  };
  const mqLabel = (k) => `${MQ[k][0]} · ${MQ[k][1]}`;
  // Noms des notes d'un maqam posé sur un qarar donné (orthographe arabe : une lettre par degré)
  function mqNotes(k, tonic) {
    return SD.spellScale(tonic, MQ[k][2]).map((n) => (st.fr ? n.fr : n.west));
  }

  // Phrase mélodique idiomatique (degrés : -1 = sous le qarar, 7 = octave)
  const OPEN = [[0, 1, 2, 3, 2, 1, 2], [0, 1, 2, 1, 2, 3, 4, 3], [4, 3, 2, 3, 4, 5, 4], [0, 2, 1, 3, 2, 4], [-1, 0, 1, 2, 1, 2, 3], [2, 3, 4, 5, 6, 5, 4]];
  const CLOSE = [[3, 2, 1, 0], [4, 3, 2, 1, 0], [2, 1, 0, -1, 0], [3, 2, 1, 2, 1, 0], [5, 4, 3, 2, 1, 0]];
  function degCents(k, d) {
    const g = MQ[k][2];
    if (d === 7) return 1200;
    if (d < 0) return g[mod(d, 7)] - 1200;
    if (d > 7) return 1200 + g[d - 7];
    return g[d];
  }
  // need : degrés qui distinguent ce maqam des autres choix ; la phrase passe forcément par eux
  function mqEvents(k, kind, tonic, beat, need) {
    // tonic (cents au-dessus de Do) → hauteur MIDI du qarar entre Ré3 et Ré4
    let m0 = 48 + tonic / 100; while (m0 < 50) m0 += 12; while (m0 >= 62) m0 -= 12;
    const ev = [];
    let t = 0;
    const add = (d, len, vol) => { ev.push({ m: m0 + degCents(k, d) / 100, t, d: len * beat, v: vol || 1 }); t += len * beat; };
    if (kind === "scale") {
      [0, 1, 2, 3, 4, 5, 6, 7].forEach((d, i) => add(d, i === 7 ? 1.5 : 1));
      [6, 5, 4, 3, 2, 1, 0].forEach((d, i) => add(d, i === 6 ? 2 : 1));
    } else {
      let a = pick(OPEN).slice();
      const b = pick(CLOSE), used = new Set(a.concat(b));
      const miss = (need || []).filter((d) => !used.has(d));
      if (miss.some((d) => d >= 4)) a = a.concat([4, 5, 6, 7, 6, 5, 4, 3]);
      if (miss.some((d) => d < 4)) a = a.concat([0, 1, 2, 3, 2, 1]);
      const rhythm = [1, .5, .5, 1, .5, .5, 1, 1, .5, .5];
      a.forEach((d, i) => add(d, rhythm[i % rhythm.length]));
      t += .5 * beat;
      b.forEach((d, i) => add(d, i === b.length - 1 ? 2.2 : (i % 2 ? .5 : 1)));
    }
    return { ev, m0, len: t };
  }

  // ---------- Chansons (maqam sourcé, vidéo sur YouTube) ----------
  const GENRES = { all: "كل الأنماط", eg: "طرب مصري", lb: "لبناني", sy: "سوري", ma: "طرب مغربي", ar: "منوّعات عربية" };
  const SRC = {
    ml: (page, label) => [label || "سامي أبو شمّيس، maqamlessons.com (تحليل جملة بجملة)", "https://maqamlessons.com/analysis/" + page],
    noon: ["نون بوست، «هيمنة الكرد» (أمثلة أغانٍ حسب المقام)", "https://www.noonpost.com/37687/"],
    mw: ["موضوع، «شرح مقام الكرد» (قائمة أغانٍ من مقام الكرد)", "https://mawdoo3.com/%D8%B4%D8%B1%D8%AD_%D9%85%D9%82%D8%A7%D9%85_%D8%A7%D9%84%D9%83%D8%B1%D8%AF"],
    yt: (id, label) => [label, "https://www.youtube.com/watch?v=" + id],
  };
  const SONGS = [
    { id: "enta-omri", t: "Enta Omri", ar: "انت عمري", a: "Oum Kalthoum (ألحان محمد عبد الوهاب)", g: "eg", mq: "kurd", tonic: 900, yt: "mvJOkNKib00",
      why: "المقدمة الشهيرة من مقام الكرد على لا: لا – سي♭ – دو – ري – مي – فا – صول. اسمع جملة الافتتاح التي تدور حول لا وصول، ثم تصعد لا، سي♭، دو، ري: سي♭ على بعد نصف تون فوق القرار يعطي هذا اللون المينور القاتم والرقيق، بلا أي ربع تون.",
      src: [["ويكيبيديا (بالإنجليزية)، «Inta Omri»: مقام الكرد", "https://en.wikipedia.org/wiki/Inta_Omri"], SRC.yt("m8fJ5h8td0w", "نوتة المقدمة نغمة بنغمة (المايسترو أحمد براو): «مقام الكرد على لا»")] },
    { id: "nahr", t: "El Nahr El Khaled", ar: "النهر الخالد", a: "Mohamed Abdel Wahab", g: "eg", mq: "kurd", yt: "OFcq7KMWOKI",
      why: "لحن من مقام الكرد: اسمع كيف تنزل كل جملة إلى القرار بنصف تون (الثانية الصغيرة)، بلا نغمة «بين بين». نصف التون هذا فوق نغمة الاستقرار هو ما يميّز الكرد عن النهاوند (تون كامل) وعن البياتي (ثلاثة أرباع التون).",
      src: [SRC.noon] },
    { id: "bahlam", t: "Bahlam Bik", ar: "بحلم بيك", a: "Abdel Halim Hafez", g: "eg", mq: "hijaz", yt: "zvSVQzCl8ec",
      why: "يُسمع الحجاز ما إن يصعد اللحن من القرار: ثانية صغيرة، ثم قفزة كبيرة من تون ونصف (ري – مي♭ – فا♯ على ري). هذه القفزة، المميّزة للموسيقى الشرقية، تعطي الأغنية توتّرها الحلو المرّ.",
      src: [SRC.noon] },
    { id: "ghannili", t: "Ghannili Shwaya Shwaya", ar: "غنيلي شوي شوي", a: "Oum Kalthoum (ألحان زكريا أحمد)", g: "eg", mq: "suznak", yt: "Ik9I7OZr5x8",
      why: "عائلة الراست: الأسفل جنس راست (ثالثة نصف بيمول، مي½♭ على دو)، لكن حين يصعد اللحن فوق الخامسة يأخذ جنس حجاز (لا♭ ثم سي♮ على دو) بدل الراست الأعلى. هذا الحجاز على الخامسة هو ما يصنع السوزناك. يذكرها MaqamWorld مثالاً على السوزناك (1945)، ويضعها maqamlessons بين أغاني عائلة الراست.",
      src: [["MaqamWorld، صفحة السوزناك (مثال: «غنيلي شوي»، 1945)", "https://www.maqamworld.com/en/maqam/suznak.php"], SRC.ml("rast.html", "maqamlessons.com: صفحة الراست («غنيلي شوي»)")], avoid: ["rast", "mahur"] },
    { id: "lissa", t: "Lessa Faker", ar: "لسه فاكر", a: "Oum Kalthoum", g: "eg", mq: "ajam", yt: "Zp9g7sZ6guY",
      why: "البداية والنهاية من مقام العجم (السلّم الماجور). وفي الوسط يسافر اللحن: حجاز وبياتي على الخامسة، ومقطع من الصبا، ثم العودة إلى العجم، وكثيراً ما تمهّد لها سادسة مرفوعة. المقام الأساسي هو الذي تبدأ به الأغنية وتنتهي: العجم.",
      src: [SRC.ml("lissafakir.html")] },
    { id: "baeed", t: "Ba'id Annak", ar: "بعيد عنك", a: "Oum Kalthoum", g: "eg", mq: "bayati", tonic: 900, yt: "5jyhKjwbSQA",
      why: "بياتي على لا: لا – سي½♭ – دو – ري. الثانية، أخفض من سي وأعلى من سي♭، هي توقيع البياتي. تتنقّل الأغنية بين البياتي على القرار ونهاوند على الرابعة (ري)، مع صعود إلى العجم على السادسة.",
      src: [SRC.ml("ba3eed3annak.html"), SRC.yt("0nuNpXqxFeI", "النوتة نغمة بنغمة (المايسترو أحمد براو): «مقام البياتي على لا»")] },
    { id: "nora", t: "Noura Ya Noura", ar: "نورا يا نورا", a: "Farid El Atrache", g: "eg", mq: "bayati", yt: "J0ZWTTnWADY",
      why: "كان فريد الأطرش يلحّن كثيراً من مقام البياتي. هنا تستقرّ اللازمة على بياتي القرار (ثانية من ثلاثة أرباع التون)؛ والكوبليهات تصعد إلى الرابعة راستاً أو نهاونداً، ويبقى الموّال طويلاً في الراست على الرابعة قبل العودة إلى البياتي.",
      src: [SRC.ml("bayati.html", "maqamlessons.com: صفحة البياتي («نورا يا نورا»)")] },
    { id: "ya-tair", t: "Ya Tayr", ar: "يا طير", a: "Fairouz", g: "lb", mq: "ajam", yt: "U5eLSMTXCUk",
      why: "لحن من مقام العجم، أي ماجور: كل النغمات تُعزف على البيانو، والثالثة كبيرة صريحة. هذا الصفاء، بلا توتّر شرقي، هو ما يعطيها طابع تغريد الطير المضيء.",
      src: [SRC.noon] },
    { id: "sallimli", t: "Sallimli Alayh", ar: "سلملي عليه", a: "Fairouz", g: "lb", mq: "bayati", yt: "a7G6jXr65Ek",
      why: "بياتي: اسمع النغمة التي فوق القرار مباشرة، أخفض مما على البيانو (ثلاثة أرباع التون). يتأرجح اللحن بين القرار والرابعة، وهي الحركة المميّزة للبياتي.",
      src: [SRC.noon] },
    { id: "nassam", t: "Nassam Alayna El Hawa", ar: "نسّم علينا الهوى", a: "Fairouz", g: "lb", mq: "kurd", yt: "PY1Ue0ykOrA",
      why: "كرد: يعود اللحن إلى القرار بنصف تون، بلا ربع تون، وهذا ما يعطي الأغنية حنينها الهادئ. قارن بالبياتي: النزول نفسه فيه أوسع (ثلاثة أرباع التون) وأكثر «شرقية».",
      src: [SRC.mw] },
    { id: "ana-la-habibi", t: "Ana La Habibi", ar: "أنا لحبيبي", a: "Fairouz", g: "lb", mq: "kurd", yt: "5UAMf21kPk4",
      why: "كرد: ثانية صغيرة (نصف تون) فوق نغمة الاستقرار مباشرة، ثم سلّم مينور. لا قفزة شرقية ولا ربع تون: هذه هي بساطة الكرد.",
      src: [SRC.mw] },
    { id: "mal-sham", t: "Ya Mal El Sham", ar: "يا مال الشام", a: "Sabah Fakhri", g: "sy", mq: "rast", yt: "xM4ZHV8P2g0",
      why: "من كلاسيكيات حلب في مقام الراست (يقال في سوريا: «إذا طال ليلك فغنِّ راست»). ثالثة نصف بيمول فوق القرار، وارتكاز على الخامسة: اسمع ثالثة اللازمة، لا كبيرة ولا صغيرة.",
      src: [SRC.ml("rast.html", "maqamlessons.com: صفحة الراست («يا مال الشام»)")] },
    { id: "lamma-bada", t: "Lamma Bada Yatathanna", ar: "لما بدا يتثنى", a: "Sabah Fakhri", g: "sy", mq: "nahawand", yt: "-FT2x_HFJAc",
      why: "موشّح من مقام النهاوند (إيقاع سماعي ثقيل من 10 ضربات). لون مينور، مع سابعة مرفوعة تقود إلى القرار (المينور الهارموني). لا ربع تون فيه: يُعزف اللحن كاملاً على البيانو.",
      src: [["ويكيبيديا (بالإنجليزية)، «Lamma Bada Yatathanna»: مقام النهاوند", "https://en.wikipedia.org/wiki/Lamma_Bada_Yatathanna"]] },
    { id: "jadaka", t: "Jadaka El Ghaith", ar: "جادك الغيث", a: "Sabah Fakhri", g: "sy", mq: "huzam", yt: "MWyo0R88Oug",
      why: "عائلة السيكاه: القرار نفسه ربع تون (مي½♭). اسمع القفزة الكبيرة من تون ونصف فوق الثالثة (جنس حجاز على الثالثة): هذا الحجاز هو ما يجعل السيكاه هزاماً. وتعود نهاية كل مقطع لتستقرّ على القرار «بين بين».",
      src: [SRC.yt("79_uX5-Hjvg", "MuSikah (بطاقة الموشّح): «مقام الهزام (عائلة السيكاه)»"), SRC.ml("sikah.html", "maqamlessons.com: تحليل سيكاه على الأولى / حجاز على الثالثة")], avoid: ["sikah"] },
    { id: "yamurru", t: "Yamurru Ujban", ar: "يمر عجبا", a: "Sabah Fakhri", g: "sy", mq: "kurd", yt: "DLYHDzaWU_E",
      why: "كرد: نصف تون فوق القرار مباشرة، بلا أي نغمة «بين بين»، ونهاوند على الرابعة. تنزل الجمل لتستقرّ على القرار بنصف التون هذا. يصنّفها MaqamWorld وموضوع في الكرد؛ وبطاقة MuSikah تذكر حجاز كار كرد، وهو الشكل القديم للكرد بحسّاسة نحو الجواب.",
      src: [["MaqamWorld، صفحة الكرد (مثال: «يمرّ عجباً»)", "https://www.maqamworld.com/en/maqam/kurd.php"], SRC.mw, SRC.yt("c5pi-SOlXQc", "MuSikah (بطاقة الموشّح): «مقام حجاز كار كرد (عائلة الكرد)»")], avoid: ["hijazkar_kurd"] },
    { id: "yalli", t: "Yalli Ta'abna Snin Fi Hawah", ar: "يلي تعبنا سنين في هواه", a: "George Wassouf", g: "sy", mq: "sikah", yt: "dCaditHErFw",
      why: "سيكاه: نغمة الاستقرار نفسها ربع تون. ينهي صوت وسوف جمله على نغمة تبدو «نشازاً» قليلاً على البيانو: إنها قرار السيكاه، بين مي♭ ومي.",
      src: [SRC.noon] },
    { id: "zidini", t: "Zidini Ishqan", ar: "زيديني عشقا", a: "Kadim Al Sahir", g: "ar", mq: "nahawand", yt: "ACXtwSqQOxw",
      why: "نهاوند: سلّم مينور واسع ورومانسي، بلا ربع تون. يصعد اللحن مينوراً، وتعود السابعة المرفوعة كثيراً نحو القرار، وهو لون قريب من الموسيقى الكلاسيكية الغربية.",
      src: [SRC.noon] },
    { id: "amaken", t: "Al Amaken", ar: "الأماكن", a: "Mohammed Abdu", g: "ar", mq: "saba", yt: "DRBUHKmElkY",
      why: "صبا: الرابعة منخفضة، فيبدو اللحن كأنه «يسقط» في اللحظة التي ينبغي أن يصعد فيها. إنه مقام الشكوى والحنين، وتبقى الأغنية في الجزء المنخفض من المقام، كما يقتضي الصبا.",
      src: [SRC.noon] },
    { id: "3daqat", t: "3 Daqat", ar: "ثلاث دقات", a: "Abu ft. Yousra", g: "ar", mq: "ajam", yt: "ejvpVhvKesM",
      why: "عجم، أي السلّم الماجور: الثالثة الكبيرة الصريحة وغياب التوتّر الشرقي يعطيانها هذا الطابع المرح الراقص. من أكثر الأغاني العربية استماعاً، ودليل على أن النجاح لا يحتاج إلى ربع تون.",
      src: [SRC.noon] },
    { id: "waed", t: "Waed Menni", ar: "وعد مني", a: "Rahma Riad", g: "ar", mq: "bayati", yt: "qqVsf_k1yN8",
      why: "بياتي: الثانية فوق القرار ثلاثة أرباع التون، أخفض مما على البيانو. هذه النغمة هي ما يعطي الأغنية لونها الشرقي، فوق إنتاج بوب.",
      src: [SRC.noon] },
    { id: "sattar", t: "Ya Sattar", ar: "يا ستار", a: "Mohamed Hamaki", g: "ar", mq: "bayati", yt: "FBo8LCQqODQ",
      why: "بياتي في البوب المصري: اسمع النغمة التي فوق القرار مباشرة، منخفضة قليلاً. ترتكز اللازمة على الرابعة ثم تنزل إلى القرار، وهو الطريق الكلاسيكي للبياتي.",
      src: [SRC.noon] },
    { id: "harramt", t: "Harramt Ahebbak", ar: "حرمت أحبك", a: "Warda", g: "ar", mq: "hijazkar", yt: "JG7fhlJO3X4",
      why: "تفتتح الأغنية وتُختم بالحجاز كار (الحجاز على الجواب، بسابعة كبيرة). وفي الوسط تنزل وردة إلى النكريز على الرابعة، ثم إلى الحجاز على القرار، مع نهاوند واضح على الرابعة في الكوبليهات.",
      src: [SRC.ml("hijazandhijazkar.html")], avoid: ["hijaz"] },
    { id: "mabrouk", t: "Mabrouk", ar: "مبروك", a: "Balqees", g: "ar", mq: "hijaz", yt: "Rh9M8EBs6bw",
      why: "حجاز: القفزة الكبيرة من تون ونصف بين النغمتين الثانية والثالثة من اللحن. إنه الصوت «الشرقي» الذي يعرفه الجميع.",
      src: [SRC.noon] },
    { id: "ma-ana", t: "Ma Ana Illa Bashar", ar: "ما أنا إلا بشر", a: "Abdelwahab Doukkali", g: "ma", mq: "rast", tonic: 500, yt: "QIkuxDfUVW4",
      why: "راست على فا: فا – صول – لا½♭ – سي♭ – دو – ري – مي½♭ – فا. لا نصف البيمول (الثالثة) غير موجودة على البيانو. اسمع «ما أنا إلا بشر» التي تنطلق من فا وصول: حين يلمس اللحن لا، تُسمع «بين بين». وفي النزول تصير مي مي♭ حقيقية، كما يقتضي الراست.",
      src: [SRC.yt("WfG3Ii752hk", "النوتة نغمة بنغمة (المايسترو أحمد براو): «مقام الراست على فا»")] },
    { id: "marsoul", t: "Marsoul El Hob", ar: "مرسول الحب", a: "Abdelwahab Doukkali", g: "ma", mq: "bayati", tonic: 700, yt: "9ERqo9x2zJc",
      why: "بياتي على صول: صول – لا½♭ – سي♭ – دو – ري – مي♭ – فا. تدور المقدمة حول صول ولا نصف البيمول التي فوقها، وهي ثانية من ثلاثة أرباع التون. هذا توقيع البياتي، أكثر المقامات غناءً.",
      src: [SRC.yt("sNlfwqG5x0M", "النوتة نغمة بنغمة (المايسترو أحمد براو): «مقام البياتي على صول»")] },
    { id: "waqtach", t: "Waqtach Tghanni Ya Qalbi", ar: "وقتاش تغني يا قلبي", a: "Mohamed El Hayani", g: "ma", mq: "rast", tonic: 0, yt: "ClgDRv8Kdqc",
      why: "راست على دو: دو – ري – مي½♭ – فا – صول – لا – سي½♭. تعزف المقدمة مي½♭، فا، صول، فا، مي، ري، دو حول هذه الثالثة «بين بين». ويتحوّل مقطع إلى السوزناك (لا♭ وسي♮ في الأعلى) قبل العودة إلى الراست.",
      src: [SRC.yt("A72uHmjRKy0", "النوتة نغمة بنغمة (المايسترو أحمد براو): «مقام الراست على دو» + مقطع سوزناك")] },
  ];

  // ---------- Exercices et niveaux ----------
  const MODES = {
    nc: [["notes", "النغمات"], ["chords", "الأكوردات"]],
    mq: [["gen", "مقاطع مولَّدة"], ["songs", "أغانٍ"]],
  };
  const LEVELS = {
    notes: [
      { n: 1, t: "النغمات الطبيعية", d: "دو مرجعية، ثم نغمة بيضاء (من دو إلى سي): أيّها؟" },
      { n: 2, t: "كروماتيكي", d: "دو مرجعية، ثم أيّ نغمة من النغمات الاثنتي عشرة." },
      { n: 3, t: "أوكتافان", d: "دو مرجعية، ثم نغمة على مدى أوكتافين: تعرّف على اسمها أيّاً كان الأوكتاف." },
      { n: 4, t: "بلا مرجع", d: "بلا نغمة مرجعية: تعرّف على النغمة البيضاء «على البارد» (الأذن المطلقة)." },
    ],
    chords: [
      { n: 1, t: "ماجور / مينور / ناقص", d: "ماجور أم مينور أم ناقص؟ اللون الأساسي للأكوردات." },
      { n: 2, t: "+ 7 وsus4", d: "ماجور، مينور، سابعة أو sus4." },
      { n: 3, t: "أكوردات موسَّعة", d: "تسعة ألوان: maj7، m7، 7، dim، aug، sus2، sus4…" },
      { n: 4, t: "في لا مينور", d: "أكورد Am مرجعي، ثم أكورد من السلّم نفسه: Am، Dm، E، E7، G، F أو C (تسلسلات قائمة أغانيك)." },
    ],
    gen: [
      { n: 1, t: "سلالم · المقامات الثمانية", d: "السلّم صعوداً ونزولاً للمقامات الثمانية الكبرى: راست، بياتي، سيكاه، صبا، حجاز، نهاوند، كرد، عجم (مع أرباع التون)." },
      { n: 2, t: "جمل · المقامات الثمانية", d: "جملة لحنية قصيرة، كالتقسيمة، على أحد المقامات الثمانية الكبرى، بقرار يتغيّر." },
      { n: 3, t: "سلالم · المقامات الـ19", d: "سلالم المقامات التسعة عشر في الموقع: الثمانية الكبرى وفروعها (ماهور، سوزناك، بياتي شوري، حجاز كار، هزام، نكريز…)." },
      { n: 4, t: "جمل · المقامات الـ19", d: "جمل على المقامات التسعة عشر، مع اختيارات من العائلة نفسها: مستوى الخبراء." },
    ],
    songs: [{ n: 1, t: "أغانٍ", d: "اسمع بداية الغناء ونهايات الجمل، حيث يستقرّ اللحن على القرار، ثم اختر المقام." }],
  };

  // ---------- État du quiz ----------
  let q = null;            // question en cours
  let series = null;       // { key, list: [bool], total }
  let songQueue = [];
  const SERIES = 10;
  const curMode = () => st.mode[st.tab];
  const curLevel = () => st.level[curMode()] || 1;
  const keyOf = () => `${curMode()}:${curMode() === "songs" ? st.genre : curLevel()}`;

  // ---------- Génération des questions ----------
  function choicesFrom(answer, pool, n) {
    const others = shuffle(pool.filter((x) => x !== answer)).slice(0, n - 1);
    return shuffle([answer, ...others]);
  }
  function makeQuestion() {
    const mode = curMode(), lv = curLevel();
    if (mode === "notes") {
      const pool = lv === 2 ? [...Array(12).keys()] : NAT;
      const pc = pick(pool);
      let m = 60 + pc;
      if (lv === 3) m = pick([48, 60]) + pc;
      const opts = choicesFrom(pc, lv === 2 ? [...Array(12).keys()] : NAT, 4);
      return { mode, ans: pc, opts, m, ref: lv !== 4, label: (x) => pcName(x) };
    }
    if (mode === "chords") {
      if (lv === 4) {
        const ch = pick(KEY_AM.slice(1).concat(KEY_AM.slice(0, 1)));
        const ids = KEY_AM.map((c, i) => i), ai = KEY_AM.indexOf(ch);
        return { mode, key: true, ans: ai, opts: choicesFrom(ai, ids, 4), ch, label: (i) => chordName(KEY_AM[i].r, KEY_AM[i].q) };
      }
      const pool = lv === 1 ? ["maj", "min", "dim"] : lv === 2 ? ["maj", "min", "dom7", "sus4"] : Object.keys(Q);
      const qq = pick(pool), root = rnd(12);
      return { mode, ans: qq, opts: choicesFrom(qq, pool, lv === 1 ? 3 : 4), root, label: (x) => Q[x].fr };
    }
    if (mode === "gen") {
      const pool = lv <= 2 ? MAIN8 : ALL;
      const k = pick(pool);
      let opts;
      if (lv === 4) {
        const fam = ALL.filter((x) => x !== k && (FAMILY[x] === FAMILY[k] || MQ[x][2].slice(0, 4).join() === MQ[k][2].slice(0, 4).join()));
        const near = shuffle(fam).slice(0, 2);
        opts = shuffle([k, ...near, ...shuffle(ALL.filter((x) => x !== k && !near.includes(x))).slice(0, 3 - near.length)]);
      } else opts = choicesFrom(k, pool, 4);
      const kind = lv === 1 || lv === 3 ? "scale" : "phrase";
      const tonic = kind === "phrase" ? pick([0, 200, 500, 700, 900, 1000].concat([HOME[k]])) : HOME[k];
      const beat = kind === "scale" ? .42 : .3;
      // degrés où la bonne réponse diffère d'au moins un autre choix
      const need = [1, 2, 3, 4, 5, 6].filter((d) => opts.some((o) => o !== k && MQ[o][2][d] !== MQ[k][2][d]));
      return { mode, ans: k, opts, tonic, kind, beat, mel: mqEvents(k, kind, tonic, beat, need), label: (x) => mqLabel(x) };
    }
    // chansons
    if (!songQueue.length) songQueue = shuffle(SONGS.filter((s) => st.genre === "all" || s.g === st.genre));
    const s = songQueue.shift();
    const pool = MAIN8.filter((x) => x !== s.mq && !(s.avoid || []).includes(x) && FAMILY[x] !== FAMILY[s.mq]);
    const opts = shuffle([s.mq, ...shuffle(pool).slice(0, 3)]);
    return { mode, ans: s.mq, opts, song: s, label: (x) => mqLabel(x) };
  }

  // ---------- Lecture ----------
  const instOf = () => st.inst[curMode()] || "piano";
  async function playNote(m, at, inst, len) { Inst.note(inst, m, at, len || 1.4); }
  function chordNotes(root, iv, inst) {
    // Guitare/cordes : basse grave + accord ouvert ; piano : basse + accord serré au médium
    let r = 40 + mod(root - 4, 12); // de Mi2 à Ré#3
    const up = iv.map((x) => r + 12 + x);
    const notes = [r, ...up];
    if (iv.length === 3) notes.push(r + 24);
    return inst === "piano" ? notes.map((x) => x + 12) : notes;
  }
  function strum(notes, at, inst, gap, len) { notes.forEach((m, i) => Inst.note(inst, m, at + i * gap, (len || 2.2) - i * gap, i ? .75 : .9)); }
  async function playQuestion(opt) {
    if (!q) return;
    const o = opt || {};
    const inst = q.mode === "songs" ? "oud" : instOf();
    stopSound();
    const id = playId;
    await audio(inst);
    if (id !== playId) return;
    const t0 = ctx.currentTime + .08;
    if (q.mode === "notes") {
      let t = t0;
      if (q.ref && !o.noRef) { playNote(60, t, inst, 1.1); t += 1.3; }
      if (!o.refOnly) playNote(q.m, t, inst, 1.6);
    } else if (q.mode === "chords") {
      const gap = o.arp ? .32 : inst === "piano" ? .012 : inst === "guitar" ? .028 : .06;
      let t = t0;
      if (q.key) {
        if (!o.noRef) { strum(chordNotes(9, Q.min.iv, inst), t, inst, inst === "piano" ? .012 : .028, 1.6); t += 1.9; }
        if (!o.refOnly) strum(chordNotes(q.ch.r, Q[q.ch.q].iv, inst), t, inst, gap, 2.4);
      } else strum(chordNotes(q.root, Q[q.ans].iv, inst), t, inst, gap, 2.6);
    } else if (q.mode === "gen") {
      const k = o.as || q.ans, slow = o.slow ? 1.5 : 1;
      // pour comparer : la même phrase, degré par degré, dans l'autre maqam
      const ev = o.as ? q.mel.ev.map((e) => Object.assign({}, e, { m: q.mel.m0 + degCents(k, degreeIndex(q.ans, e.m - q.mel.m0)) / 100 })) : q.mel.ev;
      Inst.note(inst, q.mel.m0 - 12, t0, 2.5, .5);
      ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t * slow, e.d * slow + .15, e.v));
      const end = Math.max(...ev.map((e) => e.t + e.d)) * slow;
      Inst.note(inst, q.mel.m0 - 12, t0 + end - .3, 2.2, .45);
    } else if (q.mode === "songs" && o.scale) {
      const k = o.as || q.ans, s = q.song;
      const mel = mqEvents(k, "scale", s.tonic !== undefined ? s.tonic : HOME[k], .38);
      mel.ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t, e.d + .15, e.v));
    }
  }
  // degré (0..7, -1) le plus proche d'un intervalle en cents dans un maqam
  function degreeIndex(k, semis) {
    const c = semis * 100; let best = 0, err = 1e9;
    for (let d = -1; d <= 8; d++) { const e = Math.abs(degCents(k, d) - c); if (e < err) { err = e; best = d; } }
    return best;
  }

  // ---------- Affichage ----------
  function renderTabs() {
    document.querySelectorAll(".ear-tabs [data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === st.tab)));
    const lab = st.tab === "lab";
    document.querySelector(".ear-setup").hidden = lab; $("quiz").hidden = lab; $("ear-how").hidden = lab; $("labo").hidden = !lab;
    if (lab) return;
    $("modes").innerHTML = `<div class="seg">${MODES[st.tab].map(([k, t]) => `<button type="button" data-mode="${k}" aria-pressed="${k === curMode()}">${t}</button>`).join("")}</div>`;
    const mode = curMode(), lv = LEVELS[mode];
    $("levels").hidden = mode === "songs";
    $("levels").innerHTML = mode === "songs" ? "" : lv.map((l) => {
      const s = stats[`${mode}:${l.n}`];
      const badge = s && s.best >= 8 ? `<i class="lv-ok" title="مُجتاز: ${s.best}/10">✓</i>` : s ? `<i class="lv-best">${s.best}/10</i>` : "";
      return `<button type="button" class="lv" data-level="${l.n}" aria-pressed="${l.n === curLevel()}"><b>المستوى ${l.n}</b><span>${l.t}</span>${badge}</button>`;
    }).join("");
    const cur = mode === "songs" ? LEVELS.songs[0] : lv.find((l) => l.n === curLevel());
    $("lvl-desc").textContent = cur.d;
    $("inst-f").hidden = mode === "songs";
    $("inst").innerHTML = Object.entries(INSTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    $("inst").value = instOf();
    $("genre-f").hidden = mode !== "songs";
    $("genre").innerHTML = Object.entries(GENRES).map(([k, v]) => {
      const n = k === "all" ? SONGS.length : SONGS.filter((s) => s.g === k).length;
      return `<option value="${k}">${v} (${n})</option>`;
    }).join("");
    $("genre").value = st.genre;
    $("mq-lib").hidden = st.tab !== "mq";
    $("keys").hidden = mode !== "notes";
    renderLib(); renderKeys();
  }

  // ---------- Bibliothèque des maqamat (écoute libre) ----------
  const FAM_ORDER = [["rast", "راست"], ["bayati", "بياتي"], ["sikah", "سيكاه"], ["saba", "صبا"], ["hijaz", "حجاز"], ["nahawand", "نهاوند"], ["kurd", "كرد"], ["ajam", "عجم"], ["nikriz", "نكريز"]];
  let libOn = null;
  function renderLib() {
    $("lib-list").innerHTML = FAM_ORDER.map(([f, t]) => `<div class="lib-fam"><span class="lib-ft">${t}</span>${ALL.filter((k) => FAMILY[k] === f).sort((x, y) => (y === f) - (x === f))
      .map((k) => `<button type="button" class="chip lib-b" data-lib="${k}" aria-pressed="${libOn === k}">${esc(MQ[k][0])} <bdi class="lat-t">${esc(MQ[k][1])}</bdi></button>`).join("")}</div>`).join("");
  }
  async function playLib(k) {
    const inst = st.inst.gen || "oud";
    libOn = k; renderLib();
    const notes = mqNotes(k, HOME[k]);
    $("lib-info").innerHTML = `<b>${esc(MQ[k][0])}</b> <bdi class="lat-t">${esc(MQ[k][1])}</bdi> على ${esc(notes[0])}: ${notes.map((n, i) => `<span class="${MQ[k][2][i] % 100 ? "qt" : ""}">${esc(n)}</span>`).join(" ")}<br>${esc(SIG[k])}`;
    stopSound(); const id = playId;
    await audio(inst); if (id !== playId) return;
    const mel = mqEvents(k, "scale", HOME[k], .36), t0 = ctx.currentTime + .06;
    Inst.note(inst, mel.m0 - 12, t0, 2.4, .45);
    mel.ev.forEach((e) => Inst.note(inst, e.m, t0 + e.t, e.d + .15, e.v));
  }

  // ---------- Clavier de toutes les notes (Do4 → Do5) ----------
  const kbTimers = [];
  function renderKeys() {
    const whites = [0, 2, 4, 5, 7, 9, 11, 12], blacks = [[1, 1], [3, 2], [6, 4], [8, 5], [10, 6]];
    $("kb").innerHTML = whites.map((pc) => `<button type="button" class="kw" data-key="${pc}"><span>${esc(pcName(pc))}</span></button>`).join("")
      + blacks.map(([pc, pos]) => `<button type="button" class="kbk" data-key="${pc}" style="left:calc(${pos} * 100% / 8 - 100% / 32)"><span>${esc(pcName(pc))}</span></button>`).join("");
  }
  function flashKey(pc, at) {
    kbTimers.push(setTimeout(() => {
      const b = document.querySelector(`#kb [data-key="${pc}"]`); if (!b) return;
      b.classList.add("on"); setTimeout(() => b.classList.remove("on"), 380);
    }, Math.max(0, (at - ctx.currentTime) * 1000)));
  }
  async function playKeys(list, step) {
    const inst = instOf();
    stopSound(); kbTimers.splice(0).forEach(clearTimeout);
    const id = playId;
    await audio(inst); if (id !== playId) return;
    const t0 = ctx.currentTime + .05;
    list.forEach((pc, i) => { Inst.note(inst, 60 + pc, t0 + i * step, step + .5, .9); flashKey(pc, t0 + i * step); });
  }
  function renderScore() {
    const s = series || { list: [] };
    const ok = s.list.filter(Boolean).length;
    $("sc-ok").textContent = ok; $("sc-n").textContent = s.list.length;
    let streak = 0; for (let i = s.list.length - 1; i >= 0 && s.list[i]; i--) streak++;
    $("sc-streak").textContent = streak; $("sc-best").textContent = allTime.best;
    const total = s.total || SERIES;
    $("dots").innerHTML = Array.from({ length: total }, (_, i) => `<i class="${i < s.list.length ? (s.list[i] ? "ok" : "bad") : i === s.list.length ? "cur" : ""}"></i>`).join("");
  }
  function startSeries(autoplay) {
    stopSound();
    if (st.tab === "lab") return;
    songQueue = [];
    const total = curMode() === "songs" ? Math.min(SERIES, SONGS.filter((s) => st.genre === "all" || s.g === st.genre).length) : SERIES;
    series = { key: keyOf(), list: [], total };
    $("q-end").hidden = true;
    nextQuestion(autoplay);
  }
  function ytFacade(s) {
    return `<div class="yt-box"><button type="button" class="yt" data-yt="${s.yt}" style="background-image:url('https://i.ytimg.com/vi/${s.yt}/hqdefault.jpg')" aria-label="تشغيل «${esc(s.t)}» على يوتيوب"><span>▶</span></button></div>
      <p class="yt-meta"><a href="https://www.youtube.com/watch?v=${s.yt}" target="_blank" rel="noopener">فتح على يوتيوب ↗</a></p>`;
  }
  function nextQuestion(autoplay) {
    q = makeQuestion();
    const mode = q.mode;
    $("reveal").hidden = true; $("reveal").innerHTML = ""; $("q-next").hidden = true;
    $("q-ref").hidden = !(mode === "notes" && q.ref) && !(mode === "chords" && q.key);
    $("q-slow").hidden = !(mode === "chords" || mode === "gen");
    $("q-slow").textContent = mode === "chords" ? "♪ نغمة بنغمة" : "🐢 أبطأ";
    $("q-play").hidden = mode === "songs";
    const n = series.list.length + 1;
    const titles = {
      notes: q.ref ? "ما النغمة الثانية؟" : "ما هذه النغمة؟",
      chords: q.key ? "أيّ أكورد يأتي بعد Am؟" : "ما نوع هذا الأكورد؟",
      gen: q.kind === "scale" ? "ما مقام هذا السلّم؟" : "من أيّ مقام هذه الجملة؟",
      songs: "ما مقام هذه الأغنية؟",
    };
    $("q-title").textContent = `${n}. ${titles[mode]}`;
    $("q-sub").innerHTML = mode === "songs"
      ? `<b>${esc(q.song.ar)}</b> <bdi class="lat-t">${esc(q.song.t)}</bdi> · <bdi>${esc(q.song.a)}</bdi> <span class="g-chip">${esc(GENRES[q.song.g])}</span>`
      : mode === "notes" && q.ref ? "النغمة الأولى دو (مرجع)." : mode === "chords" && q.key ? "الأكورد الأول Am (مرجع)." : "";
    $("q-media").innerHTML = mode === "songs" ? ytFacade(q.song) : "";
    $("choices").innerHTML = q.opts.map((o, i) => `<button type="button" class="ch" data-ans="${esc(o)}"><kbd>${i + 1}</kbd><span>${esc(q.label(o))}</span></button>`).join("");
    $("choices").classList.toggle("three", q.opts.length === 3);
    renderScore();
    if (autoplay !== false && mode !== "songs") playQuestion();
  }
  function answer(val) {
    if (!q || q.done) return;
    q.done = true;
    const ok = String(val) === String(q.ans);
    series.list.push(ok);
    allTime.n++; if (ok) allTime.ok++;
    let streak = 0; for (let i = series.list.length - 1; i >= 0 && series.list[i]; i--) streak++;
    allTime.best = Math.max(allTime.best, streak); store.set("all", allTime);
    document.querySelectorAll("#choices .ch").forEach((b) => {
      b.disabled = true;
      if (b.dataset.ans === String(q.ans)) b.classList.add("ok");
      else if (b.dataset.ans === String(val)) b.classList.add("bad");
    });
    q.picked = val;
    showReveal(ok, val);
    renderScore();
    if (series.list.length >= series.total) endSeries();
    else { $("q-next").hidden = false; $("q-next").focus({ preventScroll: true }); }
  }
  function srcList(s) {
    return `<ul class="src">${s.src.map(([l, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(l)}</a></li>`).join("")}</ul>`;
  }
  function showReveal(ok, val) {
    const head = `<p class="rv-head ${ok ? "ok" : "bad"}">${ok ? "✓ إجابة صحيحة" : "✗ ليس تماماً"}</p>`;
    let body = "", btns = "";
    if (q.mode === "notes") {
      body = `<p class="rv-ans">كانت <b>${pcBoth(q.ans)}</b>${q.mode === "notes" && curLevel() === 3 ? `، في الأوكتاف ${q.m < 60 ? "3 (المنخفض)" : "4 (المتوسط)"}` : ""}.</p>`;
      if (!ok) { const d = mod(+val - q.ans, 12), up = d <= 6, n = up ? d : 12 - d; body += `<p>أجبت ${pcBoth(+val)}: ${n === 1 ? "نصف تون" : n === 2 ? "نصفا تون" : n + " أنصاف تون"} ${up ? "فوق" : "تحت"} النغمة الصحيحة.</p>`; }
      btns = `<button type="button" class="btn btn-link" data-cmp="ans">▶ النغمة الصحيحة</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ إجابتك</button>`}`;
    } else if (q.mode === "chords") {
      if (q.key) {
        const c = q.ch;
        body = `<p class="rv-ans">كان <b dir="ltr">${chordName(c.r, c.q)}</b> (الدرجة ${c.deg}): ${esc(c.fn)}</p>`;
      } else body = `<p class="rv-ans">كان أكورد <b>${Q[q.ans].fr}</b> (<bdi>${chordName(q.root, q.ans)}</bdi>): ${Q[q.ans].why}</p>`;
      if (!ok && !q.key) body += `<p>إجابتك، ${Q[val].fr}: ${Q[val].why}</p>`;
      btns = `<button type="button" class="btn btn-link" data-cmp="ans">▶ الأكورد الصحيح</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ إجابتك</button>`}`;
    } else {
      const k = q.ans;
      const tonic = q.mode === "gen" ? q.tonic : (q.song.tonic !== undefined ? q.song.tonic : null);
      const notes = tonic !== null ? mqNotes(k, tonic) : null;
      body = `<p class="rv-ans">مقام <b>${esc(MQ[k][0])}</b> <bdi class="lat-t">${esc(MQ[k][1])}</bdi>${notes ? ` على ${esc(notes[0])}` : ""}</p>`;
      if (notes) body += `<p class="rv-notes">${notes.map((n, i) => `<span class="${MQ[k][2][i] % 100 ? "qt" : ""}">${esc(n)}</span>`).join("")}</p>`;
      if (q.mode === "songs") body += `<p class="rv-why"><b>لماذا:</b> ${esc(q.song.why)}</p><p class="rv-sig"><b>ما يُحفظ من ${esc(MQ[k][0])}:</b> ${esc(SIG[k])}</p><div class="rv-src"><b>المصادر:</b>${srcList(q.song)}</div>`;
      else body += `<p class="rv-why"><b>بالأذن:</b> ${esc(SIG[k])}</p>`;
      if (!ok) body += `<p class="rv-pick">إجابتك، <b>${esc(MQ[val][0])}</b>: ${esc(SIG[val])}</p>`;
      btns = q.mode === "gen"
        ? `<button type="button" class="btn btn-link" data-cmp="ans">▶ إعادة الاستماع (${esc(MQ[k][0])})</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="pick">▶ الجملة نفسها من ${esc(MQ[val][0])}</button>`}`
        : `<button type="button" class="btn btn-link" data-cmp="scale">▶ سلّم ${esc(MQ[k][0])}${notes ? ` على ${esc(notes[0])}` : ""}</button>${ok ? "" : `<button type="button" class="btn btn-link" data-cmp="scale-pick">▶ سلّم ${esc(MQ[val][0])}</button>`}`;
      btns += ` <a class="btn btn-link" href="maqamat.html#mq-${k}">البطاقة في صفحة المقامات ↗</a>`;
    }
    $("reveal").innerHTML = head + body + `<div class="rv-btns">${btns}</div>`;
    $("reveal").hidden = false;
  }
  function endSeries() {
    const ok = series.list.filter(Boolean).length, key = series.key;
    const s = stats[key] || { best: 0, passes: 0 };
    s.best = Math.max(s.best, ok); if (ok >= 8) s.passes++;
    stats[key] = s; store.set("stats", stats);
    const mode = curMode(), lv = curLevel(), more = mode !== "songs" && lv < LEVELS[mode].length;
    const msg = ok >= 8 ? (more ? "المستوى مُجتاز! يمكنك الانتقال إلى التالي، أو إعادة سلسلة للتأكيد." : "ممتاز، المستوى مُجتاز.")
      : ok >= 5 ? "ليس سيئاً: أعد سلسلة وخذ وقتك للمقارنة بعد كل خطأ." : "ابقَ في هذا المستوى: أعد الاستماع عدّة مرات قبل الإجابة، وقارن دائماً إجابتك بالإجابة الصحيحة.";
    $("q-end").innerHTML = `<p class="end-score"><b>${ok}/${series.total}</b></p><p>${msg}</p>
      <div class="rv-btns"><button type="button" class="btn btn-solid" data-again>↻ سلسلة جديدة</button>${ok >= 8 && more ? `<button type="button" class="btn btn-link" data-up>المستوى ${lv + 1} ←</button>` : ""}</div>`;
    $("q-end").hidden = false;
    renderTabs();
  }

  // ---------- Événements ----------
  document.querySelector(".ear-tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]"); if (!b || b.dataset.tab === st.tab) return;
    if (st.tab === "lab" && window.Labo) { window.Labo.stop(); if (window.Stems) window.Stems.pause(); }
    st.tab = b.dataset.tab; save(); renderTabs(); startSeries();
  });
  $("modes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]"); if (!b) return;
    st.mode[st.tab] = b.dataset.mode; save(); renderTabs(); startSeries();
  });
  $("levels").addEventListener("click", (e) => {
    const b = e.target.closest("[data-level]"); if (!b) return;
    st.level[curMode()] = +b.dataset.level; save(); renderTabs(); startSeries();
  });
  $("inst").addEventListener("change", (e) => { st.inst[curMode()] = e.target.value; save(); if (q && !q.done) playQuestion(); });
  $("genre").addEventListener("change", (e) => { st.genre = e.target.value; save(); startSeries(); });
  $("notation").checked = st.fr;
  $("notation").addEventListener("change", (e) => {
    st.fr = e.target.checked; save(); renderKeys();
    if (!q) return;
    document.querySelectorAll("#choices .ch span").forEach((s, i) => { s.textContent = q.label(q.opts[i]); });
    if (q.done) showReveal(String(q.picked) === String(q.ans), q.picked);
  });
  $("q-play").addEventListener("click", () => playQuestion());
  $("q-ref").addEventListener("click", () => playQuestion({ refOnly: true }));
  $("q-slow").addEventListener("click", () => playQuestion(q && q.mode === "chords" ? { arp: true, noRef: true } : { slow: true }));
  $("q-next").addEventListener("click", () => nextQuestion());
  $("kb").addEventListener("click", (e) => { const b = e.target.closest("[data-key]"); if (b) playKeys([+b.dataset.key], .9); });
  $("kb-chrom").addEventListener("click", () => playKeys([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], .45));
  $("kb-nat").addEventListener("click", () => playKeys([0, 2, 4, 5, 7, 9, 11, 12], .5));
  $("lib-list").addEventListener("click", (e) => { const b = e.target.closest("[data-lib]"); if (b) playLib(b.dataset.lib); });
  $("choices").addEventListener("click", (e) => { const b = e.target.closest("[data-ans]"); if (b) answer(b.dataset.ans); });
  $("q-media").addEventListener("click", (e) => {
    const b = e.target.closest("[data-yt]"); if (!b) return;
    stopSound();
    b.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0&playsinline=1" title="مشغّل يوتيوب" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  });
  $("reveal").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cmp]"); if (!b || !q) return;
    const c = b.dataset.cmp;
    if (q.mode === "notes") {
      const m = c === "ans" ? q.m : (q.m - q.ans) + mod(+q.picked, 12);
      stopSound(); audio(instOf()).then(() => Inst.note(instOf(), m, ctx.currentTime + .05, 1.6));
    } else if (q.mode === "chords") {
      const inst = instOf();
      stopSound();
      audio(inst).then(() => {
        const t = ctx.currentTime + .05;
        if (q.key) { const ch = KEY_AM[c === "ans" ? q.ans : +q.picked]; strum(chordNotes(ch.r, Q[ch.q].iv, inst), t, inst, .028, 2.4); }
        else strum(chordNotes(q.root, Q[c === "ans" ? q.ans : q.picked].iv, inst), t, inst, .028, 2.4);
      });
    } else if (q.mode === "gen") playQuestion(c === "ans" ? {} : { as: q.picked });
    else playQuestion({ scale: true, as: c === "scale-pick" ? q.picked : null });
  });
  $("q-end").addEventListener("click", (e) => {
    if (e.target.closest("[data-again]")) startSeries();
    if (e.target.closest("[data-up]")) { st.level[curMode()] = curLevel() + 1; save(); renderTabs(); startSeries(); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.closest("input, select, textarea, iframe") || e.ctrlKey || e.metaKey || e.altKey || st.tab === "lab") return;
    if (/^[1-4]$/.test(e.key) && q && !q.done) { const b = document.querySelectorAll("#choices .ch")[+e.key - 1]; if (b) { e.preventDefault(); answer(b.dataset.ans); } }
    else if (e.key === " " && q && q.mode !== "songs" && !e.target.closest("button, a")) { e.preventDefault(); playQuestion(); }
    else if (e.key === "Enter" && q && q.done && !$("q-next").hidden && !e.target.closest("button, a")) { e.preventDefault(); nextQuestion(); }
  });

  renderTabs();
  startSeries(false);
  window.Oreille = { SONGS, MQ, mqEvents, mqNotes, makeQuestion, state: () => ({ q, series, st }) };
})();
