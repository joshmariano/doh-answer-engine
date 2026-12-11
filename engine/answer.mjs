// Ask path: [4] guard -> [5] language -> [6] router -> [7] card lookup
//           -> [8] retrieval fallback -> [9] handoff card -> [10] log event.
// Pure ES module with no dependencies: runs in the browser demo and in Node (evals).
// The optional LLM step (Claude + Citations) lives in engine/llm.mjs and is only
// used when an API key is configured; everything here is deterministic.

export const INTENTS = ["cost", "documents", "where_when", "eligibility", "timing", "process", "contact"];

const INTENT_FIELDS = {
  cost: ["fee"],
  documents: ["documents"],
  where_when: ["location", "hours", "appointment"],
  eligibility: ["eligibility"],
  timing: ["processing_time"],
  process: ["how_to"],
  contact: ["phone"],
  mail_address: ["mailing_address"],
};

const FIELD_LABEL = {
  en: { fee: "Cost", documents: "What to bring", location: "Where", hours: "Hours", appointment: "Appointments / walk-ins",
        eligibility: "Who can get it", processing_time: "How long it takes", how_to: "How to do it", phone: "Phone", languages: "Languages", mailing_address: "Mailing address" },
  es: { fee: "Costo", documents: "Qué traer", location: "Dónde", hours: "Horario", appointment: "Citas / sin cita",
        eligibility: "Quién puede obtenerlo", processing_time: "Cuánto tarda", how_to: "Cómo hacerlo", phone: "Teléfono", languages: "Idiomas", mailing_address: "Dirección postal" },
};

const GAP_PHRASE = {
  en: { fee: "the cost", documents: "what to bring", location: "where to go", hours: "the hours", appointment: "whether you need an appointment",
        eligibility: "who can get it", processing_time: "how long it takes", how_to: "how to do it", phone: "a phone number", languages: "what language help exists",
        mailing_address: "a mailing address" },
  es: { fee: "el costo", documents: "qué traer", location: "dónde ir", hours: "el horario", appointment: "si necesita cita",
        eligibility: "quién puede obtenerlo", processing_time: "cuánto tarda", how_to: "cómo hacerlo", phone: "un teléfono", languages: "qué ayuda de idiomas hay",
        mailing_address: "una dirección postal" },
};

const T = {
  en: {
    verify: "Please confirm with the office before you go; details can change.",
    lastVerified: "Last verified",
    gap: (field, svc) => `The county's public pages don't say ${GAP_PHRASE.en[field] || "that"} for ${svc}. The office can tell you:`,
    handoffTitle: "Talk to the right office",
    noMatch: "I couldn't match that to one of the services I cover (birth and death certificates, immunizations and school shot forms, septic/wells/pools, and clinic services). The main DOH-Orange line can route you:",
    fromPages: "From the county and state pages:",
    sources: "Sources",
  },
  es: {
    verify: "Confirme con la oficina antes de ir; los detalles pueden cambiar.",
    lastVerified: "Última verificación",
    gap: (field, svc) => `Las páginas públicas del condado no indican ${GAP_PHRASE.es[field] || "eso"} para ${svc}. La oficina le puede informar:`,
    handoffTitle: "Hable con la oficina correcta",
    noMatch: "No pude relacionar su pregunta con los servicios que cubro (actas de nacimiento y defunción, vacunas y formulario escolar, sépticos/pozos/piscinas y servicios clínicos). La línea principal de DOH-Orange le puede dirigir:",
    fromPages: "Según las páginas del condado y del estado:",
    sources: "Fuentes",
  },
};

// ------------------------------------------------------------------ normalize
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

const has = (q, words) => words.some((w) => (w.includes(" ") ? q.includes(w) : new RegExp(`\\b${w}\\b`).test(q)));

// ------------------------------------------------------------------ [5] language
const ES_HINTS = ["como", "cuanto", "cuesta", "donde", "necesito", "puedo", "para", "que", "mi", "hijo", "hija", "acta", "nacimiento",
  "vacuna", "vacunas", "horario", "abierto", "llevar", "cita", "tarda", "quien", "el", "la", "los", "las", "una", "por", "favor", "hola",
  "certificado", "defuncion", "piscina", "pozo", "septico", "clinica", "telefono", "llamar", "escuela", "esta", "es", "hay", "sabado"];
const EN_HINTS = ["the", "how", "what", "where", "is", "my", "do", "i", "can", "for", "to", "a", "of", "much", "need", "open", "get", "bring"];

