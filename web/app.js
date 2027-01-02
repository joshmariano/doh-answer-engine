// Page behaviour. The engine (engine/answer.mjs) is inlined above this and is never changed from here:
// everything the page shows about a decision comes from calling the engine's own functions again.
const general = KB_CARDS.find((c) => c.id === "general");
const kb = { matcher: MATCHER, cards: KB_CARDS.filter((c) => c.id !== "general").concat([general]), chunks: KB_CHUNKS, generalContact: general.handoff, closures: general.closures || [] };
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/_(.+?)_/g, "<i>$1</i>");
const PARAMS = new URLSearchParams(location.search);
const EMBED = PARAMS.get("embed") === "1", DEBUG = PARAMS.get("debug") === "1";
const coarse = matchMedia("(pointer: coarse)").matches, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let LANG = ["es", "en"].includes(PARAMS.get("lang")) ? PARAMS.get("lang") : (navigator.language || "en").startsWith("es") ? "es" : "en";
if (EMBED) document.documentElement.classList.add("embed");
const say = (key, vars = {}, lang = LANG) => String(I18N[lang][key]).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");

// ---------------- documents
const docByUrl = new Map(DOCS.map(([url, title, words, date], i) => [url, { url, title, words, date, i }]));
const MONTH = { en: "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" "), es: "ene feb mar abr may jun jul ago sep oct nov dic".split(" ") };
const niceDate = (iso, lang = LANG) => { const [y, m, d] = iso.split("-").map(Number); return lang === "es" ? `${d} ${MONTH.es[m - 1]} ${y}` : `${MONTH.en[m - 1]} ${d}, ${y}`; };
const savedOn = (url, lang = LANG) => say("asof", { date: niceDate((docByUrl.get(url) || {}).date || DOCS[0][3], lang) }, lang);
const COUNTY_DATE = DOCS[0][3], STATE_DATE = DOCS.map((d) => d[3]).sort().pop();
const ext = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
const conflict = (id) => AUDIT.conflicts.find((c) => c.id === id);
// A side is blue if it is on the first page named in the conflict, vermilion if it is on the other one.
const inkOf = (c, side) => (side.url === c.sides[0].url ? "one" : "two");
const quoteBlock = (c, s, mark) => `<div class="q2 ${inkOf(c, s)}"><blockquote lang="en">“${markIn(s.quote, mark)}”</blockquote><cite>${ext(s.url, esc(s.page))}</cite><span class="saved">${savedOn(s.url)}</span></div>`;
const markIn = (quote, mark) => { const i = mark ? quote.lastIndexOf(mark) : -1; return i < 0 ? esc(quote).replace(/ \| /g, '<span class="cell"></span>') : esc(quote.slice(0, i)) + `<b>${esc(mark)}</b>` + esc(quote.slice(i + mark.length)); };

// Find a quote inside the saved text, ignoring only spacing, dash and quote-mark style (same rule as engine/verify_cards.py).
function flatten(s) {
  let out = ""; const at = [];
  for (let i = 0; i < s.length; i++) {
    let ch = s[i]; if (ch === "’") ch = "'"; else if (ch === "–" || ch === "—") ch = "-"; else if (/\s/.test(ch)) ch = " ";
    if (ch === " " && (out.endsWith(" ") || !out)) continue;
    out += ch.toLowerCase().slice(0, 1); at.push(i);
  }
  return { out, at };
}
function locate(url, quote) {
  const want = flatten(quote).out.trim();
  for (const c of KB_CHUNKS) {
    if (c.url !== url) continue;
    const { out, at } = flatten(c.text), head = flatten(c.path[c.path.length - 1] || "").out.trim();
    // Hours tables are quoted with the heading above them ("Immunizations Monday | 8 a.m. – 5 p.m.").
    for (const w of head && want.startsWith(head + " ") ? [want, want.slice(head.length + 1)] : [want]) {
      const i = out.indexOf(w); if (i >= 0) return { chunk: c, from: at[i], to: at[i + w.length - 1] + 1 };
    }
  }
  return null;
}

// ---------------- 1. the clock
const DAY = [720, 1140];
let NOW = 990, ROW = 0;
const clockText = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")}`;
const shortTime = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}${m % 60 ? ":" + String(m % 60).padStart(2, "0") : ""}`;
const pct = (m) => (100 * (m - DAY[0])) / (DAY[1] - DAY[0]);
function verdict(row, side, t) {
  if (row.last) return t <= side.spans[0][1] ? ["intime", true] : ["late", false];
  if (side.lunch && t >= side.lunch[0] && t < side.lunch[1]) return ["lunch", false];
  return side.spans.some(([a, b]) => t >= a && t < b) ? ["open", true] : ["closed", false];
}
const splits = (row, t) => verdict(row, row.sides[0], t)[0] !== verdict(row, row.sides[1], t)[0];

function drawDial() {
  const L = I18N[LANG];
  $("#axis").innerHTML = [0, 1, 2, 3, 4, 5, 6].map((h) => `<span style="left:${(100 * h) / 7}%">${h ? h + (h === 6 ? " p.m." : "") : 12}</span>`).join("");
  $("#drows").innerHTML = CLOCKS.map((r, i) => `<div class="drow" data-row="${i}"><button type="button" class="nm">${esc(r.name[LANG])}</button>${r.sides.map((s, k) => {
    const ends = s.spans[s.spans.length - 1][1], label = `${s.short[LANG]}, ${say("until", { t: shortTime(ends) })}`;
    return `<div class="track ${k ? "two" : "one"}">${s.lunch ? `<span class="gap" style="left:${pct(s.lunch[0])}%;width:${pct(s.lunch[1]) - pct(s.lunch[0])}%">${L.lunch}</span>` : ""}<span class="bar" style="left:${Math.max(0, pct(s.lunch ? s.lunch[1] : DAY[0]))}%;width:${pct(ends) - Math.max(0, pct(s.lunch ? s.lunch[1] : DAY[0]))}%">${esc(label)}</span></div><div class="vd ${k ? "two" : "one"}"></div>`;
  }).join("")}</div>`).join("");
  $("#dialnote").innerHTML = tel(esc(say("note", { date: niceDate(COUNTY_DATE) })));
  $("#handle").setAttribute("aria-label", L.slider);
  setTime(NOW, true);
}
function setTime(t, force) {
  t = Math.max(DAY[0], Math.min(DAY[1], Math.round(t / 5) * 5));
  if (t === NOW && !force) return;
  NOW = t;
  const L = I18N[LANG], live = CLOCKS.map((r) => splits(r, t));
  if (!live[ROW] && live.includes(true)) ROW = live.indexOf(true);
  const clock = $("#clock"), text = clockText(t);
  clock.textContent = text; clock.dataset.t = text; clock.style.setProperty("--off", [0, 0.022, 0.036, 0.036][live.filter(Boolean).length] + "em");
  $("#its").textContent = LANG === "es" ? (Math.floor(t / 60) === 13 ? "Es la" : "Son las") : "It's";
  const h = $("#handle"); h.style.left = pct(t) + "%"; h.firstElementChild.style.left = Math.max(-37, -12 - (pct(t) / 100) * $(".lane").clientWidth) + "px"; // keeps the knob on screen at noon
  h.setAttribute("aria-valuenow", t);
  const spoken = [];
  $$(".drow").forEach((el, i) => {
    el.classList.toggle("on", i === ROW); el.querySelector(".nm").setAttribute("aria-pressed", i === ROW);
    const vs = el.querySelectorAll(".vd"), said = CLOCKS[i].sides.map((s) => verdict(CLOCKS[i], s, t));
    vs.forEach((v, k) => { v.textContent = L[said[k][0]]; v.classList.toggle("no", !said[k][1]); });
    spoken.push(`${CLOCKS[i].name[LANG]}: ${live[i] ? said.map((x, k) => `${CLOCKS[i].sides[k].page[LANG]}, ${L[x[0]]}`).join("; ") : L[said[0][0]]}`);
  });
  h.setAttribute("aria-valuetext", `${L.monday} ${text} p.m. ${spoken.join(". ")}.`);
  const row = CLOCKS[ROW], c = conflict(row.id);
  const html = row.sides.map((s, k) => {
    const src = c.sides[k], v = verdict(row, s, t);
    const body = s.row ? `<div class="trow" lang="en"><span>${s.row[0]}</span><span>Monday</span><span>${markIn(s.row[1], s.mark)}</span></div>` : `<blockquote lang="en">“${markIn(src.quote, s.mark)}”</blockquote>`;
    return `<div class="slip ${k ? "two" : "one"}"><p class="v big">${L[v[0]]}</p><div><p class="who">${L.said} ${ext(src.url, esc(s.page[LANG]))}${s.row ? `, ${L.tablerow}` : ""}</p>${body}<p class="saved">${savedOn(src.url)}</p></div></div>`;
  }).join("");
  if ($("#slips").innerHTML !== html && $("#slips").dataset.key !== html) { $("#slips").innerHTML = html; $("#slips").dataset.key = html; }
}
(function dialInput() {
  const dial = $("#dial"), lane = $(".lane"), handle = $("#handle"), clock = $("#clock");
  let drag = null, nudging = 0;
  const stop = () => { cancelAnimationFrame(nudging); nudging = 0; };
  const at = (x) => { const b = lane.getBoundingClientRect(); return DAY[0] + ((x - b.left) / b.width) * (DAY[1] - DAY[0]); };
  const down = (el, rel) => el.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("button, a")) return;
    stop(); const b = lane.getBoundingClientRect();
    if (!rel && (e.clientX < b.left - 24 || e.clientX > b.right + 24)) return;
    drag = { id: e.pointerId, x: e.clientX, t: NOW, rel, touch: e.pointerType === "touch" };
    el.setPointerCapture(e.pointerId);
    if (!rel && !drag.touch) setTime(at(e.clientX));
    if (!drag.touch) { e.preventDefault(); handle.focus({ preventScroll: true }); }
  });
  const move = (e) => { if (!drag || e.pointerId !== drag.id) return; setTime(drag.rel ? drag.t + (e.clientX - drag.x) * 0.9 : at(e.clientX)); };
  const up = (e) => { if (drag && drag.touch && !drag.rel && e.type === "pointerup" && Math.abs(e.clientX - drag.x) < 6) setTime(at(e.clientX)); drag = null; };
  down(dial, false); down(clock, true);
  for (const el of [dial, clock]) { el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); }
  handle.addEventListener("keydown", (e) => {
    const step = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key];
    if (step) setTime(NOW + step); else if (e.key === "Home") setTime(DAY[0]); else if (e.key === "End") setTime(DAY[1]); else return;
    stop(); e.preventDefault();
  });
  $("#drows").addEventListener("click", (e) => { const b = e.target.closest(".nm"); if (b) { stop(); pickRow(+b.parentElement.dataset.row); } });
  // One short nudge so people see it moves. Any touch, key or scroll ends it, and it never repeats.
  if (!still && !EMBED && !location.hash) setTimeout(() => {
    if (drag || NOW !== 990 || scrollY > 40) return;
    const path = [[0, 990], [700, 1050], [1000, 1050], [1900, 945], [2250, 945], [3000, 990]], t0 = performance.now();
    const step = (now) => {
      const ms = Math.max(0, now - t0), i = path.findIndex((p) => p[0] > ms);
      if (i < 0) { setTime(990); nudging = 0; return; }
      const [a, b] = [path[i - 1], path[i]], u = (ms - a[0]) / (b[0] - a[0]), k = u * u * (3 - 2 * u);
      setTime(a[1] + (b[1] - a[1]) * k); nudging = requestAnimationFrame(step);
    };
    nudging = requestAnimationFrame(step);
    for (const ev of ["pointerdown", "keydown", "wheel"]) addEventListener(ev, () => { if (nudging) { stop(); if (ev === "wheel") setTime(990); } }, { once: true, passive: true });
  }, 1400);
})();
// Choosing a clinic also moves the time to where its two pages split, if they don't split right now.
function pickRow(i) { ROW = i; setTime(splits(CLOCKS[i], NOW) ? NOW : CLOCKS[i].sides[0].spans.slice(-1)[0][1] + 15, true); }

// ---------------- 2. ask
const cardById = (id) => KB_CARDS.find((c) => c.id === id);
const cardName = (c, lang = LANG) => ((lang === "es" && c.name_es) || c.name).replace(/ \(.*\)$/, "");
const mapsLink = (addr) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(addr);
const telLink = (p) => { const d = p.replace(/\D/g, ""); return d.length <= 3 ? "tel:" + d : "tel:+1" + d.slice(-10); };
const tel = (html) => html.replace(/(?<![\d-])((?:1-)?\d{3}-\d{3}-\d{4})(?![\d-])/g, (m) => `<a class="tel" href="${telLink(m)}">${m}</a>`);
const tel3 = (html) => tel(html).replace(/(?<![\d-])(911|988)(?![\d-])/g, (m) => `<a class="tel" href="tel:${m}">${m}</a>`);
function rich(text) { // engine text to HTML: bold, "- " lines as a list, phone links
  const out = []; let list = null;
  for (const l of String(text || "").split("\n")) {
    if (/^- /.test(l)) { (list ||= []).push(`<li>${tel(md(l.slice(2)))}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join("")}</ul>`); list = null; }
    if (l.trim()) out.push(`<p>${tel(md(l))}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}
