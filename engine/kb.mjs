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
  const general = cards.find((c) => c.id === "general");
  return { cards: cards.filter((c) => c.id !== "general").concat([general]), chunks, generalContact: general.handoff, closures: general.closures || [] };
}

export { ROOT };
