"""Builds web/index.html: one self-contained file (engine + cards + chunks + audit
+ eval results inlined). Open it in any browser; no server, no accounts.

Usage: python -m engine.build_demo
"""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    tpl = (ROOT / "web" / "template.html").read_text()
    engine = (ROOT / "engine" / "answer.mjs").read_text()
    engine = re.sub(r"^export\s+", "", engine, flags=re.M)
    cards = json.loads((ROOT / "cards" / "cards.json").read_text())
    # A field whose quote no longer matches its page is not served until staff re-check it.
    bad = {(x["card"], x["field"]) for x in json.loads((ROOT / "data" / "card_citations.json").read_text()) if not x["verified"]}
    for c in cards:
        for f in list(c["fields"]):
            if (c["id"], f) in bad:
                c["fields"][f] = None
                c.setdefault("gap_reasons", {})[f] = "Paused: the quoted text no longer appears on the source page."
        if (c["id"], "notice") in bad:
            c["notice"] = None
        if c.get("sites"):
            c["sites"] = [x for i, x in enumerate(c["sites"]) if (c["id"], f"site:{i}") not in bad]
    cards = json.dumps(cards, ensure_ascii=False)
    chunks = [json.loads(l) for l in (ROOT / "data" / "chunks.jsonl").read_text().split("\n") if l.strip()]
    chunks = [{k: c[k] for k in ("id", "url", "title", "path", "text", "services")} for c in chunks if c["path"][-1] != "Sidebar"]
    audit = (ROOT / "data" / "audit.json").read_text()
    evals = json.loads((ROOT / "evals" / "results" / "latest.json").read_text())
    safe = lambda s: s.replace("</", "<\\/")
    font = base64.b64encode((ROOT / "web" / "fonts" / "mona-sans-latin.woff2").read_bytes()).decode()
    out = (tpl.replace("/*FONT*/", font)
              .replace("/*CARDS*/null", safe(cards))
              .replace("/*CHUNKS*/null", safe(json.dumps(chunks, ensure_ascii=False)))
              .replace("/*AUDIT*/null", safe(audit))
              .replace("/*EVALS*/null", safe(json.dumps(evals, ensure_ascii=False)))
              .replace("/*MATCHER*/null", safe((ROOT / "data" / "matcher.json").read_text()))
              .replace("/*ENGINE*/", safe(engine)))
    (ROOT / "web" / "index.html").write_text(out)
    print(f"web/index.html {len(out)//1024} KB")


if __name__ == "__main__":
    main()
