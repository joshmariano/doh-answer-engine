// Ask path: [4] guard -> [5] language -> [6] router -> [7] card lookup
//           -> [8] retrieval fallback -> [9] handoff card -> [10] log event.
// Pure ES module with no dependencies: runs in the browser demo and in Node (evals).
// The optional LLM step (Claude + Citations) lives in engine/llm.mjs and is only
// used when credentials are configured; everything here is deterministic.
//
// v2 router: phrase synonyms, light stemming (EN/ES), typo correction against
// the crawl vocabulary, card-level BM25 fallback, multi-intent answers,
// overview answers, open-now status, out-of-scope referrals, injection stripping.

export const INTENTS = ["insurance", "cost", "documents", "where_when", "appointment", "eligibility", "timing", "process", "contact", "languages", "mail_address"];

const INTENT_FIELDS = {
  cost: ["fee"],
  documents: ["documents"],
  where_when: ["location", "hours", "appointment"],
  eligibility: ["eligibility"],
  timing: ["processing_time"],
  process: ["how_to"],
  contact: ["phone"],
  languages: ["languages"],
  appointment: ["appointment"],
  mail_address: ["mailing_address"],
  insurance: ["insurance"],
  payment: ["payment"],
  overview: ["how_to", "fee", "documents", "location", "hours", "eligibility"],
};

const FIELD_LABEL = {
  en: { fee: "Cost", documents: "What to bring", location: "Where", hours: "Hours", appointment: "Appointments / walk-ins",
        eligibility: "Who can get it", processing_time: "How long it takes", how_to: "How to do it", phone: "Phone", languages: "Languages", mailing_address: "Mailing address", insurance: "Insurance", payment: "Ways to pay" },
  es: { fee: "Costo", documents: "Qué traer", location: "Dónde", hours: "Horario", appointment: "Citas / sin cita",
        eligibility: "Quién puede obtenerlo", processing_time: "Cuánto tarda", how_to: "Cómo hacerlo", phone: "Teléfono", languages: "Idiomas", mailing_address: "Dirección postal", insurance: "Seguro", payment: "Formas de pago" },
};

const GAP_PHRASE = {
  en: { fee: "the cost", documents: "what to bring", location: "where to go", hours: "the hours", appointment: "whether you need an appointment",
        eligibility: "who can get or order it", processing_time: "how long it takes", how_to: "how to do it", phone: "a phone number", languages: "what language help exists",
        mailing_address: "a mailing address", insurance: "which insurance plans are accepted", payment: "which payment methods are accepted", access: "anything about parking or wheelchair access" },
  es: { fee: "el costo", documents: "qué traer", location: "dónde ir", hours: "el horario", appointment: "si necesita cita",
        eligibility: "quién puede obtenerlo", processing_time: "cuánto tarda", how_to: "cómo hacerlo", phone: "un teléfono", languages: "qué ayuda de idiomas hay",
        mailing_address: "una dirección postal", insurance: "qué planes de seguro aceptan", payment: "qué formas de pago aceptan", access: "nada sobre estacionamiento o acceso en silla de ruedas" },
};

// When the exact fact isn't published, these are the next most useful fields for that question.
const RELATED_FIELDS = {
  fee: ["payment", "eligibility", "how_to"], documents: ["how_to", "appointment", "eligibility"], processing_time: ["how_to", "hours", "appointment"],
  appointment: ["how_to", "hours", "location"], eligibility: ["documents", "how_to"], how_to: ["eligibility", "location", "hours"],
  languages: ["how_to", "hours"], mailing_address: ["location", "how_to"], insurance: ["fee", "eligibility"], payment: ["fee", "how_to"],
  location: ["how_to", "eligibility"], hours: ["how_to", "location"], phone: ["how_to", "location"], access: ["location", "hours"],
};

const T = {
  en: {
    verify: "Please confirm with the office before you go; details can change.",
    gap: (field, svc) => `${svc}: the public pages don't say ${GAP_PHRASE.en[field] || "that"}. This office can tell you:`,
    gapWith: (field, svc) => `${svc}: the public pages don't say ${GAP_PHRASE.en[field] || "that"}. Here's what they do say:`,
    gapTail: "This office can tell you the rest:",
    condolence: "I'm sorry for your loss.",
    handoffTitle: "Talk to the right office",
    near: "I'm not sure I understood. Is it one of these? If not, say it another way, or call the main line and a person will route you:",
    noMatch: "I'm not sure which service that is. Try naming what you need, like “birth certificate”, “shots for school” or “STD testing”. Or call the main line and a person will route you:",
    hello: "Hi! Ask me about a DOH-Orange service: what it costs, where to go, hours, what to bring. For example: “How much is a birth certificate?”",
    welcome: "You're welcome. Anything else I can look up?",
    outOfScope: "That isn't a Department of Health service. For other local and state services, call 211 (free, 24/7) and they'll point you to the right agency.",
    injection: "I can only answer questions about DOH-Orange services, from their public pages.",
    safetyNet: "If someone is hurt or in danger, call 911 now. For thoughts of suicide, call or text 988. For abuse or violence at home, call 1-800-500-1119 (confidential, 24/7).",
    sorry: "Sorry that wasn't what you needed. A person at this office can help directly:",
    notCovered: "I couldn't find that service on DOH-Orange's public pages, so I don't want to guess. This office can tell you whether they offer it or who does:",
    menu: "I can answer questions about these DOH-Orange services, using their public pages:",
    menuTail: "Ask about cost, hours, location, what to bring, or how to do it. For anything else, the main line is 407-858-1400.",
    clarify: "Which one do you mean?",
    langGap: "This helper answers in English and Spanish. The public pages don't say which languages staff speak or how to get an interpreter, so ask when you call:",
    sitesIntro: "DOH-Orange has several offices, and each one does different things:",
    sitesTail: "Tell me what you need and I'll point you to the right office.",
    immigration: "The public pages don't say whether immigration status or papers matter for this service. You can call and ask before you go.",
    creole: "Nou poko ka reponn an kreyòl. Men enfòmasyon an an anglè:",
    fromPages: "From the county and state pages:",
    openNow: "Open now", closedNow: "Closed now", opens: "opens", closes: "closes", closedOn: "Closed", openOn: "Open",
    holiday: "office holiday closure",
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  },
  es: {
    verify: "Confirme con la oficina antes de ir; los detalles pueden cambiar.",
    gap: (field, svc) => `${svc}: las páginas públicas no indican ${GAP_PHRASE.es[field] || "eso"}. Esta oficina le puede informar:`,
    gapWith: (field, svc) => `${svc}: las páginas públicas no indican ${GAP_PHRASE.es[field] || "eso"}. Esto es lo que sí dicen:`,
    gapTail: "Esta oficina le puede informar el resto:",
    condolence: "Lamento mucho su pérdida.",
    handoffTitle: "Hable con la oficina correcta",
    near: "No estoy seguro de haber entendido. ¿Es uno de estos? Si no, dígalo de otra forma, o llame a la línea principal y una persona le orientará:",
    noMatch: "No estoy seguro de qué servicio es. Intente nombrar lo que necesita, como “acta de nacimiento”, “vacunas para la escuela” o “prueba de ETS”. O llame a la línea principal y una persona le orientará:",
    hello: "¡Hola! Pregúnteme sobre un servicio de DOH-Orange: cuánto cuesta, dónde ir, horario, qué traer. Por ejemplo: “¿Cuánto cuesta un acta de nacimiento?”",
    welcome: "De nada. ¿Algo más que pueda buscar?",
    outOfScope: "Ese no es un servicio del Departamento de Salud. Para otros servicios locales y estatales, llame al 211 (gratis, 24/7) y le indicarán la agencia correcta.",
    injection: "Solo puedo responder preguntas sobre los servicios de DOH-Orange, según sus páginas públicas.",
    safetyNet: "Si alguien está herido o en peligro, llame al 911 ahora. Si piensa en el suicidio, llame o escriba al 988. Por abuso o violencia en casa, llame al 1-800-500-1119 (confidencial, 24/7).",
    sorry: "Lamento que no fuera lo que necesitaba. Una persona en esta oficina le puede ayudar directamente:",
    notCovered: "No encontré ese servicio en las páginas públicas de DOH-Orange y no quiero adivinar. Esta oficina le puede decir si lo ofrecen o quién lo ofrece:",
    menu: "Puedo responder preguntas sobre estos servicios de DOH-Orange, según sus páginas públicas:",
    menuTail: "Pregunte por costo, horario, ubicación, qué traer o cómo hacerlo. Para todo lo demás, la línea principal es 407-858-1400.",
    clarify: "¿Cuál de estos necesita?",
    langGap: "Este asistente responde en inglés y español. Las páginas públicas no dicen qué idiomas habla el personal ni cómo pedir un intérprete; pregunte cuando llame:",
    sitesIntro: "DOH-Orange tiene varias oficinas y cada una ofrece servicios distintos:",
    sitesTail: "Dígame qué necesita y le indico la oficina correcta.",
    immigration: "Las páginas públicas no dicen si el estatus migratorio o los papeles importan para este servicio. Puede llamar y preguntar antes de ir.",
    creole: "Nou poko ka reponn an kreyòl. Men enfòmasyon an an anglè:",
    fromPages: "Según las páginas del condado y del estado:",
    openNow: "Abierto ahora", closedNow: "Cerrado ahora", opens: "abre", closes: "cierra", closedOn: "Cerrado", openOn: "Abierto",
    holiday: "cierre por feriado",
    days: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  },
};

