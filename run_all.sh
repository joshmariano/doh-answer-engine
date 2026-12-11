#!/usr/bin/env bash
# Full refresh: crawl (polite, ~10 min because the site asks for a 10s crawl delay),
# chunk, verify card citations, run evals, regenerate the audit and the demo page.
# Skip the crawl with:  ./run_all.sh --no-crawl
set -euo pipefail
cd "$(dirname "$0")"
if [[ "${1:-}" != "--no-crawl" ]]; then python3 -m engine.crawl; fi
python3 -m engine.chunk
python3 cards/build_cards.py
python3 -m engine.verify_cards
node evals/run.mjs
python3 -m engine.audit
python3 -m engine.build_demo
python3 -m engine.results_md
echo "Open web/index.html in a browser."
