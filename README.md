# DOH-Orange Service Answer Engine

[![checks](https://github.com/joshmariano/doh-answer-engine/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/joshmariano/doh-answer-engine/actions/workflows/checks.yml)

Ask a health-service question in English or Spanish and get an answer quoted from the public web pages of the Florida Department of Health in Orange County, with a link to the source. It also gives staff a list of places where those pages contradict each other or leave something out.

**Unofficial student project, not affiliated with the Department of Health.** Public pages only. No patient data, no logins, no internal systems.

**[Try the live demo](https://joshmariano.github.io/doh-answer-engine/)**

![The helper's home screen: a question box and topic tiles](docs/screenshot-home.png)

## Key results

- **82.9% right on the first try** on 70 questions it had never seen. Plain keyword search got 47.1%.
- **10 contradictions found** across 176 public documents, such as two different closing times for the same clinic.
- **What went badly: 51.8% right on the first try** on 85 questions written the way people really type, with follow-ups, texting style and vague asks. It scores 97.6% on them after fixes, but a fresh set of 45 first scored 71.1%, so expect misses on new wording.

The questions behind these scores were saved in git before the engine saw them. All scores and findings are in [RESULTS.md](RESULTS.md).

## How a question becomes an answer

```mermaid
flowchart TD
    Q["Someone asks a question"] --> G{"Urgent, medical advice<br/>or a personal record?"}
    G -- Yes --> H["Send them to 911, a hotline<br/>or the right office"]
    G -- No --> S{"Which service is it?"}
    S -- Not sure --> B["Show the closest services<br/>as buttons"]
    S -- Found it --> F{"Is the fact on<br/>a public page?"}
    F -- Yes --> A["Answer with the exact quote<br/>and a link to the page"]
    F -- No --> N["Say it isn't published and<br/>give the office to call"]
```

No AI chatbot writes the answers. Keyword rules and a small trained matcher pick the service, and the facts come from cards whose quotes are checked against the saved pages.

## Run it

Download or clone the repo and open `web/index.html` in any browser. There is nothing to install.

To ask from the command line, with [Node.js](https://nodejs.org) 20 or newer:

```bash
node engine/ask.mjs "How much is a birth certificate?"
```

## Read more

- [One-page brief](BRIEF.md): the problem, what this does about it and what it needs
- [Results](RESULTS.md): every contradiction, gap and score
- [How it works](docs/how-it-works.md): pipeline, design choices, full refresh and what isn't built yet
- [Round 4 notes](docs/round-4-notes.md): conversation features, known limits and interface checks

## License

My code is under the [MIT license](LICENSE). That doesn't cover the Department of Health's page text saved in this repo, or the bundled [font](web/fonts/LICENSE-MonaSans.txt) and [word data](data/LICENSE-word-vectors.txt), which have their own terms.
