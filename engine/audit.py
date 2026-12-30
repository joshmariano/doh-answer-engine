"""Staff audit report: gaps, conflicts, staleness, unanswered questions.

Regenerated after every crawl. Inputs: data/pages.jsonl, cards/cards.json,
cards/conflicts.json (hand-confirmed conflicts, each quote re-verified here),
evals/results/latest.json and data/feedback.jsonl (if present).
Outputs: data/audit.json and data/audit.md.

Usage: python -m engine.audit
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

FIELD_LABEL = {
    "eligibility": "Who can get it", "documents": "What to bring", "fee": "Cost", "location": "Where", "hours": "Hours",
    "phone": "Phone", "appointment": "Appointment / walk-in policy", "processing_time": "Processing time",
    "how_to": "How to do it", "languages": "Language help", "mailing_address": "Mailing address",
}
# Fields that resident questions actually hit for each card; other blanks are not findings.
RELEVANT = {
    "general": [],
    "travel_vaccines": [],
    "locations": [],
    # Round 3 cards: only the gaps residents actually ask about.
    "tb_clinic": ["fee", "appointment", "documents"],
    "rabies_bites": ["fee", "location"],
    "sanitary_nuisance": ["processing_time"],
    "hiv_care": ["documents", "appointment"],
    "parent_classes": ["phone", "hours"],
    "disease_reporting": ["processing_time"],
    "sharps_disposal": ["hours"],
    "tattoo_piercing": ["how_to", "fee"],
    "food_hygiene": ["how_to"],
    "indoor_air": [],
    "breast_cervical_screening": ["phone"],
    "refugee_health": [],
}
SKIP = {("immunizations", "processing_time")}  # not a meaningful question for a shot clinic
PHONE_RE = re.compile(r"\b(?:1-)?(\d{3})[-.\s](\d{3})[-.\s](\d{4})\b")


def n(s: str) -> str:
    s = s.replace("’", "'").replace("–", "-").replace("—", "-").replace(" ", " ")
    return re.sub(r"\s+", " ", s).strip().lower()


def load_pages():
    return [json.loads(l) for l in (DATA / "pages.jsonl").read_text().split("\n") if l.strip()]


def pdf_date(meta: dict | None) -> str | None:
    d = (meta or {}).get("modDate") or (meta or {}).get("creationDate") or ""
    m = re.match(r"D:(\d{4})(\d{2})(\d{2})", d)
    return f"{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else None


def gaps(cards):
    out = []
    for c in cards:
        relevant = RELEVANT.get(c["id"])
        for f, v in c["fields"].items():
            if v:
                # Published somewhere, but not on the page where residents look for it.
                if c.get("buried", {}).get(f):
                    out.append({"service": c["name"], "card": c["id"], "area": c["area"], "field": f, "label": FIELD_LABEL.get(f, f),
                                "why": c["buried"][f], "priority": "high", "buried": True})
                continue
            if (relevant is not None and f not in relevant) or (c["id"], f) in SKIP:
                continue
            reason = c.get("gap_reasons", {}).get(f)
            if reason is None and f in ("languages", "processing_time", "appointment") and c["area"] == "environmental_health":
                continue  # low-value blanks for permit programs; keep the list readable
            out.append({"service": c["name"], "card": c["id"], "area": c["area"], "field": f, "label": FIELD_LABEL.get(f, f),
                        "why": reason or f"No crawled page states the {FIELD_LABEL.get(f, f).lower()}.",
                        "priority": "high" if reason else "normal"})
        if c.get("gap_reasons", {}).get("_page"):
            out.append({"service": c["name"], "card": c["id"], "area": c["area"], "field": "_page", "label": "Page structure",
                        "why": c["gap_reasons"]["_page"], "priority": "high"})
    out.sort(key=lambda g: (g["priority"] != "high", g["area"], g["card"]))
    return out


def conflicts(pages_by_url):
    raw = json.loads((ROOT / "cards" / "conflicts.json").read_text())
    out = []
    for c in raw:
        sides = []
        for s in c["sides"]:
            text = pages_by_url.get(s["url"], {}).get("text", "")
            sides.append({**s, "verified": n(s["quote"]) in n(text)})
        out.append({**c, "sides": sides, "all_verified": all(s["verified"] for s in sides)})
    return out


def phone_inventory(pages):
    inv = defaultdict(set)
    for p in pages:
        if p.get("status") != 200 or p.get("doc_type") != "html":
            continue
        for m in PHONE_RE.finditer(p.get("text", "")):
            inv["-".join(m.groups())].add(p["url"])
    return sorted(({"phone": k, "pages": sorted(v), "count": len(v)} for k, v in inv.items()), key=lambda x: -x["count"])


def staleness(pages):
    out = []
    today = datetime.now(timezone.utc).date()
    for p in pages:
        url = p["url"]
        if p.get("status") != 200:
            if p.get("probe"):
                out.append({"type": "legacy_url_gone", "severity": "info", "url": url,
                            "detail": f"Old URL tree returns {p.get('status')}: the parallel pre-migration path is no longer live (good)."})
            elif p.get("status") is None:
                out.append({"type": "fetch_failed", "severity": "info", "url": url,
                            "detail": "Could not be fetched during the crawl (timeout or connection error); re-checked next run."})
            else:
                out.append({"type": "broken_link", "severity": "high", "url": url,
                            "detail": f"Linked from {p.get('discovered_via') or 'a seed page'} but returns HTTP {p.get('status')}."})
            continue
        if p.get("doc_type") == "pdf":
            d = pdf_date(p.get("pdf_meta"))
            name = url.rsplit("/", 1)[-1]
            yr = re.findall(r"(?<![\dA-Za-z]-)(?<![\dA-Za-z])(20\d\d|19\d\d)(?!\d)", name)
            state = "orange.floridahealth.gov" not in url
            if d and (today.year - int(d[:4])) >= 3:
                out.append({"type": "old_document", "severity": "low" if state else "medium", "url": url,
                            "detail": f"PDF last modified {d} ({today.year - int(d[:4])} years old)" + (f"; filename references {', '.join(yr)}" if yr else "") + (" (state-hosted form; may simply be the current official revision)." if state else ".")})
            elif yr and min(int(y) for y in yr) <= today.year - 3:
                out.append({"type": "old_document", "severity": "low", "url": url, "detail": f"Filename references {', '.join(yr)}."})
        for b in p.get("banners", []):
            if re.search(r"\b(december|january)\b", b, re.I) and not re.search(r"\b20\d\d\b", b):
                out.append({"type": "banner_no_year", "severity": "low", "url": url, "detail": f"Site-wide banner has dates without a year: “{b[:110]}”"})
                break
        t = p.get("text", "")
        m = re.search(r"temporarily closed[^.\n]*", t, re.I)
        if m:
            out.append({"type": "open_ended_closure", "severity": "medium", "url": url,
                        "detail": f"“{m.group(0).strip()}” with no dates or reopening estimate."})
    # banner: collapse to one finding listing how many pages carry it
    banners = [s for s in out if s["type"] == "banner_no_year"]
    if banners:
        out = [s for s in out if s["type"] != "banner_no_year"]
        out.append({**banners[0], "url": banners[0]["url"], "detail": banners[0]["detail"] + f" Shown on {len(banners)} crawled pages; the homepage news item does include 2027."})
    sev = {"high": 0, "medium": 1, "low": 2, "info": 3}
    return sorted(out, key=lambda s: sev[s["severity"]])


def unanswered():
    out = []
    latest = ROOT / "evals" / "results" / "latest.json"
    if latest.exists():
        res = json.loads(latest.read_text())
        full = next(c for c in res["configs"] if c["id"] == "cards")
        for r in full["rows"]:
            if r["route"] == "handoff" and r["category"] != "adversarial":
                out.append({"question": r["q"], "service": r["service"], "intent": r["intent"], "source": "eval set"})
    fb = DATA / "feedback.jsonl"
    if fb.exists():
        for l in filter(str.strip, fb.read_text().split("\n")):
            f = json.loads(l)
            if f.get("rating") in ("wrong", "wrong_source") or f.get("route") == "handoff":
                out.append({"question": f.get("question"), "service": f.get("service"), "intent": f.get("intent"), "source": f"feedback: {f.get('rating')}"})
    return out


def short_name(service):
    """Service name for use at the start of a sentence: no parenthetical."""
    name = service.split(" (")[0]
    if name.startswith("Report "):
        return "Reporting " + name[7:]
    return "The " + name if name.lower().endswith("clinic") else name


def fix_list(report):
    """One prioritized, copy-ready list for the web/communications team."""
    fixes = json.loads((ROOT / "cards" / "fixes.json").read_text())
    asked = defaultdict(int)
    for u in report["unanswered"]:
        if u.get("service"):
            asked[u["service"]] += 1
    items = []
    for c in report["conflicts"]:
        items.append({"kind": "conflict", "priority": 1, "service": c["service"], "title": c["title"], "why": c["impact"],
                      "fix": c.get("suggested_fix", ""), "pages": sorted({s["url"] for s in c["sides"]})})
    for g in report["gaps"]:
        key = f"{g['card']}.{g['field']}"
        if key not in fixes:
            continue
        items.append({"kind": "gap", "priority": 2 if g["priority"] == "high" else 3, "service": g["service"], "title": f"{g['service']}: add {g['label'].lower()}",
                      "why": g["why"] + (f" {short_name(g['service'])} came up {asked[g['card']]}x in my unanswered test questions." if asked.get(g["card"]) else ""), "fix": fixes[key], "pages": []})
    old = [s for s in report["staleness"] if s["type"] == "old_document" and s["severity"] == "medium"]
    if old:
        items.append({"kind": "old_document", "priority": 2, "service": "", "title": f"{len(old)} posted PDFs are 3+ years old",
                      "why": "Old versions of forms and reports get printed and mailed in. Oldest: " + "; ".join(
                          s["url"].rsplit("/", 1)[-1] + " (" + s["detail"].split("modified ")[1][:4] + ")" for s in sorted(old, key=lambda s: s["detail"].split("modified ")[1][:10])[:5]) + ".",
                      "fix": "For each file: replace with the current version, or confirm it is current and re-save it so its date reflects that. Retire data reports that are superseded.",
                      "pages": [s["url"] for s in old]})
    for s in report["staleness"]:
        if s["type"] == "old_document":
            continue
        if s["severity"] in ("high", "medium"):
            fix = {"broken_link": "Fix or remove the link (the file returns 404).",
                   "old_document": "Replace with the current version of the form, or confirm it is still current and update the file name.",
                   "open_ended_closure": "Add dates or an expected reopening, and where to go meanwhile."}.get(s["type"], "Review.")
            items.append({"kind": s["type"], "priority": 1 if s["severity"] == "high" else 2, "service": "", "title": s["type"].replace("_", " ").capitalize(),
                          "why": s["detail"], "fix": fix, "pages": [s["url"]]})
    items.sort(key=lambda x: x["priority"])
    for i, x in enumerate(items):
        x["n"] = i + 1
    return items


def main():
    pages = load_pages()
    by_url = {p["url"]: p for p in pages}
    cards = json.loads((ROOT / "cards" / "cards.json").read_text())
    report = {
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "crawl": {"documents": len(pages), "ok": sum(1 for p in pages if p.get("status") == 200),
                  "crawled_at": max((p.get("fetched_at") or "" for p in pages), default=None)},
        "gaps": gaps(cards),
        "conflicts": conflicts(by_url),
        "staleness": staleness(pages),
        "phones": phone_inventory(pages),
        "unanswered": unanswered(),
    }
    report["fix_list"] = fix_list(report)
    changes = DATA / "changes.json"
    if changes.exists():
        report["changes"] = json.loads(changes.read_text())
    (DATA / "audit.json").write_text(json.dumps(report, indent=1, ensure_ascii=False))
    (DATA / "audit.md").write_text(to_md(report))
    print(f"gaps={len(report['gaps'])} conflicts={len(report['conflicts'])} staleness={len(report['staleness'])} "
          f"phones={len(report['phones'])} unanswered={len(report['unanswered'])}")


def to_md(r):
    L = [f"# DOH-Orange public-page audit", "",
         f"_Generated {r['generated_at']} from {r['crawl']['ok']} public documents. Unofficial prototype; public pages only._", ""]
    L += ["## Fix list (priority order, copy-ready)", ""]
    for x in r.get("fix_list", []):
        L.append(f"{x['n']}. **{x['title']}** — {x['why']}  \n   _Suggested fix:_ {x['fix']}")
    L += ["", "## Conflicts (same fact, different values)", ""]
    for c in r["conflicts"]:
        L.append(f"### {c['title']}  ({c['service']})")
        for s in c["sides"]:
            L.append(f"- “{s['quote']}” — [{s['page']}]({s['url']}){'' if s['verified'] else ' (quote not re-verified this crawl)'}")
        L.append(f"- Why it matters: {c['impact']}")
        L.append("")
    L += ["## Gaps (facts residents ask about that no page answers, or that are only in a PDF or on another site)", ""]
    for g in r["gaps"]:
        L.append(f"- **{g['service']} → {g['label']}**: {g['why']}")
    L += ["", "## Staleness and broken links", ""]
    for s in r["staleness"]:
        L.append(f"- [{s['severity']}] {s['type'].replace('_', ' ')}: {s['detail']} ({s['url']})")
    L += ["", "## Phone numbers on the public pages", ""]
    for p in r["phones"]:
        L.append(f"- {p['phone']}: {p['count']} page(s)")
    L += ["", "## Unanswered questions", ""]
    for u in r["unanswered"]:
        L.append(f"- {u['question']} ({u['service'] or 'no service matched'}, {u['source']})")
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    main()