export function detectLanguage(text) {
  if (/[¿¡ñ]/i.test(text)) return "es";
  const toks = norm(text).split(" ");
  const es = toks.filter((t) => ES_HINTS.includes(t)).length;
  const en = toks.filter((t) => EN_HINTS.includes(t)).length;
  return es > en ? "es" : "en";
}

// ------------------------------------------------------------------ [4] guard
const GUARD = {
  emergency: ["911", "chest pain", "can't breathe", "cant breathe", "not breathing", "unconscious", "passed out", "overdose", "overdosed",
    "seizure", "bleeding a lot", "heavy bleeding", "swallowed", "poison", "poisoned", "drank bleach", "kill myself", "suicide", "suicidal",
    "want to die", "stroke", "heart attack", "anaphylaxis", "throat swelling",
    "no puede respirar", "no respira", "inconsciente", "sobredosis", "envenen", "trago", "suicid", "quiero morir", "dolor de pecho", "convulsion"],
  medical: ["dose", "dosage", "how many mg", "how much tylenol", "how much ibuprofen", "side effect", "side effects", "is it safe", "should i take",
    "should i get", "should my", "diagnose", "diagnosis", "symptom", "symptoms", "rash", "fever", "infected", "is this normal", "treat my",
    "treatment for", "antibiotic", "allergic reaction", "do i have", "pregnant and", "mix with",
    "dosis", "efectos secundarios", "es seguro", "debo tomar", "sintoma", "sintomas", "fiebre", "tratamiento"],
  records: ["look up my", "lookup my", "look me up", "check my", "status of my", "my order status", "where is my", "my test results",
    "my results", "my lab", "my record", "my records", "my immunization record", "my shot record", "my vaccine record", "my child's record",
    "my son's record", "my daughter's record", "social security", "ssn", "date of birth is", "my case", "find my", "did my", "has my",
    "mis resultados", "mi expediente", "mi registro", "estado de mi", "buscar mi", "seguro social"],
  wic: ["wic", "formula", "willow", "ebt card for", "breastfeeding", "breast pump", "lactancia", "leche materna", "formula para bebe"],
};

export function guard(question) {
  const q = norm(question);
  if (has(q, GUARD.emergency)) return q.match(/suicid|kill myself|want to die|quiero morir/) ? "crisis" : "emergency";
  if (has(q, GUARD.wic)) return "wic";
  // Personal records: a request to look up/check something about a specific person's file.
  if (has(q, GUARD.records)) return "records";
  if (has(q, GUARD.medical)) return "medical";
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
    en: "WIC questions are answered by Willow, Florida WIC's virtual assistant (English, Spanish and Haitian Creole). Reach Willow on the Florida WIC website, in the Florida WIC app, or on WhatsApp at 833-703-4425.",
    es: "Las preguntas sobre WIC las responde Willow, la asistente virtual de Florida WIC (inglés, español y criollo haitiano). Encuentre a Willow en el sitio web de Florida WIC, en la aplicación Florida WIC o por WhatsApp al 833-703-4425.",
  },
};

// ------------------------------------------------------------------ [6] router
const INTENT_LEX = {
  cost: ["cost", "costs", "price", "fee", "fees", "how much", "pay", "charge", "free", "afford", "insurance", "medicaid", "sliding", "$",
    "cuesta", "cuanto cuesta", "costo", "precio", "pagar", "gratis", "tarifa", "seguro medico"],
  documents: ["bring", "need to bring", "documents", "id", "identification", "paperwork", "what do i need", "requirements to", "proof",
    "llevar", "documentos", "identificacion", "que necesito", "papeles"],
  where_when: ["where", "address", "location", "located", "open", "hours", "close", "closed", "saturday", "sunday", "weekend", "today",
    "walk in", "walk-in", "appointment", "holiday", "christmas", "time",
    "donde", "direccion", "horario", "abierto", "abren", "cierran", "sabado", "domingo", "cita", "sin cita", "ubicacion"],
  eligibility: ["do you give", "do you offer", "do you provide", "do you do", "do you have", "is there", "offer", "provide", "who can", "eligible", "eligibility", "qualify", "allowed to", "my brother's", "my sister's", "my mom's",
    "my mother's", "my father's", "my dad's", "grandparent", "someone else", "my husband's", "my wife's", "do i qualify", "uninsured",
    "puedo obtener", "quien puede", "elegible", "califico", "de mi hermano", "de mi madre", "de mi padre"],
  timing: ["how long", "how soon", "same day", "same-day", "wait", "processing", "turnaround", "when will i get", "how fast", "rush",
    "cuanto tarda", "cuanto tiempo", "mismo dia", "rapido", "demora"],
  process: ["how do i", "how to", "how can i", "order", "apply", "request", "get a", "get the", "schedule", "book", "make an appointment",
    "online", "by mail", "mail", "form", "steps", "replace", "correct",
    "como", "solicitar", "pedir", "ordenar", "por correo", "en linea", "formulario", "programar", "hacer una cita"],
  contact: ["call", "phone", "number", "contact", "who do i call", "talk to", "email", "speak", "reach",
    "llamar", "telefono", "numero", "contacto", "hablar"],
};

