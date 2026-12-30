// Loads the knowledge base (cards + chunks) from disk for Node scripts.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export function loadKB() {
  const cards = JSON.parse(readFileSync(join(ROOT, "cards", "cards.json"), "utf8"));
  const chunks = readFileSync(join(ROOT, "data", "chunks.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l))
    // navigation-only sidebar chunks add noise to retrieval
    .filter((c) => c.path[c.path.length - 1] !== "Sidebar");
  // A field whose quote no longer matches its page is not served until staff re-check it.
  let cites = [];
  try { cites = JSON.parse(readFileSync(join(ROOT, "data", "card_citations.json"), "utf8")); } catch {}
  const bad = new Set(cites.filter((x) => !x.verified).map((x) => `${x.card}.${x.field}`));
  for (const c of cards) {
    for (const f of Object.keys(c.fields)) if (bad.has(`${c.id}.${f}`)) { c.fields[f] = null; (c.gap_reasons ||= {})[f] = "Paused: the quoted text no longer appears on the source page."; }
    if (bad.has(`${c.id}.notice`)) c.notice = null;
    if (c.sites) c.sites = c.sites.filter((_, i) => !bad.has(`${c.id}.site:${i}`));
  }
  const general = cards.find((c) => c.id === "general");
  const matcher = JSON.parse(readFileSync(join(ROOT, "data", "matcher.json"), "utf8"));
  return { matcher, cards: cards.filter((c) => c.id !== "general").concat([general]), chunks, generalContact: general.handoff, closures: general.closures || [] };
}

export { ROOT };
