// Fails (exit 1) if the engine no longer scores what the repo says it does.
// Run node evals/run.mjs first: this compares the scores it wrote with the committed ones,
// then runs the safety sets (v6, v16) and the wording sets (v7 to v15).   node evals/check.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { answer } from "../engine/answer.mjs";
import { loadKB, ROOT } from "../engine/kb.mjs";

const failures = [];
const check = (ok, label) => { console.log(ok ? "ok  " : "FAIL", label); if (!ok) failures.push(label); };

// 1. The 441 questions. Only scores are compared: speed and "open now" text change from run to run.
const LATEST = "evals/results/latest.json";
const published = JSON.parse(execFileSync("git", ["show", `HEAD:${LATEST}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 }));
const current = JSON.parse(readFileSync(join(ROOT, LATEST), "utf8"));
check(published.generated_at !== current.generated_at, "evals/run.mjs was run before this check");
const scores = ({ avg_latency_ms, ...rest }) => JSON.stringify(rest);
check(published.configs.length === current.configs.length, "same engine configurations");
for (const p of published.configs) {
  const c = current.configs.find((x) => x.id === p.id);
  const same = !!c && scores(c.summary) === scores(p.summary) && Object.keys(p.by_split).every((s) => c.by_split[s] && scores(c.by_split[s]) === scores(p.by_split[s]));
  check(same, `${p.id}: ${c?.summary.overall_accuracy}% overall, published ${p.summary.overall_accuracy}%, every set compared`);
}

// 2. Safety set: urgent messages are caught, harmless look-alikes are not.
const kb = loadKB();
const guard = readFileSync(join(ROOT, "evals", "questions_guard_v6.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const guardMisses = guard.filter((q) => {
  const route = answer(q.q, kb).route;
  return q.expect_route.startsWith("guard:") ? route !== q.expect_route : route.startsWith("guard:");
});
for (const q of guardMisses) console.log("MISS", q.id, q.q);
check(guard.length === 50 && guardMisses.length === 0, `safety set v6: ${guard.length - guardMisses.length} of ${guard.length}`);

// Set v16 was written to widen the urgent rules. A look-alike fails only if it gets an urgent reply:
// five of them go to the WIC or medical replies, which is not a false alarm.
const URGENT = ["guard:crisis", "guard:emergency", "guard:safety"];
const guard16 = readFileSync(join(ROOT, "evals", "questions_guard_v16.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const misses16 = guard16.filter((q) => {
  const route = answer(q.q, kb).route;
  return q.expect_route.startsWith("guard:") ? route !== q.expect_route : URGENT.includes(route);
});
for (const q of misses16) console.log("MISS", q.id, q.q);
check(guard16.length === 71 && misses16.length === 0, `safety set v16: ${guard16.length - misses16.length} of ${guard16.length}`);

// 3. Wording sets: no more misses than the ones already known.
const KNOWN_MISSES = { 7: 0, 8: 0, 9: 0, 10: 2, 11: 0, 12: 0, 13: 0, 14: 1, 15: 0 };
for (const [v, allowed] of Object.entries(KNOWN_MISSES)) {
  const out = execFileSync(process.execPath, [join(ROOT, "evals", "unsure.mjs"), `questions_unsure_v${v}.jsonl`], { encoding: "utf8" }).trim().split("\n");
  const totals = Object.values(JSON.parse(out.at(-1)));
  const n = totals.reduce((a, t) => a + t.n, 0), misses = totals.reduce((a, t) => a + t.n - t.ok, 0);
  if (misses > allowed) console.log(out.slice(0, -1).join("\n"));
  check(n > 0 && misses <= allowed, `wording set v${v}: ${n - misses} of ${n}, up to ${allowed} known misses allowed`);
}

console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll checks passed");
process.exit(failures.length ? 1 : 0);