function rowsFrom(text) { // "**Label:** value" lines become a definition list
  const lines = text.split("\n"), title = lines.shift(), rows = [], notes = [], other = []; let status = null, m;
  for (const l of lines) {
    if ((m = l.match(/^\*\*([^*]+?)\*\*$/))) status = m[1];
    else if ((m = l.match(/^\*\*([^*]+?):\*\* (.*)$/))) rows.push([m[1], m[2]]);
    else if ((m = l.match(/^_(.+)_$/))) notes.push(m[1]);
    else if (l.trim()) other.push(l);
  }
  return { title, status, rows, notes, other };
}

// The strip field. Height is the real word count; on a question, the level is the engine's own BM25 score for that document.
const longest = Math.max(...DOCS.map((d) => d[2]));
$("#strips").innerHTML = DOCS.map((d) => `<i style="--h:${(3 + 97 * (d[2] / longest) ** 0.4).toFixed(1)}"></i>`).join("");
const strips = $$("#strips i");
let READOUT = null; // re-renders the line under the strips when the language changes
function scoreDocs(q) {
  const bm = kb.bm25 || (kb.bm25 = new BM25(kb.chunks)), best = new Map();
  for (const h of bm.search(q, kb.chunks.length)) if (!best.has(h.chunk.url)) best.set(h.chunk.url, h.score);
  return best; // search() returns best first, so the first hit per document is its top score
}
function light(best, sources = new Map()) {
  const top = Math.max(...best.values(), 0.001);
  $("#strips").classList.toggle("lit", best.size > 0 || sources.size > 0);
  strips.forEach((el, i) => { const url = DOCS[i][0]; el.style.setProperty("--s", ((best.get(url) || 0) / top).toFixed(3)); el.className = sources.has(url) ? "src " + sources.get(url) : ""; });
}
function readout(fn) { READOUT = fn; $("#readout").innerHTML = fn(); }
const idle = () => { light(new Map()); readout(() => esc(I18N[LANG][coarse ? "field_idle_tap" : "field_idle"])); };
$("#strips").addEventListener("pointermove", (e) => {
  const b = $("#strips").getBoundingClientRect(); let i = strips.indexOf(e.target);
  if (i < 0) i = strips.findIndex((el) => el.getBoundingClientRect().right >= e.clientX);
  strips.forEach((el, k) => el.classList.toggle("at", k === i)); const d = DOCS[i]; if (!d || !b.width) return;
  $("#readout").innerHTML = `<b>${esc(d[1])}</b> · ${d[2] ? say("words", { n: d[2].toLocaleString("en-US") }) : I18N[LANG].nowords}`;
});
$("#strips").addEventListener("pointerleave", () => { strips.forEach((el) => el.classList.remove("at")); if (READOUT) $("#readout").innerHTML = READOUT(); });

