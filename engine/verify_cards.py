"""Citation check for service cards: every filled field's quote must appear
verbatim (whitespace-normalized) in the crawled text of its source URL.

Usage: python -m engine.verify_cards [--strict]   (--strict: exit code 1 on any failure)
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def n(s: str) -> str:
    s = s.replace("’", "'").replace("–", "-").replace("—", "-").replace(" ", " ")
    return re.sub(r"\s+", " ", s).strip().lower()


def main():
    pages = {}
    for l in filter(str.strip, (ROOT / "data" / "pages.jsonl").read_text().split("\n")):
        r = json.loads(l)
        if r.get("status") == 200:
            pages[r["url"]] = n(r.get("text", ""))
    cards = json.loads((ROOT / "cards" / "cards.json").read_text())
    ok = bad = gaps = 0
    report = []
    for c in cards:
        extra = [(f"site:{i}", x) for i, x in enumerate(c.get("sites", []))]
        for field, f in list(c["fields"].items()) + ([("notice", c["notice"])] if c.get("notice") else []) + extra:
            if not f:
                gaps += 1
                continue
            src = pages.get(f["source"])
            found = src is not None and n(f["quote"]) in src
            report.append({"card": c["id"], "field": field, "source": f["source"], "verified": found})
            if found:
                ok += 1
            else:
                bad += 1
                print(f"UNVERIFIED {c['id']}.{field}: {f['quote'][:80]!r} not in {f['source']}", file=sys.stderr)
    (ROOT / "data" / "card_citations.json").write_text(json.dumps(report, indent=1))
    print(f"{ok} citations verified, {bad} failed, {gaps} gap fields")
    sys.exit(1 if bad and "--strict" in sys.argv else 0)


if __name__ == "__main__":
    main()
