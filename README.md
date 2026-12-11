# DOH-Orange Service Answer Engine (prototype)

Turns the public pages of the Florida Department of Health in Orange County into structured, cited **service cards**, answers residents from those cards (or hands them to the right office), and gives staff an **audit** of what the pages are missing or contradict.

Unofficial student prototype. Public pages only. No patient data, no logins, no internal systems.

**Open `web/index.html` in any browser** for the demo: Ask (chat), Staff audit, Service cards, Evals. It is one self-contained file, so it works offline and can be emailed or put on any static host. See `RESULTS.md` for the findings and numbers.

## Pipeline

```
[1] engine/crawl.py         public pages + linked PDFs, robots.txt and its 10s Crawl-delay respected, change detection
[2] engine/chunk.py         heading-aware chunks with section paths
[3] cards/build_cards.py    13 service cards; every field = value + exact quote + source URL; blank = GAP
    engine/verify_cards.py  fails if any quote is not found verbatim on its page
[4-9] engine/answer.mjs     guard -> language -> router -> card lookup -> retrieval -> handoff
    engine/llm.mjs          optional: Claude + Citations for long-tail questions (needs credentials)
[10] scrubPII()             scrubs names, phones, emails, dates, SSNs before anything is logged
     engine/audit.py        gaps, conflicts (cards/conflicts.json, re-verified each run), staleness, phone inventory, unanswered
     evals/run.mjs          dev + held-out question sets, comparison table, results JSON
     engine/build_demo.py   builds web/index.html
```

Service areas: vital records (birth, death), immunizations (clinic, DH 680 school form, travel), environmental health (septic, wells/water, pools), clinic services (STD, dental, family planning/prenatal, medical records). WIC is routed to Willow (web, Florida WIC app, WhatsApp 833-703-4425), not answered.

## Run it

```bash
pip install -r requirements.txt
./run_all.sh             # full refresh, ~10 minutes because of the crawl delay
./run_all.sh --no-crawl  # rebuild cards, evals, audit and demo from the last crawl
node engine/ask.mjs "How much is a birth certificate?"
```

Optional Claude step for long-tail questions:

```bash
npm install @anthropic-ai/sdk
ant auth login            # or set ANTHROPIC_API_KEY
node engine/ask.mjs --llm "I was born at home in 1985, what do I need?"
```

## Design choices

- **Cards first, retrieval second.** Most questions want one exact field (fee, hours, phone). A card answers precisely and refuses cleanly when the field is blank, and the blank becomes a staff finding.
- **Every answer is checkable.** Card quotes are verified verbatim against the crawl; conflict quotes are re-verified on every audit run.
- **Honest evals.** The dev set was written first and used while building. The held-out set was written after tuning and never tuned on; report the held-out number.
- **Swappable model layer.** The only model call is in `engine/llm.mjs`, so it can move to whatever environment state IT approves.

## Not built yet

Vector search on Supabase/pgvector, contextual retrieval, rerank and the Claude router need accounts. A hosted chat (Vercel) is optional since the demo is a static file. Version 2 (staff mode over internal procedures, real-traffic clustering, change alerts, Haitian Creole) needs DOH access.