const URGENT = /^guard:(emergency|crisis|safety)$/;
const looksUrgent = (q) => { const g = guard(q); return (g && URGENT.test("guard:" + g)) || RISK.test(norm(q)); };
let typing = 0;
$("#q").addEventListener("input", () => {
  clearTimeout(typing);
  typing = setTimeout(() => {
    const q = $("#q").value.trim();
    if (!q || looksUrgent(q)) return idle();
    const best = scoreDocs(q), [g] = predictService(q, kb);
    light(best);
    readout(() => esc(say("field_live", { n: best.size }) + (g && g.p >= 0.2 ? " " + (g.id ? say("guess", { s: cardName(cardById(g.id)), p: Math.round(g.p * 100) }) : say("guess_none", { p: Math.round(g.p * 100) })) : "")));
  }, 90);
});

// Known conflicts that bear on this answer: same service, and a field the answer shows.
function conflictsFor(r, q) {
  const shown = new Set([...String(r.text).matchAll(/\*\*([^*:]+):\*\*/g)].map((m) => Object.keys(FIELD_LABEL[r.lang]).find((k) => FIELD_LABEL[r.lang][k] === m[1])));
  const asked = new Set(INTENT_FIELDS[r.intent] || []);
  const hits = TEN.filter((t) => t.cards.includes(r.service) && (t.f.some((f) => shown.has(f)) || r.service === "travel_vaccines" || (t.id === "dental_ages" && /\d|\b(age|old|medicaid|child|kid|son|daughter|edad|hij[oa]|niñ[oa])/i.test(q))));
  if (r.service === "immunizations" && /\b(travel|viaj)/i.test(q)) hits.unshift(TEN.find((t) => t.id === "travel"));
  const weight = (t) => (t.id === "travel" ? 4 : t.f.some((f) => asked.has(f) && shown.has(f)) ? 3 : t.id === "dental_ages" ? 2 : 0) + (t.direct ? 0.5 : 0);
  return hits.sort((a, b) => weight(b) - weight(a));
}
function sheet(url, quote, ink, lang) {
  const hit = locate(url, quote), L = I18N[lang], doc = docByUrl.get(url) || { title: url };
  let body = `<mark>${esc(quote)}</mark>`, path = "";
  if (hit) {
    const t = hit.chunk.text; let a = Math.max(0, hit.from - 190), b = Math.min(t.length, hit.to + 230);
    if (a) a = t.indexOf(" ", a) + 1; if (a > hit.from) a = hit.from; if (b < t.length) b = Math.max(hit.to, t.lastIndexOf(" ", b));
    body = `${a ? "… " : ""}${esc(t.slice(a, hit.from))}<mark>${esc(t.slice(hit.from, hit.to))}</mark>${esc(t.slice(hit.to, b))}${b < t.length ? " …" : ""}`;
    path = hit.chunk.path.filter((p) => p !== doc.title).slice(-1)[0] || "";
  }
  return `<figure class="sheet ${ink}"><figcaption>${esc(doc.title)}${path ? `<span class="path" lang="en">${esc(path)}</span>` : ""}</figcaption><div class="txt" lang="en">${body}</div><div class="foot2">${ext(url, esc(L.open_page))} · ${savedOn(url, lang)}</div></figure>`;
}
function traceHtml(q, r, ms, found) {
  const L = I18N[r.lang], g = r.route.startsWith("guard:") ? r.route.slice(6) : null, steps = [];
  const words = norm(q).split(" ").filter(Boolean), fixed = fixTypos(words, kb), typos = words.map((w, i) => [w, fixed[i]]).filter(([a, b]) => a !== b);
  steps.push([L.t_guard, esc(g ? L.t_guard_hit[g] || g : L.t_guard_ok)]);
  steps.push([L.t_read, `${isCreole(q) ? L.t_ht : detectLanguage(q) === "es" ? L.t_es : L.t_en}. ${typos.length ? `${L.t_typos}: ${typos.map(([a, b]) => `<code>${esc(a)}</code> → <code>${esc(b)}</code>`).join(", ")}. ` : ""}${L.t_core} <code>${esc(canon(q, kb))}</code>`]);
  const ps = predictService(q, kb).slice(0, 3);
  const bars = ps.length ? ps.map((x) => `<div class="prob"><span style="--p:${(x.p * 100).toFixed(1)}%">${esc(x.id ? cardName(cardById(x.id), r.lang) : L.t_nosvc)}</span><em>${x.p >= 0.995 ? ">99" : x.p < 0.01 ? "<1" : Math.round(x.p * 100)}%</em></div>`).join("") : `<div>${esc(L.t_nomodel)}</div>`;
  const svc = r.service && cardById(r.service);
  const why = g ? "" : r.route === "clarify" ? L.via_clarify : r.menu ? L.via_menu : r.gap && r.gap.out_of_scope ? L.via_oos : r.router && L.via[r.router] ? L.via[r.router].replace("{s}", svc ? cardName(svc, r.lang) : "") : L.via_none;
  steps.push([`${L.t_svc}`, `${bars}${esc(why)}`]);
  const fields = r.intent && INTENT_FIELDS[r.intent] && !g ? INTENT_FIELDS[r.intent].map((f) => FIELD_LABEL[r.lang][f]).join(", ") : "";
  steps.push([L.t_fact, g || !svc ? esc(L.t_fact_skip) : r.intent && r.intent !== "overview" ? esc(fields + (r.route === "handoff" ? `. ${L.t_fact_gap}` : "")) : esc(L.t_fact_none)]);
  steps.push([L.t_quote, esc(!r.citations.length ? L.t_quote_none : found ? (found < r.citations.length ? L.t_quote_some : L.t_quote_ok).replace("{a}", found).replace("{b}", r.citations.length) : L.t_quote_build)]);
  return `<section class="trace" id="trace${TURN + 1}"><h4>${esc(L.t_h)} <span>${esc(L.t_ms.replace("{n}", ms < 0.1 ? "<0.1" : ms.toFixed(1)))}</span></h4><ol>${steps.map(([h, b]) => `<li><b>${esc(h)}</b>${b}</li>`).join("")}</ol></section>`;
}

