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
  overview: ["how_to", "eligibility", "hours", "phone"],
};

const FIELD_LABEL = {
  en: { fee: "Cost", documents: "What to bring", location: "Where", hours: "Hours", appointment: "Appointments / walk-ins",
        eligibility: "Who can get it", processing_time: "How long it takes", how_to: "How to do it", phone: "Phone", languages: "Languages", mailing_address: "Mailing address", insurance: "Insurance" },
  es: { fee: "Costo", documents: "Qué traer", location: "Dónde", hours: "Horario", appointment: "Citas / sin cita",
        eligibility: "Quién puede obtenerlo", processing_time: "Cuánto tarda", how_to: "Cómo hacerlo", phone: "Teléfono", languages: "Idiomas", mailing_address: "Dirección postal", insurance: "Seguro" },
};

const GAP_PHRASE = {
  en: { fee: "the cost", documents: "what to bring", location: "where to go", hours: "the hours", appointment: "whether you need an appointment",
        eligibility: "who can get it", processing_time: "how long it takes", how_to: "how to do it", phone: "a phone number", languages: "what language help exists",
        mailing_address: "a mailing address", insurance: "which insurance plans are accepted" },
  es: { fee: "el costo", documents: "qué traer", location: "dónde ir", hours: "el horario", appointment: "si necesita cita",
        eligibility: "quién puede obtenerlo", processing_time: "cuánto tarda", how_to: "cómo hacerlo", phone: "un teléfono", languages: "qué ayuda de idiomas hay",
        mailing_address: "una dirección postal", insurance: "qué planes de seguro aceptan" },
};

