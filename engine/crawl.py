"""[1] Crawler + change detector.

Fetches the public pages listed in config/sources.json, follows linked PDFs and
allowed state pages one hop, respects robots.txt (including Crawl-delay), and
writes:
  data/raw/<sha>.{html,pdf}   raw bytes
  data/pages.jsonl            one record per document (clean text + sections)
  data/changes.json           new / changed / removed vs. the previous crawl

Public pages only. No forms are submitted, nothing behind a login is touched.

Usage:  python -m engine.crawl [--delay SECONDS] [--max-docs N]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.robotparser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urldefrag, urlparse

import httpx
from bs4 import BeautifulSoup, NavigableString, Tag

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
RAW = DATA / "raw"
CONFIG = ROOT / "config" / "sources.json"


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def norm_url(u: str) -> str:
    u, _ = urldefrag(u)
    return u.strip()


# ---------------------------------------------------------------- HTML parsing
BLOCK_TAGS = {"p", "li", "td", "th", "dd", "dt", "summary", "address", "blockquote"}
HEAD_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6"}


def _text(el: Tag) -> str:
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()


def parse_html(html: str, url: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")
    for bad in soup(["script", "style", "noscript", "svg", "form", "iframe"]):
        bad.decompose()
    title = _text(soup.title) if soup.title else ""
    h1 = soup.find("h1")
    page_h1 = _text(h1) if h1 else title

    # Site-wide alert banner (e.g. holiday closures) lives outside <main>.
    banners = []
    # On this WordPress theme the banner is a bold strip right after </header>.
    hdr = soup.find("header")
    sib = hdr.find_next_sibling() if hdr else None
    if sib is not None and sib.name == "div" and "font-bold" in " ".join(sib.get("class", [])):
        t = _text(sib)
        if 10 < len(t) < 400:
            banners.append(t)

    main = soup.find("main") or soup.find(id="primary") or soup.body or soup
    # The right-hand "complementary" sidebar often carries the phone number and
    # location link for a page, so keep it as its own section.
    sidebar = soup.find("aside") or soup.find(attrs={"role": "complementary"})

    sections: list[dict] = []
    path: list[str] = [page_h1]
    buf: list[str] = []

    def flush():
        txt = "\n".join(b for b in buf if b).strip()
        if txt:
            sections.append({"path": list(path), "text": txt})
        buf.clear()

    def walk(node: Tag):
        for child in node.children:
            if isinstance(child, NavigableString):
                continue
            if not isinstance(child, Tag):
                continue
            name = child.name or ""
            if name in ("nav", "header", "footer") or child is sidebar:
                continue
            if name in HEAD_TAGS:
                flush()
                level = int(name[1])
                t = _text(child)
                if not t:
                    continue
                del path[max(1, level - 1):]
                path.append(t)
            elif name in BLOCK_TAGS:
                t = _text(child)
                if t:
                    buf.append(("- " if name == "li" else "") + t)
            elif name == "table":
                rows = []
                for tr in child.find_all("tr"):
                    cells = [_text(c) for c in tr.find_all(["td", "th"])]
                    if any(cells):
                        rows.append(" | ".join(cells))
                if rows:
                    buf.append("\n".join(rows))
            elif child.find(list(BLOCK_TAGS | HEAD_TAGS | {"table"})) is None:
                # Leaf container (e.g. an address link inside a <div>): keep its text.
                t = _text(child)
                if t and name not in ("button", "select", "option"):
                    buf.append(t)
            else:
                walk(child)

    walk(main)
    flush()
    if sidebar is not None:
        # Drop the sidebar's navigation menu; keep contact blocks (phone, location).
        side = BeautifulSoup(str(sidebar), "html.parser")
        for n in side.find_all("nav"):
            n.decompose()
        seen, lines = set(), []
        for x in side.find_all(["h2", "h3", "p", "a"]):
            t = _text(x)
            if t and t not in seen:
                seen.add(t)
                lines.append(t)
        st = "\n".join(lines)
        if st:
            sections.append({"path": [page_h1, "Sidebar"], "text": st})

    links = []
    for a in main.find_all("a", href=True) if hasattr(main, "find_all") else []:
        href = norm_url(urljoin(url, a["href"]))
        if href.startswith("http"):
            links.append({"url": href, "text": _text(a)})
    if sidebar is not None:
        for a in sidebar.find_all("a", href=True):
            href = norm_url(urljoin(url, a["href"]))
            if href.startswith("http"):
                links.append({"url": href, "text": _text(a)})

    text = "\n\n".join(
        ("## " + " > ".join(s["path"][1:]) + "\n" if len(s["path"]) > 1 else "") + s["text"]
        for s in sections
    )
    lang = "es" if re.search(r"\b(usted|certificado|solicitud)\b", text, re.I) else "en"
    return {
        "title": title,
        "h1": page_h1,
        "banners": banners,
        "sections": sections,
        "text": text,
        "links": links,
        "lang": lang,
    }


def parse_pdf(data: bytes) -> dict:
    import pymupdf  # PyMuPDF

    doc = pymupdf.open(stream=data, filetype="pdf")
    pages = [p.get_text("text") for p in doc]
    meta = doc.metadata or {}
    text = "\n\n".join(re.sub(r"[ \t]+", " ", t).strip() for t in pages)
    lang = "es" if re.search(r"\b(solicitud|nacimiento|usted)\b", text, re.I) else "en"
    return {
        "title": meta.get("title") or "",
        "h1": meta.get("title") or "",
        "banners": [],
        "sections": [{"path": [f"Page {i+1}"], "text": t.strip()} for i, t in enumerate(pages) if t.strip()],
        "text": text,
        "links": [],
        "lang": lang,
        "pdf_meta": {k: meta.get(k) for k in ("creationDate", "modDate", "producer", "author")},
        "page_count": len(pages),
    }


# ---------------------------------------------------------------- crawler
class Crawler:
    def __init__(self, cfg: dict, delay: float | None, max_docs: int):
        self.cfg = cfg
        self.client = httpx.Client(
            headers={"User-Agent": cfg["user_agent"]},
            follow_redirects=True,
            timeout=30,
        )
        self.robots: dict[str, urllib.robotparser.RobotFileParser] = {}
        self.last_hit: dict[str, float] = {}
        self.forced_delay = delay
        self.max_docs = max_docs
        self.records: dict[str, dict] = {}

    def _robots(self, host: str) -> urllib.robotparser.RobotFileParser:
        if host not in self.robots:
            rp = urllib.robotparser.RobotFileParser()
            try:
                r = self.client.get(f"https://{host}/robots.txt")
                rp.parse(r.text.splitlines())
            except Exception:
                rp.parse([])
            self.robots[host] = rp
        return self.robots[host]

    def _wait(self, host: str):
        rp = self._robots(host)
        delay = self.forced_delay
        if delay is None:
            delay = rp.crawl_delay(self.cfg["user_agent"]) or rp.crawl_delay("*") or 2
        gap = time.time() - self.last_hit.get(host, 0)
        if gap < delay:
            time.sleep(delay - gap)
        self.last_hit[host] = time.time()

    def fetch(self, url: str, services: list[str], via: str | None = None, probe=False):
        url = norm_url(url)
        if url in self.records:
            rec = self.records[url]
            for s in services:
                if s not in rec["services"]:
                    rec["services"].append(s)
            return rec
        if len(self.records) >= self.max_docs:
            return None
        host = urlparse(url).netloc
        if host not in self.cfg["allowed_hosts"]:
            return None
        if not self._robots(host).can_fetch(self.cfg["user_agent"], url):
            print(f"  robots.txt disallows {url}", file=sys.stderr)
            return None
        self._wait(host)
        print(f"GET {url}", file=sys.stderr)
        try:
            r = self.client.get(url)
        except Exception as e:  # network error: record it, keep going
            rec = {"url": url, "status": None, "error": str(e), "services": services, "fetched_at": now_iso()}
            self.records[url] = rec
            return rec
        ctype = r.headers.get("content-type", "").split(";")[0].strip()
        rec = {
            "url": url,
            "final_url": str(r.url),
            "status": r.status_code,
            "content_type": ctype,
            "last_modified": r.headers.get("last-modified"),
            "fetched_at": now_iso(),
            "services": list(services),
            "discovered_via": via,
            "probe": probe,
        }
        if r.status_code != 200:
            self.records[url] = rec
            return rec
        body = r.content
        rec["content_hash"] = sha(body)
        is_pdf = ctype == "application/pdf" or url.lower().endswith(".pdf")
        RAW.mkdir(parents=True, exist_ok=True)
        (RAW / f"{rec['content_hash'][:16]}.{'pdf' if is_pdf else 'html'}").write_bytes(body)
        try:
            parsed = parse_pdf(body) if is_pdf else parse_html(r.text, str(r.url))
        except Exception as e:
            parsed = {"text": "", "sections": [], "links": [], "parse_error": str(e)}
        rec["doc_type"] = "pdf" if is_pdf else "html"
        rec.update(parsed)
        rec["text_hash"] = sha(rec.get("text", "").encode())
        self.records[url] = rec
        return rec

    def run(self):
        services = self.cfg["services"]
        for svc, spec in services.items():
            for seed in spec["seeds"]:
                rec = self.fetch(seed, [svc])
                if not rec or rec.get("status") != 200:
                    continue
                # one hop: PDFs on allowed hosts, and allowed state-page prefixes
                pdfs = 0
                for link in rec.get("links", []):
                    u = link["url"]
                    h = urlparse(u).netloc
                    if u.lower().endswith(".pdf") and h in self.cfg["follow_pdf_hosts"]:
                        if pdfs < self.cfg["max_pdfs_per_page"]:
                            pdfs += 1
                            self.fetch(u, [svc], via=seed)
                    elif any(u.startswith(p) for p in spec.get("follow_prefixes", [])):
                        self.fetch(u, [svc], via=seed)
            for legacy in spec.get("probe_legacy", []):
                self.fetch(legacy, [svc], probe=True)
        # Whole-site pass: every page in the sitemaps, tagged by URL path.
        for sm in self.cfg.get("sitemaps", []):
            host = urlparse(sm).netloc
            self._wait(host)
            try:
                xml = self.client.get(sm).text
            except Exception as e:
                print(f"  sitemap failed {sm}: {e}", file=sys.stderr)
                continue
            for u in re.findall(r"<loc>([^<]+)</loc>", xml):
                path = urlparse(u).path
                if "/wp-content/" in path or any(path.startswith(x) or x in path for x in self.cfg.get("sitemap_skip", [])):
                    continue
                area = self.area_for(u)
                rec = self.fetch(u, [area])
                if not rec or rec.get("status") != 200 or rec.get("doc_type") != "html":
                    continue
                pdfs = 0
                for link in rec.get("links", []):
                    lu = link["url"]
                    if lu.lower().endswith(".pdf") and urlparse(lu).netloc in self.cfg["follow_pdf_hosts"] and pdfs < self.cfg["max_pdfs_per_page"]:
                        pdfs += 1
                        self.fetch(lu, [area], via=u)

    def area_for(self, url: str) -> str:
        path = urlparse(url).path
        for prefix, area in self.cfg.get("area_rules", []):
            if prefix == "/" or prefix in path:
                return area
        return "general"


def detect_changes(old: dict[str, dict], new: dict[str, dict]) -> dict:
    out = {"generated_at": now_iso(), "new": [], "changed": [], "removed": [], "unchanged": 0}
    for u, rec in new.items():
        if u not in old:
            out["new"].append(u)
        elif old[u].get("text_hash") != rec.get("text_hash"):
            out["changed"].append(u)
        else:
            out["unchanged"] += 1
    for u in old:
        if u not in new:
            out["removed"].append(u)
    return out


def reparse(pages_path: Path):
    """Re-run the parser over stored raw bytes (no network)."""
    recs = [json.loads(l) for l in pages_path.read_text().split("\n") if l.strip()]
    for rec in recs:
        if rec.get("status") != 200 or not rec.get("content_hash"):
            continue
        ext = "pdf" if rec.get("doc_type") == "pdf" else "html"
        body = (RAW / f"{rec['content_hash'][:16]}.{ext}").read_bytes()
        parsed = parse_pdf(body) if ext == "pdf" else parse_html(body.decode("utf-8", "ignore"), rec.get("final_url") or rec["url"])
        rec.update(parsed)
        rec["text_hash"] = sha(rec.get("text", "").encode())
    with pages_path.open("w") as f:
        for rec in recs:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    print(f"reparsed {len(recs)} records", file=sys.stderr)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--reparse", action="store_true", help="re-parse stored raw files without fetching")
    ap.add_argument("--delay", type=float, default=None, help="override robots Crawl-delay (seconds)")
    ap.add_argument("--max-docs", type=int, default=200)
    args = ap.parse_args()
    cfg = json.loads(CONFIG.read_text())
    pages_path = DATA / "pages.jsonl"
    if args.reparse:
        return reparse(pages_path)
    old = {}
    if pages_path.exists():
        for line in filter(str.strip, pages_path.read_text().split("\n")):
            if line.strip():
                r = json.loads(line)
                old[r["url"]] = r
    c = Crawler(cfg, args.delay, args.max_docs)
    c.run()
    DATA.mkdir(exist_ok=True)
    with pages_path.open("w") as f:
        for rec in c.records.values():
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    changes = detect_changes(old, c.records)
    (DATA / "changes.json").write_text(json.dumps(changes, indent=2))
    ok = sum(1 for r in c.records.values() if r.get("status") == 200)
    print(f"crawled {len(c.records)} docs ({ok} ok); new={len(changes['new'])} "
          f"changed={len(changes['changed'])} removed={len(changes['removed'])}", file=sys.stderr)


if __name__ == "__main__":
    main()
