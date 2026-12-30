// "Does it dead-end?" check. gap = the pages are silent on the exact fact; match = everyday wording that must reach the right service;
// refuse = not a service we cover, so it must not be answered from a card.   node evals/unsure.mjs [file] [-v]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answer } from "../engine/answer.mjs";
import { loadKB, ROOT } from "../engine/kb.mjs";
const args = process.argv.slice(2), verbose = args.includes("-v");
const file = args.find((a) => a !== "-v") || "questions_unsure_v7.jsonl";
const kb = loadKB(), tot = {};
for (const q of readFileSync(join(ROOT, "evals", file), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))) {
  const r = answer(q.q, kb);
  const right = r.service === q.service || (q.also || []).includes(r.service) || (r.options || []).some((o) => o.id === q.service);
  const answered = ["card", "retrieval", "clarify"].includes(r.route);
  // A handoff only helps if it is about the right service AND says something the pages do state.
  const ok = q.kind === "refuse" ? !answered : right && (answered || (r.citations || []).length > 0);
  // "button": not answered outright, but the right service is one tap away.
  const button = !ok && q.kind !== "refuse" && (r.options || r.also || []).some((o) => o.id === q.service);
  const t = (tot[q.kind] ||= { n: 0, ok: 0, button: 0 }); t.n++; t.ok += ok; t.button += button;
  if (!ok || verbose) console.log(ok ? "ok  " : button ? "BTN " : "MISS", q.id, q.kind, "want", q.service, "got", r.route, r.service, r.intent, "|", q.q, "|", r.text.slice(0, verbose ? 300 : 90).replace(/\n/g, " / "));
}
console.log(JSON.stringify(tot));