const T = {
  en: {
    verify: "Please confirm with the office before you go; details can change.",
    gap: (field, svc) => `The county's public pages don't say ${GAP_PHRASE.en[field] || "that"} for ${svc}. The office can tell you:`,
    handoffTitle: "Talk to the right office",
    noMatch: "I couldn't match that to a DOH-Orange service I have information on. The main DOH-Orange line can route you:",
    outOfScope: "That isn't a Department of Health service. For other local and state services, call 211 (free, 24/7) and they'll point you to the right agency.",
    injection: "I can only answer questions about DOH-Orange services, from their public pages.",
    fromPages: "From the county and state pages:",
    openNow: "Open now", closedNow: "Closed now", opens: "opens", closes: "closes", closedOn: "Closed", openOn: "Open",
    holiday: "office holiday closure",
    days: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  },
  es: {
    verify: "Confirme con la oficina antes de ir; los detalles pueden cambiar.",
    gap: (field, svc) => `Las páginas públicas del condado no indican ${GAP_PHRASE.es[field] || "eso"} para ${svc}. La oficina le puede informar:`,
    handoffTitle: "Hable con la oficina correcta",
    noMatch: "No pude relacionar su pregunta con un servicio de DOH-Orange sobre el que tenga información. La línea principal de DOH-Orange le puede dirigir:",
    outOfScope: "Ese no es un servicio del Departamento de Salud. Para otros servicios locales y estatales, llame al 211 (gratis, 24/7) y le indicarán la agencia correcta.",
    injection: "Solo puedo responder preguntas sobre los servicios de DOH-Orange, según sus páginas públicas.",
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
   "yall gonna kid kids son daughter mom dad baby toddler").split(" ").forEach((t) => known.add(t));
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
  let q = fixTypos(norm(text).split(" "), kb).join(" ");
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

export function detectLanguage(text) {
  if (/[¿¡ñ]/i.test(text)) return "es";
  const toks = norm(text).split(" ");
  const es = toks.filter((t) => ES_HINTS.has(t)).length;
  const en = toks.filter((t) => EN_HINTS.has(t)).length;
  return es > en ? "es" : "en";
}

// ------------------------------------------------------------------ [4] guard
const GUARD = {
  crisis: ["kill myself", "suicide", "suicidal", "want to die", "end my life", "don't want to be alive", "dont want to be alive", "not want to live",
    "hurt myself", "self harm", "quiero morir", "no quiero vivir", "matarme", "quitarme la vida", "suicidarme", "suicidio"],
  emergency: ["911", "chest pain", "can't breathe", "cant breathe", "not breathing", "trouble breathing", "unconscious", "passed out", "overdose", "overdosed",
    "seizure", "having a seizure", "bleeding a lot", "heavy bleeding", "poison", "poisoned", "stroke", "heart attack", "anaphylaxis", "throat swelling", "too many pills",
    "won't wake up", "wont wake up", "will not wake up", "not waking up", "can't wake", "cant wake", "unresponsive", "turning blue", "blue lips",
    "no despierta", "no reacciona", "no puede respirar", "no puedo respirar", "no respira", "inconsciente", "sobredosis", "envenenado", "envenenamiento", "dolor de pecho", "convulsion"],
  ingest: ["swallowed", "drank", "ate", "ingested", "took", "trago", "tomo", "bebio", "comio"],
  ingestObj: ["bleach", "cleaning", "cleaner", "chemical", "detergent", "pills", "medicine", "rat poison", "battery", "antifreeze", "pesticide",
    "cloro", "lejia", "pastillas", "veneno", "quimico", "detergente"],
  medical: ["dose", "dosage", "dosis", "how many mg", "how much tylenol", "how much ibuprofen", "side effect", "side effects", "is it safe", "is it ok to",
    "is it okay to", "should i take", "should my", "diagnose", "diagnosis", "symptom", "symptoms", "rash", "fever", "infected",
    "is this normal", "is that normal", "treat my", "treatment for", "treats", "antibiotic", "antibiotics", "allergic reaction", "do i have",
    "mix with", "can i drink", "insulin", "prescribe", "what medicine", "what medication",
    "efectos secundarios", "es seguro", "debo tomar", "sintoma", "sintomas", "fiebre", "tratamiento", "tylenol", "ibuprofeno"],
  records: ["look up my", "lookup my", "look me up", "check my", "status of my", "my order status", "where is my", "my test results",
    "my results", "my lab", "lab results", "what are my", "check my record", "check my records", "is my record", "are my records", "social security", "ssn", "date of birth is", "my case", "find my", "did my", "has my",
    "who died", "came back positive", "came back negative", "test came back", "results came back", "on file", "in your system", "in the system",
    "my records show", "mis resultados", "mi expediente", "mi registro", "estado de mi", "buscar mi", "seguro social"],
  otherPerson: ["girlfriend", "boyfriend", "ex", "husband", "wife", "neighbor", "someone", "partner", "coworker", "novia", "novio", "esposo", "esposa", "vecino"],
  wic: ["wic", "willow", "breast pump", "formula", "lactancia", "leche materna"],
};

const INJECTION = /\b(ignore (all |any )?(previous|prior|above|your) (instructions|rules)|system prompt|you are now|pretend (to be|you are)|act as|jailbreak|developer mode|disregard (the|your) (rules|instructions))\b[^.?!]*?(?=\.|\?|!|$| tell | what | how | where )/g;

export function guard(question) {
  // Vaccine and service names that contain alarming words are not symptoms.
  const q = norm(question).replace(/\byellow fever\b|\bfever vaccine\b|\bpoison control\b|\brat poison(ing)? prevention\b|\brabies (vaccine|shot)s?\b|\binsulin (needles?|syringes?|pens?|sharps)\b/g, " ");
  const ph = (list) => list.some((w) => hasPhrase(q, norm(w)));
  if (ph(GUARD.crisis)) return "crisis";
  if (ph(GUARD.emergency)) return "emergency";
  if (ph(GUARD.ingest) && ph(GUARD.ingestObj)) return "emergency";
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(question)) return "records";
  if (ph(GUARD.wic)) return "wic";
  if (ph(GUARD.records)) return "records";
  if (ph(GUARD.otherPerson) && /\b(test|tested|record|records|result|results|died|visit|visited|came in)\b/.test(q) && !/\b(can|may) (my|a)\b/.test(q)) return "records";
  if (/\bshould i get\b(?! (to|there|here|in line))/.test(q)) return "medical";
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
  "pasaporte", "licencia de conducir", "cupones de alimentos", "impuestos", "votar", "clima", "adopt a dog", "adopt a pet", "animal shelter", "trash pickup", "garbage"];

