# Orange County Health Services Helper: one-page brief

*Unofficial student prototype by Joshua, a student developer, built only from DOH-Orange's public web pages. Not affiliated with or endorsed by the Florida Department of Health. No patient data, no internal systems.*

## The problem it targets

Residents call the main line for answers that are already on the website, or that the website gets wrong. A crawl of orange.floridahealth.gov found **10 conflicts or unclear spots, five of them direct contradictions between two public pages** (for example, the STD clinic closes at 4 p.m. on its program page and 6 p.m. on its location page; the dental page lists three different phone numbers), **4 broken links**, **23 posted PDFs that are 3 or more years old** (including the 2022 birth-certificate application), common questions no page answers (how long the Orange office takes to issue a birth certificate, what a TB test costs), and answers buried where residents won't look (who may order a birth certificate and where to mail the form are only on page 2 of a PDF).

## What it is

Two tools in one static web page:

1. **For residents: an answer helper.** Ask in English or Spanish, in your own words ("how much is a birth certificate", "mi hijo necesita el formulario de vacunas para la escuela"). It answers from 24 service cards (birth and death certificates, shots and school forms, STD, TB and HIV care, dental, prenatal, records, septic, wells, pools, animal bites, health hazards, needle disposal, mammograms, refugee health and more), each fact quoted word for word from a public page with a link to that page, plus a live "open now / closes at" badge that knows the holiday closures. It keeps up with a conversation ("how much?" then "where?" stay on the same service), asks "which one do you mean?" when a request is vague, offers one-tap follow-ups, and has an office finder for all 9 locations with call and directions buttons. When the pages don't say, it **does not guess**: it says so, gives the related facts that are published, and names the right office and number. When it doesn't recognize a question, it offers the closest services as buttons. Emergencies go to 911 and Poison Control, crisis to 988, abuse and trafficking to the hotlines the county's own pages list, medical-advice questions to a clinician, personal record lookups to the right office, WIC to Willow.
2. **For staff: a website fix list.** A prioritized, printable list (with CSV download) of the conflicts, gaps and stale pages, each with the exact quotes and suggested replacement text. This is useful even if the helper is never published.

## How well it works

Every test set is written and locked in before the helper sees it, and I report the first try next to the score after fixes.

- **Realistic questions (70):** right **82.9%** on the first try (plain keyword search in the same run: 50.0%), **100%** after fixing the general patterns the misses exposed.
- **The way residents really type (85: follow-ups, texting, vague asks):** **51.8%** on the first try, which is what prompted conversation memory, clarifying questions and the office finder. Now **97.6%**. A fresh set of 45 written afterwards scored **71.1%** first try and 100% after fixes.
- **Not dead-ending (60, a stricter check where a bare "the pages don't say" counts as a miss):** **56.7%** before the latest update, **78.3%** on the first try after it. Fixing the misses it exposed brought it to 100%, which is an upper bound.
- **New wording (77 fresh questions, written after the matcher was final):** **76.6%** on the previous version, **85.7%** on the first try with the trained matcher. In another 5 (6.5%) the right service was offered as a button. One of the 10 off-topic questions ("when is trash day") wrongly got a health answer.
- **Latest check (92 more new questions):** **89.1%** before this update, **91.3%** on the first try after it. The misses it showed have since been fixed. When the helper is unsure, it now offers the next-closest service under the answer.
- **Honest limit:** on 30 urgent messages worded in new ways (abuse, overdose, crisis), the rules caught 23 on the first try. They now catch all 30, but on 20 more worded in newer ways they gave the right urgent reply to only 5. A safety line appears on any unmatched message with risk words, but a small AI safety check should be added before any public launch.

441 test questions in total. A new, unseen question should be expected to land between the first-try and after-fix numbers. Methods and every miss are in the Evals tab.

**Usability checks:** works on a 320-pixel phone with no sideways scrolling, tap targets of 44 pixels, keyboard-only use, and 0 automated WCAG 2.2 AA violations on every screen. Answers appear in about a millisecond. Median reading level of answers is 8th grade; the hardest ones were rewritten in plain language. Spanish answers and the Haitian Creole notice need review by a native speaker.

## What it costs and needs

- **Hosting:** one static file (about 4.7 MB, roughly 2 MB compressed). No server, database, cookies, accounts or tracking. Can live on the existing site or any static host; a one-line script adds an "Ask a question" button to any page.
- **Upkeep:** a weekly job re-crawls the public pages (honoring the site's robots.txt), re-checks every quote, and opens a review item when a cited page changes. Any answer whose quote no longer matches is paused automatically until staff confirm it.
- **Cost per question:** $0 (no language model in the answer path; a small matcher trained on example questions runs inside the page). An optional AI step for unusual questions exists but is off by default.

## What I'm asking for

1. A yes or no on whether DOH-Orange wants this, and the right contact (communications or web team).
2. Someone to review the fix list: confirming the correct STD hours, dental number and TB cutoff would immediately help callers, whether or not the helper goes live.
3. If yes: permission to show it as a pilot on one page (Vital Statistics or Immunizations are the highest-volume candidates), with the "unofficial" notice until it is reviewed.

Contact: Joshua. The code, data and test questions are all available for review.