const FOLLOWS = /^(and|ok|okay|so|also|but|what about|how about|what if|for|is it|is that|are they|do they|does it|can i|can my|same|y|e|o|pero|que tal|para|tambien|es|son|puedo)\b|\b(it|that|they|there|this|them|eso|ahi|alli)\b/;
const AGE_ONLY = /\b(is|im|i am|am|turned|turning|tiene|tengo|cumplio) (only |just |about |almost |solo )?\d{1,2}\b|\b\d{1,2} ?(years?|yrs?|yo|months?|mos?|anos?|meses)\b/;
let CTX = null, TURN = 0; // CTX: the service being talked about, so "how much?" works as a follow-up
function ask(q, opts = {}) {
  q = String(q).trim().slice(0, 500);
  if (!q) return;
  clearTimeout(typing);
  const lang = detectLanguage(q) === "es" ? "es" : LANG, t0 = performance.now(), had = CTX;
  let r, alone = false; // alone: a stray message, so the service before it is still remembered
  try {
    r = answer(q, kb, { lang, context: CTX, service: opts.service, overview: !!opts.service });
    // The engine keeps the last service for any short message. If this one asks nothing and isn't worded like a follow-up, read it on its own.
    if (r.router === "context" && !FOLLOWS.test(norm(q)) && (!r.intent || r.intent === "overview" || /\b(jobs?|hiring|career|trabajo|empleo)\b/.test(norm(q)))) { r = answer(q, kb, { lang }); alone = true; }
    // "my son is 3" after a dental question only adds an age, so stay on that service.
    if (CTX && !r.service && ["handoff", "clarify"].includes(r.route) && !r.safety_net && AGE_ONLY.test(norm(q))) r = { ...answer(q, kb, { lang, service: CTX.service, overview: true }), router: "context" };
  }
  catch (err) { console.warn(err); r = { route: "handoff", lang, text: I18N[lang].oops, handoff: { office: "DOH-Orange", phone: kb.generalContact.phone, url: kb.generalContact.url }, citations: [], context: CTX }; }
  const ms = performance.now() - t0;
  CTX = r.context && r.context.service ? r.context : r.route.startsWith("guard") || r.route === "chat" || (alone && !r.service) ? had : null;
  const L = I18N[r.lang], kind = r.route.split(":")[0], urgent = URGENT.test(r.route) || !!r.safety_net, card = r.service && cardById(r.service);
  $("#ask").classList.toggle("urgent", urgent);
  r.citations ||= [];
  const clash = urgent || !card ? [] : conflictsFor(r, q), main = clash[0] && conflict(clash[0].id);

  let h = "";
  const pick = (os) => `<div class="acts">${os.map((o) => `<button type="button" class="line choice" data-service="${esc(o.id)}">${esc(o.name)}</button>`).join("")}</div>`;
  const phone = (r.handoff && r.handoff.phone) || (card && card.handoff && card.handoff.phone);
  const flag = main ? `<div class="flag"><div><b>${esc(main.sides.every((s) => s.url === main.sides[0].url) ? L.split_same : L.split)}</b>${esc(clash[0].t[r.lang])}: ${(clash[0].v[r.lang] || clash[0].v.en).map(esc).join(" / ").replace(/\.$/, "")}. ${tel(esc(L.split_call.replace("{p}", phone || kb.generalContact.phone)))}${clash.length > 1 ? `<small>${esc(L.also_unclear)} ${clash.slice(1).map((c) => `${esc(c.t[r.lang][0].toLowerCase() + c.t[r.lang].slice(1))} (${(c.v[r.lang] || c.v.en).map(esc).join(" / ")})`).join("; ")}.</small>` : ""}</div></div>` : "";
  const acts = [], btn = (href, label, solid) => acts.push(`<a class="line ${solid ? "solid" : ""}" href="${esc(href)}"${/^https/.test(href) ? ' target="_blank" rel="noopener"' : ""}>${esc(label)}</a>`);
  if (r.route === "guard:emergency") { btn("tel:911", `${L.call} 911`, 1); btn("tel:+18002221222", `${L.poison} 1-800-222-1222`); }
  else if (r.route === "guard:crisis") { btn("tel:988", `${L.call} 988`, 1); btn("sms:988", `${L.text} 988`, 1); btn("tel:911", `${L.call} 911`); }
  else if (r.route === "guard:safety") { btn("tel:911", `${L.call} 911`, 1); btn("tel:+18005001119", `${L.hotline_fl} 1-800-500-1119`); btn("tel:+18007997233", `${L.hotline_us} 1-800-799-7233`); btn("sms:88788?&body=START", `${L.text} START · 88788`); }
  else if (r.safety_net) { btn("tel:911", `${L.call} 911`, 1); btn("tel:988", `${L.call} 988`, 1); if (phone) btn(telLink(phone), `${L.call} ${phone}`); }
  else if (r.route === "guard:wic") { btn("https://wa.me/18337034425", L.willow, 1); btn("tel:+14078581494", `${L.call} 407-858-1494`); }
  else if (r.route === "guard:medical" || (r.gap && r.gap.out_of_scope)) btn("tel:211", `${L.call} 211`, 1);
  else if (phone && !r.sites && kind !== "chat" && !r.menu) btn(telLink(phone), `${L.call} ${phone}`, 1);
  const plain = kind !== "guard" && kind !== "chat" && !r.sites && !r.menu && kind !== "clarify" && !urgent;
  const addr = (r.handoff && r.handoff.address) || (card && card.handoff && card.handoff.address), url = (r.handoff && r.handoff.url) || (card && card.handoff && card.handoff.url);
  if (plain && addr) btn(mapsLink(addr), L.directions);
  if (plain && url) btn(url, L.page);
  const actions = acts.length ? `<div class="acts">${acts.join("")}</div>` : "";

  if (urgent) h += actions; // numbers first, everything else after
  if (L["r_" + kind] && !urgent) h += `<p class="kicker">${esc(L["r_" + kind])}</p>`;
  if (r.router === "context" && card) h += `<p class="about">${esc(L.about.replace("{s}", cardName(card, r.lang)))} <button type="button" class="fresh">${esc(L.fresh)}</button></p>`;
  if (r.lead) h += `<div class="lead">${tel3(md(r.lead))}</div>`;
  if (r.route === "clarify") h += `<p>${esc(r.text.split("\n")[0])}</p>${pick(r.options)}`;
  else if (r.menu) {
    const lines = r.text.split("\n");
    h += `<p>${esc(lines[0])}</p>${pick(kb.cards.filter((c) => c.id !== "general").map((c) => ({ id: c.id, name: cardName(c, r.lang) })))}<div class="acts"><button type="button" class="line choice" data-ask="${esc(r.lang === "es" ? "¿Cómo solicito WIC?" : "How do I apply for WIC?")}">WIC</button></div><p>${tel(md(lines[lines.length - 1]))}</p>`;
  } else if (kind === "card" && r.sites && /^- /m.test(r.text)) {
    const lines = r.text.split("\n").filter((l) => l.trim() && !/^- /.test(l) && !/confirm|Confirme/.test(l));
    h += `<div class="title">${esc(lines[0])}</div>${lines[1] ? `<p>${tel(md(lines[1]))}</p>` : ""}<ul class="sites">${r.sites.map((s) => `<li><b>${esc((r.lang === "es" && s.name_es) || s.name)}</b><span>${esc((r.lang === "es" && s.services_es) || s.services)}</span><span>${esc(s.address)}</span><div class="acts"><a class="line" href="${telLink(s.phone)}">${esc(L.call)} ${esc(s.phone)}</a><a class="line" href="${mapsLink(s.address)}" target="_blank" rel="noopener">${esc(L.directions)}</a></div></li>`).join("")}</ul>${lines.slice(2).map((l) => `<p>${tel(md(l))}</p>`).join("")}`;
  } else if (kind === "card") {
    const p = rowsFrom(r.text), isConfirm = (l) => /confirm|Confirme/.test(l);
    h += `<div class="title">${esc(p.title)}</div>`;
    if (p.status && !TEN.some((t) => t.direct && t.f.includes("hours") && t.cards.includes(r.service))) h += `<div class="status">${esc(L.listed)} ${esc(/^(open|closed|abiert|cerrad)/i.test(p.status) ? p.status[0].toLowerCase() + p.status.slice(1) : p.status[0].toUpperCase() + p.status.slice(1))}</div>`;
    h += flag;
    if (p.rows.length) h += `<dl class="rows">${p.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${tel(md(v))}</dd></div>`).join("")}</dl>`;
    const body = p.other.filter((l) => !isConfirm(l)), confirm = p.other.filter(isConfirm);
    if (body.length) h += rich(body.join("\n"));
    h += (main ? [] : p.notes).map((n) => `<div class="note">${tel(esc(n))}</div>`).join("") + (confirm.length ? `<p class="confirm">${esc(confirm[0])}</p>` : "");
    if (r.also) h += `<p class="confirm">${esc(L.also)}</p>${pick(r.also)}`;
  } else {
    h += flag + (urgent ? tel3(rich(r.text).replace(/<a class="tel"[^>]*>(.*?)<\/a>/g, "$1")) : rich(r.text)) + (r.options ? pick(r.options) : "");
  }
  if (kind === "handoff" && !card && !urgent) h += `<p class="safe">${tel3(esc(T[r.lang].safetyNet))}</p>`;
  if (r.handoff && kind === "handoff") { const o = r.handoff; h += `<div class="handoff"><b>${esc(o.office)}</b><br>${tel(esc(o.phone))}${o.hours ? " · " + esc(o.hours) : ""}${o.address ? "<br>" + esc(o.address) : ""}${o.bring ? `<br>${esc(L.bring)}: ${esc(o.bring)}` : ""}</div>`; }
  if (!urgent) h += actions;
  if (kind === "card" && card && !r.sites && !r.menu && card.id !== "general") { // the other things this card can answer, one tap each
    const more = Object.keys(FOLLOW.en).filter((f) => card.fields[f] && !SHOWN[f].test(r.text)).slice(0, 4);
    if (more.length) h += `<div class="acts"><span>${esc(L.more)}</span>${more.map((f) => `<button type="button" class="line choice" data-ask="${esc(FOLLOW[r.lang][f][1])}">${esc(FOLLOW[r.lang][f][0])}</button>`).join("")}</div>`;
  }

  // sources: the saved page with the quoted words marked. Two inks when two pages disagree, one when they don't.
  let side = "", rest = r.citations.slice();
  const ink = new Map(rest.map((c) => [c.url, "ink"]));
  if (main) {
    const two = main.sides.slice(0, 2);
    side += two.map((s) => sheet(s.url, s.quote, inkOf(main, s), r.lang)).join("");
    for (const s of two) ink.set(s.url, inkOf(main, s));
    rest = rest.filter((c) => !two.some((s) => s.quote === c.quote && s.url === c.url));
  } else if (rest.length && !r.menu) { const c = rest.shift(); side += sheet(c.url, c.quote, "ink", r.lang); }
  if (rest.length && side) side += `<details class="others"${rest.length <= 3 ? " open" : ""}><summary>${esc(L.other_src)} (${rest.length})</summary><ul>${rest.map((c) => `<li><q lang="en">${esc(c.quote)}</q><br>${ext(c.url, esc((docByUrl.get(c.url) || { title: c.url }).title))} · <span class="saved">${savedOn(c.url, r.lang)}</span></li>`).join("")}</ul></details>`;
  if (side) side = `<div><p class="kick2">${esc(L.from)}</p>${side}</div>`;
  const found = r.citations.filter((c) => locate(c.url, c.quote)).length;
  const wantsFb = ["card", "retrieval", "handoff"].includes(kind) && !r.menu && !urgent;
  const id = "t" + ++TURN;
  $$(".turn details").forEach((d) => { if (!d.classList.contains("others")) d.open = false; });
  $("#log").insertAdjacentHTML("afterbegin", `<article class="turn" id="${id}" lang="${r.lang}"><details open><summary><span><span class="sr">${esc(L.you_asked)} </span>${esc(q)}</span></summary><div class="ans ${side ? "" : "solo"}"><div>${h}</div>${side}${urgent || kind === "chat" ? "" : traceHtml(q, r, ms, found)}${wantsFb ? `<div class="fb"><span>${esc(L.was)}</span><button type="button" data-v="helpful" aria-pressed="false">${esc(L.helpful)}</button><button type="button" data-v="wrong" aria-pressed="false">${esc(L.wrong)}</button><button type="button" data-v="wrong_source" aria-pressed="false">${esc(L.wrongsrc)}</button></div>` : ""}${DEBUG ? `<div class="meta">${esc(r.route)} · ${esc(r.service || "–")} · ${esc(r.intent || "–")} · ${esc(r.router || "–")} · ${ms.toFixed(1)} ms</div>` : ""}</div></details>${main ? `<p class="flagline"><b>${esc(L.split)}.</b> ${esc(clash[0].t[r.lang])}: ${(clash[0].v[r.lang] || clash[0].v.en).map(esc).join(" / ")}</p>` : ""}</article>`);

  if (!urgent && kind !== "chat") {
    const best = scoreDocs(q), titles = [...ink.keys()].filter((u) => docByUrl.has(u)).map((u) => docByUrl.get(u).title), first = [...best.keys()][0];
    light(best, ink);
    const how = ` ${esc(say("t_ms", { n: ms < 0.1 ? "<0.1" : ms.toFixed(1) }))}. <a href="#trace${TURN}">`;
    readout(() => (titles.length ? esc(say(best.size ? "field_hit" : "field_zero", { n: best.size, m: titles.length, t: titles.slice(0, 3).join("; ") + (titles.length > 3 ? "…" : "") })) + (first && !ink.has(first) ? " " + esc(say("field_kw", { t: docByUrl.get(first).title })) : "") : esc(say("field_none", { n: best.size }))) + how + esc(I18N[LANG].see_how) + "</a>");
  } else idle();
  $("#samples").hidden = true; $("#resetBtn").hidden = false; $("#q").value = ""; $("#q").placeholder = I18N[LANG].followup;
  closeTopics(); if (coarse) $("#q").blur();
  $("#askForm").scrollIntoView({ behavior: still || urgent ? "instant" : "smooth", block: "start" });

  const el = $("#" + id);
  el.onclick = (e) => {
    if (e.target.closest(".fresh")) { CTX = null; $("#q").focus(); e.target.closest(".about").remove(); return; }
    const c = e.target.closest(".choice"); if (c) { ask(c.dataset.ask || c.textContent, c.dataset.service ? { service: c.dataset.service } : {}); return; }
    const b = e.target.closest(".fb button"); if (!b) return;
    b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    try {
      const fb = JSON.parse(localStorage.getItem("doh_feedback") || "[]");
      fb.push({ at: new Date().toISOString(), question: scrubPII(q), route: r.route, service: r.service, intent: r.intent, rating: b.dataset.v, gap: r.gap });
      localStorage.setItem("doh_feedback", JSON.stringify(fb.slice(-200)));
    } catch {}
    b.parentElement.querySelector("span").textContent = L.thanks;
  };
}
$("#tryit").onclick = () => ask(SAMPLES[LANG][0][0]);
$("#askForm").onsubmit = (e) => { e.preventDefault(); ask($("#q").value); };
$("#samples").onclick = (e) => { const b = e.target.closest("button"); if (b) ask(b.dataset.q); };
$("#resetBtn").onclick = () => { CTX = null; TURN = 0; $("#log").innerHTML = ""; $("#ask").classList.remove("urgent"); $("#samples").hidden = false; $("#resetBtn").hidden = true; $("#q").value = ""; $("#q").placeholder = I18N[LANG].placeholder; idle(); if (!coarse) $("#q").focus(); };
const closeTopics = () => { $("#topics").hidden = true; $("#topicsBtn").setAttribute("aria-expanded", "false"); };
$("#topicsBtn").onclick = () => { const show = $("#topics").hidden; $("#topics").hidden = !show; $("#topicsBtn").setAttribute("aria-expanded", show); };
$("#topics").onclick = (e) => { const b = e.target.closest("button"); if (b) ask(b.textContent); };
function drawTopics() {
  $("#samples").innerHTML = SAMPLES[LANG].map(([q, tag]) => `<button type="button" class="line" data-q="${esc(q)}">${esc(q)} ${EMBED ? "" : `<small>${esc(tag)}</small>`}</button>`).join("");
  $("#topics").innerHTML = TOPICS.map((t) => {
    const c = t.card && cardById(t.card), st = c && c.schedule ? openStatus(c, kb.closures, LANG) : null;
    return `<details name="topic"><summary><b>${esc(t[LANG][0])}</b><span>${esc(st || t[LANG][1]).replace(/ (?=[ap]\.m\.)/g, "\u00a0")}</span></summary><div class="acts">${(t.qs[LANG] || t.qs.en).map((q) => `<button type="button" class="line">${esc(q)}</button>`).join("")}</div></details>`;
  }).join("");
}

// ---------------- 3. more places the pages disagree
let AGE = 3;
function drawMore() {
  const L = I18N[LANG], ages = conflict("dental_ages"), phones = conflict("dental_phone"), travel = conflict("travel"), starts = [2, 4];
  $("#agebox").innerHTML = `<p class="ageh">${esc(L.age_h).replace("{n}", '<span class="clock" id="ageN" data-t="3">3</span>' + (LANG === "es" ? " <span id=\"ageU\">años</span>" : ""))}</p><p class="ageq">${esc(L.age_q)}</p>
    <div class="agegrid">${[0, 1].map((k) => `<div class="pg">${esc(ages.sides[k].page)}</div><div class="cells ${k ? "two" : "one"}" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => `<i class="${i + 1 >= starts[k] ? "y" : ""}" data-a="${i + 1}"></i>`).join("")}</div><div class="vd ${k ? "two" : "one"}"></div>`).join("")}
    <div class="sp"></div><div><div class="nums" aria-hidden="true">${Array.from({ length: 20 }, (_, i) => `<span data-a="${i + 1}">${i + 1}</span>`).join("")}</div><input type="range" id="age" min="1" max="20" value="${AGE}" aria-label="${esc(L.age_label)}"></div><div></div></div>
    <p class="agesay" id="agesay"></p><div class="agequotes">${quoteBlock(ages, ages.sides[0], "2 through 20")}${quoteBlock(ages, ages.sides[1], "4 to 20")}</div>`;
  const set = (a) => {
    AGE = a; $("#age").value = a;
    const yes = starts.map((s) => a >= s), n = $("#ageN"), split = yes[0] !== yes[1];
    n.textContent = a; n.dataset.t = a; n.style.setProperty("--off", split ? "0.05em" : "0em"); if ($("#ageU")) $("#ageU").textContent = a === 1 ? "año" : "años";
    $$("#agebox [data-a]").forEach((el) => el.classList.toggle("at", +el.dataset.a === a));
    $$("#agebox .vd").forEach((el, k) => { el.textContent = yes[k] ? L.yes : L.no; el.classList.toggle("no", !yes[k]); });
    $("#agesay").textContent = split ? L.age_split : yes[0] ? L.age_both : L.age_neither;
    $("#age").setAttribute("aria-valuetext", `${a}. ${$("#agesay").textContent}`);
  };
  $("#age").oninput = (e) => set(+e.target.value);
  $("#agebox").onclick = (e) => { const c = e.target.closest("i[data-a]"); if (c) set(+c.dataset.a); };
  set(AGE);
  const num = (s) => s.quote.match(/\d{3}-\d{3}-\d{4}/)[0];
  $("#phones3").innerHTML = `<h3>${esc(L.ph_h)}</h3>` + phones.sides.map((s, k) => `<p class="n big ${inkOf(phones, s)}"><small>407</small>${num(s).slice(4)}</p><p class="w">${ext(s.url, esc([L.ph_first, L.ph_second, L.ph_third][k]))} <span class="saved">${savedOn(s.url)}</span></p>`).join("");
  $("#travel").innerHTML = `<h3>${esc(L.tr_h)}</h3>${quoteBlock(travel, travel.sides[0], "may be considered")}${quoteBlock(travel, travel.sides[1], "does not provide")}`;
  $("#ten").innerHTML = TEN.map((t, i) => {
    const c = conflict(t.id), v = t.v[LANG] || t.v.en;
    return `<details class="item"><summary><span class="no">${i + 1}</span><span class="tt">${esc(t.t[LANG])}</span><span class="vals">${v.map((x, k) => `<span class="${inkOf(c, c.sides[k])}">${esc(x)}</span>`).join("")}</span><span class="kind">${t.direct ? L.direct : L.unclear}</span></summary><div class="in"><div class="qs">${c.sides.map((s) => quoteBlock(c, s)).join("")}</div><p class="fixit"><b>${L.fix}.</b> ${esc(LANG === "es" ? TEN_ES_FIX[t.id] : c.suggested_fix)}</p></div></details>`;
  }).join("");
}

// ---------------- 4. scores, question by question, from the saved first runs
const BOARDS = [{ set: "blind", key: "ok", lab: "b_mine" }, { set: "blind", key: "kwOk", lab: "b_kw" }, { set: "citizen", key: "ok", lab: "b_hard", lab2: "b_hard2" }];
let PICK = { set: "blind", i: Math.max(0, FIRST_RUNS.blind.findIndex((r) => !r.ok && r.q && r.a !== r.kwA)) };
function drawScores() {
  const L = I18N[LANG];
  $("#boards").innerHTML = BOARDS.map((b, k) => {
    const rows = FIRST_RUNS[b.set], n = rows.filter((r) => r[b.key]).length;
    return `<div class="board" data-k="${k}"><p class="big">${n}<small> ${LANG === "es" ? "de" : "of"} ${rows.length}</small></p><p class="lab"><b>${((100 * n) / rows.length).toFixed(1)}%</b> ${esc(L[b.lab])}</p><div class="marks" role="group" aria-label="${esc(L[b.lab])}">${rows.map((r, i) => `<button type="button" data-i="${i}" tabindex="-1" class="${r[b.key] ? "r" : ""}" aria-label="${i + 1}: ${r[b.key] ? L.right : L.miss}"></button>`).join("")}</div>${b.lab2 ? `<p class="lab2">${esc(say(b.lab2, { n: rows.filter((r) => r.kwOk).length }))}</p>` : ""}</div>`;
  }).join("");
  pickMark(PICK.set, PICK.i);
}
function pickMark(set, i, focusBoard) {
  const rows = FIRST_RUNS[set], L = I18N[LANG]; i = (i + rows.length) % rows.length; PICK = { set, i };
  $$(".board").forEach((el) => {
    const b = BOARDS[+el.dataset.k];
    el.querySelectorAll("button").forEach((x, k) => { const on = b.set === set && k === i; x.classList.toggle("at", on); x.tabIndex = on || (b.set !== set && !k) ? 0 : -1; if (on && focusBoard === el) x.focus(); });
  });
  const r = rows[i], clip = (a) => (a ? rich(a.length >= 398 ? a.replace(/\s+\S*$/, "") + " …" : a) : `<p>${esc(L.hidden_a)}</p>`);
  const col = (name, ok, a) => `<div><h4>${esc(name)} <span>${ok ? L.right : L.miss}</span></h4>${clip(a)}</div>`;
  $("#detail").innerHTML = `<div class="bar2"><span>${esc(say("question", { n: i + 1, m: rows.length }))}</span><div><button type="button" class="line" data-d="-1">${L.prev}</button><button type="button" class="line" data-d="1">${L.next}</button></div></div>
    <p class="dq">${r.q ? `“${esc(r.q)}”` : esc(L.hidden)}</p><p class="ex">${esc(L.exp[r.expect] || r.expect)}</p><div class="two2">${col(L.mine, r.ok, r.a)}${col(L.kw, r.kwOk, r.kwA)}</div>`;
}
$("#detail").onclick = (e) => { const d = e.target.closest("[data-d]"); if (!d) return; pickMark(PICK.set, PICK.i + +d.dataset.d); $(`#detail [data-d="${d.dataset.d}"]`).focus(); };
$("#boards").addEventListener("click", (e) => { const m = e.target.closest(".marks button"); if (m) pickMark(BOARDS[+m.closest(".board").dataset.k].set, +m.dataset.i); });
$("#boards").addEventListener("pointerover", (e) => { const m = e.pointerType === "mouse" && e.target.closest(".marks button"); if (m) pickMark(BOARDS[+m.closest(".board").dataset.k].set, +m.dataset.i); });
$("#boards").addEventListener("keydown", (e) => {
  const m = e.target.closest(".marks button"), step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 }[e.key]; if (!m || !step) return;
  e.preventDefault(); const board = m.closest(".board"); pickMark(BOARDS[+board.dataset.k].set, +m.dataset.i + step, board);
});