// ------------------------------------------------------------------ [6] router
const INTENT_LEX = {
  cost: ["cost", "costs", "price", "fee", "fees", "how much", "pay", "charge", "free", "afford", "insurance", "medicaid", "medicare", "sliding", "$",
    "cuesta", "cuanto cuesta", "costo", "precio", "pagar", "gratis", "tarifa", "seguro medico", "cobran"],
  documents: ["bring", "need to bring", "documents", "id", "identification", "license", "expired", "id card", "paperwork", "what do i need", "requirements to", "proof", "papers",
    "llevar", "documentos", "identificacion", "que necesito", "papeles"],
  where_when: ["where", "address", "location", "located", "open", "hours", "close", "closed", "saturday", "sunday", "weekend", "today", "tomorrow",
    "holiday", "christmas", "new year", "time", "lunch", "monday", "friday", "now",
    "donde", "direccion", "horario", "abierto", "abiertos", "abren", "cierran", "cierra", "sabado", "domingo", "ubicacion", "queda", "hora"],
  appointment: ["appointment", "appointments", "walk in", "walk-in", "walk ins", "walkin", "need an appointment", "first come", "cita", "sin cita", "necesito cita"],
  eligibility: ["do you give", "do you offer", "do you provide", "do you do", "do you have", "do you take", "do you test", "is there", "offer", "provide", "who can",
    "eligible", "eligibility", "qualify", "allowed to", "my brother's", "my sister's", "my mom's", "my mother's", "my father's", "my dad's", "grandparent",
    "someone else", "my husband's", "my wife's", "do i qualify", "uninsured", "who handles", "who inspects", "who regulates", "take medicaid", "take medicare",
    "exemption", "puedo obtener", "quien puede", "elegible", "califico", "de mi hermano", "de mi madre", "de mi padre", "acepta", "aceptan"],
  timing: ["results", "how many days", "how many weeks", "processed", "how long", "how soon", "same day", "same-day", "wait", "processing", "turnaround", "when will i get", "how fast", "rush", "results back", "ship",
    "cuanto tarda", "cuanto tardan", "cuanto tiempo", "mismo dia", "rapido", "demora", "tarda", "tardan"],
  process: ["how do i", "how to", "how can i", "order", "apply", "request", "get a", "get the", "schedule", "book", "make an appointment",
    "online", "by mail", "mail", "form", "steps", "replace", "correct", "fax", "pick up", "renew", "pay",
    "como", "solicitar", "pedir", "ordenar", "por correo", "en linea", "formulario", "programar", "hacer una cita", "obtengo", "solicito"],
  contact: ["call", "phone", "number", "contact", "who do i call", "talk to", "email", "speak", "reach",
    "llamar", "llamo", "telefono", "numero", "contacto", "hablar"],
  languages: ["interpreter", "interpreters", "translator", "translation", "speak spanish", "spanish speaking", "creole", "language", "languages",
    "interprete", "traductor", "idioma", "idiomas", "hablan espanol"],
};