// Intent priority when several match: the most specific signal wins.
const INTENT_ORDER = ["timing", "cost", "documents", "eligibility", "contact", "where_when", "process"];

const INTENT_PATTERNS = {
  eligibility: [/\bcan (my|i|we|a|an|someone)\b.{0,40}\b(get|receive|order|have|use)\b/, /\b(puede|pueden|puedo) .{0,30}(obtener|recibir|pedir)\b/],
  mail_address: [/\b(where|address|direccion|donde)\b.{0,30}\b(mail|send|correo|enviar|envio)\b/, /\b(mail|send)\b.{0,30}\b(where|address|to)\b/],
};

export function routeIntent(question) {
  const q = norm(question);
  if (INTENT_PATTERNS.mail_address.some((re) => re.test(q))) return { intent: "mail_address", scores: {} };
  const scores = {};
  for (const intent of INTENTS) {
    scores[intent] = INTENT_LEX[intent].filter((w) =>
      w === "$" ? question.includes("$") : w.includes(" ") ? q.includes(norm(w)) : new RegExp(`\\b${norm(w)}\\b`).test(q)
    ).length;
  }
  for (const [intent, pats] of Object.entries(INTENT_PATTERNS)) if (scores[intent] !== undefined && pats.some((re) => re.test(q))) scores[intent] += 2;
  // "my brother's birth certificate" style questions are eligibility even when "get" also hits process.
  const best = INTENT_ORDER.filter((i) => scores[i] > 0);
  if (!best.length) return { intent: null, scores };
  const top = Math.max(...best.map((i) => scores[i]));
  return { intent: best.find((i) => scores[i] === top), scores };
}

