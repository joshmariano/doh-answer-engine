# It's 4:30. Is the clinic open?

[![checks](https://github.com/joshmariano/doh-answer-engine/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/joshmariano/doh-answer-engine/actions/workflows/checks.yml)

It depends which page you read. One page of a county health website said the shots clinic closed at 4. Another said 5. This project saved 176 public documents from that site, lists 10 places where they conflict or leave you guessing, and answers questions in English or Spanish with the exact quote and a link to the page.

**Unofficial student project, not affiliated with the Department of Health.** Public pages only. No patient data, no logins, no internal systems.

**[Drag the clock in the live demo](https://joshmariano.github.io/doh-answer-engine/)**

![The opening screen: a draggable clock set to 4:30, where one page says the clinic is closed and another says it is open](docs/screenshot-home.png)

## Key results

- **82.9% right on the first try** on 70 questions it had never seen. Plain keyword search got 50.0% on the same questions in the same run.
- **10 conflicts or unclear spots** across 176 public documents. Five are direct contradictions, such as two closing times for the same clinic. They came from reading the pages side by side; code re-checks every quote against the saved copy.
- **What went badly: 51.8% right on the first try** on 85 questions written the way people really type, with follow-ups, texting style and vague asks. It scores 97.6% on them after fixes, but a fresh set of 45 first scored 71.1%, so expect misses on new wording.
- **It is not a safety service.** On 20 urgent messages worded in new ways, it gave the right urgent reply to only 5. The page keeps the 911 line visible and shows hotline numbers whenever it can't place a message.

The questions behind these scores were saved in git before the engine saw them. All scores and findings are in [RESULTS.md](RESULTS.md).

## How a question becomes an answer

```mermaid
flowchart TD
    Q["Someone asks a question"] --> G{"Urgent, medical advice<br/>or a personal record?"}
    G -- Yes --> H["Send them to 911, a hotline<br/>or the right office"]
    G -- No --> S{"Which service is it?"}
    S -- Not sure --> B["Show the closest services<br/>as buttons"]
    S -- Found it --> F{"Is the fact on<br/>a public page?"}
    F -- Yes --> A["Answer with the exact<br/>quote and a link"]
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