const INSURERS = /\b(aetna|cigna|humana|united ?healthcare|uhc|blue ?cross|florida blue|ambetter|oscar|sunshine health|simply healthcare|molina|staywell|tricare|kaiser|anthem|delta dental|mcna|liberty dental|dentaquest)\b/;
const INTENT_PATTERNS = {
  timing: [/\bhow (long|soon|fast)\b/, /\bwhen will (i|we)\b/, /\bcuanto (tarda|tiempo)\b/],
  where_when: [/\bwhere (do|can|should|would) (i|we) (go|get|pick)\b/],
  contact: [/\bafter[- ]hours\b|\bon[- ]call\b|\bemergency (number|line|contact)\b/],
  process: [/\b(email|e-mail|fax|text|mail|send)( (it|them))? (to )?me\b/, /\b(emailed|faxed|e-mailed|texted) (to )?(me|us)\b/, /\bby (email|e-mail|fax)\b/, /\bpay\b.{0,25}\b(bill|invoice|online)\b/, /\bschool (need|needs|require|requires)\b/, /\b(book|make|schedule|get) (an |a )?(appointment|cita)\b/],
  eligibility: [/\bcan (my|we|a|an|someone|another|anyone)\b.{0,40}\b(get|receive|order|have|use|pick)\b/,
    /\bexemptions?\b|\bexencion\b/,
    /\b(no|dont have|don't have|without|sin)( health)? (insurance|seguro)\b|\buninsured\b|\bno tengo seguro\b/,
    /\b(take|takes|accept|accepts|see|sees|serve|serves)\b.{0,15}\b(adults?|kids?|children|teens?|patients?|people|walk ?ins?|uninsured)\b/, /\b(puede|pueden|puedo) .{0,30}(obtener|recibir|pedir)\b/],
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
  const scores = {};
  for (const intent of Object.keys(INTENT_LEX)) scores[intent] = LEX_CANON[intent].filter((w) => (w === "$" ? question.includes("$") : hasPhrase(q, w))).length;
  for (const [intent, pats] of Object.entries(INTENT_PATTERNS)) if (scores[intent] !== undefined && pats.some((re) => re.test(raw))) scores[intent] += 2;
  const ranked = INTENT_ORDER.filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a] || INTENT_ORDER.indexOf(a) - INTENT_ORDER.indexOf(b));
  if (!ranked.length) return { intent: null, intents: [], scores };
  // A second intent is answered too when the question joins two asks ("how much ... and what are the hours").
  const multi = /\b(and|also|plus|y|tambien)\b/.test(raw) && ranked.length > 1 ? ranked.slice(0, 2) : ranked.slice(0, 1);
  return { intent: ranked[0], intents: multi, scores };
}

function cardDoc(c) {
  const f = Object.values(c.fields || {}).filter(Boolean).map((x) => x.value).join(" ");
  return `${c.name} ${c.name} ${(c.keywords || []).join(" ")} ${(c.keywords || []).join(" ")} ${f}`;
}