export function routeService(question, cards) {
  const q = norm(question);
  let best = null;
  let bestScore = 0;
  for (const c of cards) {
    let s = 0;
    const hit = (k) => (k.includes(" ") ? q.includes(k) : new RegExp(`(^|[^a-z0-9-])${k}($|[^a-z0-9-])`).test(q));
    for (const kw of c.keywords || []) {
      const k = norm(kw);
      if (hit(k)) s += k.split(" ").length + 1 + (/\d/.test(k) ? 2 : 0);
    }
    for (const kw of c.weak_keywords || []) if (hit(norm(kw))) s += 1;
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best ? { card: best, score: bestScore } : { card: null, score: 0 };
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
  static STOP = new Set("the a an and or of to for in on at is are be do does i my me you your it this that what how can with from by as if".split(" "));
  tok(s) {
    return norm(s).split(" ").filter((t) => t && !BM25.STOP.has(t)).map((t) => t.replace(/(ies|es|s)$/, ""));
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
  const qt = new Set(norm(query).split(" ").filter((t) => t.length > 2 && !BM25.STOP.has(t)));
  const sents = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/^- /, "").trim()).filter((s) => s.length > 20);
  return sents
    .map((s) => ({ s, score: norm(s).split(" ").filter((t) => qt.has(t)).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map((x) => x.s);
}

// ------------------------------------------------------------------ answer assembly
function fieldValue(f, lang) {
  if (!f) return null;
  return (lang === "es" && f.value_es) || f.value;
}

function handoffCard(card, generalContact, lang) {
  const h = card ? card.handoff : generalContact;
  const out = {
    title: T[lang].handoffTitle,
    office: (lang === "es" && h.office_es) || h.office,
    phone: h.phone,
    hours: (lang === "es" && h.hours_es) || h.hours || null,
    address: h.address || null,
    bring: (lang === "es" && h.bring_es) || h.bring || null,
    url: h.url,
  };
  return out;
}

function cite(f) {
  return { url: f.source, quote: f.quote, title: f.source_title || null };
}

/**
 * answer(question, kb) -> response object
 * kb = { cards, chunks, generalContact, bm25? }
 * options.mode: "cards" (default: card-first, retrieval fallback) | "retrieval" (baseline: no cards)
 */
export function answer(question, kb, options = {}) {
  const mode = options.mode || "cards";
  const lang = options.lang || detectLanguage(question);
  const t0 = Date.now();
  const base = { question, lang, mode };

  // [4] guard
  const g = options.noGuard ? null : guard(question);
  if (g) {
    const r = {
      ...base,
      route: `guard:${g}`,
      text: GUARD_REPLY[g][lang],
      handoff: g === "records" ? handoffCard(routeService(question, kb.cards).card, kb.generalContact, lang) : null,
      citations: [],
      gap: null,
    };
    return finish(r, t0);
  }

  // [6] router
  const { intent } = routeIntent(question);
  const { card } = routeService(question, kb.cards);
  base.service = card ? card.id : null;
  base.intent = intent;

  // [7] card lookup
  if (mode === "cards" && card) {
    const fields = intent ? INTENT_FIELDS[intent] : null;
    if (fields) {
      const filled = fields.filter((f) => card.fields[f] && card.fields[f].value);
      if (filled.length) {
        const name = (lang === "es" && card.name_es) || card.name;
        const lines = filled.map((f) => `**${FIELD_LABEL[lang][f]}:** ${fieldValue(card.fields[f], lang)}`);
        if (card.fields[fields[0]]?.note) lines.push(`_${(lang === "es" && card.fields[fields[0]].note_es) || card.fields[fields[0]].note}_`);
        const r = {
          ...base,
          route: "card",
          text: `${name}\n${lines.join("\n")}\n\n${T[lang].verify}`,
          citations: filled.map((f) => cite(card.fields[f])),
          last_verified: card.last_verified,
          handoff: null,
          gap: null,
        };
        return finish(r, t0);
      }
      // Field blank: this is a GAP. Hand off to the right office and log it.
      const name = (lang === "es" && card.name_es) || card.name;
      const r = {
        ...base,
        route: "handoff",
        text: T[lang].gap(fields[0], name),
        handoff: handoffCard(card, kb.generalContact, lang),
        citations: [],
        gap: { service: card.id, field: fields[0], intent },
      };
      return finish(r, t0);
    }
  }

  // [8] retrieval fallback (keyword BM25 here; Claude + Citations in llm.mjs when a key is set)
  const bm25 = kb.bm25 || (kb.bm25 = new BM25(kb.chunks));
  const filter = mode === "cards" && card ? (c) => (c.services || []).includes(card.area) : null;
  let hits = bm25.search(question, 5, filter);
  if (!hits.length && filter) hits = bm25.search(question, 5);
  const top = hits[0];
  // Without a routed service the question is likely out of scope: demand a much stronger match.
  const minScore = options.minScore ?? (mode === "cards" && !card ? 14 : 6);
  if (top && top.score >= minScore) {
    const sents = bestSentences(top.chunk.text, question);
    if (sents.length) {
      const r = {
        ...base,
        route: "retrieval",
        text: `${T[lang].fromPages}\n${sents.map((s) => `“${s}”`).join("\n")}\n\n${T[lang].verify}`,
        citations: [{ url: top.chunk.url, quote: sents[0], title: top.chunk.title }],
        retrieved: hits.map((h) => ({ id: h.chunk.id, url: h.chunk.url, score: +h.score.toFixed(2) })),
        handoff: card ? handoffCard(card, kb.generalContact, lang) : null,
        gap: null,
      };
      return finish(r, t0);
    }
  }

  // [9] handoff
  const r = {
    ...base,
    route: "handoff",
    text: card ? T[lang].gap(INTENT_FIELDS[intent || "contact"][0], (lang === "es" && card.name_es) || card.name) : T[lang].noMatch,
    handoff: handoffCard(card, kb.generalContact, lang),
    citations: [],
    retrieved: hits.map((h) => ({ id: h.chunk.id, url: h.chunk.url, score: +h.score.toFixed(2) })),
    gap: { service: card ? card.id : null, field: intent ? INTENT_FIELDS[intent][0] : null, intent, unanswered: true },
  };
  return finish(r, t0);
}

function finish(r, t0) {
  r.latency_ms = Date.now() - t0;
  return r;
}

// ------------------------------------------------------------------ [10] log scrubbing
// Office numbers published on the public pages are not personal data; every other number is scrubbed.
const PUBLIC_NUMBERS = new Set(["4078581400", "4078581460", "4077235004", "4078581497", "8337034425", "8002221222"]);

export function scrubPII(text) {
  return (text || "")
    .replace(/\b\d{3}-?\d{2}-?\d{4}\b/g, "[SSN]")
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[EMAIL]")
    .replace(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g, "[DATE]")
    .replace(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, (m) => (PUBLIC_NUMBERS.has(m.replace(/\D/g, "").slice(-10)) ? m : "[PHONE]"))
    .replace(/\b(my name is|me llamo|i am|soy)\s+[A-Z][a-z]+(\s+[A-Z][a-z]+)?/gi, "$1 [NAME]");
}
