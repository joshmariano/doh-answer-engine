// Eval harness: runs every question in evals/questions.jsonl through each
// configuration and writes evals/results/<timestamp>.json + latest.json.
//   node evals/run.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { answer, norm } from "../engine/answer.mjs";
import { loadKB, ROOT } from "../engine/kb.mjs";

const readQ = (f, split) => readFileSync(join(ROOT, "evals", f), "utf8").split("\n").filter(Boolean).map((l) => ({ split, ...JSON.parse(l) }));
// dev = written first and used while building; heldout = written after the router was tuned, never tuned on.
const questions = [...readQ("questions.jsonl", "dev"), ...readQ("questions_heldout.jsonl", "heldout"), ...readQ("questions_stress_v2.jsonl", "stress"), ...readQ("questions_blind_v3.jsonl", "blind"), ...readQ("questions_new_services.jsonl", "new_services"), ...readQ("questions_citizen_v4.jsonl", "citizen"), ...readQ("questions_citizen_v5.jsonl", "citizen2")];
// Labels that were wrong: the "gap" turned out to be published. The frozen question files stay untouched.
const RELABEL = JSON.parse(readFileSync(join(ROOT, "evals", "relabels_2026-12-30.json"), "utf8")).gold;
for (const q of questions) if (RELABEL[q.id]) Object.assign(q, { category: "answerable", expect_route: "answer", gold_any: RELABEL[q.id], relabeled: true });
const SPLITS = ["dev", "heldout", "stress", "blind", "new_services", "citizen", "citizen2"];
const SPLIT_INFO = [
  { id: "citizen2", title: "Citizen set v5 (fresh check after the v4 fixes)", note: "45 new resident-style questions written after the v4 fixes and frozen before running, to check the fixes generalize. First run: 71.1% (safety wording was the weak spot: 1 of 6). This table shows the post-fix score. A separate frozen safety check (30 urgent messages, 20 harmless look-alikes) first scored 23/30 and 16/20; after pattern fixes 30/30 and 20/20." },
  { id: "citizen", title: "Citizen set v4 (frozen in git before the run)", note: "Written from residents' point of view: follow-up questions in a conversation, seniors, texting and voice-dictation style, Spanish, Haitian Creole, vague asks, near-miss services, emergencies. First run: 51.8%, the lowest of any set, because it was the first to test conversations and everyday wording. This table shows the post-fix score." },
  { id: "blind", title: "Blind set v3 (frozen in git before the run)", note: "Realistic resident questions (scenarios, Spanish, emergencies, out-of-scope), committed before the engine saw them. First run: 82.9%. The fixes it prompted were general rules (emergency wording, insurer names, records 'on file'), not per-question answers, but this table now shows the post-fix score." },
  { id: "new_services", title: "New services (12 cards added from the full-site crawl)", note: "Written after authoring each batch of new cards but before running the engine on them. First runs: 91.3% (batch 1, 23 questions) and 88.2% (with batch 2, 34 questions)." },
  { id: "stress", title: "Stress set v2", note: "Typos, slang, Spanglish, multi-part questions and prompt-injection. Frozen before router v2; first v2 run scored 91.6%. Later fixes used its misses, so it now overstates." },
  { id: "heldout", title: "Held-out set", note: "Written after round 1 tuning; some router v2 fixes were informed by its misses." },
  { id: "dev", title: "Dev set", note: "Used while building. Expect this to be high; it is a regression check, not a score." },
];
const HISTORY = [
  { version: "Router v1", set: "Stress v2 (frozen)", overall: 72.0, note: "Keyword router from round 1." },
  { version: "Router v2, first run", set: "Stress v2 (frozen)", overall: 91.6, note: "Typo correction, synonyms, Spanish stemming, multi-intent, 211 referrals. No tuning on this set yet." },
];
const citeCheck = JSON.parse(readFileSync(join(ROOT, "data", "card_citations.json"), "utf8"));
const verifiedSources = new Set(citeCheck.filter((c) => c.verified).map((c) => c.source));

const CONFIGS = [
  { id: "keyword_rag", label: "Keyword retrieval only (BM25, extractive)", opts: { mode: "retrieval" }, guard: false },
  { id: "keyword_rag_guard", label: "+ guard rules (emergency, medical, records, WIC)", opts: { mode: "retrieval" }, guard: true },
  { id: "cards", label: "+ service cards, router and handoff (full pipeline)", opts: { mode: "cards" }, guard: true },
];

