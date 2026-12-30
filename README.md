# DOH-Orange Service Answer Engine (prototype)

Turns the public pages of the Florida Department of Health in Orange County into structured, cited **service cards**, answers residents from those cards (or hands them to the right office), and gives staff an **audit** of what the pages are missing or contradict.

**[Try the live demo](https://joshmariano.github.io/doh-answer-engine/)** · [One-page brief](BRIEF.md) · [Results](RESULTS.md)

![The helper's home screen: a question box and topic tiles](docs/screenshot-home.png)

Unofficial student prototype, not affiliated with or endorsed by the Florida Department of Health. Public pages only. No patient data, no logins, no internal systems.

**Or open `web/index.html` in any browser** to run it locally: Ask (English/Spanish, follow-up questions, clarifying choices, office finder, open-now badges, tap-to-call, directions, sources; add `?debug=1` to see routing details), Staff fix list (CSV, print), Audit details, Service cards, Evals, Embed. `BRIEF.md` is the one-page summary for DOH. It is one self-contained file, so it works offline and can be emailed or put on any static host. See `RESULTS.md` for the findings and numbers.

## Pipeline

```
[1] engine/crawl.py         public pages + linked PDFs, robots.txt and its 10s Crawl-delay respected, change detection
[2] engine/chunk.py         heading-aware chunks with section paths
[3] cards/build_cards.py    26 cards (24 services + general + office finder with 9 sites); every field = value + exact quote + source URL; blank = GAP
    engine/verify_cards.py  fails if any quote is not found verbatim on its page
[4-9] engine/answer.mjs     guard -> language -> router -> card lookup -> retrieval -> handoff
    engine/train_matcher.py trains data/matcher.json (word vectors + logistic regression) on cards/examples.json; rerun it after editing examples or keywords (pip install numpy scikit-learn)
    engine/llm.mjs          optional: Claude + Citations for long-tail questions (needs credentials)
[10] scrubPII()             scrubs names, phones, emails, dates, SSNs before anything is logged
     engine/audit.py        gaps, conflicts (cards/conflicts.json, re-verified each run), staleness, phone inventory, unanswered
     evals/run.mjs          441 questions in 7 sets (dev, held-out, stress, blind v3, new services, citizen v4, citizen v5), results JSON; evals/questions_guard_v6.jsonl is a separate frozen safety check; evals/unsure.mjs checks that no question dead-ends (sets v7 to v15)
     engine/review_changes.py   weekly staff review: changed cited pages, quotes that stopped matching
     web/widget.js          one-line "Ask a question" button for any page (iframe panel, no cookies)
     .github/workflows/weekly-refresh.yml   re-crawl, re-verify, rebuild, open a review issue (manual; weekly schedule is off by default)
     engine/build_demo.py   builds web/index.html
```

Service areas: vital records (birth, death), immunizations (clinic, DH 680 school form, travel), environmental health (septic, wells/water, pools), clinic services (STD, dental, family planning/prenatal, medical records, TB, HIV care, parent classes), plus animal bites/rabies, sanitary nuisance complaints and disease/food-poisoning reporting. WIC is routed to Willow (web, Florida WIC app, WhatsApp 833-703-4425), not answered.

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
- **Honest evals.** Test sets are committed to git before the engine is run on them, and the first-run score is recorded (stress v2: 91.6%, blind v3: 82.9%, new services: 91.3%, citizen v4: 51.8%, citizen v5: 71.1%, safety check v6: 23/30 urgent caught, 16/20 look-alikes passed) before any fixes. See RESULTS.md.
- **"I don't know" is never the whole answer.** If a fact isn't published, the reply says so, gives the related facts that are (with sources) and names the office. If no service matches, it offers the closest ones as buttons. On a frozen 60-question check this went from 56.7% to 78.3% on the first try (`node evals/unsure.mjs questions_unsure_v8.jsonl`).
- **A small trained matcher handles new wording.** Keywords route first; a classifier trained on about 2,200 example questions fills in when they miss, runs in the page as plain arithmetic, and never writes an answer, it only picks the service. Weak guesses become buttons. On unseen questions the first version went from 76.6% to 85.7% (v13) and the next from 89.1% to 91.3% (v15). Word vectors: GloVe via wink-embeddings-sg-100d (MIT).
- **Stale facts don't ship.** If a quoted sentence disappears from its page, that field is paused (the helper hands off instead) until staff re-check it.
- **Accessible.** 0 automated WCAG 2.1 AA violations (axe-core) on every tab; keyboard and screen-reader friendly; works on phones.
- **Swappable model layer.** The only model call is in `engine/llm.mjs`, so it can move to whatever environment state IT approves.

## Not built yet

Vector search on Supabase/pgvector, contextual retrieval, rerank and the Claude router need accounts. A hosted chat (Vercel) is optional since the demo is a static file. Version 2 (staff mode over internal procedures, real-traffic clustering, change alerts, Haitian Creole) needs DOH access.

## Round 4 notes (resident and UI stress tests)

- The engine keeps conversation context: `answer(q, kb, { lang, context })` returns `r.context` to pass into the next turn. `{ service: id, overview: true }` answers for a service the resident tapped.
- New routes: `clarify` (with `options`), `chat` (greeting/thanks), `guard:safety` (abuse, trafficking). `r.lead` carries a condolence, a Haitian Creole notice or a safety line.
- Known limits: safety routing is rule-based and caught 23 of 30 urgent messages in unseen wording on its first run; add a small model classifier before public use. Spanish text and the Creole notice need native-speaker review. Creole questions are understood by keyword only and answered in English.
- UI checks (Playwright + axe-core): no horizontal scroll at 320 px, 44 px tap targets on touch devices, keyboard-only flow, 0 WCAG 2.2 AA violations on all tabs and answer types, about 1 ms per answer.
