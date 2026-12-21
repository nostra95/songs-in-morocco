/* Encyclopédie des maqamat : piano avec quarts de ton, écoute en entier avec les notes allumées,
   ajnas, définition (d'après MaqamWorld), origine du nom et chansons. */
(() => {
  "use strict";
  const SD = window.SongDetect;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const mod = (x, n) => ((x % n) + n) % n;
  const store = {
    get(k, d) { try { const v = localStorage.getItem("maqamat:" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("maqamat:" + k, JSON.stringify(v)); } catch (e) { /* */ } },
  };
  const MQ = SD.MAQAMAT;
  const MW = (k) => `https://www.maqamworld.com/en/maqam/${k}.php`;

  // Qarar traditionnel (cents au-dessus de Do)
  const HOME = { rast: 0, mahur: 0, suznak: 0, bayati: 200, bayati_shuri: 200, hijaz: 200, hijazkar: 0, hijazkar_kurd: 0,
    nahawand: 0, nahawand_h: 0, kurd: 200, saba: 200, sikah: 350, huzam: 350, ajam: 1000, jiharkah: 500, nikriz: 0, nawa_athar: 0, athar_kurd: 0 };
  // Familles (MaqamWorld) : ordre d'affichage
  const FAMS = [
    ["الراست", ["rast", "mahur", "suznak"]],
    ["البياتي", ["bayati", "bayati_shuri"]],
    ["السيكاه", ["sikah", "huzam"]],
    ["الحجاز", ["hijaz", "hijazkar"]],
    ["النهاوند", ["nahawand", "nahawand_h"]],
    ["الكرد", ["kurd", "hijazkar_kurd"]],
    ["العجم", ["ajam"]],
    ["النكريز", ["nikriz", "nawa_athar", "athar_kurd"]],
    ["بلا عائلة", ["saba", "jiharkah"]],
  ];
  // ajnas : [nom du jins, degré de départ (0 = qarar), nombre de notes]
  const INFO = {
    rast: { fam: "المقام الرئيسي في عائلة الراست",
      def: "من أكثر المقامات استعمالاً في الموسيقى العربية، وهو أساس عائلته كلها. درجتاه الثالثة والسابعة نصف بيمول: فلا هو كبير (ماجور) ولا صغير (مينور).",
      ajnas: [["راست", 0, 5], ["راست صعوداً أو نهاوند هبوطاً", 4, 4]], gh: 4,
      sayr: "يستقرّ اللحن على جنس الراست في القرار، ثم يصعد ليرتكز على الدرجة الخامسة (الغمّاز) قبل أن يهبط. في الهبوط تصبح السابعة غالباً سي بيمول (جنس نهاوند على الخامسة).",
      origin: "من الفارسية «راست»: أي المستقيم أو الصحيح. هو المقام المرجع الذي يُنطلق منه.",
      mood: "نبيل، دافئ، مهيب.",
      songs: ["Ya Mal El Sham – Sabah Fakhri (في اختبار الأذن)", "Muwashshah Ya Shadi al-Alhan – Sabah Fakhri، ألحان Sayed Darwish", "Waqtach Tghanni Ya Qalbi – Mohamed El Hayani (في اختبار الأذن)", "Ma Ana Illa Bashar – Abdelwahab Doukkali (في اختبار الأذن)"] },
    mahur: { fam: "عائلة الراست",
      def: "راست يعلوه جنس عجم: تصبح السابعة سابعة كبيرة (سي طبيعية على دو).",
      ajnas: [["راست", 0, 5], ["عجم (أعلى)", 4, 4]], gh: 4,
      sayr: "يبدأ كالراست، وعند الصعود نحو الجواب تضيء الحسّاسة (سي طبيعية) الجزء الأعلى من المقام.",
      origin: "يحمل اسم أحد أنماط (دستگاه) الموسيقى الفارسية: ماهور.",
      mood: "مشرق، احتفالي.",
      songs: ["Muwashshah Hayyar al-Afkar Badri – Cheikh Sayyed al-Safti", "Muwashshah Bi Sifatin Ja'alatni – Charbel Rouhana"] },
    suznak: { fam: "عائلة الراست",
      def: "أشهر تحويل للراست: جنس حجاز على الدرجة الخامسة، يكاد يكون لازماً في التقاسيم والمواويل التي تبدأ بالراست.",
      ajnas: [["راست", 0, 5], ["حجاز", 4, 4]], gh: 4,
      sayr: "الجزء الأسفل راست؛ وعند الصعود تصنع لا بيمول ثم سي طبيعية البُعدَ الزائد (تون ونصف) لجنس الحجاز على الخامسة.",
      origin: "من الفارسية: «سوز» تعني الحُرقة واللوعة.",
      mood: "دافئ في الأسفل، شرقي وحادّ في الأعلى.",
      songs: ["Ghannili Shwaya Shwaya – Oum Kalthoum (في اختبار الأذن)", "Qadd Malik Ya Hilwa – Muhammad Khayri", "Dawr Asl il-Gharam – Nour el-Hoda"] },
    bayati: { fam: "المقام الرئيسي في عائلة البياتي",
      def: "من أكثر المقامات شعبية في العالم العربي. درجته الثانية، على بُعد ثلاثة أرباع التون من القرار، تمنحه لونه الشرقي الرقيق.",
      ajnas: [["بياتي", 0, 4], ["نهاوند أو راست", 3, 5]], gh: 3,
      sayr: "يدور اللحن حول القرار ثم يرتكز على الدرجة الرابعة (الغمّاز). ومقام المحيَّر بياتيٌّ يبدأ من الجواب ثم يهبط.",
      origin: "يُنسب اسمه عادةً إلى قبيلة «بيات» التركمانية.",
      mood: "حنون، شعبي، قريب من الأرض.",
      songs: ["Noura Ya Noura – Farid El Atrache (في اختبار الأذن)", "Ba'id Annak – Oum Kalthoum (في اختبار الأذن)", "Marsoul El Hob – Abdelwahab Doukkali (في اختبار الأذن)", "Sallimli Alayh – Fairouz (في اختبار الأذن)", "Waed Menni – Rahma Riad (في اختبار الأذن)"] },
    bayati_shuri: { fam: "عائلة البياتي",
      def: "بياتي خُفِّضت درجته الخامسة: جنس حجاز على الرابعة. مقام قائم بذاته، محبوب جداً في الموشحات والأدوار.",
      ajnas: [["بياتي", 0, 4], ["حجاز", 3, 4]], gh: 3,
      sayr: "يبدأ بياتياً؛ وفوق الرابعة يضيف الحجاز (صول، لا بيمول، سي، دو على ري) توتّراً معبّراً جداً.",
      origin: "«شوري» تحيل إلى «شور»، أحد أنماط الموسيقى الفارسية.",
      mood: "مؤثّر، شاكٍ.",
      songs: ["Muwashshah Hibbi Da'ani lil-Wisal – Sabah Fakhri، ألحان Sayed Darwish", "Muwashshah Talaffata al-Dhabiyu – Sabah Fakhri"] },
    sikah: { fam: "عائلة السيكاه",
      def: "قراره نفسه ربع تون (مي نصف بيمول). السيكاه «الصافي» نادر نسبياً، والغالب في عائلته هو الهزام.",
      ajnas: [["سيكاه", 0, 3], ["راست (أعلى)", 2, 4], ["راست", 5, 3]], gh: 2,
      sayr: "يستقرّ اللحن على قرار «بين بين»، ثم يصعد إلى جنس راست على الثالثة، ثم إلى راست آخر على السادسة.",
      origin: "من الفارسية «سه‌گاه»: الموضع الثالث، فقراره هو الدرجة الثالثة من الراست (مي نصف بيمول).",
      mood: "صوفي، تأمّلي؛ حاضر بقوة في الإنشاد الديني.",
      songs: ["Yalli Ta'abna Snin Fi Hawah – George Wassouf (في اختبار الأذن)", "Inti Fakrani – Oum Kalthoum، ألحان al-Qasabgi", "El-Ward Gamil – Oum Kalthoum"] },
    huzam: { fam: "عائلة السيكاه (الأكثر شيوعاً)",
      def: "أكثر مقامات عائلة السيكاه شيوعاً، على مي نصف بيمول: سيكاه ثم حجاز على الثالثة. إذا نُقل إلى سي نصف بيمول سُمّي «راحة الأرواح»، بالسَّير نفسه.",
      ajnas: [["سيكاه", 0, 3], ["حجاز", 2, 4], ["راست", 5, 3]], gh: 2,
      sayr: "قرار بربع تون، ثم مباشرةً البُعد الزائد لجنس الحجاز: يجمع الهزام اللونين الشرقيين.",
      origin: "فرع من السيكاه؛ و«راحة الأرواح» اسم صيغته المنقولة.",
      mood: "ملوّن، حادّ، طربي جداً.",
      songs: ["Jadaka El Ghaith – Sabah Fakhri (في اختبار الأذن)", "Muwashshah Ayyuha al-Saqi – Sabah Fakhri", "Marmar Zamani – Fairouz"] },
    hijaz: { fam: "المقام الرئيسي في عائلة الحجاز",
      def: "أشهر المقامات الشرقية وأسهلها تمييزاً: قفزة تون ونصف بين الدرجتين الثانية والثالثة (ري، مي بيمول، فا دييز على ري).",
      ajnas: [["حجاز", 0, 4], ["نهاوند أو راست", 3, 5]], gh: 3,
      sayr: "يلعب اللحن بتوتّر الحجاز قرب القرار (ويحبّ النغمة التي تحته مباشرة)، ثم يرتكز على الرابعة.",
      origin: "الحجاز منطقة في غرب الجزيرة العربية (مكة والمدينة)، ويُسمع هذا المقام كثيراً في الأذان.",
      mood: "حنين، وقار، صحراء.",
      songs: ["Bahlam Bik – Abdel Halim Hafez (في اختبار الأذن)", "Mabrouk – Balqees (في اختبار الأذن)", "Muwashshah Ma Ahtiyali – Al Turath Ensemble"] },
    hijazkar: { fam: "عائلة الحجاز",
      def: "أكثر صيغ الحجاز شيوعاً: حجاز في الأسفل، ونكريز على الرابعة، وحجازكار على الجواب. على صول القرار يسمّى «شدّ عربان»، وعلى لا القرار «سوزدل»، وعلى ري «شهناز».",
      ajnas: [["حجاز", 0, 4], ["حجاز (حجازكار على الجواب)", 4, 4]], gh: 4,
      sayr: "بُعدان زائدان، في الأسفل وفي الأعلى: لون شرقي «مزدوج» من أول المقام إلى آخره.",
      origin: "اسم مركّب من «حجاز».",
      mood: "درامي، متوهّج.",
      songs: ["Harramt Ahebbak – Warda (في اختبار الأذن)"] },
    nahawand: { fam: "المقام الرئيسي في عائلة النهاوند",
      def: "اللون «الصغير» (المينور) في الموسيقى العربية. على الخامسة: حجاز في الصعود (مع الحسّاسة) أو كرد في الهبوط. إذا نُقل إلى صول سُمّي «فرحفزا».",
      ajnas: [["نهاوند", 0, 5], ["كرد هبوطاً أو حجاز صعوداً", 4, 4]], gh: 4,
      sayr: "يصعد اللحن غالباً بسابعة مرفوعة (سي طبيعية على دو)، ثم يهبط بسي بيمول ولا بيمول.",
      origin: "نهاوند مدينة في غرب إيران.",
      mood: "رومانسي، غنائي؛ قريب من المينور الغربي.",
      songs: ["Lamma Bada Yatathanna – Sabah Fakhri (في اختبار الأذن)", "Zidini Ishqan – Kadim Al Sahir (في اختبار الأذن)", "Alf Leila wa Leila – Oum Kalthoum، ألحان Baligh Hamdi"] },
    nahawand_h: { fam: "عائلة النهاوند (صيغة خاصة بالموقع)",
      def: "في هذا الموقع: النهاوند «بالحسّاسة»، مع حجاز على الخامسة صعوداً وهبوطاً. هو السلّم الصغير الهارموني، الحاضر بقوة في الراي وفي تسلسلات Am – Dm – E.",
      ajnas: [["نهاوند", 0, 5], ["حجاز", 4, 4]], gh: 4,
      sayr: "تشدّ الحسّاسة (سي طبيعية على دو) اللحنَ نحو القرار؛ وبين لا بيمول وسي طبيعية تمنح قفزةُ التون ونصف اللونَ الشرقي.",
      origin: "طريقة في أداء النهاوند يُفردها الموقع للغيتار والبيانو.",
      mood: "متوتّر، شرقي، درامي.",
      songs: ["تسلسلات Am – Dm – E في دفتر الأغاني"] },
    kurd: { fam: "المقام الرئيسي في عائلة الكرد",
      def: "مينور قاتم بلا ربع تون، مع نصف تون فوق القرار مباشرة. المقام الغالب في الأغنية العربية الحديثة.",
      ajnas: [["كرد", 0, 4], ["نهاوند", 3, 5]], gh: 3,
      sayr: "يعود اللحن إلى القرار عبر نصف التون، وهذا ما يمنحه رقّته؛ ويرتكز على الرابعة.",
      origin: "يحمل اسم الأكراد.",
      mood: "حنون، حميم، حزين.",
      songs: ["Enta Omri – Oum Kalthoum (في اختبار الأذن)", "El Nahr El Khaled – Mohamed Abdel Wahab (في اختبار الأذن)", "Awwedt Einy – Oum Kalthoum", "Nassam Alayna El Hawa – Fairouz (في اختبار الأذن)", "Yamurru Ujban – Sabah Fakhri (في اختبار الأذن)", "Ana La Habibi (في اختبار الأذن)"] },
    hijazkar_kurd: { fam: "عائلة الكرد",
      def: "صيغة قديمة من الكرد مع حجازكار على الجواب: كرد على القرار، ونهاوند على الرابعة، وحسّاسة تقود إلى الجواب.",
      ajnas: [["كرد", 0, 4], ["حجاز (نحو الجواب)", 4, 4]], gh: 3,
      sayr: "قاتم في الأسفل كالكرد، ثم صعود لامع (لا بيمول، سي، دو على دو) نحو الجواب.",
      origin: "اسم مركّب من «حجازكار» و«كرد».",
      mood: "قاتم ثم مشرق.",
      songs: ["Muwashshah Tif Ya Durri – جوقة جامعة الكسليك", "Yamurru Ujban – Sabah Fakhri (يصنّفه MuSikah حجازكار كرد، وMaqamWorld كرد)"] },
    ajam: { fam: "المقام الرئيسي في عائلة العجم",
      def: "ويسمّى أيضاً «العجم المصري»: هو السلّم الكبير (الماجور). في الأعلى عجم أو نهاوند على الخامسة.",
      ajnas: [["عجم", 0, 5], ["عجم (أعلى) أو نهاوند", 4, 4]], gh: 4,
      sayr: "لحن صافٍ، احتفالي غالباً، يرتكز على الخامسة ويستقرّ بوضوح على القرار.",
      origin: "«العجم» في العربية هم غير العرب، والفُرس خاصة.",
      mood: "مضيء، فَرِح.",
      songs: ["Lessa Faker – Oum Kalthoum (في اختبار الأذن)", "Ya Tayr – Fairouz (في اختبار الأذن)", "3 Daqat – Abu ft. Yousra (في اختبار الأذن)", "Zuruni Kull Sana Marra – Sayed Darwish"] },
    jiharkah: { fam: "بلا عائلة (في هذا الموقع، قرب العجم)",
      def: "مقام نادر نسبياً على فا: جنس جهاركاه (ماجور بسابعة نصف بيمول) على القرار، ثم راست على الخامسة.",
      ajnas: [["جهاركاه", 0, 5], ["راست (أعلى)", 4, 4]], gh: 4,
      sayr: "كالماجور، لكن السابعة بربع تون تُلقي غلالة رقيقة على أعلى المقام.",
      origin: "من الفارسية «چهارگاه»: الموضع الرابع، فقراره هو الدرجة الرابعة من الراست (فا).",
      mood: "ماجور «شرقي»، مغلَّف قليلاً.",
      songs: ["Muwashshah Kallili Ya Suhbu – فرقة عبد الحليم نويرة", "Al-Rozana – Sabah Fakhri"] },
    nikriz: { fam: "المقام الرئيسي في عائلة النكريز",
      def: "جنس نكريز على القرار (دو، ري، مي بيمول، فا دييز، صول): يقع البُعد الزائد بين الثالثة والرابعة. وفي الأعلى نهاوند على الخامسة.",
      ajnas: [["نكريز", 0, 5], ["نهاوند", 4, 4]], gh: 4,
      sayr: "تشدّ فا دييز (على دو) اللحنَ نحو الخامسة؛ ويُستعمل جنس النكريز كثيراً أيضاً كممرّ في مقامات أخرى.",
      origin: "اسم فارسي الأصل.",
      mood: "شعبي، راقص، قاتم قليلاً.",
      songs: ["Dawr il-Alb Yama Intazar – Mohamed Abdel Wahab"] },
    nawa_athar: { fam: "عائلة النكريز",
      def: "مقام شائع في عائلة النكريز: نكريز على القرار، ثم حجازكار حول الخامسة.",
      ajnas: [["نكريز", 0, 5], ["حجاز", 4, 4]], gh: 4,
      sayr: "بُعدان زائدان (مي بيمول – فا دييز، ولا بيمول – سي على دو): مقام درامي جداً.",
      origin: "«نوى» هو الاسم العربي القديم للنغمة صول.",
      mood: "درامي، حادّ.",
      songs: ["Gamil Gamal – Farid El Atrache", "Fakkaruni – Oum Kalthoum", "Ruba'iyyat al-Khayyam – Oum Kalthoum"] },
    athar_kurd: { fam: "عائلة النكريز",
      def: "مقام نادر جداً، يبدو أنه تطوّر في القرن العشرين: جنس أثر كرد على القرار، ثم حجازكار حول الخامسة. هو هجين بين نوى أثر والكرد، ومن هنا اسمه.",
      ajnas: [["أثر كرد", 0, 5], ["حجاز", 4, 4]], gh: 4,
      sayr: "الثانية الصغيرة للكرد والرابعة الزائدة لنوى أثر تتتابعان: قاتم ثم متوتّر جداً.",
      origin: "اسم مركّب من «نوى أثر» و«كرد».",
      mood: "قاتم، متوتّر، نادر.",
      songs: ["Ya Msafir w Albi Ma'ak – Leila Mourad", "El-Hobb Kida – Oum Kalthoum"] },
    saba: { fam: "بلا عائلة",
      def: "مقام شعبي جداً وشديد التعبير: رابعته منخفضة (صول بيمول على ري). جنس حجاز يتداخل مع الصبا على الثالثة، ثم عجم أو نكريز على السادسة.",
      ajnas: [["صبا", 0, 4], ["حجاز", 2, 4]], gh: 2,
      sayr: "يبقى اللحن قريباً من القرار ولا يصعد كثيراً: الرابعة المنخفضة تجعله «يسقط» لحظة يهمّ بالصعود. وفوق ذلك يُخفَّض الجواب غالباً هو أيضاً (ري بيمول على ري)، فلا يستقرّ اللحن على الجواب.",
      origin: "«الصَّبا» في العربية ريح الشرق، نسيم الصباح.",
      mood: "أحزن المقامات: شكوى، حداد، حنين.",
      songs: ["Al Amaken – Mohammed Abdu (في اختبار الأذن)", "Huwa Sahih il-Hawa Ghallab – Oum Kalthoum", "Qadd Ya m-As'ad el-Sabahiyya – Sabah Fakhri"] },
  };

  // ---------- Réglages ----------
  const st = { inst: store.get("inst", "piano"), tempo: store.get("tempo", 100), fr: store.get("fr", true), all: false, open: store.get("open", "rast") };
  $("inst").value = st.inst; $("tempo").value = st.tempo; $("tempo-v").textContent = st.tempo; $("notation").checked = st.fr;

  // ---------- Audio ----------
  let ctx = null, master = null, playId = 0, timers = [];
  async function audio() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .9; master.connect(ctx.destination); }
    if (ctx.state === "suspended") await ctx.resume();
    Inst.init(ctx, master);
    if (st.inst === "piano") await Inst.preload("piano");
  }
  function stop() {
    playId++; timers.forEach(clearTimeout); timers = [];
    if (ctx) Inst.stop();
    document.querySelectorAll(".mqx-card .on").forEach((e) => e.classList.remove("on"));
    document.querySelectorAll("[data-play].playing").forEach((b) => { b.classList.remove("playing"); b.textContent = b.dataset.label; });
  }

  // ---------- Notes d'un maqam ----------
  const m0Of = (k) => 60 + HOME[k] / 100; // qarar entre Do4 et Si♭4 : l'octave tient sur le clavier
  function degs(k) { return MQ[k][2].concat([1200]); } // 8 degrés, octave comprise
  function noteNames(k) { return SD.spellScale(HOME[k], degs(k)).map((n) => (st.fr ? n.fr : n.west)); }
  const ORD = ["القرار", "الدرجة الثانية", "الدرجة الثالثة", "الدرجة الرابعة", "الدرجة الخامسة", "الدرجة السادسة", "الدرجة السابعة", "الجواب"];
  const arNames = (k) => SD.spellScale(HOME[k], degs(k)).map((n) => n.ar); // noms arabes, pour le texte des fiches

  // ---------- Piano (Do4 → Do6) ----------
  const LO = 60, HI = 84;
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod(m, 12));
  const WHITES = []; for (let m = LO; m <= HI; m++) if (!isBlack(m)) WHITES.push(m);
  const xOf = (m) => { // centre horizontal d'une hauteur (en % de la largeur), quarts de ton compris
    const f = Math.floor(m), r = m - f;
    const cx = (k) => { if (!isBlack(k)) return (WHITES.indexOf(k) + .5) / WHITES.length * 100; return (WHITES.indexOf(k + 1)) / WHITES.length * 100; };
    return r ? cx(f) + (cx(f + 1) - cx(f)) * r : cx(f);
  };
  function piano(k) {
    const m0 = m0Of(k), notes = noteNames(k), ds = degs(k);
    const inMq = new Map(); const isQ = (c) => (HOME[k] + c) % 100 !== 0; // quart de ton : hauteur absolue entre deux touches
    ds.forEach((c, i) => { const m = m0 + c / 100; if (!isQ(c)) inMq.set(m, i); });
    const nm = (m) => { const n = SD.noteName(mod(m, 12) * 100); return st.fr ? n.fr : n.west; };
    let h = WHITES.map((m) => { const i = inMq.get(m); return `<button type="button" class="pk w ${i !== undefined ? "in" + (i === 0 || i === 7 ? " root" : "") : "out"}" data-m="${m}" ${i !== undefined ? `data-deg="${i}"` : ""}><span>${esc(i !== undefined ? notes[i] : nm(m))}</span></button>`; }).join("");
    for (let m = LO; m <= HI; m++) if (isBlack(m)) {
      const i = inMq.get(m);
      h += `<button type="button" class="pk b ${i !== undefined ? "in" : "out"}" data-m="${m}" ${i !== undefined ? `data-deg="${i}"` : ""} style="left:${xOf(m) - 32 / WHITES.length}%;width:${64 / WHITES.length}%"><span>${i !== undefined ? esc(notes[i]) : ""}</span></button>`;
    }
    const qt = ds.map((c, i) => [c, i]).filter(([c]) => isQ(c)).map(([c, i]) => `<button type="button" class="pk qt in" data-m="${m0 + c / 100}" data-deg="${i}" style="left:${xOf(m0 + c / 100)}%"><b>↑</b><span>${esc(notes[i])}</span></button>`).join("");
    return `<div class="mqx-piano" dir="ltr"><div class="qt-row">${qt}</div><div class="keys">${h}</div></div>`;
  }

  // ---------- Fiches ----------
  function card(k) {
    const I = INFO[k], ds = degs(k), notes = noteNames(k), arn = arNames(k), [ar, lat] = MQ[k];
    const where = (d) => (d === 0 ? "القرار" : ORD[d]);
    const jins = I.ajnas.map(([name, d, n]) => `<li><b>${esc(name)}</b> على ${esc(arn[d])} (${where(d)}): ${arn.slice(d, Math.min(8, d + n)).map(esc).join(" – ")}
      <button type="button" class="btn btn-link mini" data-play="${k}" data-from="${d}" data-n="${n}" data-label="▶ استمع">▶ استمع</button></li>`).join("");
    const steps = ds.slice(1).map((c, i) => c - ds[i]);
    const stepTxt = steps.map((s) => (s === 100 ? "½" : s === 150 ? "¾" : s === 200 ? "1" : s === 250 ? "1¼" : s === 300 ? "1½" : (s / 200).toString())).join(" · ");
    return `<details class="panel paper mqx-card" id="mq-${k}" data-k="${k}" ${st.open === k ? "open" : ""}>
      <summary><span class="mqx-name">${esc(ar)} <bdi class="mqx-lat">${esc(lat)}</bdi></span><span class="mqx-fam">${esc(I.fam)}</span>
        <span class="mqx-notes">${notes.slice(0, 7).map((n, i) => `<i class="${(HOME[k] + ds[i]) % 100 ? "qt" : ""}">${esc(n)}</i>`).join("")}</span></summary>
      <div class="mqx-body">
        <p class="mqx-def">${esc(I.def)}</p>
        <div class="mqx-play">
          <button type="button" class="btn btn-solid" data-play="${k}" data-label="▶ اعزف المقام">▶ اعزف المقام</button>
          <span class="hint">صعوداً ثم هبوطاً، على قراره التقليدي (${esc(arn[0])}). تضيء النغمات على البيانو وهي تُعزف.</span>
        </div>
        ${piano(k)}
        <p class="mqx-steps"><b>الأبعاد</b> (بالتون): <bdi dir="ltr">${stepTxt}</bdi></p>
        <div class="mqx-grid">
          <div><h3>الأجناس</h3><ul class="mqx-ajnas">${jins}</ul>
            <p><b>القرار</b>: ${esc(arn[0])} · <b>الغمّاز</b>: ${esc(arn[I.gh])} (${ORD[I.gh]})</p></div>
          <div><h3>السَّير</h3><p>${esc(I.sayr)}</p>
            <h3>أصل الاسم</h3><p>${esc(I.origin)}</p>
            <h3>اللون والإحساس</h3><p>${esc(I.mood)}</p></div>
        </div>
        <h3>للاستماع</h3><ul class="mqx-songs">${I.songs.map((s) => `<li><bdi>${esc(s)}</bdi></li>`).join("")}</ul>
        <p class="mqx-links"><a href="${MW(k === "nahawand_h" ? "nahawand" : k)}" target="_blank" rel="noopener">صفحة المقام على MaqamWorld ↗</a>
          <a href="maqam.html">اعزفه على الغيتار أو البيانو ←</a> <a href="oreille.html">تدرّب على التعرّف عليه ←</a></p>
      </div>
    </details>`;
  }
  function render() {
    $("index").innerHTML = FAMS.map(([f, ks]) => `<div class="mqx-fi"><span>${esc(f)}</span>${ks.map((k) => `<a class="chip" href="#mq-${k}" data-go="${k}">${esc(MQ[k][0])}</a>`).join("")}</div>`).join("");
    $("cards").innerHTML = FAMS.map(([f, ks]) => `<h2 class="mqx-famh">${f === "بلا عائلة" ? "مقامات بلا عائلة" : "عائلة " + esc(f)}</h2>` + ks.map(card).join("")).join("");
    document.body.classList.toggle("all-keys", st.all);
  }

  // ---------- Lecture ----------
  async function playNote(m, el) {
    stop(); await audio();
    Inst.note(st.inst, m, ctx.currentTime + .02, 1.4);
    if (el) { el.classList.add("on"); timers.push(setTimeout(() => el.classList.remove("on"), 600)); }
  }
  async function playSeq(k, from, n, btn) {
    stop();
    const id = playId;
    await audio(); if (id !== playId) return;
    const cardEl = $("mq-" + k), m0 = m0Of(k), ds = degs(k), beat = 60 / st.tempo * .62;
    let seq = from === undefined ? [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 0] : [];
    if (from !== undefined) { const up = []; for (let d = from; d < Math.min(8, from + n); d++) up.push(d); seq = up.concat(up.slice(0, -1).reverse()); }
    // Rast : septième en si♭ dans la descente (jins Nahawand sur la quinte)
    const t0 = ctx.currentTime + .08;
    if (btn) { btn.classList.add("playing"); btn.textContent = "■ Stop"; }
    seq.forEach((d, i) => {
      let c = ds[d];
      const down = from === undefined && i > 7;
      if (down && k === "rast" && d === 6) c = 1000;
      const m = m0 + c / 100, at = t0 + i * beat, last = i === seq.length - 1;
      Inst.note(st.inst, m, at, last ? beat * 2.5 : beat * 1.15);
      timers.push(setTimeout(() => {
        cardEl.querySelectorAll(".on").forEach((e) => e.classList.remove("on"));
        const el = cardEl.querySelector(`.pk[data-m="${m}"]`) || cardEl.querySelector(`.pk[data-deg="${d}"]`);
        if (el) el.classList.add("on");
        const nn = cardEl.querySelectorAll(".mqx-notes i")[d % 7]; // résumé
        if (nn) { cardEl.querySelectorAll(".mqx-notes i.on").forEach((e) => e.classList.remove("on")); nn.classList.add("on"); }
      }, Math.max(0, (at - ctx.currentTime) * 1000)));
    });
    timers.push(setTimeout(() => { if (id === playId) stop(); }, ((t0 - ctx.currentTime) + seq.length * beat + beat * 2) * 1000));
  }

  // ---------- Événements ----------
  $("cards").addEventListener("click", (e) => {
    const p = e.target.closest("[data-play]");
    if (p) { if (p.classList.contains("playing")) { stop(); return; } playSeq(p.dataset.play, p.dataset.from !== undefined ? +p.dataset.from : undefined, +p.dataset.n || 0, p); return; }
    const key = e.target.closest(".pk");
    if (key && (!key.classList.contains("out") || st.all)) playNote(+key.dataset.m, key);
  });
  $("cards").addEventListener("toggle", (e) => {
    const d = e.target; if (!d.classList || !d.classList.contains("mqx-card") || !d.open) return;
    st.open = d.dataset.k; store.set("open", st.open);
  }, true);
  $("index").addEventListener("click", (e) => {
    const a = e.target.closest("[data-go]"); if (!a) return;
    const d = $("mq-" + a.dataset.go); if (d) d.open = true;
  });
  $("inst").addEventListener("change", (e) => { st.inst = e.target.value; store.set("inst", st.inst); });
  $("tempo").addEventListener("input", (e) => { st.tempo = +e.target.value; $("tempo-v").textContent = st.tempo; store.set("tempo", st.tempo); });
  $("all-keys").addEventListener("change", (e) => { st.all = e.target.checked; document.body.classList.toggle("all-keys", st.all); });
  $("notation").addEventListener("change", (e) => { st.fr = e.target.checked; store.set("fr", st.fr); stop(); render(); });

  render();
  if (location.hash.startsWith("#mq-")) { const d = document.querySelector(location.hash); if (d) { d.open = true; d.scrollIntoView(); } }
  window.Maqamat = { INFO, noteNames, m0Of };
})();