// ---------------- 5. how it was made
function drawMade() {
  const L = I18N[LANG], repo = "https://github.com/joshmariano/doh-answer-engine/blob/main/";
  $("#steps").innerHTML = L.steps.map(([h, b, f]) => `<li><div><h3>${esc(h)}</h3><p>${esc(b)}</p>${ext(repo + f, f)}</div></li>`).join("");
  $("#limits").innerHTML = L.limits.map((x) => `<li>${esc(x)}</li>`).join("");
}

// ---------------- language and navigation
function applyLang() {
  document.documentElement.lang = LANG;
  $$("[data-lang]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === LANG));
  $$("[data-i18n]").forEach((el) => { el.textContent = say(el.dataset.i18n, { date: niceDate(COUNTY_DATE), date2: niceDate(STATE_DATE) }); });
  $("#q").placeholder = I18N[LANG][$("#log").children.length ? "followup" : "placeholder"];
  drawDial(); drawTopics(); drawMore(); drawScores(); drawMade(); if (READOUT) $("#readout").innerHTML = READOUT();
}
$$("[data-lang]").forEach((b) => { b.onclick = () => { LANG = b.dataset.lang; applyLang(); }; });
const DEEP = $$("[data-page]").map((s) => s.dataset.page);
let PLACE = 0, LEFT = 0; // where the reader was on the main page before opening a working file
addEventListener("scroll", () => { if (!$("#home").hidden && !DEEP.includes(location.hash.slice(1))) PLACE = scrollY; }, { passive: true });
function route(first) {
  const id = location.hash.slice(1), deep = DEEP.includes(id), was = !$("#deep").hidden;
  $("#home").hidden = deep; $("#deep").hidden = !deep;
  $$("[data-page]").forEach((s) => { s.hidden = s.dataset.page !== id; });
  if (deep) { if (!was) LEFT = PLACE; scrollTo({ top: 0, behavior: "instant" }); if (!first) $(`[data-page="${id}"] h2`).focus({ preventScroll: true }); }
  else if (was || first) { const t = id && document.getElementById(id); if (t) t.scrollIntoView({ behavior: "instant" }); else if (was) scrollTo({ top: LEFT, behavior: "instant" }); }
}
addEventListener("hashchange", () => route(false));

// ---------------- working files: fix list, audit, cards, all results, embed
(function renderFixes() {
  const A = AUDIT, F = A.fix_list;
  $("#fixStats").innerHTML = [[F.filter((x) => x.priority === 1).length, "to fix first"], [A.conflicts.length, "conflicts or unclear spots"], [A.gaps.length, "missing answers"],
    [A.staleness.filter((s) => s.severity === "high").length, "broken links"], [A.phones.length, "phone and fax numbers"], [A.crawl.ok, "public documents checked"]].map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join("");
  $("#fixList").innerHTML = F.map((x) => `<div class="fix"><div class="n">${x.n}</div><div><div class="t">${esc(x.title)}</div><div class="why">${esc(x.why)}</div><div class="sug">${esc(x.fix)}</div>
    <div class="row"><b>${["", "fix first", "next", "later"][x.priority]}</b><span>${esc(x.kind.replace(/_/g, " "))}</span>${x.pages.slice(0, 3).map((u) => ext(u, esc(u.replace("https://orange.floridahealth.gov", "").replace(/^https:\/\//, "") || "/"))).join(" ")}</div></div></div>`).join("");
  // Hosts that show this page in a sandboxed frame block downloads and printing, so only Copy is offered there.
  if (window.self !== window.top) { $("#csv").hidden = true; $("#print").hidden = true; }
  $("#print").onclick = () => window.print();
  const toCsv = () => [["#", "priority", "type", "service", "issue", "why", "suggested fix", "pages"]].concat(F.map((x) => [x.n, x.priority, x.kind, x.service, x.title, x.why, x.fix, x.pages.join(" ")])).map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  $("#csvCopy").onclick = async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText(toCsv()); b.textContent = "Copied"; } catch { b.textContent = "Copy was blocked"; } setTimeout(() => { b.textContent = "Copy as CSV"; }, 2000); };
  $("#csv").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([toCsv()], { type: "text/csv" })); a.download = "doh-orange-fix-list.csv"; a.click(); };
})();
(function renderAudit() {
  const A = AUDIT, table = (heads, rows) => `<table><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table>`;
  $("#conflicts").innerHTML = A.conflicts.map((c) => `<div class="conf"><h4>${esc(c.title)}</h4><div class="qs">${c.sides.map((s) => `<div class="q2 ${inkOf(c, s)}"><blockquote>“${esc(s.quote)}”</blockquote><cite>${ext(s.url, esc(s.page))}</cite><span class="saved">Saved ${niceDate(docByUrl.get(s.url).date, "en")}. ${s.verified ? "Quote matches the saved page." : "Quote not re-checked."}</span></div>`).join("")}</div><div class="impact">${esc(c.impact)}</div></div>`).join("");
  $("#gaps").innerHTML = table(["Service", "Missing", "Note"], A.gaps.map((g) => `<tr><td>${esc(g.service)}</td><td>${esc(g.label)}</td><td>${esc(g.why)}</td></tr>`));
  $("#stale").innerHTML = table(["Severity", "Issue", "Detail"], A.staleness.map((s) => `<tr><td>${s.severity}</td><td>${esc(s.type.replace(/_/g, " "))}</td><td>${esc(s.detail)}<br><span class="small">${ext(s.url, esc(s.url))}</span></td></tr>`));
  $("#phones").innerHTML = `<details><summary>${A.phones.length} numbers, most repeated first</summary><div class="tablewrap">${table(["Number", "Pages", "Where"], A.phones.map((p) => `<tr><td>${esc(p.phone)}</td><td class="num">${p.count}</td><td><span class="small">${p.pages.map((u) => esc(u.replace("https://orange.floridahealth.gov", ""))).join(", ")}</span></td></tr>`))}</div></details>`;
  let fb = []; try { fb = JSON.parse(localStorage.getItem("doh_feedback") || "[]").filter((f) => f.rating !== "helpful"); } catch {}
  $("#unanswered").innerHTML = table(["Question", "Service", "Where it came from"], A.unanswered.concat(fb.map((f) => ({ question: f.question, service: f.service, source: "this browser: " + f.rating }))).map((u) => `<tr><td>${esc(u.question)}</td><td>${esc(u.service || "no service matched")}</td><td>${esc(u.source === "eval set" ? "my test questions" : u.source)}</td></tr>`));
})();
(function renderCards() {
  const LAB = { eligibility: "Who can get it", documents: "What to bring", fee: "Cost", location: "Where", hours: "Hours", phone: "Phone", appointment: "Appointments or walk-ins", processing_time: "Processing time", how_to: "How to", languages: "Languages", mailing_address: "Mailing address" };
  const CORE = ["fee", "documents", "location", "hours", "phone", "appointment", "processing_time", "eligibility", "how_to"];
  $("#cardgrid").innerHTML = KB_CARDS.filter((c) => c.id !== "general").map((c) => {
    const have = CORE.filter((k) => c.fields[k]).length;
    return `<div class="scard"><h4>${esc(c.name)}</h4><div class="pips" aria-hidden="true">${CORE.map((k) => `<i class="${c.fields[k] ? "y" : ""}"></i>`).join("")}</div><div class="small">${savedOn((Object.values(c.fields).find(Boolean) || {}).source, "en")}. ${have} of ${CORE.length} answered on the pages</div><dl>${c.notice ? `<dt>Notice</dt><dd>${esc(c.notice.value)}</dd>` : ""}
    ${Object.entries(c.fields).map(([k, f]) => f ? `<dt>${LAB[k] || k}</dt><dd>${esc(f.value)} <a href="${esc(f.source)}" target="_blank" rel="noopener" title="${esc(f.quote)}">Source</a></dd>` : c.gap_reasons && c.gap_reasons[k] ? `<dt>${LAB[k] || k}</dt><dd><b class="gap0">Not published.</b> ${esc(c.gap_reasons[k])}</dd>` : "").join("")}</dl></div>`;
  }).join("");
})();
(function renderEvals() {
  const cols = [["answer_accuracy", "Correct answer %"], ["handoff_accuracy", "Hands off when it should %"], ["false_answer_rate", "Answers when it shouldn't %"], ["guard_accuracy", "Safety routing %"], ["overall_accuracy", "Overall %"], ["service_routing_accuracy", "Right service %"], ["avg_latency_ms", "ms"]];
  $("#evalLede").textContent = "These tables show scores after fixes, so most are close to 100 and overstate how it does on new wording. The first tries are in the Progress table and on the main page. Every set was written for this project. No residents have tested it.";
  $("#evalTables").innerHTML = (EVALS.history ? `<h3>Progress</h3><div class="tablewrap"><table><tr><th>Version</th><th>Test set</th><th class="num">Overall %</th><th>Note</th></tr>${EVALS.history.map((h) => `<tr><td>${esc(h.version)}</td><td>${esc(h.set)}</td><td class="num">${h.overall}</td><td>${esc(h.note)}</td></tr>`).join("")}</table></div>` : "") + EVALS.split_info.map((sp) => {
    const rows = EVALS.configs.map((c) => ({ label: c.label, s: c.by_split[sp.id] })).filter((r) => r.s && r.s.n);
    if (!rows.length) return "";
    return `<h3>${esc(sp.title)} (${rows[0].s.n} questions)</h3><p class="sub small">${esc(sp.note)}</p><div class="tablewrap"><table><tr><th>Configuration</th>${cols.map(([, l]) => `<th class="num">${l}</th>`).join("")}</tr>${rows.map((r, i) => `<tr class="${i === rows.length - 1 ? "best" : ""}"><td>${esc(r.label)}</td>${cols.map(([k]) => `<td class="num">${r.s[k] ?? "–"}</td>`).join("")}</tr>`).join("")}</table></div>`;
  }).join("");
  $("#pending").innerHTML = `<div class="tablewrap"><table><tr><th>Configuration</th><th>Needs</th></tr>${EVALS.pending.map((p) => `<tr><td>${esc(p.label)}</td><td>${esc(p.needs)}</td></tr>`).join("")}</table></div>`;
  const miss = EVALS.configs.find((c) => c.id === "cards").rows.filter((r) => !r.correct);
  $("#misses").innerHTML = miss.length ? `<table><tr><th>Question</th><th>Expected</th><th>Got</th><th>Answer</th></tr>${miss.map((r) => `<tr><td>${esc(r.q)}</td><td>${esc(r.expect)}</td><td>${esc(r.route)}</td><td>${esc(r.answer.slice(0, 160))}</td></tr>`).join("")}</table>` : "<p>None.</p>";
})();
$("#snippet").textContent = `<!-- one line on any page -->
<script src="https://YOUR-HOST/doh-helper/widget.js" defer><\/script>
<!-- options: data-lang="es"  data-label="Ask a question"  data-src="https://YOUR-HOST/doh-helper/" -->

<!-- or link the full page -->
<a href="https://YOUR-HOST/doh-helper/">Ask a question about our services</a>`;
$$(".tablewrap, pre.code").forEach((el) => { el.tabIndex = 0; }); // sideways scrolling by keyboard

idle(); applyLang(); route(true);
// Build the word index before the first question, so the time shown under an answer is the answer and not the setup.
(window.requestIdleCallback || setTimeout)(() => answer("how much is a birth certificate", kb, { lang: "en" }));
