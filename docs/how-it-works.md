# How it works

The technical detail behind the [README](../README.md). Findings and scores are in [RESULTS.md](../RESULTS.md).

## What's on the demo page

`web/index.html` is one self-contained file, so it works offline and can be emailed or put on any static host. From top to bottom:

- **The clock:** drag the time and see what each of two pages said about three clinics, with the quotes.
- **Ask:** the engine, running in the page. The 176 strips are the saved documents. After a question, their height is the keyword-search score for that document. "How it decided" is read back from the same engine functions that picked the answer. Add `?debug=1` for routing details.
- **More places the pages disagree:** an age slider, three phone numbers for one clinic, and all 10 with a drafted fix.
- **Scores:** one square per test question, from the saved first runs in `evals/results/`.
- **Working files**, linked from the footer: staff fix list (CSV, print), audit details, service cards, all test results, embed code.

The page is split into `web/template.html`, `styles.css`, `strings.js` (English and Spanish) and `app.js`, which `engine/build_demo.py` joins.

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

## Design choices

- **Cards first, retrieval second.** Most questions want one exact field (fee, hours, phone). A card answers precisely and refuses cleanly when the field is blank, and the blank becomes a staff finding.
- **Every answer is checkable.** Card quotes are verified verbatim against the crawl; conflict quotes are re-verified on every audit run.
- **Honest evals.** Test sets are committed to git before the engine is run on them, and the first-run score is recorded (stress v2: 91.6%, blind v3: 82.9%, new services: 91.3%, citizen v4: 51.8%, citizen v5: 71.1%, safety check v6: 23/30 urgent caught, 16/20 look-alikes passed) before any fixes. See [RESULTS.md](../RESULTS.md).
- **Urgent messages are matched by word patterns, and many are still missed.** On 41 new urgent messages (set v16) the rules gave the right urgent reply to 11; after widening them, all 41, but that set was used for the fix. On 20 more written afterwards (v17, run once, not tuned on) they gave the right reply to 5, and 8 showed a hotline number at all; the old rules got 3 and 6. Harmless look-alikes that set off an urgent reply went from 3 of 30 to 0 on v16, and from 1 of 15 to 0 on v17. Still missed: indirect or new wording, such as "my family would be fine without me", "my man took my car keys so i cant go anywhere", "his lips are purple", and much of the Spanish. A few more phrases were added after that run. The page is not a safety service, so the 911 line stays visible, and any message it can't place gets the hotline numbers.
- **"I don't know" is never the whole answer.** If a fact isn't published, the reply says so, gives the related facts that are (with sources) and names the office. If no service matches, it offers the closest ones as buttons. On a frozen 60-question check this went from 56.7% to 78.3% on the first try (`node evals/unsure.mjs questions_unsure_v8.jsonl`).
- **A small trained matcher handles new wording.** Keywords route first; a classifier trained on about 2,200 example questions fills in when they miss, runs in the page as plain arithmetic, and never writes an answer, it only picks the service. Weak guesses become buttons. On unseen questions the first version went from 76.6% to 85.7% (v13) and the next from 89.1% to 91.3% (v15). Word vectors: GloVe via wink-embeddings-sg-100d (MIT).
- **Stale facts don't ship.** If a quoted sentence disappears from its page, that field is paused (the helper hands off instead) until staff re-check it.
- **Accessible.** 0 automated WCAG 2.1 AA violations (axe-core) on every tab; keyboard and screen-reader friendly; works on phones.
- **Swappable model layer.** The only model call is in `engine/llm.mjs`, so it can move to whatever environment state IT approves.

## Full refresh and the optional Claude step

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

## Checks

[`.github/workflows/checks.yml`](../.github/workflows/checks.yml) runs on every push. It works only from the saved copy of the pages in `data/` and never crawls a website. To run the scoring part yourself:

```bash
node evals/run.mjs      # score the 441 questions (rewrites evals/results/latest.json)
node evals/check.mjs    # compare with the committed scores, then run the safety and wording sets
```

If you change the engine on purpose, commit the new `evals/results/latest.json` with it.

The checks don't rebuild the audit, because it counts PDF ages by calendar year and so changes every January.

## Not built yet

Vector search on Supabase/pgvector, contextual retrieval, rerank and the Claude router need accounts. A hosted chat (Vercel) is optional since the demo is a static file. Version 2 (staff mode over internal procedures, real-traffic clustering, change alerts, Haitian Creole) needs DOH access.
