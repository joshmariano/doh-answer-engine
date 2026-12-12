"""Staff review list after a refresh: which cited pages changed since the last
crawl, which card fields quote them, and which quotes no longer match.
Prints Markdown (one "- " line per item) for the weekly-refresh issue.

Usage: python -m engine.review_changes
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    changes = json.loads((ROOT / "data" / "changes.json").read_text())
    cards = json.loads((ROOT / "cards" / "cards.json").read_text())
    cites = json.loads((ROOT / "data" / "card_citations.json").read_text())
    by_source = {}
    for c in cards:
        for field, f in list(c["fields"].items()) + ([("notice", c["notice"])] if c.get("notice") else []):
            if f:
                by_source.setdefault(f["source"], []).append(f"{c['id']}.{field}")
    print(f"# Weekly refresh review ({changes.get('generated_at', '')[:10]})\n")
    broken = [x for x in cites if not x["verified"]]
    if broken:
        print("## Quotes that no longer match their page (answers paused until fixed)\n")
        for x in broken:
            print(f"- `{x['card']}.{x['field']}`: {x['source']}")
        print()
    changed = [u for u in changes.get("changed", []) + changes.get("removed", []) if u in by_source]
    if changed:
        print("## Cited pages whose text changed (check the card still says the same thing)\n")
        for u in changed:
            print(f"- {u} (used by {', '.join(by_source[u])})")
        print()
    new = changes.get("new", [])
    if new and len(new) < 40:
        print("## New pages found (may deserve a card)\n")
        for u in new:
            print(f"- {u}")
    if not (broken or changed):
        print("No cited page changed and every quote still matches.")


if __name__ == "__main__":
    main()
