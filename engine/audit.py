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
}
SKIP = {("immunizations", "processing_time")}  # not a meaningful question for a shot clinic
PHONE_RE = re.compile(r"\b(?:1-)?(\d{3})[-.\s](\d{3})[-.\s](\d{4})\b")


def n(s: str) -> str:
    s = s.replace("’", "'").replace("–", "-").replace("—", "-").replace(" ", " ")
    return re.sub(r"\s+", " ", s).strip().lower()


def load_pages():
    return [json.loads(l) for l in (DATA / "pages.jsonl").read_text().splitlines() if l.strip()]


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
        for l in fb.read_text().splitlines():
            f = json.loads(l)
            if f.get("rating") in ("wrong", "wrong_source") or f.get("route") == "handoff":
                out.append({"question": f.get("question"), "service": f.get("service"), "intent": f.get("intent"), "source": f"feedback: {f.get('rating')}"})
    return out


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
    L += ["## Conflicts (same fact, different values)", ""]
    for c in r["conflicts"]:
        L.append(f"### {c['title']}  ({c['service']})")
        for s in c["sides"]:
            L.append(f"- “{s['quote']}” — [{s['page']}]({s['url']}){'' if s['verified'] else ' (quote not re-verified this crawl)'}")
        L.append(f"- Why it matters: {c['impact']}")
        L.append("")
    L += ["## Gaps (fields residents ask about that no page answers)", ""]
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
