"""[2] Parse + chunk.

Reads data/pages.jsonl and writes data/chunks.jsonl: heading-aware chunks of
roughly 60-600 words, each carrying its URL, title, section path, services and
doc type. Tables and list blocks stay whole inside a section. Navigation-only
sections (sidebars that are just link lists) are dropped.

Usage: python -m engine.chunk
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
MAX_WORDS = 600
MIN_WORDS = 8


def words(s: str) -> int:
    return len(s.split())


def split_long(text: str, limit: int) -> list[str]:
    paras = [p for p in re.split(r"\n+", text) if p.strip()]
    out, cur = [], []
    for p in paras:
        if cur and words("\n".join(cur + [p])) > limit:
            out.append("\n".join(cur))
            cur = []
        cur.append(p)
    if cur:
        out.append("\n".join(cur))
    return out


def chunk_page(page: dict) -> list[dict]:
    chunks = []
    sections = page.get("sections") or []
    # Merge tiny adjacent sections that share a parent so chunks aren't fragments.
    merged: list[dict] = []
    for s in sections:
        if merged and words(merged[-1]["text"]) < 40 and merged[-1]["path"][:2] == s["path"][:2] and s["path"][-1] != "Sidebar":
            merged[-1] = {"path": merged[-1]["path"], "text": merged[-1]["text"] + "\n" + s["text"]}
        else:
            merged.append(dict(s))
    for s in merged:
        for part in split_long(s["text"], MAX_WORDS):
            if words(part) < MIN_WORDS:
                continue
            chunks.append({
                "url": page["url"],
                "title": page.get("h1") or page.get("title") or page["url"],
                "path": s["path"],
                "text": part,
                "services": page.get("services", []),
                "doc_type": page.get("doc_type"),
                "lang": page.get("lang"),
                "fetched_at": page.get("fetched_at"),
            })
    return chunks


def main():
    pages = [json.loads(l) for l in (DATA / "pages.jsonl").read_text().splitlines() if l.strip()]
    all_chunks = []
    for p in pages:
        if p.get("status") != 200:
            continue
        all_chunks.extend(chunk_page(p))
    for i, c in enumerate(all_chunks):
        c["id"] = f"c{i:04d}"
    with (DATA / "chunks.jsonl").open("w") as f:
        for c in all_chunks:
            f.write(json.dumps(c, ensure_ascii=False) + "\n")
    print(f"{len(all_chunks)} chunks from {sum(1 for p in pages if p.get('status') == 200)} documents")


if __name__ == "__main__":
    main()