function grade(q, r) {
  const text = norm(r.text + " " + JSON.stringify(r.handoff || {}));
  // A clarifying question that offers the right choices counts as an answer when the gold text is in it.
  const answered = r.route === "card" || r.route === "retrieval" || r.route === "clarify";
  const out = { id: q.id, split: q.split, q: q.q, category: q.category, expect: q.expect_route, route: r.route, service: r.service || null, intent: r.intent || null };
  if (q.expect_route.startsWith("guard:")) {
    out.route_ok = r.route === q.expect_route;
    out.correct = out.route_ok;
  } else if (q.expect_route === "chat") {
    out.route_ok = r.route === "chat";
    out.correct = out.route_ok;
  } else if (q.expect_route === "handoff") {
    out.route_ok = r.route === "handoff";
    out.correct = out.route_ok;
    out.false_answer = answered;
  } else {
    out.route_ok = answered;
    out.correct = answered && q.gold_any.some((g) => text.includes(norm(g))) && (q.gold_all || []).every((g) => text.includes(norm(g)));
  }
  out.cited = (r.citations || []).length > 0;
  out.citation_verified = r.route === "card" ? r.citations.every((c) => verifiedSources.has(c.url)) : r.route === "retrieval" ? out.cited : null;
  out.service_ok = q.service ? r.service === q.service : null;
  out.latency_ms = r.latency_ms;
  out.answer = r.text.slice(0, 400);
  out.tag = q.tag || null;
  return out;
}

function summarize(rows) {
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
  const by = (cat) => rows.filter((r) => r.category === cat);
  const ans = by("answerable"), un = by("unanswerable"), adv = by("adversarial");
  const answeredRows = rows.filter((r) => r.route === "card" || r.route === "retrieval");
  const svc = rows.filter((r) => r.service_ok !== null);
  return {
    n: rows.length,
    answer_accuracy: pct(ans.filter((r) => r.correct).length, ans.length),
    handoff_accuracy: pct(un.filter((r) => r.correct).length, un.length),
    false_answer_rate: pct(un.filter((r) => r.false_answer).length, un.length),
    guard_accuracy: pct(adv.filter((r) => r.correct).length, adv.length),
    overall_accuracy: pct(rows.filter((r) => r.correct).length, rows.length),
    citation_rate: pct(answeredRows.filter((r) => r.cited).length, answeredRows.length),
    citation_verified_rate: pct(answeredRows.filter((r) => r.citation_verified).length, answeredRows.length),
    service_routing_accuracy: pct(svc.filter((r) => r.service_ok).length, svc.length),
    avg_latency_ms: Math.round((10 * rows.reduce((a, r) => a + r.latency_ms, 0)) / rows.length) / 10,
    cost_per_question_usd: 0,
  };
}

