"""Builds web/index.html: one self-contained file (engine + cards + chunks + audit
+ eval results inlined). Open it in any browser; no server, no accounts.

Usage: python -m engine.build_demo
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def main():
    tpl = (ROOT / "web" / "template.html").read_text()
    engine = (ROOT / "engine" / "answer.mjs").read_text()
    engine = re.sub(r"^export\s+", "", engine, flags=re.M)
    cards = (ROOT / "cards" / "cards.json").read_text()
    chunks = [json.loads(l) for l in (ROOT / "data" / "chunks.jsonl").read_text().splitlines() if l.strip()]
    chunks = [{k: c[k] for k in ("id", "url", "title", "path", "text", "services")} for c in chunks if c["path"][-1] != "Sidebar"]
    audit = (ROOT / "data" / "audit.json").read_text()
    evals = json.loads((ROOT / "evals" / "results" / "latest.json").read_text())
    safe = lambda s: s.replace("</", "<\\/")
    out = (tpl.replace("/*CARDS*/null", safe(cards))
              .replace("/*CHUNKS*/null", safe(json.dumps(chunks, ensure_ascii=False)))
              .replace("/*AUDIT*/null", safe(audit))
              .replace("/*EVALS*/null", safe(json.dumps(evals, ensure_ascii=False)))
              .replace("/*ENGINE*/", safe(engine)))
    (ROOT / "web" / "index.html").write_text(out)
    print(f"web/index.html {len(out)//1024} KB")


if __name__ == "__main__":
    main()
