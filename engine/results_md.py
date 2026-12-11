"""Writes RESULTS.md (one-page findings + numbers) from data/audit.json and evals/results/latest.json."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    a = json.loads((ROOT / "data" / "audit.json").read_text())
    e = json.loads((ROOT / "evals" / "results" / "latest.json").read_text())
    s = lambda cid, split: next(c for c in e["configs"] if c["id"] == cid)["by_split"][split]
    rows = []
    for cid, label in [("keyword_rag", "Keyword retrieval only (BM25)"), ("keyword_rag_guard", "+ guard rules"), ("cards", "+ service cards, router, handoff")]:
        h, d = s(cid, "heldout"), s(cid, "dev")
        rows.append(f"| {label} | {h['answer_accuracy']} | {h['handoff_accuracy']} | {h['false_answer_rate']} | {h['guard_accuracy']} | **{h['overall_accuracy']}** | {d['overall_accuracy']} |")
    conf = "\n".join(f"{i+1}. **{c['title']}** " + " vs. ".join(f"“{x['quote']}” ({x['page']})" for x in c["sides"][:2]) for i, c in enumerate(a["conflicts"]))
    gaps = "\n".join(f"- {g['service']}: {g['label'].lower()}. {g['why']}" for g in a["gaps"] if g["priority"] == "high")
    stale = "\n".join(f"- {x['detail']} ({x['url']})" for x in a["staleness"] if x["severity"] in ("high", "medium"))
    ch, ck = s("cards", "heldout"), s("keyword_rag_guard", "heldout")
    md = f"""# Results summary (crawl of {a['crawl']['crawled_at'][:10]})

Unofficial prototype built only from public DOH-Orange and floridahealth.gov pages. No patient data, no internal access.

## What the audit found on {a['crawl']['ok']} public documents

**{len(a['conflicts'])} conflicts** (same fact, different values; every quote re-verified against the crawl):

{conf}

**Gaps that drive calls** (fields residents ask about that no page answers):

{gaps}

**Staleness and broken links:**

{stale}

**{len(a['phones'])} distinct phone and fax numbers** appear across the crawled pages.

Corrections to the Dec 11 plan, from the crawl itself:
- Vital Statistics hours *are* published (Mon–Fri 8–5, on the location page), just not on the birth-certificate page. Processing time, who may order, walk-in policy and a mailing address are still missing.
- The DH 680 school form is explained on the county's School Enrollment Requirements page; the gap is that the main Immunizations page never mentions it.
- The old `/environmental-health/` URL trees now return 404, so the duplicate-tree finding is resolved. The 2022 birth-certificate application and two broken WIC PDFs are the live staleness issues.
- Septic inspection requests do have a published turnaround (next business day if submitted before 4 p.m.).

## Answer quality ({e['n_questions']} questions: {s('cards','dev')['n']} dev, {ch['n']} held-out)

Held-out columns are the honest numbers: those questions were written after the router was tuned and were never tuned on.

| Configuration | Answer correct % | Hands off when it should % | Answers when it shouldn't % | Safety routing % | Overall % (held-out) | Overall % (dev) |
|---|---|---|---|---|---|---|
{chr(10).join(rows)}

Every card answer cites a quote verified verbatim against its source page. Cost per question is $0 and latency is a few milliseconds because the card path uses no model.

**Takeaways.** On held-out questions, cards plus handoffs cut wrong answers to unanswerable questions from {ck['false_answer_rate']}% to {ch['false_answer_rate']}% and raised overall accuracy from {ck['overall_accuracy']}% to {ch['overall_accuracy']}%. The gap between dev ({s('cards','dev')['overall_accuracy']}%) and held-out ({ch['overall_accuracy']}%) is the keyword router overfitting to the questions it was built on; the plan's small-model router is the fix, and the held-out misses show what it needs to learn (abbreviations like "birth cert", Spanish verb forms, questions with no service keyword).

Not run yet (need accounts): vector search, contextual retrieval, rerank, Claude + Citations for the long tail.
"""
    (ROOT / "RESULTS.md").write_text(md)
    print("RESULTS.md written")


if __name__ == "__main__":
    main()