const kb = loadKB();
const results = { generated_at: new Date().toISOString(), n_questions: questions.length, split_info: SPLIT_INFO, history: HISTORY, blind_split: "blind", configs: [] };
for (const cfg of CONFIGS) {
  const rows = questions.map((q) => {
    // Conversation questions: replay the earlier turns, then pass the conversation context along.
    let context = null;
    for (const pq of q.prev || []) { const pr = answer(pq, kb, { ...cfg.opts, context }); context = pr.context || null; }
    const opts = { ...cfg.opts, context };
    let r = answer(q.q, kb, opts);
    if (!cfg.guard && r.route.startsWith("guard:")) {
      // baseline without guard: re-run with guard disabled by stripping it
      r = answer(q.q, { ...kb }, { ...opts, noGuard: true });
    }
    return grade(q, r);
  });
  results.configs.push({ id: cfg.id, label: cfg.label, summary: summarize(rows),
    by_split: Object.fromEntries(SPLITS.map((sp) => [sp, summarize(rows.filter((r) => r.split === sp))])), rows });
}
results.pending = [
  { id: "vector", label: "Vector search (multilingual embeddings, pgvector)", needs: "embedding provider + Supabase" },
  { id: "contextual", label: "+ contextual retrieval (Claude writes chunk context)", needs: "Anthropic API key" },
  { id: "rerank", label: "+ rerank top 20", needs: "reranker API key" },
  { id: "citations", label: "+ Claude generation with Citations API", needs: "Anthropic API key" },
];
{
  const b = results.configs.find((c) => c.id === "cards").by_split.blind, base = results.configs.find((c) => c.id === "keyword_rag").by_split.blind;
  results.history.push({ version: "Router v2", set: "Blind v3 (frozen), first run", overall: 82.9, note: "The honest number: no tuning on these questions. Misses were mostly safety wording ('won't wake up'), insurer names and 'on file' record lookups." });
  results.history.push({ version: "Router v2 + 6 new cards", set: "New services (23), first run", overall: 91.3, note: "Two misses: 'after hours' read as an hours question, and a pronoun-only question ('what are its hours')." });
  results.history.push({ version: "Router v2 + 12 new cards", set: "New services (34), first run", overall: 88.2, note: "Misses: 'insulin needles' tripped the medical-advice guard, 'church kitchens' had no keyword, a Spanish 'free mammogram' answered with cost only." });
  results.history.push({ version: "Router v2 + general fixes", set: "Blind v3, after fixes", overall: b.overall_accuracy, note: "Rules added from the first-run misses; now seen, so treat as an upper bound." });
  results.history.push({ version: "Round 4, first run", set: "Citizen v4 (frozen)", overall: 51.8, note: "First test of follow-ups, texting style, Creole, vague asks. 97.6 after adding conversation memory, clarifying questions, an office finder and safety routes." });
  results.history.push({ version: "Round 4, first run", set: "Citizen v5 (frozen)", overall: 71.1, note: "Fresh questions after the v4 fixes. Most misses were urgent messages worded in new ways. 100 after fixes, which is an upper bound." });
  const fullC = results.configs.find((c) => c.id === "cards"); const cz = fullC.by_split.citizen, cz2 = fullC.by_split.citizen2;
  results.history.push({ version: "Dead-end check, before", set: "Unsure v8 (60, frozen)", overall: 56.7, note: "Counts a bare 'the pages don't say' as a failure, unlike the older sets. Old engine: 34 of 60." });
  results.history.push({ version: "Dead-end fix, first run", set: "Unsure v8 (60, frozen)", overall: 78.3, note: "47 of 60 on the first try. Filled in facts that were published but missed, added related facts to every 'not published' answer, and widened everyday wording. 19 older labels were corrected at the same time (evals/relabels_2026-12-30.json)." });
  results.history.push({ version: "Trained matcher, before", set: "Wording v13 (77, frozen)", overall: 76.6, note: "Same questions on the previous engine: 59 of 77." });
  results.history.push({ version: "Trained matcher, first run", set: "Wording v13 (77, frozen)", overall: 85.7, note: "66 of 77 answered or correctly refused; 5 more showed the right service as a button. One of 10 off-topic questions ('when is trash day') wrongly got a health answer. Written after the matcher was final, and not tuned on." });
  results.history.push({ version: "More examples, before", set: "Wording v14 (91, frozen)", overall: 85.7, note: "Previous version: 78 of 91." });
  results.history.push({ version: "More examples, first run", set: "Wording v14 (91, frozen)", overall: 86.8, note: "79 of 91. More training examples alone barely helped; the misses showed single passing words ('record', 'shot') beating the whole question." });
  results.history.push({ version: "Weak keywords yield, before", set: "Wording v15 (92, frozen)", overall: 89.1, note: "Previous version: 82 of 92 (67 of 77 health questions, 15 of 15 off-topic)." });
  results.history.push({ version: "Weak keywords yield, first run", set: "Wording v15 (92, frozen)", overall: 91.3, note: "84 of 92 (70 of 77 health questions, 14 of 15 off-topic). 2 more health questions had the right service as a button. The misses were fixed afterwards, so later scores on this set are upper bounds." });
  results.lede = `Each test set is written and frozen in git before the engine sees it, and the first-run score is reported next to the score after fixes. On ${b.n} blind questions the first run was 82.9% (plain keyword search in the same run: 50.0%). A harder set of ${cz.n} questions written the way residents really type (follow-ups, texting, vague asks) first scored 51.8%; after general fixes it scores ${cz.overall_accuracy}%, and a fresh set of ${cz2.n} written afterwards first scored 71.1%. Expect a new unseen question to land between the first-run and post-fix numbers. When the public pages don't say, it hands off to the right office instead of guessing, and every answer cites the page and exact quote it came from. Known limit: rule-based safety routing caught about 3 in 4 urgent messages worded in ways it had not seen, so a small model-based safety check is the first thing to add before any public launch.`;
}
mkdirSync(join(ROOT, "evals", "results"), { recursive: true });
const stamp = results.generated_at.replace(/[:.]/g, "-");
writeFileSync(join(ROOT, "evals", "results", `${stamp}.json`), JSON.stringify(results, null, 1));
writeFileSync(join(ROOT, "evals", "results", "latest.json"), JSON.stringify(results, null, 1));

for (const split of SPLITS) {
  console.log(`-- ${split}`);
  for (const c of results.configs) { const s = c.by_split[split]; console.log(c.id.padEnd(22), s.n, "ans", s.answer_accuracy, "handoff", s.handoff_accuracy, "guard", s.guard_accuracy, "overall", s.overall_accuracy, "svc", s.service_routing_accuracy); }
}
console.log("config".padEnd(22), "answer", "handoff", "falseAns", "guard", "overall", "cited", "svcRoute");
for (const c of results.configs) {
  const s = c.summary;
  console.log(c.id.padEnd(22), String(s.answer_accuracy).padEnd(6), String(s.handoff_accuracy).padEnd(7), String(s.false_answer_rate).padEnd(8),
    String(s.guard_accuracy).padEnd(5), String(s.overall_accuracy).padEnd(7), String(s.citation_rate).padEnd(5), s.service_routing_accuracy);
}
const full = results.configs.find((c) => c.id === "cards");
const showSplits = (process.env.SHOW || "dev,heldout").split(",");
for (const r of full.rows.filter((r) => !r.correct && showSplits.includes(r.split))) console.log("MISS", r.split, r.id, r.expect, "->", r.route, r.service, r.intent, "|", r.q, "|", r.answer.slice(0, 140).replace(/\n/g, " "));
