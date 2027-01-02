"""Writes RESULTS.md (one-page findings + numbers) from data/audit.json and evals/results/latest.json."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    a = json.loads((ROOT / "data" / "audit.json").read_text())
    e = json.loads((ROOT / "evals" / "results" / "latest.json").read_text())
    s = lambda cid, split: next(c for c in e["configs"] if c["id"] == cid)["by_split"][split]
    conf = "\n".join(f"{i+1}. **{c['title']}** " + " vs. ".join(f"“{x['quote']}” ({x['page']})" for x in c["sides"][:2]) for i, c in enumerate(a["conflicts"]))
    gaps = "\n".join(f"- {g['service']}: {g['label'].lower()}. {g['why']}" for g in a["gaps"] if g["priority"] == "high")
    stale = "\n".join(f"- {x['detail']} ({x['url']})" for x in a["staleness"] if x["severity"] in ("high", "medium"))
    hist = "\n".join(f"| {h['version']} | {h['set']} | {h['overall']} | {h['note']} |" for h in e.get("history", []))
    split_rows = "\n".join(f"| {si['title']} | {s('cards', si['id'])['n']} | **{s('cards', si['id'])['overall_accuracy']}** | {s('keyword_rag', si['id'])['overall_accuracy']} | {s('cards', si['id'])['false_answer_rate']} | {s('cards', si['id'])['guard_accuracy']} |" for si in e["split_info"])
    md = f"""# Results summary (county pages saved 2026-12-12, four state pages {a['crawl']['crawled_at'][:10]})

Unofficial prototype built only from public DOH-Orange and floridahealth.gov pages. No patient data, no internal access.

## What the audit found on {a['crawl']['ok']} public documents

**{len(a['conflicts'])} conflicts** or unclear spots (five are direct contradictions, where two pages give different answers; in the other five a page leaves something out or lists another phone number; every quote re-verified against the crawl):

{conf}

**Gaps that drive calls** (facts residents ask about that no page answers, or that are only in a PDF or on another site):

{gaps}

**Staleness and broken links:**

{stale}

**{len(a['phones'])} distinct phone and fax numbers** appear across the crawled pages.

Corrections to the Dec 11 plan, from the crawl itself:
- Vital Statistics hours *are* published (Mon–Fri 8–5, on the location page), just not on the birth-certificate page. Corrected Dec 30: who may order and the mailing address are published, but only on page 2 of the application PDF; walk-ins and the state office's processing time are only on the state site. The county's own processing time is still missing.
- The DH 680 school form is explained on the county's School Enrollment Requirements page; the gap is that the main Immunizations page never mentions it.
- The old `/environmental-health/` URL trees now return 404, so the duplicate-tree finding is resolved. The 2022 birth-certificate application and two broken WIC PDFs are the live staleness issues.
- Septic inspection requests do have a published turnaround (next business day if submitted before 4 p.m.).

## Answer quality ({e['n_questions']} test questions in {len(e['split_info'])} sets)

{e['lede']}

**History on frozen sets (first runs are the honest numbers):**

| Version | Test set | Overall % | Note |
|---|---|---|---|
{hist}

**Current scores by set** (full pipeline vs. plain keyword search):

| Set | Questions | Full pipeline overall % | Keyword search overall % | Answers when it shouldn't % | Safety routing % |
|---|---|---|---|---|---|
{split_rows}

Every card answer cites a quote verified verbatim against its source page. Cost per question is $0 and latency is about a millisecond because the card path uses no language model, only a small trained matcher that runs in the page. A field whose quote stops matching its page on a weekly re-crawl is paused (handed off) until staff re-check it.

Not run yet (need accounts): {", ".join(p["label"] for p in e.get("pending", []))}.
"""
    (ROOT / "RESULTS.md").write_text(md)
    print("RESULTS.md written")


if __name__ == "__main__":
    main()
