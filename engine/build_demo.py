"""Builds web/index.html: one self-contained file (styles, page code, engine, cards,
chunks, audit and eval results inlined). Open it in any browser; no server, no accounts.

Page source: web/template.html (markup), web/styles.css, web/strings.js (words, both
languages) and web/app.js (behaviour).

Usage: python -m engine.build_demo
"""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


URGENT = {"guard:emergency", "guard:crisis", "guard:safety"}


def docs():
    """The 176 readable documents, in crawl order: [url, title, words, day fetched]."""
    out = []
    for line in (ROOT / "data" / "pages.jsonl").read_text().split("\n"):
        p = json.loads(line) if line.strip() else {}
        if p.get("status") == 200:
            title = re.sub(r" - Florida Department of Health.*$", "", p.get("title") or p["url"].rsplit("/", 1)[-1])
            out.append([p["url"], title, len((p.get("text") or "").split()), p["fetched_at"][:10]])
    return out


def first_run(name, split):
    """First-run results as published, question by question, for this tool and plain keyword search."""
    configs = {c["id"]: [r for r in c["rows"] if r["split"] == split]
               for c in json.loads((ROOT / "evals" / "results" / name).read_text())["configs"]}
    rows = []
    for mine, kw in zip(configs["cards"], configs["keyword_rag"], strict=True):
        assert mine["id"] == kw["id"]
        # Urgent messages are counted, but their wording is not shown in the page.
        hide = mine["expect"] in URGENT
        rows.append({"q": None if hide else mine["q"], "expect": mine["expect"],
                     "ok": int(mine["correct"]), "a": None if hide else mine["answer"],
                     "kwOk": int(kw["correct"]), "kwA": None if hide else kw["answer"]})
    return rows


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
    web = lambda name: (ROOT / "web" / name).read_text()
    runs = {"blind": first_run("blind_v3_first_run.json", "blind"), "citizen": first_run("citizen_v4_first_run.json", "citizen")}
    out = (tpl.replace("/*CSS*/", web("styles.css"))
              .replace("/*STRINGS*/", web("strings.js"))
              .replace("/*APP*/", web("app.js"))
              .replace("/*FONT*/", font)
              .replace("/*DOCS*/null", safe(json.dumps(docs(), ensure_ascii=False)))
              .replace("/*FIRSTRUNS*/null", safe(json.dumps(runs, ensure_ascii=False)))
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