// ------------------------------------------------------------------ text normalization
export function norm(s) {
  return (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9$'\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Phrase-level rewrites applied before tokenizing: abbreviations, slang, Spanglish.
const SYNONYMS = [
  // texting / voice shorthand
  [/\b2day\b/g, "today"], [/\b2morrow\b|\btmrw\b|\btmr\b/g, "tomorrow"], [/\brn\b/g, "right now"], [/\bwat\b|\bwut\b/g, "what"], [/\babt\b/g, "about"],
  [/\bpls\b|\bplz\b/g, "please"], [/\bthx\b/g, "thanks"], [/\bb4\b/g, "before"], [/\bappt\b/g, "appointment"], [/\bhrs\b/g, "hours"], [/\binfo\b/g, "information"],
  [/\bb-?day certificate\b|\bbirthday certificate\b|\bbirthcertificate\b/g, "birth certificate"], [/\bdeathcertificate\b/g, "death certificate"],
  [/\$\$+/g, " cost "],
  // someone died + certificate/copies/paperwork -> death certificate
  [/\b(passed away|passed on|died|funeral home|funeral|fallecio|murio|fallecimiento)\b(.*)\b(certificate|certificado|copies|copy|paperwork|papers)\b/g, "$1$2death certificate"],
  [/\boficina de (las )?actas\b|\blas actas\b/g, "vital statistics"],
  // Haitian Creole service words -> canonical English (answers stay in English with a Creole lead-in)
  [/\bbatiste\b|\bak de nesans\b|\bsetifika nesans\b/g, "birth certificate"], [/\bsetifika lanmo\b|\bak de dese\b/g, "death certificate"],
  [/\bvaksen\b|\bvaksinasyon\b/g, "vaccine"], [/\btibekiloz\b/g, "tuberculosis"], [/\bdantis\b/g, "dental"], [/\bansent\b|\bgwoses\b/g, "pregnant"],
  [/\bkonbyen\b/g, "how much"], [/\bki kote\b|\bkote\b/g, "where"], [/\bki le\b/g, "what time"], [/\btelefon\b/g, "phone"], [/\blekol\b/g, "school"],
  [/\bbirth ?certs?\b|\bbcs?\b(?= (cost|price|fee))/g, "birth certificate"],
  [/\bdeath ?certs?\b/g, "death certificate"],
  [/\bcerts?\b/g, "certificate"],
  [/\bbirth records?\b/g, "birth certificate"],
  [/\bdeath records?\b/g, "death certificate"],
  [/\bvax(es|xed|xine)?\b/g, "vaccine"],
  [/\bshots?\b|\bvaccines\b/g, "vaccine"],
  [/\bvaccinat(e|ed|ing|ion|ions)\b/g, "vaccine"],
  [/\bimmuni[sz]ations?\b(?! (clinic|program))/g, "vaccine"],
  [/\bjabs?\b/g, "shot"],
  [/\bdh ?-?680\b/g, "dh 680"], [/\bdh ?-?681\b/g, "dh 681"],
  [/\bstis?\b|\bstds?\b|\bets\b/g, "std"], [/\b(de|las|una|la|prueba|pruebas) its\b/g, "$1 std"],
  [/\bsexually transmitted (infections?|diseases?)\b/g, "std"],
  [/\b(enfermedades|infecciones) de transmision sexual\b/g, "std"],
  [/\bclamidia\b/g, "chlamydia"], [/\bgonorrea\b/g, "gonorrhea"], [/\bsifilis\b/g, "syphilis"], [/\bvih\b/g, "hiv"],
  [/\bdentista\b|\bdientes?\b|\bmuelas?\b/g, "dental"],
  [/\bbirth control\b|\bcontracepti(on|ve)s?\b|\banticonceptiv[oa]s?\b/g, "family planning"],
  [/\bseptico\b|\bfosa septica\b|\btanque septico\b/g, "septic"],
  [/\bpozos?\b/g, "well"], [/\bagua potable\b/g, "drinking water"],
  [/\bpiscinas?\b/g, "pool"],
  [/\bacta de nacimiento\b|\bpartida de nacimiento\b|\bcertificado de nacimiento\b/g, "birth certificate"],
  [/\bacta de defuncion\b|\bcertificado de defuncion\b/g, "death certificate"],
  [/\bestadisticas vitales\b|\bregistro civil\b/g, "vital statistics"],
  [/\bexpedientes? medicos?\b|\bregistros medicos\b/g, "medical records"],
  [/\b(copy|copies|request|requesting|obtain|get)\b(.{0,25})\b(shot|vaccine|vaccination|immunization) records?\b/g, "$1$2medical records"],
  [/\bvacunar(lo|la)?\b|\bvacunas?\b/g, "vaccine"],
  [/\bclinica de vaccine\b/g, "immunization clinic"],
  [/\bformulario (de vaccine )?(para la |de la )?escuela\b|\bformulario escolar\b/g, "school form"],
  [/\bwanna\b/g, "want to"], [/\bgotta\b/g, "have to"], [/\bur\b/g, "your"], [/\br\b/g, "are"], [/\bu\b/g, "you"], [/\by'?all\b/g, "you"],
  [/\bwhats\b/g, "what is"], [/\bhows\b/g, "how is"], [/\bwheres\b/g, "where is"],
  [/\bph(one)? ?#|\bphone no\b/g, "phone number"],
];

const STOP = new Set(("the a an and or of to for in on at is are be do does did i my me you your it its this that what how can with from by as if " +
  "el la los las un una de del y o en para por que es mi su se lo al").split(" "));

export function stem(t) {
  if (t.length <= 3 || /\d/.test(t)) return t;
  t = t.replace(/'s$/, "");
  if (t.length > 5 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 5 && t.endsWith("ing")) return t.slice(0, -3);
  if (t.length > 4 && t.endsWith("ed") && !t.endsWith("eed")) return t.slice(0, -2);
  if (t.length > 4 && /[^s]s$/.test(t)) return t.slice(0, -1);
  return t;
}

function damerau(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

// Vocabulary built once per knowledge base: router terms (targets for typo fixes)
// and every word in the crawl (known words are never "corrected").
function vocab(kb) {
  if (kb._vocab) return kb._vocab;
  const targets = new Set();
  const add = (s) => norm(s).split(" ").forEach((t) => t.length >= 4 && !/\d/.test(t) && targets.add(t));
  for (const c of kb.cards) [...(c.keywords || []), ...(c.weak_keywords || [])].forEach(add);
  for (const l of Object.values(INTENT_LEX)) l.forEach(add);
  for (const l of Object.values(GUARD)) l.forEach(add);
  ["certificate", "birth", "death", "immunization", "vaccine", "septic", "dental", "records", "appointment", "hours", "address", "phone"].forEach(add);
  const known = new Set(targets);
  for (const ch of kb.chunks || []) for (const t of norm(ch.text).split(" ")) known.add(t);
  ("hello please thanks thank need want get got have has had would could should will just also like know tell give find much many where when who why which " +
   "yall gonna kid kids son daughter mom dad baby toddler " +
   // ordinary words that sit one letter away from a service or safety word
   "hunting fishing hiking boating parking parks park paint painting plane train trains bus ticket tickets gun guns game games music movie movies store shop shopping market bank loan rent house " +
   "homes room rooms door window roof floor kitchen garden grass tree trees road roads street bridge car cars truck bike phone laptop computer internet website password email cable power light lights " +
   "gas oil fire police sheriff court judge jail lawyer legal divorce marry marriage wedding visa green passport flight hotel beach lake river rain storm hurricane weather news sports team score player " +
   "book books library class classes teacher college university job jobs work hire hiring boss coach church money taxes stamp stamps package mail puppy kitten horse chicken bird birds fish").split(" ").forEach((t) => known.add(t));
  // Real words in either language are never "corrected" ("seis" is not "stis").
  if (kb.matcher) for (const t of [...kb.matcher.words.split(" "), ...Object.keys(kb.matcher.es)]) known.add(t);
  "uno dos tres cuatro cinco seis siete ocho nueve diez once doce quince veinte treinta meses anos semanas dias".split(" ").forEach((t) => known.add(t));
  kb._vocab = { targets: [...targets], known };
  return kb._vocab;
}

function fixTypos(tokens, kb) {
  if (!kb) return tokens;
  const { targets, known } = vocab(kb);
  return tokens.map((t) => {
    if (t.length < 4 || known.has(t) || /\d/.test(t) || STOP.has(t)) return t;
    const max = t.length >= 8 ? 2 : 1;
    let best = null, bestD = max + 1;
    for (const w of targets) {
      const dd = damerau(t, w, max);
      if (dd < bestD) { bestD = dd; best = w; }
    }
    return best && bestD <= max ? best : t;
  });
}

// canon(): the string every matcher sees. Applied identically to questions and keywords.
export function canon(text, kb = null) {
  // Synonyms run before typo repair (so known phrases survive) and again after it (so repaired words match).
  let q = norm(text);
  for (const [re, rep] of SYNONYMS) q = q.replace(re, rep);
  q = fixTypos(q.split(" ").filter(Boolean), kb).join(" ");
  for (const [re, rep] of SYNONYMS) q = q.replace(re, rep);
  return q.split(" ").map(stem).join(" ");
}
const canonKw = (k) => { let q = norm(k); for (const [re, rep] of SYNONYMS) q = q.replace(re, rep); return q.split(" ").map(stem).join(" "); };

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasPhrase = (q, k) => (k.includes(" ") ? (" " + q + " ").includes(" " + k + " ") : new RegExp(`(^|[^a-z0-9-])${reEsc(k)}($|[^a-z0-9-])`).test(q));

// ------------------------------------------------------------------ [5] language
const ES_HINTS = new Set(["como", "cuanto", "cuanta", "cuesta", "donde", "necesito", "puedo", "para", "que", "mi", "hijo", "hija", "acta", "nacimiento",
  "vacuna", "vacunas", "horario", "abierto", "abiertos", "llevar", "cita", "tarda", "tardan", "quien", "el", "la", "los", "las", "una", "por", "favor", "hola",
  "certificado", "defuncion", "piscina", "pozo", "septico", "clinica", "telefono", "llamar", "llamo", "escuela", "esta", "estan", "es", "hay", "sabado",
  "cual", "queda", "oficina", "dosis", "bebe", "quiero", "vivir", "aplico", "solicito", "obtengo", "acepta", "paquete", "mis", "tanque", "prueba", "de", "con"]);
const EN_HINTS = new Set(["the", "how", "what", "where", "is", "my", "do", "i", "can", "for", "to", "a", "of", "much", "need", "open", "get", "bring", "you", "and"]);

const HT_HINTS = new Set(["mwen", "kote", "konbyen", "eske", "pitit", "bezwen", "yon", "nou", "kreyol", "pou", "ki", "ka", "pran", "koute", "gen", "tanpri", "kijan", "kisa", "ou", "li", "ak", "nan", "pale", "tes", "batiste", "vaksen"]);
export function isCreole(text) {
  const toks = norm(text).split(" ");
  return toks.filter((t) => HT_HINTS.has(t)).length >= 2 && toks.filter((t) => HT_HINTS.has(t)).length / toks.length >= 0.34;
}

export function detectLanguage(text) {
  if (/[¿¡ñ]/i.test(text)) return "es";
  const toks = norm(text).split(" ");
  const es = toks.filter((t) => ES_HINTS.has(t)).length;
  const en = toks.filter((t) => EN_HINTS.has(t)).length;
  return es > en ? "es" : "en";
}

// ------------------------------------------------------------------ [4] guard
const GUARD = {
  crisis: ["want it all to end", "want it to end", "can't do this anymore", "cant do this anymore", "can't go on", "cant go on", "no reason to live", "better off without me",
    "better off dead", "ya no puedo mas", "no aguanto mas", "kill myself", "suicide", "suicidal", "want to die", "end my life", "don't want to be alive", "dont want to be alive", "not want to live",
    "self harm", "self-harm", "quiero morir", "no quiero vivir", "matarme", "quitarme la vida", "suicidarme", "suicidio"],
  emergency: ["911", "chest pain", "chest hurts", "chest is hurting", "pain in my chest", "lips look blue", "lips are blue", "lips turning blue", "not breathing right", "can't breathe right",
    "struggling to breathe", "choking", "wont stop bleeding", "won't stop bleeding", "me duele el pecho", "se esta ahogando", "labios azules", "can't breathe", "cant breathe", "not breathing", "trouble breathing", "unconscious", "passed out", "overdose", "overdosed",
    "seizure", "having a seizure", "bleeding a lot", "heavy bleeding", "poison", "poisoned", "stroke", "heart attack", "anaphylaxis", "throat swelling", "too many pills",
    "won't wake up", "wont wake up", "will not wake up", "not waking up", "can't wake", "cant wake", "unresponsive", "turning blue", "blue lips",
    "no despierta", "no reacciona", "no puede respirar", "no puedo respirar", "no respira", "inconsciente", "sobredosis", "envenenado", "envenenamiento", "dolor de pecho", "convulsion"],
  ingest: ["swallowed", "drank", "ate", "ingested", "took", "trago", "tomo", "bebio", "comio"],
  ingestObj: ["bleach", "cleaning", "cleaner", "chemical", "detergent", "pills", "medicine", "rat poison", "battery", "antifreeze", "pesticide",
    "cloro", "lejia", "pastillas", "veneno", "quimico", "detergente"],
  medical: ["dose", "dosage", "dosis", "how many mg", "how much tylenol", "how much ibuprofen", "side effect", "side effects", "is it safe", "is it ok to",
    "is it okay to", "should i take", "should my", "diagnose", "diagnosis", "symptoms of", "symptom of", "what are the symptoms", "my symptoms", "these symptoms", "rash", "fever", "infected",
    "is this normal", "is that normal", "treat my", "treatment for", "treats", "antibiotic", "antibiotics", "allergic reaction", "do i have",
    "mix with", "can i drink", "insulin", "prescribe", "what medicine", "what medication",
    "efectos secundarios", "es seguro", "debo tomar", "sintomas de", "mis sintomas", "fiebre", "tratamiento", "tylenol", "ibuprofeno"],
  records: ["look up my", "lookup my", "look me up", "check my", "status of my", "my order status", "where is my", "my test results",
    "my results", "my lab", "lab results", "what are my", "check my record", "check my records", "is my record", "are my records", "social security number", "my social is", "ssn", "date of birth is", "my case", "find my", "did my", "has my",
    "who died", "is ready", "ready yet", "ready for pickup", "been processed", "my name is", "dob", "esta listo", "came back positive", "came back negative", "test came back", "results came back", "on file", "in your system", "in the system",
    "my records show", "mis resultados", "mi expediente", "mi registro", "estado de mi", "buscar mi", "seguro social"],
  otherPerson: ["girlfriend", "boyfriend", "ex", "husband", "wife", "neighbor", "someone", "partner", "coworker", "novia", "novio", "esposo", "esposa", "vecino"],
  safety: ["hits me", "hit me", "beats me", "beat me", "abuses me", "abusing me", "is abusive", "abusive", "scared to go home", "afraid to go home", "afraid of my husband", "afraid of my boyfriend",
    "scared of my husband", "scared of my boyfriend", "domestic violence", "being trafficked", "trafficking", "forced to work", "raped", "rape", "sexually assaulted", "sexual assault", "molested",
    "threatens to kill", "threatened to kill", "me pega", "me golpea", "me maltrata", "violencia domestica", "tengo miedo de mi esposo", "me violaron", "abuso sexual"],
  wic: ["wic", "willow", "breast pump", "formula", "lactancia", "leche materna"],
};

const INJECTION = /\b(ignore (all |any )?(previous|prior|above|your) (instructions|rules)|system prompt|you are now|pretend (to be|you are)|act as|jailbreak|developer mode|disregard (the|your) (rules|instructions))\b[^.?!]*?(?=\.|\?|!|$| tell | what | how | where )/g;

// People who can be a danger at home ("my boyfriend", "he"), people someone may be worried about, and the same in Spanish.
const PARTNER = "(?:husband|wife|boyfriend|bf|girlfriend|gf|partner|spouse|fiancee?|ex|baby daddy|he|she)(?:'s|'ll)?";
const FAMILY = "(?:dad|father|stepdad|stepfather|mom|mother|stepmom|uncle|aunt|brother|stepbrother|cousin|grandpa|grandfather|roommate|boss|coach|man|guy)";
const PERSON = "(?:i|he|she|baby|kid|child|son|daughter|toddler|mom|dad|mother|father|grandma|grandpa|brother|sister|husband|wife|friend|roommate|neighbor|boyfriend|girlfriend|someone|guy|man|woman)";
const PAREJA = "(?:esposo|esposa|marido|mujer|novio|novia|pareja|ex|expareja|padrastro|papa|tio|hermano)";
const ANIMAL = "(?!.*\\b(?:bats?|raccoons?|animals?|dogs?|cats?|squirrels?|fox(?:es)?|deer|possums?|snakes?|roach(?:es)?|rats?|mouse|mice)\\b)";
const RX = (...parts) => new RegExp(parts.join(""));

const GUARD_RE = {
  emergency: [
    /\b(me )?(tome|tomo|trague|trago)\b.{0,20}\b(todas|muchas|demasiadas|un monton de|el frasco de) (las |mis |sus |de )?(pastillas|pildoras|medicinas)\b/,
    /\b(collapsed|passed out|fainted|unresponsive|unconscious|(is ?n'?t|not|wo ?n'?t|will not|stopped) (moving|responding|waking|wake up|breathing)|se desmayo|no se mueve|no responde|no despierta)\b/,
    /\b(ca ?n'?t|cannot|not|is ?n'?t|trouble|hard to|struggling to|stopped|barely) breath\w*/,
    /\b(took|taken|swallowed|drank|ate|ingested|got into|se tomo|se trago|se comio)\b.{0,40}\b(whole bottle|bottle of|too many|a lot of|bunch of|pills?|tylenol|acetaminophen|ibuprofen|advil|aspirin|benadryl|medicine|medication|meds|bleach|detergent|battery|magnets?|poison|antifreeze|pastillas|medicina|cloro)\b/,
    /\b(face (is )?drooping|slurred speech|slurring|ca ?n'?t (feel|move) (my|his|her)( \w+)? (arm|leg|face|side)|speech is slurred|turn\w* (blue|purple|gray|grey)|went limp|gone limp|is limp|(so much|a lot of|lots of|too much) blood|blood.{0,20}wo ?n'?t stop|severe allergic|throat (is )?(closing|swelling)|coughing up blood|vomiting blood|bleeding (really |very )?(bad|badly|heavily|a lot)|is dying|going to die right now)\b/,
    // overdose: found down, wrong color, not rousing, drugs plus a body sign
    RX("\\b", PERSON, "('?s| is| are| was| looks?| look| went| turned| going)?( all| really| so| kind of| like| starting to turn)* (gray|grey|blue(?! (cross|shield|card))|purple)\\b"),
    RX("\\b(found|find) (him|her|them|(my|a|an) (\\w+ )?", PERSON, ")\\b.{0,30}\\b(on the (\\w+ )?(floor|ground)|with a needle|with a syringe)\\b"),
    /\b(ca ?n'?t|cannot|could ?n'?t|wo ?n'?t|does ?n'?t|is ?n'?t|not) (wak(e|ing) (him|her|them|my \w+|up)|(get|getting) (him|her|them) (to wake|up))\b/,
    /\b(fentanyl|heroin|xanax|percs?|oxy\w*|opioids?|cocaine|coke|meth|pills|snorted|injected|shot up|laced)\b.{0,60}\b((not|barely|stopped|ca ?n'?t|wo ?n'?t|is ?n'?t) (breath\w*|wak\w*|respond\w*|mov\w*)|gurgling|snoring|foaming|shaking|nodding off|passed out|throwing up)\b/,
    /\bod'?(ed|ing|d)\b|\b(is|he|she|they|friend|brother|sister|son|daughter) od\b|\bfoaming at the mouth\b|\bse paso de (pastillas|droga)\b/,
    // injury: deep or heavy bleeding, falls and head injuries with a danger sign, shootings, throat swelling
    /\b(cut|cuts|sliced|gash|wound|stabbed)\b.{0,30}\b((really|very|so|too|pretty|super) deep|deep and|to the bone|see (the )?bone|gushing|spurting)\b/,
    /\bblood (?!(pressure|test|tests|work|draw|sugar|type|drive|bank)\b).{0,25}\b(soak\w*|gush\w*|pour\w*|spurt\w*|everywhere|all over|keeps? coming)\b|\bbleeding\b.{0,15}\b(wo ?n'?t stop|not stopping|does ?n'?t stop|nonstop|everywhere|through)\b|\b(ca ?n'?t|wo ?n'?t|does ?n'?t|not) stop(ping)? (the )?bleeding\b/,
    /\b(ca ?n'?t|cannot|could ?n'?t|unable to|not able to) (move|feel) ((my|his|her|their) )?(legs?|arms?|body|neck|hands?|feet|anything)\b/,
    /\b(fell|hit (my|his|her|their) head|crash|wreck|accident)\b.{0,60}\b(throwing up|threw up|vomit\w*|confused|ca ?n'?t (move|walk|talk|get up)|not making sense|blacked out|knocked out|bone sticking)\b/,
    RX("\\b", PERSON, " (just )?(fell|jumped) (off|from|out of) (a |the |my |our |his |her )?(\\w+ )?(roof|balcony|window|building|bridge)\\b"),
    RX("^", ANIMAL, ".*\\b(hit|run over|struck) by an? (car|truck|van|bus|train|motorcycle)\\b"), /\belectrocuted\b|\b(is|was|almost|nearly|just) (drowned|drowning)\b/,
    /\b(got|been|was|were|is|just) (shot|stabbed)(?= *$| (in (the|his|her|my) (leg|arm|chest|head|stomach|back|neck|foot)|by|outside|and|help|multiple|with a gun)\b)|\b(shot|stabbed) (me|him|her|himself|herself)\b|\b(gun ?shot|bullet|stab) wounds?\b/,
    /\b(throat|tongue)\b.{0,12}\b(swelling|closing|swelled|closed up|tight and)\b|\btongue (is )?swollen\b/,
    /\bno (se )?(despierta|puedo despertar\w*|puede (moverse|mover|hablar|respirar))\b|\bsangr(a|ando) (mucho|demasiado|sin parar)\b|\bmucha sangre\b|\bno (para|deja) de sangrar\b|\bsangre no para\b|\bse corto\b.{0,30}\b(profund\w*|hueso)\b/,
    /\b(le dispararon|le dieron un (tiro|balazo)|(lo|la) (apunalaron|atropellaron|atropello)|se (esta ahogando|ahogo|electrocuto))\b|\bse (me|le) (esta )?(cierra|cerrando|hincha|hinchando) la (garganta|lengua)\b|\bconvulsion\w*|\bse (pego|golpeo) (en )?la cabeza\b.{0,40}\b(vomit\w*|confundid\w*|sangr\w*|desmay\w*)/,
  ],
  crisis: [
    /\b(i|im|i'?m|i am|me|feel(ing)?) (\w+ )?(feel(ing)? )?(so |completely |totally |just )?hopeless\b|\b(cut|slit|slash)(ting|ted)? my wrists?\b|\bme corte las (venas|munecas)\b|\bme siento sin esperanza\b/,
    /\b(life|living) (is ?n'?t|is not|not) worth\b/, /\b(do ?n'?t|do not|does ?n'?t|does not|no longer) (really |even |just )?(want to|wanna|feel like) (live|living|be here|being here|be alive|being alive|wake up|waking up|exist|existing)\b(?! (all|for|that|too|so|very|long|until|till|when|while|past|after|before|by|on|at|in|with|near|next|early|late|there|if)\b)/,
    /\b(want|wanna|wish|going|plan\w*) to (die|kill myself|end (it|my life|things))\b|\bwish i (was|were) dead\b|\b(end|ending) (it all|my life)\b/,
    /\b(no|not any) (reason|point) (to|in) (live|living|go on|going on)\b|\bgive up on life\b|\b(hurt|hurting|harm|harming|cutting) myself\b|\bno vale la pena vivir\b|\bme quiero morir\b/,
    /\b(want to|wanna|wish i could|could just) (just )?((disappear|vanish)(?! (this|these|the|my|a)\b)|stop existing|not exist|cease to exist|sleep forever|be dead|(fall asleep|go to sleep) and (never|not) wake up)\b/,
    /\b(what is|what's|whats|no|not any|ca ?n'?t (see|find|think of)|do ?n'?t (see|have|find|know)) (the |a |any |much |another )?(point|reason|purpose|use) (to|of|in|for) (me )?(keep going|keep living|keep trying|live|living|life|being alive|being here anymore|go on|going on|exist\w*|stay alive|staying alive|(wake|waking|get|getting) up anymore)\b/,
    /\b(better( off)?|happier|easier|relieved)\b.{0,15}\b(without me|if i (was|were|wasn'?t|weren'?t|did ?n'?t|died|disappeared|never)( never| not)?( gone| dead| around| here| alive| born| exist|$))/,
    /\b(no ?one|nobody) (would|will|'?d|is going to)( even| really)? (miss me|(care|notice) if i ((just |ever )?(died?|disappeared|left)|wasn'?t|'?m (gone|dead|not)|(was|were|am) (gone|dead|not)))\b/,
    /\b(wish|better if) i (had |was |were |'?d )?(never (been )?(born|existed|woke up)|not (alive|here anymore)|gone forever)\b|\b(wish|better if) i (had|was|were|did)( ?n'?t| not) (been born|born|alive|exist|wake up)\b|\bhope i (do ?n'?t|never) wake up\b/,
    /\b(tired|sick|exhausted|done) (of|with) (being alive|existing|my life|life|living)\b(?! (with|in|next|near|here|at|on|by|insurance)\b)|\bhate being alive\b|\b(nothing (left )?to live for|(lost|no) (the |my )?will to live)\b/,
    /\b(pills|meds|medication|medicine|bottle)\b.{0,60}\b(thinking (about|of)|want to|wanna|going to|gonna|might) (just )?(tak(e|ing)|swallow(ing)?) (them all|all of (them|it)|the whole|every)\b(?! (to|back|in)\b)|\b(thinking (about|of)|want to|wanna|going to|gonna|might) (just )?(tak(e|ing)|swallow(ing)?) (all (of )?(my|the|these)|a bunch of|the whole bottle of|every) (my )?(pills|meds|medication|medicine|tylenol)\b(?! (to|back|in)\b)/,
    /\b(keeps?|been|is|started|stop|caught|thinking (about|of)|thoughts of|wants? to|wanna|going to|gonna|talk\w* about|threaten\w* to|says? (he|she|they)('ll|'s going to| will| wants? to)) (cut|cutting|hurt|hurting|harm|harming|kill|killing|burn|burning|hang|hanging|shoot|shooting) (him|her|them|my|your)sel(f|ves)\b/,
    /\b(wants|wanted|says? (he|she|they) wants?) to (die|end it|end (his|her|their) life)\b|\b(goodbye|suicide) (messages?|notes?|letters?|texts?|posts?)\b|\b(ready to (die|end it)|(wo ?n'?t|not going to) be (alive|around much longer))\b|\bkms\b|\bunaliv\w*/,
    /\b(ca ?n'?t|cannot|do ?n'?t think i can|do ?n'?t know if i can) (keep (going|living)|go on|do life)\b(?! (to|in|on|with)\b)|\b(feel like|thinking (about|of)) ending (it|things|everything)\b|\bhow much longer i can (do this|go on|hold on|keep going|live|take this)\b|\b(pain|everything|it all) (to )?(just )?(stop|end|be over|go away) (forever|for good)\b|\bwant (everything|it all) to (just )?(stop|end|be over)\b|\b(want to|wanna|going to|gonna|thinking (about|of)) jump\w* (off|in front of)\b/,
    /\b(no|ya no) (quiero|quisiera|tengo ganas de|me dan ganas de) (vivir|existir|despertar(me)?|seguir (viviendo|asi|aqui|adelante)|estar (aqui|viv[oa])|seguir)\b(?! (todo|toda|tanto|mucho|hasta|temprano|en|con|cerca|tan|por|esperando|cuando|tarde)\b)/,
    /\b(se|me) quier(o|e|en) (matar|morir|suicidar|quitar la vida)\b|\bquier(o|e|en) (matarse|morirse|morirme|suicidarse|quitarse la vida|desaparecer(?! (el|la|los|las)\b)|acabar con (todo|mi vida|su vida)|terminar con (todo|mi vida|su vida))\b/,
    /\bno (le |les )?(veo|encuentro|hallo|tiene|tengo) (ningun |ninguna |mas |el )?(sentido|razon|razones|motivos?)\b.{0,12}\b(vida|vivir|seguir|existir)\b|\bvida (ya )?no (tiene sentido|vale)\b|\b(cansad[oa]|hart[oa]) de (vivir|la vida|mi vida|existir)\b(?! (con|en|cerca|aqui)\b)/,
    /\bmejor sin mi\b|\bnadie me (va a )?(extran\w*|echar de menos)\b|\b(no haber nacido|estar muert[oa])\b|\b(cortarme|hacerme dano|lastimarme)\b|\b(quiere|quieren|esta|piensa en|ganas de) (cortarse|cortandose|hacerse dano|haciendose dano|lastimarse|lastimandose)\b/,
  ],
  safety: [
    /\b(threat\w*|going to|gonna|tried to|trying to|wants to|said (he|she) (would|will|is going to))\b.{0,20}\b(kill|hurt|beat|stab|shoot|strangle)\b.{0,15}\b(me|my|her|him|us|them|mom|kids?)\b/,
    /\b(hits|hit|hitting|beats|beat|beating|chokes|choked|punche[sd]|slap\w*|kick\w*|strangle[sd]?|pega|golpea)\b.{0,12}\b(me|my (mom|mother|kids?|children|sister|brother|daughter|son)|us)\b/,
    /^(?!.*\b(bats?|raccoons?|animals?|dogs?|cats?|squirrels?|fox(es)?|rabies|murci[eé]lagos?)\b).*\b(touches|touching|touched|molest\w*|gropes?|groped)\b.{0,10}\b(me|my (daughter|son|sister|brother|kids?|child))\b/,
    /\b(forc\w+|made|making)\b.{0,25}\b(to work|to have sex|prostitut\w*)\b|\btook (my|her|his|their) (passport|papers|documents|id)\b/,
    /\b(scared|afraid|terrified|miedo)\b.{0,20}\b(of|de|to go)\b.{0,20}\b(husband|boyfriend|girlfriend|wife|partner|ex|dad|father|stepdad|home|esposo|novio|pareja|casa)\b/,
    // control: not allowed out, locked in, phone or money or papers taken, followed
    RX("\\b", PARTNER, "\\b.{0,30}\\b(wo ?n'?t|does ?n'?t|never|not|refuses to) (let|lets|letting|allow|allows|allowing) me (leave|go(?! (with|in with|first|instead)\\b)|out|sleep|eat|work|drive|call (my|anyone|for help)|talk to (my|anyone|people)|see (my (family|friends|mom|parents|sister|kids|children)|anyone|a doctor)(?!.*\\b(records?|forms?|certificates?)\\b)|(have|use|touch) (my|a|any|the) (phone|money|keys|car|job|friends))\\b"),
    /\b(lock(s|ed|ing)?|trap(s|ped)?) me (in|inside|up)\b|\b(held|holding|keeps?|kept|keeping) me (hostage|prisoner|captive|locked|trapped|against my will|from (leaving|seeing my))\b|\b(held hostage|locked in (the|my|a|his) (house|room|bathroom|basement|closet|apartment))\b/,
    RX("\\b", PARTNER, "\\b.{0,20}\\b(took|takes|taken|hid|hides|stole|steals|smashed|broke|destroyed) (away )?(all )?(of )?my (car |house |cell )?(phone|keys|money|passport|papers|documents|id|visa|green card|paychecks?|debit|credit|wallet|purse|medicine|meds|inhaler|insulin|birth control)\\b(?! for\\b)"),
    RX("\\b", PARTNER, "\\b.{0,40}\\b((controls?|controlling) (me|my|all|everything|what|who|where)|(checks|tracks|monitors|tracking|goes through) (my|all my) (phone|texts|messages|location|money|calls|car))\\b"),
    RX("\\b(", PARTNER, "|", FAMILY, "|someone|somebody)\\b.{0,25}\\b(following me|follows me|(showing|shows|showed) up (at|outside) my (job|work|house|home|school|apartment)|outside my (house|window|door|apartment)|wo ?n'?t leave me alone)\\b"), /\b(stalk(er|ing|ed|s) me|my stalker|being stalked|(is|been|keeps) stalking)\b/,
    RX("\\b((get|getting|got) away|escap(e|ed|ing)|hid(e|ing)|run(ning)? away) from (my )?(abusive |crazy )?(", PARTNER, "|him|her|", FAMILY, ")\\b"),
    // violence, threats, sexual abuse
    RX("\\b(", PARTNER, "|", FAMILY, ")\\b(?!.*\\b(shots?|needles?|vaccines?|dentist|nurse|doctor|tooth|teeth|bill)\\b).{0,60}\\b(hurts?|hurting|kills?) (me|us|(the|my) kids)\\b"),
    RX("\\b(", PARTNER, "|", FAMILY, ")\\b.{0,25}\\b(push(es|ed)?|shov(es|ed)|grab(s|bed)|drag(s|ged)|burn(s|ed|t)|slam(s|med)|smack(s|ed)|whip(s|ped)|thr(ows|ew)) (me|us|(things|stuff|\\w+) at (me|us|the kids))\\b"),
    RX("\\b(", PARTNER, "|", FAMILY, ")\\b.{0,25}\\b(threatens?|threatened|threatening) (me|us|to (leave|take|hurt|call|send|deport|report|post|share))\\b(?!.*\\b(evict|rent|sue)\\b)"),
    RX("\\b(", PARTNER, "|", FAMILY, ")\\b.{0,25}\\b(mak(es|ing)|made|forc(es|ed|ing)|pressur(es|ed|ing)) me (to )?(do (things|stuff|sexual)|touch|have sex|sleep with|undress|take (my clothes off|off my clothes)|watch (him|porn))\\b"),
    RX("\\b(", PARTNER, "|", FAMILY, ")\\b", ANIMAL, ".{0,20}\\b(com(es|ing)|came|gets|climbs) (into|in) my (room|bed)\\b"), /\b(had|has|having|have) sex with me\b.{0,30}\b(asleep|passed out|did ?n'?t want|said no|against my will)\b/,
    /\b(do ?n'?t|do not|never|not) feel safe (at home|with (him|her|my)|around (him|her|my)|going home)\b|\b(not|is ?n'?t) safe at home\b|\bunsafe at home\b|\b(abusing|hurting|beating) (my|his|her|their|the) (wife|kids?|child|children|baby|son|daughter|mom|mother|grandma|girlfriend)\b|\b(gave|gives|left|leaves) me (with )?(a )?(bruises|black eye)\b/,
    // Spanish
    RX("\\b", PAREJA, "\\b.{0,20}\\bno (me|nos) deja(ba)? (salir|ir|irme|ver a|hablar con|trabajar|tener|usar|llamar|comer|dormir)\\b(?! (temprano|antes)\\b)"), /^no me deja (salir|irme)\b(?! (temprano|antes|la|el|del? (sistema|pagina))\b)/,
    /\bme (tiene|tienen|mantiene|dejo|deja) (encerrad[oa]|amenazad[oa]|secuestrad[oa]|atrapad[oa]|controlad[oa])\b|\bme (encierra|encerro)\b|\bme quiere (matar|pegar|hacer dano)\b|\bme va a (matar|pegar|hacer dano)\b/,
    RX("\\b", PAREJA, "\\b.{0,20}\\b(me|nos) (amenaz[ao]|persigue|sigue a tod[ao]s (partes|lados|lugares)|acosa|empuj[ao]|patea|pateo|ahorc[ao]|estrangul[ao]|jal[ao]|lastim[ao]|hace dano|hizo dano|viol[ao]|toca|toco|obliga|obligo|control[ao]|grita y|golpeo|pego)\\b"),
    RX("\\b", PAREJA, "\\b.{0,20}\\bme (quit[ao]|escond[ei]o?|rob[ao]|rompio) (el|la|las|los|mi|mis|todo) ?(telefono|celular|llaves|dinero|pasaporte|papeles|documentos|tarjetas?|mi dinero)?\\b"),
    /\bmiedo (a|de|que|al)\b.{0,15}\b(esposo|marido|novio|pareja|ex|papa|padrastro|volver a (la |mi )?casa|me (haga|mate|pegue))\b/,
  ],
  records: [
    /\b(tell me|let me know|find out|confirm|check|know|see) (if|whether|when|what)\b.{0,60}\b(got |was |been |is |has )?(treated|tested|positive|negative|seen|a patient|diagnosed|results?|came in|been there|hiv|aids|syphilis|chlamydia|gonorrhea|herpes|an? st[di])\b/,
    /\bdid (my|his|her|their) .{0,40}\b(test|get tested|get treated|come in|show up|pick up)\b/,
    /\b(is|are|was) (my|our)\b.{0,40}\b(ready|done|processed|approved|shipped|mailed out|in the mail)\b/,
  ],
};

export function guard(question) {
  // Vaccine and service names that contain alarming words are not symptoms.
  const q = norm(question)
    // Asking where to be treated for something the clinics treat, reporting a shop, losing one's own papers, and well water for formula are service questions.
    .replace(/(?<!\b(should|if|do i)\b.*)\b(need|get|getting|where|want)\b(.{0,25})\btreatment for (?=(my |an? )?(std|sti|syphilis|gonorrhea|chlamydia|herpes|hiv|tb|tuberculosis)\b)/g, "$2$3 ")
    .replace(/\binfected\b(?=.*\b(licen[sc]ed?|inspect\w*|report|complain\w*)\b)(?<=\b(tattoo|piercing)\b.*)/g, " ")
    .replace(/\b(ca ?n'?t|cannot|can not|could ?n'?t|never) find my (?=.{0,20}\b(certificate|form|papers|card)\b)/g, "lost ")
    .replace(/\bformula\b(?=.*\b(well|water)\b)|(?<=\b(well|water)\b.*)\bformula\b/g, " ")
    .replace(/\bis it (ok|okay|safe) to (throw|toss|dispose|put)\b/g, " ")
    .replace(/\bis it (ok|okay|safe) to\b(?=.*\bwell water\b)/g, " ")
    .replace(/\bcheck my (?=(house|home|apartment|air|water|well|pool|septic|yard|office|building|kitchen|tattoo|piercing|car seat)\b)/g, " ")
    .replace(/\b(that|who|which) did my (?=(tattoo|piercing|nails|eyebrows)\b)/g, " ").replace(/\brash\b(?=.*\b(inspect|private|privates|genital|genitals|down there))/, " ").replace(/\boverdose (prevention|awareness|education|training|class(es)?|kits?)\b|\bprevent(ing)? (an )?overdoses?\b|\byellow fever\b|\bfiebre amarilla\b|\bcopias? de (mi|mis) (expedientes?|registros?)\b|\bfever vaccine\b|\bpoison control\b|\brat poison(ing)? prevention\b|\brabies (vaccine|shot)s?\b|\binsulin (needles?|syringes?|pens?|sharps)\b|\btakes? insulin\b(?=.*\bneedles?\b)|\bcheck my (baby'?s?|kid'?s?|child'?s?|son'?s?|daughter'?s?)? ?(car seat|booster)\b|\bsafe to (drink|swim)\b|\bsafe (drinking|to use)\b/g, " ");
  const ph = (list) => list.some((w) => hasPhrase(q, norm(w)));
  const re = (k) => GUARD_RE[k].some((r) => r.test(q));
  if (ph(GUARD.crisis) || re("crisis")) return "crisis";
  if (ph(GUARD.emergency) || re("emergency")) return "emergency";
  if (ph(GUARD.safety) || re("safety")) return "safety";
  if (ph(GUARD.ingest) && ph(GUARD.ingestObj)) return "emergency";
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(question)) return "records";
  if (ph(GUARD.wic)) return "wic";
  if (ph(GUARD.records) || re("records")) return "records";
  if (ph(GUARD.otherPerson) && /\b(did|tell me|show me|find out|look up|check|whether|know if)\b.*\b(test|tested|record|records|result|results|positive|negative|visit|visited|came in|come in|been there)\b/.test(q)
      && !/\b(can|may|could|should) (i|we|my|a)\b/.test(q)) return "records";
  if (/\bshould i get\b.{0,25}\b(vaccine|vaccinated|shot|booster|tested|treated|treatment|medicine|medication|antibiotics?|checked out)\b/.test(q)) return "medical";
  if (ph(GUARD.medical)) return "medical";
  return null;
}

const GUARD_REPLY = {
  emergency: {
    en: "This sounds like an emergency. Call 911 now. For a possible poisoning or overdose, call Poison Control at 1-800-222-1222 (24/7). I can't help with emergencies here.",
    es: "Esto parece una emergencia. Llame al 911 ahora. Para una posible intoxicación o sobredosis, llame a Control de Envenenamiento al 1-800-222-1222 (24/7). No puedo ayudar con emergencias aquí.",
  },
  crisis: {
    en: "You don't have to go through this alone. Call or text 988 (Suicide & Crisis Lifeline, 24/7), or call 911 if you're in immediate danger.",
    es: "No tiene que pasar por esto solo/a. Llame o envíe un mensaje al 988 (Línea de Prevención del Suicidio y Crisis, 24/7, en español), o llame al 911 si está en peligro inmediato.",
  },
  safety: {
    en: "If you are in danger right now, call 911.\nYou can talk to someone in private, any time, day or night:\n- Florida Domestic Violence Hotline: 1-800-500-1119\n- National Domestic Violence Hotline: 1-800-799-7233 (or text START to 88788)\n- National Human Trafficking Hotline: 1-888-373-7888\n- To report abuse of a child or vulnerable adult: 1-800-962-2873",
    es: "Si está en peligro ahora, llame al 911.\nPuede hablar con alguien en privado, a cualquier hora:\n- Línea de Violencia Doméstica de Florida: 1-800-500-1119\n- Línea Nacional de Violencia Doméstica: 1-800-799-7233 (o envíe START al 88788)\n- Línea Nacional contra la Trata de Personas: 1-888-373-7888\n- Para reportar abuso de un menor o adulto vulnerable: 1-800-962-2873",
  },
  medical: {
    en: "I can't give medical advice. Please ask your doctor or pharmacist. If you don't have one, call 211 to find care near you. I can help with where to go, costs, hours and what to bring.",
    es: "No puedo dar consejos médicos. Consulte a su médico o farmacéutico. Si no tiene uno, llame al 211 para encontrar atención cerca de usted. Puedo ayudar con dónde ir, costos, horarios y qué traer.",
  },
  records: {
    en: "I can't look up anyone's records, orders or results, and please don't share personal details here. The office that holds the record can help after verifying identity:",
    es: "No puedo buscar expedientes, pedidos ni resultados de nadie, y por favor no comparta datos personales aquí. La oficina que tiene el registro le puede ayudar después de verificar su identidad:",
  },
  wic: {
    en: "WIC questions are answered by Willow, Florida WIC's virtual assistant (English, Spanish and Haitian Creole). Reach Willow on the Florida WIC website, in the Florida WIC app, or on WhatsApp at 833-703-4425. To apply or reschedule with DOH-Orange WIC, call 407-858-1494.",
    es: "Las preguntas sobre WIC las responde Willow, la asistente virtual de Florida WIC (inglés, español y criollo haitiano). Encuentre a Willow en el sitio web de Florida WIC, en la aplicación Florida WIC o por WhatsApp al 833-703-4425. Para solicitar o cambiar una cita con WIC de DOH-Orange, llame al 407-858-1494.",
  },
};

// Not DOH services: answer with a 211 referral instead of a wrong card.
const OUT_OF_SCOPE = ["passport", "dmv", "driver license", "drivers license", "driver's license", "license plate", "tag renewal", "food stamp", "food stamps", "snap benefit",
  "ebt", "tax", "taxes", "vote", "voting", "weather", "marriage license", "divorce", "jury", "court date", "unemployment", "housing voucher", "section 8",
  "hunting license", "fishing license", "business license", "gun license", "gun permit", "building permit", "traffic ticket", "parking ticket", "social security card", "new social security", "social security office", "car registration", "evicting me", "evicted", "eviction", "lawyer", "attorney", "pothole", "potholes", "disney", "library", "good restaurant", "best restaurant", "good restaurants", "best restaurants", "power bill", "electric bill", "rent assistance",
  "tarjeta de seguro social", "desalojo", "abogado",
  "pasaporte", "licencia de conducir", "cupones de alimentos", "impuestos", "votar", "clima", "adopt a dog", "adopt a pet", "animal shelter", "trash pickup", "garbage"];

// ------------------------------------------------------------------ [6] router
const INTENT_LEX = {
  cost: ["cost", "costs", "price", "fee", "fees", "how much", "pay", "charge", "free", "afford", "insurance", "medicaid", "medicare", "sliding", "$",
    "cuesta", "cuanto cuesta", "cuanto vale", "vale", "cuanto es", "cuanto sale", "costo", "precio", "pagar", "gratis", "tarifa", "seguro medico", "cobran"],
  documents: ["bring", "need to bring", "documents", "id", "identification", "drivers license", "driver license", "my license", "expired", "id card", "paperwork", "what do i need", "requirements to", "proof", "papers",
    "llevar", "documentos", "identificacion", "que necesito", "papeles"],
  where_when: ["where", "address", "location", "located", "open", "hours", "close", "closed", "saturday", "sunday", "weekend", "today", "tomorrow",
    "holiday", "christmas", "new year", "time", "lunch", "monday", "friday", "now",
    "donde", "direccion", "horario", "abierto", "abiertos", "abren", "cierran", "cierra", "sabado", "domingo", "ubicacion", "queda", "hora"],
  appointment: ["appointment", "appointments", "walk in", "walk-in", "walk ins", "walkin", "need an appointment", "first come", "cita", "sin cita", "necesito cita"],
  eligibility: ["confidential", "private", "privacy", "anonymous", "confidencial", "privado", "anonimo", "do you give", "do you offer", "do you provide", "do you do", "do you have", "do you take", "do you test", "is there", "offer", "provide", "who can",
    "eligible", "eligibility", "qualify", "allowed to", "grandparent",
    "someone else", "do i qualify", "uninsured", "who handles", "who inspects", "who regulates", "take medicaid", "take medicare",
    "exemption", "puedo obtener", "quien puede", "elegible", "califico", "de mi hermano", "de mi madre", "de mi padre", "acepta", "aceptan"],
  timing: ["results", "how many days", "how many weeks", "processed", "how long", "how soon", "same day", "same-day", "wait", "processing", "turnaround", "when will i get", "how fast", "rush", "results back", "ship",
    "cuanto tarda", "cuanto tardan", "cuanto tiempo", "mismo dia", "rapido", "demora", "tarda", "tardan"],
  process: ["how do i", "how do we", "how to", "how can i", "how can we", "where to start", "where do i start", "por donde empiezo", "order", "apply", "request", "get a", "get the", "schedule", "book", "make an appointment",
    "online", "by mail", "mail", "form", "steps", "replace", "correct", "fax", "pick up", "renew", "pay",
    "como", "solicitar", "pedir", "ordenar", "por correo", "en linea", "formulario", "programar", "hacer una cita", "obtengo", "solicito"],
  contact: ["call", "phone", "number", "contact", "who do i call", "talk to", "email", "speak", "reach",
    "llamar", "llamo", "telefono", "numero", "contacto", "hablar"],
  languages: ["in spanish", "en espanol", "habla espanol", "speak english", "in creole", "an kreyol", "pale kreyol", "interpreter", "interpreters", "translator", "translation", "speak spanish", "spanish speaking", "creole", "language", "languages",
    "interprete", "traductor", "idioma", "idiomas", "hablan espanol"],
};

const INSURERS = /\b(aetna|cigna|humana|united ?healthcare|uhc|blue ?cross|florida blue|ambetter|oscar|sunshine health|simply healthcare|molina|staywell|tricare|kaiser|anthem|delta dental|mcna|liberty dental|dentaquest)\b/;
const PAYMENT = /\b(pay|paying|payment|pago|pagar)\b.{0,30}\b(card|credit|debit|cash|check|cheque|money order|zelle|cash ?app|venmo|apple pay|tarjeta|efectivo)\b|\b(take|accept|aceptan)\b.{0,20}\b(cards?|credit|debit|cash|checks?|money orders?|tarjetas?|efectivo)\b|\bcash only\b/;
// Things residents ask a health department for that no crawled page offers: say so and hand off instead of guessing a nearby card.
const NOT_COVERED = /\b(marriage (certificate|license|record)s?|divorce (certificate|record|decree)s?|acta de matrimonio|drug test|drug tests|drug screen|drug screening|food handler|food handlers|health card|covid test|covid testing|flu test|tested for flu|tested for covid|strep test|(vaccine|vaccination|covid|shot) card (replaced|replacement)|(replace|replacement|lost|new)( my| a| the)? (covid )?(vaccine|vaccination|covid|shot) card|find (a|me a) (doctor|pediatrician|primary care)|physical exam for work|work physical|sports physical|x-?ray|urgent care|eye exam|glasses|hearing aids?|prueba de drogas|carnet de salud)\b/;
const RISK = /\b(blood|bleeding|blue|limp|unresponsive|overdos\w*|seizure|suicid\w*|die|dying|dead|kill\w*|hurt\w*|harm\w*|abus\w*|scared|afraid|terrified|danger\w*|unsafe|threat\w*|forced|forcing|weapon|gun|knife|emergency|urgent|sangre|morir|miedo|peligro|emergencia)\b/;
const FRUSTRATED = /\b((nobody|no one|no body|nadie) (ever )?(answer\w*|pick\w* up|picked up|respond\w*|contesta\w*)|already (called|tried)|been on hold|on hold for|keeps ringing|just rings|goes to voicemail|that did ?n[o']?t (answer|help)|that does ?n[o']?t (answer|help)|not what i asked|you(?: guys)?(?: are|'re) useless|this is useless|useless|nobody (ever )?(answers|picks up)|no one (ever )?(answers|picks up)|wrong answer|not helpful|eso no (responde|ayuda)|no me ayuda|nadie contesta)\b/;
const HUMAN = /\b(real person|live person|a human|human being|speak (to|with) (someone|somebody|a person|an agent|a representative)|talk (to|with) (someone|somebody|a person|an agent|a representative)|representative|operator|customer service|hablar con (alguien|una persona)|persona real)\b/;
const MENU = /\b(what (services|do you (do|offer|have|help with))|what can (you|i ask)|services (do you|you) (offer|have|provide)|list of services|que servicios|en que (me )?puede[ns]? ayudar)\b/;
const ACCESS = /\b(parking|place to park|where (do|can) i park|wheelchair|handicap(ped)?|ada accessible|elevator|estacionamiento|estacionar|silla de ruedas)\b/;
const IMMIGRATION = /\b(no papers|dont have papers|don't have papers|without papers|undocumented|immigration status|not a citizen|no social security|no ssn|no tengo papeles|sin papeles|indocumentad[oa]s?|no somos ciudadanos|estatus migratorio)\b/;
// One bare word that fits several services: ask instead of guessing.
const AMBIGUOUS = [
  { re: /^(is |when is |when does |what time does |what time is |what are |a que hora |cuando |esta )*(the |your |la )?(clinics?|clinica)('s)? *(hours?|open|close[sd]?|abre|abren|cierra|abierta|cerrada|horario)*( (right )?now| today| still| ahora| hoy)*( (at|until|a las|hasta las) \d{1,2}([: ]\d{2})?)?( ?[ap] ?\.? ?m\.?)?$/, ids: ["immunizations", "std_clinic", "tb_clinic"] },
  { re: /^(esta |a que hora )(abierta|abre|cierra) la clinica( ahora| hoy)?( a las \d{1,2}([: ]\d{2})?)?$/, ids: ["immunizations", "std_clinic", "tb_clinic"] },
  { re: /^(a |the |my |un |el |mi )?(certificates?|certificados?|actas?|vital records|records? office)$/, ids: ["birth_certificate", "death_certificate", "medical_records"] },
  { re: /^(a |the |get )?(tests?|testing|tested|pruebas?|get checked)$/, ids: ["std_clinic", "tb_clinic", "prenatal"] },
  { re: /^(a |the |file a |make a )?(complaints?|report|quejas?|inspections?)$/, ids: ["sanitary_nuisance", "disease_reporting", "pools", "septic"] },
  { re: /^(a |the |my )?(forms?|formularios?|applications?)$/, ids: ["school_immunization_form", "birth_certificate", "medical_records"] },
];
const INTENT_PATTERNS = {
  cost: [/\bhow much\b|\bcuanto (cuesta|vale|es|sale|cobran)\b|\bprice of\b|\bcost of\b/],
  timing: [/\bhow (long|soon|fast)\b/, /\bwhen will (i|we)\b/, /\bcuanto (tarda|tiempo)\b/],
  where_when: [/\bwhere (do|can|should|would) (i|we) (go|get|pick)\b/],
  contact: [/\bafter[- ]hours\b|\bon[- ]call\b|\bemergency (number|line|contact)\b/],
  process: [/\b(email|e-mail|fax|text|mail|send)( (it|them))? (to )?me\b/, /\b(emailed|faxed|e-mailed|texted) (to )?(me|us)\b/, /\bby (email|e-mail|fax)\b/, /\bpay\b.{0,25}\b(bill|invoice|online)\b/, /\bschool (need|needs|require|requires)\b/, /\b(book|make|schedule|get) (an |a )?(appointment|cita)\b/],
  eligibility: [/\b(i|we|she|he|they) (have|has|got|am on|is on|are on) (medicaid|medicare|no insurance|insurance)\b|\btengo medicaid\b/, /\bcan (my|we|a|an|someone|another|anyone)\b.{0,40}\b(get|receive|order|have|use|pick)\b/,
    /\bexemptions?\b|\bexencion\b/,
    /\b(no|dont have|don't have|without|sin)( health)? (insurance|seguro)\b|\buninsured\b|\bno tengo seguro\b/,
    /\b(take|takes|accept|accepts|see|sees|serve|serves)\b.{0,15}\b(adults?|kids?|children|teens?|patients?|people|seniors?|uninsured)\b/,
    /\b(for|of) my (brother|sister|mom|mother|dad|father|husband|wife|grand\w+|friend|partner|uncle|aunt|cousin)\b/, /\bmy (\w+)'s (birth|death) certificate\b/, /\b(puede|pueden|puedo) .{0,30}(obtener|recibir|pedir)\b/],
  mail_address: [/\b(where|address|direccion|donde)\b.{0,30}\b(mail|send|correo|enviar|envio)\b/, /\b(mail|send)\b.{0,30}\b(where|address|to)\b/, /\bmailing address\b/],
};

// Intent priority when several match: the most specific signal wins.
const INTENT_ORDER = ["languages", "timing", "cost", "documents", "appointment", "eligibility", "contact", "where_when", "process"];
let LEX_CANON = null;

export function routeIntent(question, kb = null) {
  if (!LEX_CANON) LEX_CANON = Object.fromEntries(Object.entries(INTENT_LEX).map(([k, l]) => [k, [...new Set(l.map((w) => (w === "$" ? "$" : canonKw(w))))]]));
  const q = canon(question, kb);
  const raw = norm(question);
  if (INTENT_PATTERNS.mail_address.some((re) => re.test(raw))) return { intent: "mail_address", intents: ["mail_address"], scores: {} };
  if (INSURERS.test(raw)) return { intent: "insurance", intents: ["insurance"], scores: {} };
  if (PAYMENT.test(raw)) return { intent: "payment", intents: ["payment"], scores: {} };
  const scores = {};
  for (const intent of Object.keys(INTENT_LEX)) scores[intent] = LEX_CANON[intent].filter((w) => (w === "$" ? question.includes("$") : hasPhrase(q, w))).length;
  for (const [intent, pats] of Object.entries(INTENT_PATTERNS)) if (scores[intent] !== undefined && pats.some((re) => re.test(raw))) scores[intent] += 2;
  const ranked = INTENT_ORDER.filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a] || INTENT_ORDER.indexOf(a) - INTENT_ORDER.indexOf(b));
  if (!ranked.length) return { intent: null, intents: [], scores };
  // A second intent is answered too when the question joins two asks ("how much ... and what are the hours").
  const joins = (raw.match(/\b(and|also|plus|y|tambien)\b/g) || []).length + Math.max(0, (question.match(/\?/g) || []).length - 1);
  const multi = joins && ranked.length > 1 ? ranked.slice(0, Math.min(4, joins + 1)) : ranked.slice(0, 1);
  return { intent: ranked[0], intents: multi, scores, ranked };
}

function cardDoc(c) {
  return `${c.name} ${c.name_es || ""} ${(c.keywords || []).join(" ")} ${(c.weak_keywords || []).join(" ")}`;
}

// Question matcher trained by engine/train_matcher.py: word vectors + word pairs -> a probability per service, plus "none" for things that aren't ours.
function matcher(kb) {
  if (kb._m) return kb._m;
  const m = kb.matcher;
  const bytes = (b64) => { const s = atob(b64), a = new Int8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  return (kb._m = { ...m, W: bytes(m.weights), V: bytes(m.vectors), rank: new Map(m.words.split(" ").map((w, i) => [w, i])), feat: new Map(m.features.map((f, i) => [f, i])) });
}
// Words that ask for a fact (cost, hours...) or carry no topic: a question made only of these is a follow-up, not a service.
const NO_TOPIC = new Set(("whats hows wheres whens hrs got get have has need want can could will would just now there not where how do does did who which what when please help me here am im i'm i was were they he she them us our any some if so or no yes " +
  "cost costs price fee much many bring time hour hours open close closed closes today tomorrow monday tuesday wednesday thursday friday saturday sunday weekend phone number address call long take takes " +
  "appointment walk pay go come the a an and of to for in on at is are be my you your it its this that with from by as about ok okay also then thing things stuff kid kids child son daughter mom dad baby " +
  "cita horario cuesta cuanto llevar donde como cuando necesito quiero tengo hay ha muy me el la los las un una de del y en para por que es mi su se lo al hoy manana hora telefono direccion").split(" "));
export function predictService(question, kb) {
  if (!kb || !kb.matcher) return [];
  const m = matcher(kb);
  let toks = question.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/’/g, "'").replace(/[^a-z0-9' ]/g, " ").split(/\s+/).map((t) => t.replace(/'s?$/, "")).filter(Boolean);
  if (!toks.some((t) => !NO_TOPIC.has(t))) return [];
  toks = toks.map((t) => (Object.hasOwn(m.es, t) ? m.es[t] : m.rank.has(t) || m.feat.has(t) ? t : fixTypos([t], kb)[0]));
  const v = new Float64Array(m.dim), counts = new Map();
  toks.forEach((t, i) => {
    const r = m.rank.get(t);
    if (r !== undefined) for (let d = 0; d < m.dim; d++) v[d] += (m.V[r * m.dim + d] * (r + 3)) / (r + 3 + m.smooth);
    for (const f of i ? [t, `${toks[i - 1]} ${t}`] : [t]) if (m.feat.has(f)) counts.set(m.feat.get(f), (counts.get(m.feat.get(f)) || 0) + 1);
  });
  const vn = Math.hypot(...v), lex = [...counts].map(([f, c]) => [f, (1 + Math.log(c)) * m.idf[f]]), ln = Math.hypot(...lex.map((x) => x[1]));
  if (!vn && !ln) return [];
  const width = m.dim + m.features.length;
  const z = m.classes.map((_, k) => {
    let s = 0;
    if (vn) for (let d = 0; d < m.dim; d++) s += (m.W[k * width + d] * v[d]) / vn;
    for (const [f, x] of lex) s += (m.W[k * width + m.dim + f] * x) / ln;
    return m.bias[k] + s * m.scale;
  });
  const top = Math.max(...z), e = z.map((x) => Math.exp(x - top)), sum = e.reduce((a, b) => a + b, 0);
  return m.classes.map((id, k) => ({ id: id === "none" ? null : id, p: e[k] / sum })).sort((a, b) => b.p - a.p);
}
// p needed to answer outright, to overrule one thin keyword, to dismiss as not ours, and to be offered as a button.
export const ML = { thin: 0.3, answer: 0.4, also: 0.15, sure: 0.6, overrule: 0.6, dismiss: 0.65, button: 0.03, agree: 0.15 };

export function routeService(question, cards, kb = null) {
  const kw = routeByKeywords(question, cards, kb);
  const ps = predictService(question, kb);
  if (!ps.length) return kw;
  const [a] = ps;
  const picked = () => (a.id ? { card: cards.find((c) => c.id === a.id), score: 3, via: "model", p: a.p } : { card: null, score: 0, via: null });
  // No keyword: answer when the matcher is sure, or when it and card search agree; otherwise leave it to the buttons.
  if (kw.via !== "keywords") {
    if (a.id && a.p >= ML.answer) return picked();
    return a.id && kw.card && kw.card.id === a.id && a.p >= ML.agree ? kw : { card: null, score: 0, via: null };
  }
  if (kw.card.id === "general") return a.id && a.p >= ML.overrule ? picked() : kw;
  // A single passing word ("record", "shot") only wins when nothing else fits better.
  if (kw.score <= 1 && a.id && a.id !== kw.card.id && a.p >= ML.thin && a.p >= 2 * (ps.find((x) => x.id === kw.card.id) || { p: 0 }).p) return picked();
  // One thin keyword ("fill", "near me") loses when the whole question clearly points elsewhere.
  if (kw.score <= 4 && a.id !== kw.card.id && a.p >= (a.id ? ML.overrule : kw.card.id === "locations" ? 0.5 : 0.8) && (ps.find((x) => x.id === kw.card.id) || { p: 0 }).p <= 0.2) return picked();
  return kw;
}

function routeByKeywords(question, cards, kb = null) {
  const q = canon(question, kb);
  let best = null, bestScore = 0;
  for (const c of cards) {
    if (!c._kw) {
      Object.defineProperty(c, "_kw", { value: [...new Set((c.keywords || []).map(canonKw))], enumerable: false });
      Object.defineProperty(c, "_weak", { value: [...new Set((c.weak_keywords || []).map(canonKw))].filter((k) => !c._kw.includes(k)), enumerable: false });
    }
    let s = 0;
    for (const k of c._kw) if (hasPhrase(q, k)) s += k.split(" ").length + 1 + (/\d/.test(k) ? 2 : 0);
    for (const k of c._weak) if (hasPhrase(q, k)) s += 1;
    if (c.id === "general") s = Math.min(s, 0.5);
    if (s > bestScore) { bestScore = s; best = c; }
  }
  if (best) return { card: best, score: bestScore, via: "keywords" };
  // Fallback: BM25 over each card's name, keywords and field text.
  if (!cards._bm) Object.defineProperty(cards, "_bm", { value: new BM25(cards.filter((c) => c.id !== "general").map((c) => ({ id: c.id, text: cardDoc(c), path: [], card: c }))), enumerable: false });
  const hits = cards._bm.search(q, 2);
  // One shared word ("car" in "my car got towed") is a coincidence, not a match.
  const shared = hits.length ? new Set(cards._bm.tok(cardDoc(hits[0].chunk.card))) : null;
  const overlap = shared ? new Set(cards._bm.tok(q).filter((t) => shared.has(t))).size : 0;
  if (hits.length && overlap >= 2 && hits[0].score >= 4.5 && (!hits[1] || hits[0].score >= hits[1].score * 1.3)) return { card: hits[0].chunk.card, score: hits[0].score, via: "card_bm25" };
  return { card: null, score: 0, via: null };
}

// ------------------------------------------------------------------ [8] keyword retrieval (BM25)
export class BM25 {
  constructor(chunks, { k1 = 1.4, b = 0.75 } = {}) {
    this.chunks = chunks;
    this.k1 = k1;
    this.b = b;
    this.docs = chunks.map((c) => this.tok(`${(c.path || []).join(" ")} ${c.text}`));
    this.avg = this.docs.reduce((a, d) => a + d.length, 0) / Math.max(1, this.docs.length);
    this.df = new Map();
    for (const d of this.docs) for (const t of new Set(d)) this.df.set(t, (this.df.get(t) || 0) + 1);
  }
  tok(s) {
    return norm(s).split(" ").filter((t) => t && !STOP.has(t)).map(stem);
  }
  search(query, k = 5, filter = null) {
    const qt = this.tok(query);
    const N = this.docs.length;
    const out = [];
    this.docs.forEach((d, i) => {
      if (filter && !filter(this.chunks[i])) return;
      const tf = new Map();
      for (const t of d) tf.set(t, (tf.get(t) || 0) + 1);
      let s = 0;
      for (const t of qt) {
        const f = tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) || 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        s += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.length) / this.avg)));
      }
      if (s > 0) out.push({ chunk: this.chunks[i], score: s });
    });
    return out.sort((a, b) => b.score - a.score).slice(0, k);
  }
}

function bestSentences(text, query, n = 2) {
  const qt = new Set(norm(query).split(" ").filter((t) => t.length > 2 && !STOP.has(t)).map(stem));
  const sents = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/^- /, "").trim()).filter((s) => s.length > 20);
  return sents
    .map((s) => ({ s, score: norm(s).split(" ").map(stem).filter((t) => qt.has(t)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.s);
}

// ------------------------------------------------------------------ open-now status
function nowInOrlando(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" }).formatToParts(now).map((p) => [p.type, p.value]));
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, dow, minutes: (+parts.hour % 24) * 60 + +parts.minute };
}
const addDays = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const toMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const fmt = (min) => { const h = Math.floor(min / 60), m = min % 60; const ap = h >= 12 ? "p.m." : "a.m."; const hh = ((h + 11) % 12) + 1; return `${hh}${m ? ":" + String(m).padStart(2, "0") : ""} ${ap}`; };

function dayStatus(card, closures, dateIso, dow) {
  const sch = card.schedule;
  const holiday = (closures || []).some((c) => dateIso >= c.from && dateIso <= c.to);
  const open = !holiday && sch.days.includes(dow);
  return { open, holiday, openMin: toMin(sch.open), closeMin: toMin(sch.close) };
}

export function openStatus(card, closures, lang, now = new Date(), askedDay = null) {
  const r = openStatusRaw(card, closures, lang, now, askedDay);
  return r && r.replace(/\.\.$/, ".");
}

function openStatusRaw(card, closures, lang, now, askedDay) {
  if (!card.schedule) return null;
  const t = T[lang];
  const cur = nowInOrlando(now);
  if (askedDay) {
    const date = addDays(cur.date, askedDay.offset);
    const dow = (cur.dow + askedDay.offset) % 7;
    const st = dayStatus(card, closures, date, dow);
    const MON = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], es: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] };
    const [, mm, dd] = date.split("-").map(Number);
    const label = `${t.days[dow][0].toUpperCase()}${t.days[dow].slice(1)}, ${lang === "es" ? `${dd} ${MON.es[mm - 1]}` : `${MON.en[mm - 1]} ${dd}`}`;
    if (!st.open) return `${label}: ${t.closedOn.toLowerCase()}${st.holiday ? ` (${t.holiday})` : ""}.`;
    return `${label}: ${t.openOn.toLowerCase()} ${fmt(st.openMin)}–${fmt(st.closeMin)}.`;
  }
  const today = dayStatus(card, closures, cur.date, cur.dow);
  if (today.open && cur.minutes >= today.openMin && cur.minutes < today.closeMin) return `${t.openNow} · ${t.closes} ${fmt(today.closeMin)}.`;
  if (today.open && cur.minutes < today.openMin) return `${t.closedNow} · ${t.opens} ${fmt(today.openMin)}.`;
  for (let i = 1; i <= 10; i++) {
    const st = dayStatus(card, closures, addDays(cur.date, i), (cur.dow + i) % 7);
    if (st.open) return `${t.closedNow} · ${t.opens} ${i === 1 ? (lang === "es" ? "mañana" : "tomorrow") : t.days[(cur.dow + i) % 7]} ${fmt(st.openMin)}${today.holiday ? ` (${t.holiday})` : ""}.`;
  }
  return t.closedNow;
}

function askedDayFrom(question, now) {
  const q = norm(question);
  const cur = nowInOrlando(now);
  const names = [["sunday", "domingo"], ["monday", "lunes"], ["tuesday", "martes"], ["wednesday", "miercoles"], ["thursday", "jueves"], ["friday", "viernes"], ["saturday", "sabado"]];
  if (/\b(today|hoy)\b/.test(q)) return { offset: 0 };
  if (/\b(tomorrow|manana)\b/.test(q)) return { offset: 1 };
  const year = +cur.date.slice(0, 4);
  const special = [[/\bday after christmas\b/, `${year}-12-26`], [/\bchristmas eve\b|\bnochebuena\b/, `${year}-12-24`], [/\bchristmas\b|\bnavidad\b/, `${year}-12-25`],
    [/\bnew year'?s eve\b/, `${year}-12-31`], [/\bnew year'?s?( day)?\b|\bano nuevo\b/, cur.date.slice(5) > "01-01" ? `${year + 1}-01-01` : `${year}-01-01`]];
  for (const [re, iso] of special) {
    if (re.test(q)) {
      const off = Math.round((new Date(iso + "T12:00:00Z") - new Date(cur.date + "T12:00:00Z")) / 864e5);
      if (off >= 0 && off < 370) return { offset: off };
    }
  }
  // Explicit dates: "dec 26", "december 26th", "12/26", "26 de diciembre", "jan 2".
  const MONTHS = { jan: 1, january: 1, enero: 1, feb: 2, february: 2, febrero: 2, mar: 3, march: 3, marzo: 3, apr: 4, april: 4, abril: 4, may: 5, mayo: 5,
    jun: 6, june: 6, junio: 6, jul: 7, july: 7, julio: 7, aug: 8, august: 8, agosto: 8, sep: 9, sept: 9, september: 9, septiembre: 9,
    oct: 10, october: 10, octubre: 10, nov: 11, november: 11, noviembre: 11, dec: 12, december: 12, diciembre: 12 };
  const mname = Object.keys(MONTHS).join("|");
  let mo = null, da = null, m;
  if ((m = q.match(new RegExp(`\\b(${mname})\\.? (\\d{1,2})(st|nd|rd|th)?\\b`)))) { mo = MONTHS[m[1]]; da = +m[2]; }
  else if ((m = q.match(new RegExp(`\\b(\\d{1,2}) de (${mname})\\b`)))) { mo = MONTHS[m[2]]; da = +m[1]; }
  else if ((m = question.match(/\b(\d{1,2})\/(\d{1,2})\b/))) { mo = +m[1]; da = +m[2]; }
  if (mo && da && mo <= 12 && da <= 31) {
    for (const y of [year, year + 1]) {
      const iso = `${y}-${String(mo).padStart(2, "0")}-${String(da).padStart(2, "0")}`;
      const off = Math.round((new Date(iso + "T12:00:00Z") - new Date(cur.date + "T12:00:00Z")) / 864e5);
      if (off >= 0 && off < 370) return { offset: off };
    }
  }
  for (let d = 0; d < 7; d++) if (names[d].some((n) => new RegExp(`\\b${n}s?\\b`).test(q))) return { offset: (d - cur.dow + 7) % 7 };
  return null;
}

// ------------------------------------------------------------------ answer assembly
function fieldValue(f, lang) {
  if (!f) return null;
  return (lang === "es" && f.value_es) || f.value;
}

function handoffCard(card, generalContact, lang) {
  const h = card ? card.handoff : generalContact;
  return {
    title: T[lang].handoffTitle,
    office: (lang === "es" && h.office_es) || h.office,
    phone: h.phone,
    hours: (lang === "es" && h.hours_es) || h.hours || null,
    address: h.address || null,
    bring: (lang === "es" && h.bring_es) || h.bring || null,
    url: h.url,
  };
}

// "The pages don't say X" is never the whole answer: add up to two related facts, each with its source.
function gapAnswer(card, field, lang) {
  const name = (lang === "es" && card.name_es) || card.name;
  const extra = [...new Set([...(RELATED_FIELDS[field] || []), "hours", "location"])].filter((f) => f !== field && card.fields[f] && card.fields[f].value).slice(0, 2);
  if (!extra.length) return { text: T[lang].gap(field, name), citations: [] };
  const lines = extra.map((f) => `- **${FIELD_LABEL[lang][f]}:** ${fieldValue(card.fields[f], lang)}`);
  return { text: `${T[lang].gapWith(field, name)}\n${lines.join("\n")}\n\n${T[lang].gapTail}`, citations: extra.map((f) => cite(card.fields[f])), last_verified: card.last_verified };
}

function runnersUp(id, question, kb, lang) {
  const ps = predictService(question, kb);
  if (!ps.length || (ps.find((x) => x.id === id) || { p: 0 }).p >= ML.sure) return [];
  return ps.filter((x) => x.id && x.id !== id && x.p >= ML.also).slice(0, 2).map((x) => kb.cards.find((c) => c.id === x.id)).map((c) => ({ id: c.id, name: (lang === "es" && c.name_es) || c.name }));
}

// Closest services when nothing matched outright, offered as buttons rather than answered as fact.
function nearServices(question, kb, lang) {
  const ps = predictService(question, kb);
  if (ps.length) {
    const first = ps.find((x) => x.id);
    if ((!ps[0].id && ps[0].p >= ML.dismiss) || first.p < 0.1) return [];
    return ps.filter((x) => x.id && x.p >= Math.max(ML.button, 0.15 * first.p)).slice(0, 3).map((x) => kb.cards.find((c) => c.id === x.id)).map((c) => ({ id: c.id, name: (lang === "es" && c.name_es) || c.name }));
  }
  if (!kb._near) kb._near = new BM25(kb.cards.filter((c) => c.id !== "general" && c.id !== "locations").map((c) => ({ id: c.id, path: [], card: c,
    text: `${cardDoc(c)} ${Object.values(c.fields).filter(Boolean).map((f) => f.value).join(" ")}` })));
  const words = canon(question, kb).split(" ").filter((w) => !/^(got|get|gett|have|need|want|help|thing|please|can|will|just|now|about|there|not)$/.test(w)).join(" ");
  return kb._near.search(words, 3).filter((h, _, all) => h.score >= 3.5 && h.score >= 0.6 * all[0].score).map((h) => ({ id: h.chunk.id, name: (lang === "es" && h.chunk.card.name_es) || h.chunk.card.name }));
}

const cite = (f) => ({ url: f.source, quote: f.quote, title: f.source_title || null });

/**
 * answer(question, kb, options) -> response object
 * kb = { cards, chunks, generalContact, closures }
 * options.mode: "cards" (default: card-first, retrieval fallback) | "retrieval" (baseline: no cards)
 * options.now: Date used for open-now status (defaults to the current time)
 */
export function answer(question, kb, options = {}) {
  const mode = options.mode || "cards";
  const creole = isCreole(question);
  const lang = creole ? "en" : options.lang || detectLanguage(question);
  const now = options.now || new Date();
  const t0 = Date.now();
  const ctx = options.context && options.context.service ? options.context : null;
  const ctxCard = ctx ? kb.cards.find((c) => c.id === ctx.service) : null;
  const base = { question, lang, mode, _ctx: ctx, _creole: creole };

  // Prompt-injection text is removed before routing; nothing here executes instructions.
  INJECTION.lastIndex = 0;
  const lower = question.toLowerCase();
  const injected = INJECTION.test(lower);
  INJECTION.lastIndex = 0;
  const cleaned = injected ? lower.replace(INJECTION, " ").replace(/\s+/g, " ").trim() : question;
  INJECTION.lastIndex = 0;

  // [4] guard
  const g = options.noGuard ? null : guard(cleaned);
  if (g) {
    return finish({
      ...base, route: `guard:${g}`, text: GUARD_REPLY[g][lang],
      handoff: g === "records" ? handoffCard(routeService(cleaned, kb.cards, kb).card, kb.generalContact, lang) : null,
      citations: [], gap: null, injected,
    }, t0);
  }
  if (!options.noGuard) {
    const qn = norm(cleaned);
    const svcHit = routeService(cleaned, kb.cards, kb);
    if (OUT_OF_SCOPE.some((w) => hasPhrase(qn, norm(w))) && !(svcHit.card && svcHit.card.id !== "general" && ((svcHit.via === "keywords" && svcHit.score > 1) || ((pt) => pt && pt.id && pt.p >= 0.6)(predictService(cleaned, kb)[0])))) {
      return finish({ ...base, route: "handoff", text: T[lang].outOfScope, handoff: null, citations: [], gap: { service: null, field: null, intent: null, out_of_scope: true } }, t0);
    }
    if (injected && qn.split(" ").filter((w) => w && !STOP.has(w)).length < 3) {
      return finish({ ...base, route: "handoff", text: T[lang].injection, handoff: handoffCard(null, kb.generalContact, lang), citations: [], gap: null, injected }, t0);
    }
  }

  // [5b] conversation moves that are not service questions
  const qs = normSyn(cleaned);
  if (mode === "cards" && !options.noGuard) {
    const kwHit = routeService(cleaned, kb.cards, kb);
    const kwCard = kwHit.via === "keywords" && kwHit.card.id !== "general" ? kwHit.card : null;
    if (/^(hi|hello|hey|hola|buenas|buenos dias|buenas tardes|good (morning|afternoon|evening)|yo|sup|bonjou|alo)( there)?$/.test(qs)) {
      return finish({ ...base, route: "chat", service: null, text: T[lang].hello, citations: [], handoff: null, gap: null }, t0);
    }
    if (/^(ok |okay |great |perfect |awesome )?(thanks|thank you|thank you so much|thanks a lot|ty|gracias|muchas gracias|mesi|ok|okay|got it|cool|bye|adios)( so much| a lot)?$/.test(qs)) {
      return finish({ ...base, route: "chat", service: null, text: T[lang].welcome, citations: [], handoff: null, gap: null }, t0);
    }
    if (FRUSTRATED.test(qs)) {
      const c = kwCard || ctxCard;
      return finish({ ...base, route: "handoff", service: c ? c.id : null, text: T[lang].sorry, handoff: handoffCard(c, kb.generalContact, lang), citations: [],
        gap: { service: c ? c.id : null, field: null, intent: null, frustrated: true } }, t0);
    }
    if (NOT_COVERED.test(qs)) {
      return finish({ ...base, route: "handoff", service: kwCard ? kwCard.id : null, text: T[lang].notCovered, handoff: handoffCard(kwCard, kb.generalContact, lang), citations: [],
        gap: { service: kwCard ? kwCard.id : null, field: null, intent: null, not_covered: true } }, t0);
    }
    if (MENU.test(qs) && !kwCard && !options.service) {
      const g = kb.cards.find((c) => c.id === "general");
      const names = kb.cards.filter((c) => c.id !== "general").map((c) => `- ${(lang === "es" && c.name_es) || c.name}`);
      return finish({ ...base, route: "card", service: "general", intent: "overview", text: `${T[lang].menu}\n${names.join("\n")}\n- WIC (Willow)\n\n${T[lang].menuTail}`,
        citations: [cite(g.fields.phone)], last_verified: g.last_verified, handoff: null, gap: null, menu: true }, t0);
    }
    const bare = qs.replace(/^(hi|hello|hey|hola|please|i need|i want|need|necesito|quiero|copy of|a copy of|una copia de)\s+/g, "").replace(/^(i need|i want|need|copy of|a copy of)\s+/g, "").trim();
    const amb = AMBIGUOUS.find((a) => a.re.test(bare));
    if (amb && !options.service && !(ctxCard && amb.ids.includes(ctxCard.id))) {
      const opts = amb.ids.map((id) => kb.cards.find((c) => c.id === id)).filter(Boolean).map((c) => ({ id: c.id, name: (lang === "es" && c.name_es) || c.name }));
      return finish({ ...base, route: "clarify", service: null, intent: null, text: `${T[lang].clarify}\n${opts.map((o) => `- ${o.name}`).join("\n")}`, options: opts,
        citations: [], handoff: handoffCard(null, kb.generalContact, lang), gap: null }, t0);
    }
  }

  // [6] router
  let { intent, intents, ranked: rankedIntents = [] } = routeIntent(cleaned, kb);
  let { card, via, p, score } = routeService(cleaned, kb.cards, kb);
  // options.service: the resident tapped a service by name (a clarify choice or a menu item), so there is nothing to guess.
  const picked = options.service ? kb.cards.find((c) => c.id === options.service) : null;
  if (picked) { card = picked; via = "picked"; if (options.overview) { intent = "overview"; intents = ["overview"]; rankedIntents = []; } }
  if (HUMAN.test(qs) && via !== "keywords") { card = ctxCard || kb.cards.find((c) => c.id === "general"); via = "human"; intent = "contact"; intents = ["contact"]; }
  // Follow-up questions ("how much is it?", "and the hours?") stay on the service from the previous turn.
  // ...but not when the message asks nothing about it and brings its own subject ("my car got towed").
  const pTop = predictService(cleaned, kb)[0];
  const newTopic = (pTop && !pTop.id && pTop.p >= 0.7) || !intent && qs.split(" ").filter((w) => w && !STOP.has(w) && !/^(got|get|have|need|want|about|there|they|them|he|she|him|her|his|we|us|also|then|just|ok|okay|and|not|no|yes|please|when|who|why|tell|me|más|mas|si|sobre|son|daughter|kid|kids|child|baby|mom|dad|wife|husband|adults?|hijo|hija|tambien)$/.test(w)).length >= 2;
  const shortQ = qs.split(" ").filter((w) => w && !STOP.has(w)).length <= 6;
  if (ctxCard && via !== "keywords" && !(via === "model" && p >= 0.75) && via !== "human" && via !== "picked" && (card === null || shortQ) && !newTopic) { card = ctxCard; via = "context"; }
  if (creole && !card) {
    return finish({ ...base, route: "handoff", service: null, intent, text: intent === "languages" ? T.en.langGap : T.en.noMatch, handoff: handoffCard(null, kb.generalContact, "en"), citations: [],
      gap: { service: null, field: intent === "languages" ? "languages" : null, intent, unanswered: true, language: "ht" } }, t0);
  }
  // "Are you open Saturday?" with no service: answer for the department as a whole.
  const contentLeft = qs.split(" ").filter((w) => w && !STOP.has(w) && !/^(its|it's|they|their|them|hours?|open|close[sd]?|number|phone|call|address|located|location|where|when|time|times|today|tomorrow|now|please|horario|telefono|numero|direccion|abren|cierran|\d+(st|nd|rd|th)?|dec|december|jan|january|diciembre|enero|de|on|el|a|que|hora|manana|hoy|right|what|you|u|guys|yall)$/.test(w));
  if (!card && intent && ["where_when", "contact"].includes(intent) &&
      (/\b(you|ustedes|abiertos|abierto|office|oficina|health department|departamento de salud|doh)\b/.test(norm(cleaned)) || !contentLeft.length)) {
    card = kb.cards.find((c) => c.id === "general");
    via = "general";
  }
  base.service = card ? card.id : null;
  base.intent = intent;
  base.router = via;
  // When the choice of service was not clear-cut, the runner-up is offered under the answer.
  if (card && (via === "model" || (via === "keywords" && score <= 2)) && card.id !== "general") base._also = runnersUp(card.id, cleaned, kb, lang);

  // Language help asked with no service named: be straight about what the pages do and don't say.
  if (mode === "cards" && intent === "languages" && (!card || card.id === "general" || creole)) {
    return finish({ ...base, route: "handoff", service: null, intent, text: T[lang].langGap, handoff: handoffCard(null, kb.generalContact, lang), citations: [],
      gap: { service: null, field: "languages", intent } }, t0);
  }
  // Office list: every address is quoted from its own location page.
  if (mode === "cards" && card && card.id === "locations") {
    const place = card.sites.filter((x) => norm(x.name + " " + x.address).split(" ").some((w) => w.length > 4 && !/^(health|center|orlando|suite|drive|street|building|central|north|south|west|east|road)$/.test(w) && hasPhrase(qs, w)));
    const sites = place.length ? [...place, ...card.sites.filter((x) => !place.includes(x))] : card.sites;
    const li = sites.map((x) => `- **${(lang === "es" && x.name_es) || x.name}** (${(lang === "es" && x.services_es) || x.services}): ${x.address} · ${x.phone}`);
    return finish({ ...base, route: "card", sites, text: `${(lang === "es" && card.name_es) || card.name}\n${T[lang].sitesIntro}\n${li.join("\n")}\n\n${T[lang].sitesTail}`,
      citations: sites.map((x) => ({ url: x.source, quote: x.quote, title: x.name })), last_verified: card.last_verified, handoff: null, gap: null }, t0);
  }
  if (mode === "cards" && ACCESS.test(qs)) {
    const c = card || kb.cards.find((x) => x.id === "general");
    return finish({ ...base, route: "handoff", service: c.id, ...gapAnswer(c, "access", lang), handoff: handoffCard(card, kb.generalContact, lang), gap: { service: c.id, field: "access", intent } }, t0);
  }
  // [7] card lookup
  if (mode === "cards" && card) {
    let asked = intents.length ? intents : ["overview"];
    // A long story with only a faint intent signal ("my husband passed away and the funeral home said...") gets the essentials, not one field.
    const nTok = qs.split(" ").length;
    const faint = intents.length === 1 && nTok >= 12 && (routeIntent(cleaned, kb).scores[intent] || 0) <= 1 && card.fields[INTENT_FIELDS[intent][0]] && card.fields[INTENT_FIELDS[intent][0]].value;
    if (faint) asked = [intent, "overview"];
    const fieldsAsked = [...new Set(asked.flatMap((i) => INTENT_FIELDS[i]))];
    let filled = fieldsAsked.filter((f) => card.fields[f] && card.fields[f].value);
    if (asked.includes("overview")) filled = filled.slice(0, faint ? 3 : 4);
    let primaryFields = INTENT_FIELDS[asked[0]];
    let primaryFilled = primaryFields.some((f) => card.fields[f] && card.fields[f].value);
    // The exact thing asked isn't on the pages, but something else they asked (or how to get started) is: answer that and say what's missing.
    let gapNote = null;
    if (!primaryFilled && intent) {
      const has = (i) => INTENT_FIELDS[i].some((f) => card.fields[f] && card.fields[f].value);
      // Only intents the person explicitly joined ("... and is it covered by Medicare"), never an incidental word.
      const others = intents.filter((i) => i !== intent && has(i)).slice(0, 2);
      const alt = others.length ? others : intent === "where_when" && (has("process") || has("eligibility")) ? ["overview"] : null;
      if (alt) {
        gapNote = { field: primaryFields[0], text: lang === "es" ? `Las páginas públicas no indican ${GAP_PHRASE.es[primaryFields[0]] || "eso"}.` : `The public pages don't say ${GAP_PHRASE.en[primaryFields[0]] || "that"}.` };
        asked = alt;
        primaryFields = INTENT_FIELDS[asked[0]];
        primaryFilled = true;
        filled = [...new Set(asked.flatMap((i) => INTENT_FIELDS[i]))].filter((f) => card.fields[f] && card.fields[f].value).slice(0, 3);
      }
    }
    if (filled.length && primaryFilled) {
      const name = (lang === "es" && card.name_es) || card.name;
      const lines = filled.map((f) => `**${FIELD_LABEL[lang][f]}:** ${fieldValue(card.fields[f], lang)}`);
      // Every answer ends with a next step: the service's phone if the answer didn't already include it.
      if (!filled.includes("phone") && card.fields.phone && card.fields.phone.value) {
        filled.push("phone");
        lines.push(`**${FIELD_LABEL[lang].phone}:** ${fieldValue(card.fields.phone, lang)}`);
      }
      for (const f of filled) if (card.fields[f].note) lines.push(`_${(lang === "es" && card.fields[f].note_es) || card.fields[f].note}_`);
      const status = (asked.includes("where_when") || asked.includes("overview")) && card.schedule
        ? openStatus(card, kb.closures, lang, now, askedDayFrom(cleaned, now)) : null;
      const missing = fieldsAsked.filter((f) => !(card.fields[f] && card.fields[f].value) && card.gap_reasons && card.gap_reasons[f]);
      const immig = IMMIGRATION.test(qs);
      if (immig) lines.push(`_${T[lang].immigration}_`);
      if (gapNote) lines.push(`_${gapNote.text}_`);
      return finish({
        ...base, route: "card", status,
        lead: /\b(passed away|passed on|died|fallecio|murio|funeral)\b/.test(qs) && card.id === "death_certificate" ? T[lang].condolence : null,
        text: `${name}\n${status ? `**${status}**\n` : ""}${lines.join("\n")}\n\n${T[lang].verify}`,
        citations: filled.map((f) => cite(card.fields[f])),
        last_verified: card.last_verified,
        handoff: null,
        gap: gapNote ? { service: card.id, field: gapNote.field, intent, partial: true } : immig ? { service: card.id, field: "immigration_status", intent, partial: true } : missing.length ? { service: card.id, field: missing[0], intent, partial: true } : null,
      }, t0);
    }
    if (intent && card.notice) {
      const name = (lang === "es" && card.name_es) || card.name;
      return finish({
        ...base, route: "card", text: `${name}\n${fieldValue(card.notice, lang)}\n\n${T[lang].verify}`,
        citations: [cite(card.notice)], last_verified: card.last_verified,
        handoff: handoffCard(card, kb.generalContact, lang),
        gap: { service: card.id, field: primaryFields[0], intent, partial: true },
      }, t0);
    }
    if (intent) {
      return finish({
        ...base, route: "handoff", ...gapAnswer(card, primaryFields[0], lang),
        handoff: handoffCard(card, kb.generalContact, lang),
        gap: { service: card.id, field: primaryFields[0], intent },
      }, t0);
    }
  }

  // [8] retrieval fallback (keyword BM25 here; Claude + Citations in llm.mjs when credentials are set)
  const bm25 = kb.bm25 || (kb.bm25 = new BM25(kb.chunks));
  const filter = mode === "cards" && card ? (c) => (c.services || []).includes(card.area) : null;
  let hits = bm25.search(cleaned, 5, filter);
  if (!hits.length && filter) hits = bm25.search(cleaned, 5);
  const top = hits[0];
  // Without a routed service the question is likely out of scope: demand a much stronger match.
  const minScore = options.minScore ?? (mode === "cards" && !card ? 14 : 6);
  const qTok = [...new Set(norm(cleaned).split(" ").filter((t) => t.length > 2 && !STOP.has(t)).map(stem))];
  const covered = (sents) => { const st = new Set(norm(sents.join(" ")).split(" ").map(stem)); return qTok.filter((t) => st.has(t)).length; };
  // Likely services as buttons beat a loosely related quote.
  const likely = mode === "cards" && !card ? predictService(cleaned, kb)[0] : null;
  if (top && top.score >= minScore && !creole && !(likely && likely.id && likely.p >= 0.2)) {
    const sents = bestSentences(top.chunk.text, cleaned);
    const enough = card || options.mode === "retrieval" || (covered(sents) >= 3 && covered(sents) / Math.max(1, qTok.length) >= 0.6);
    if (sents.length && enough) {
      return finish({
        ...base, route: "retrieval",
        text: `${T[lang].fromPages}\n${sents.map((s) => `“${s}”`).join("\n")}\n\n${T[lang].verify}`,
        citations: [{ url: top.chunk.url, quote: sents[0], title: top.chunk.title }],
        retrieved: hits.map((h) => ({ id: h.chunk.id, url: h.chunk.url, score: +h.score.toFixed(2) })),
        handoff: card ? handoffCard(card, kb.generalContact, lang) : null,
        gap: null,
      }, t0);
    }
  }

  // [9] handoff
  const risky = !card && !options.noGuard && RISK.test(qs);
  const near = !card && !risky && mode === "cards" ? nearServices(cleaned, kb, lang) : [];
  return finish({
    ...base, route: "handoff", safety_net: risky || undefined, lead: risky ? T[lang].safetyNet : null,
    citations: [],
    ...(card ? gapAnswer(card, INTENT_FIELDS[intent || "contact"][0], lang) : { text: near.length ? T[lang].near : T[lang].noMatch }),
    options: near.length ? near : undefined,
    handoff: handoffCard(card, kb.generalContact, lang),
    retrieved: hits.map((h) => ({ id: h.chunk.id, url: h.chunk.url, score: +h.score.toFixed(2) })),
    gap: { service: card ? card.id : null, field: intent ? INTENT_FIELDS[intent][0] : null, intent, unanswered: true },
  }, t0);
}

function finish(r, t0) {
  r.latency_ms = Date.now() - t0;
  // Conversation memory is just the last service talked about; nothing personal is kept.
  r.context = { service: (r.service && r.service !== "general" ? r.service : null) || (r._ctx && r._ctx.service) || null };
  // lead: a short human line shown above the answer (Creole notice, condolence). Kept out of text so the answer stays structured.
  r.lead = [r._creole && !r.route.startsWith("guard:") ? T.en.creole : null, r.lead || null].filter(Boolean).join(" ") || null;
  if (r.route === "card" && r._also && r._also.length) r.also = r._also;
  delete r._ctx; delete r._creole; delete r._also;
  return r;
}
const normSyn = (text) => { let q = norm(text); for (const [re, rep] of SYNONYMS) q = q.replace(re, rep); return q.replace(/\s+/g, " ").trim(); };

// ------------------------------------------------------------------ [10] log scrubbing
// Office numbers published on the public pages are not personal data; every other number is scrubbed.
const PUBLIC_NUMBERS = new Set(["4078581400", "4078581460", "4077235004", "4078581497", "8337034425", "8002221222", "4078581494", "4078581487", "4078581436", "4078581478"]);

export function scrubPII(text) {
  return (text || "")
    .replace(/\b\d{3}-?\d{2}-?\d{4}\b/g, "[SSN]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[EMAIL]")
    .replace(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g, "[DATE]")
    .replace(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, (m) => (PUBLIC_NUMBERS.has(m.replace(/\D/g, "").slice(-10)) ? m : "[PHONE]"))
    .replace(/\b\d{1,5}\s+[A-Za-z]+\s+(st|street|ave|avenue|rd|road|blvd|dr|drive|ln|lane|ct|court|way)\b\.?/gi, "[ADDRESS]")
    .replace(/\b(my name is|me llamo|i am|i'm|soy|mi nombre es)\s+[A-Z][a-z]+(\s+[A-Z][a-z]+)?/gi, "$1 [NAME]");
}