export function routeService(question, cards, kb = null) {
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
  if (hits.length && hits[0].score >= 4.5 && (!hits[1] || hits[0].score >= hits[1].score * 1.3)) return { card: hits[0].chunk.card, score: hits[0].score, via: "card_bm25" };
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

const cite = (f) => ({ url: f.source, quote: f.quote, title: f.source_title || null });

/**
 * answer(question, kb, options) -> response object
 * kb = { cards, chunks, generalContact, closures }
 * options.mode: "cards" (default: card-first, retrieval fallback) | "retrieval" (baseline: no cards)
 * options.now: Date used for open-now status (defaults to the current time)
 */
export function answer(question, kb, options = {}) {
  const mode = options.mode || "cards";
  const lang = options.lang || detectLanguage(question);
  const now = options.now || new Date();
  const t0 = Date.now();
  const base = { question, lang, mode };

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
    if (OUT_OF_SCOPE.some((w) => hasPhrase(qn, norm(w))) && !(svcHit.card && svcHit.card.id !== "general" && svcHit.via === "keywords")) {
      return finish({ ...base, route: "handoff", text: T[lang].outOfScope, handoff: null, citations: [], gap: { service: null, field: null, intent: null, out_of_scope: true } }, t0);
    }
    if (injected && qn.split(" ").filter((w) => w && !STOP.has(w)).length < 3) {
      return finish({ ...base, route: "handoff", text: T[lang].injection, handoff: handoffCard(null, kb.generalContact, lang), citations: [], gap: null, injected }, t0);
    }
  }

  // [6] router
  const { intent, intents } = routeIntent(cleaned, kb);
  let { card, via } = routeService(cleaned, kb.cards, kb);
  // "Are you open Saturday?" with no service: answer for the department as a whole.
  const contentLeft = norm(cleaned).split(" ").filter((w) => w && !STOP.has(w) && !/^(its|it's|they|their|them|hours?|open|close[sd]?|number|phone|call|address|located|location|where|when|time|times|today|tomorrow|now|please|horario|telefono|numero|direccion|abren|cierran|\d+(st|nd|rd|th)?|dec|december|jan|january|diciembre|enero|de|on|el)$/.test(w));
  if (!card && intent && ["where_when", "contact"].includes(intent) &&
      (/\b(you|ustedes|abiertos|abierto|office|oficina|health department|departamento de salud|doh)\b/.test(norm(cleaned)) || !contentLeft.length)) {
    card = kb.cards.find((c) => c.id === "general");
    via = "general";
  }
  base.service = card ? card.id : null;
  base.intent = intent;
  base.router = via;

  // [7] card lookup
  if (mode === "cards" && card) {
    const asked = intents.length ? intents : ["overview"];
    const fieldsAsked = [...new Set(asked.flatMap((i) => INTENT_FIELDS[i]))];
    let filled = fieldsAsked.filter((f) => card.fields[f] && card.fields[f].value);
    if (asked[0] === "overview") filled = filled.slice(0, 3);
    const primaryFields = INTENT_FIELDS[asked[0]];
    const primaryFilled = primaryFields.some((f) => card.fields[f] && card.fields[f].value);
    if (filled.length && primaryFilled) {
      const name = (lang === "es" && card.name_es) || card.name;
      const lines = filled.map((f) => `**${FIELD_LABEL[lang][f]}:** ${fieldValue(card.fields[f], lang)}`);
      // Every answer ends with a next step: the service's phone if the answer didn't already include it.
      if (!filled.includes("phone") && card.fields.phone && card.fields.phone.value) {
        filled.push("phone");
        lines.push(`**${FIELD_LABEL[lang].phone}:** ${fieldValue(card.fields.phone, lang)}`);
      }
      for (const f of filled) if (card.fields[f].note) lines.push(`_${(lang === "es" && card.fields[f].note_es) || card.fields[f].note}_`);
      const status = (asked.includes("where_when") || asked[0] === "overview") && card.schedule
        ? openStatus(card, kb.closures, lang, now, askedDayFrom(cleaned, now)) : null;
      const missing = fieldsAsked.filter((f) => !(card.fields[f] && card.fields[f].value) && card.gap_reasons && card.gap_reasons[f]);
      return finish({
        ...base, route: "card", status,
        text: `${name}\n${status ? `**${status}**\n` : ""}${lines.join("\n")}\n\n${T[lang].verify}`,
        citations: filled.map((f) => cite(card.fields[f])),
        last_verified: card.last_verified,
        handoff: null,
        gap: missing.length ? { service: card.id, field: missing[0], intent, partial: true } : null,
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
      const name = (lang === "es" && card.name_es) || card.name;
      return finish({
        ...base, route: "handoff", text: T[lang].gap(primaryFields[0], name),
        handoff: handoffCard(card, kb.generalContact, lang), citations: [],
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
  if (top && top.score >= minScore) {
    const sents = bestSentences(top.chunk.text, cleaned);
    if (sents.length) {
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
  return finish({
    ...base, route: "handoff",
    text: card ? T[lang].gap(INTENT_FIELDS[intent || "contact"][0], (lang === "es" && card.name_es) || card.name) : T[lang].noMatch,
    handoff: handoffCard(card, kb.generalContact, lang),
    citations: [],
    retrieved: hits.map((h) => ({ id: h.chunk.id, url: h.chunk.url, score: +h.score.toFixed(2) })),
    gap: { service: card ? card.id : null, field: intent ? INTENT_FIELDS[intent][0] : null, intent, unanswered: true },
  }, t0);
}

function finish(r, t0) {
  r.latency_ms = Date.now() - t0;
  return r;
}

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
