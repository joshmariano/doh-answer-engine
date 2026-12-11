// Ask from the command line.  node engine/ask.mjs "How much is a birth certificate?"
// Add --llm to let Claude answer long-tail questions from retrieved chunks (needs credentials).
import { answer, BM25 } from "./answer.mjs";
import { loadKB } from "./kb.mjs";

const args = process.argv.slice(2);
const useLLM = args.includes("--llm");
const q = args.filter((a) => a !== "--llm").join(" ");
if (!q) { console.error('usage: node engine/ask.mjs [--llm] "question"'); process.exit(1); }
const kb = loadKB();
const r = answer(q, kb);
if (useLLM && (r.route === "retrieval" || (r.route === "handoff" && r.gap?.unanswered))) {
  const { llmAnswer } = await import("./llm.mjs");
  const bm25 = kb.bm25 || new BM25(kb.chunks);
  const out = await llmAnswer(q, bm25.search(q, 5), { lang: r.lang });
  if (out.text) Object.assign(r, { route: "llm", text: out.text, citations: out.citations, model: out.model });
}
console.log(JSON.stringify(r, null, 2));
