# Orange County Health Services Helper: one-page brief

*Unofficial student prototype by Joshua, a student developer, built only from DOH-Orange's public web pages. Not affiliated with or endorsed by the Florida Department of Health. No patient data, no internal systems.*

## The problem it targets

Residents call the main line for answers that are already on the website, or that the website gets wrong. A crawl of orange.floridahealth.gov found **10 places where two public pages disagree** (for example, the STD clinic closes at 4 p.m. on its program page and 6 p.m. on its location page; the dental page lists three different phone numbers), **4 broken links**, **23 posted PDFs that are 3 or more years old** (including the 2022 birth-certificate application), and common questions no page answers (how long a birth certificate takes, a mailing address for mail-in orders, whether Vital Statistics takes walk-ins).

## What it is

Two tools in one static web page:

1. **For residents: an answer helper.** Ask in English or Spanish ("how much is a birth certificate", "mi hijo necesita el formulario de vacunas para la escuela"). It answers from 24 service cards (birth and death certificates, shots and school forms, STD, TB and HIV care, dental, prenatal, records, septic, wells, pools, animal bites, health hazards, needle disposal, mammograms, refugee health and more), each fact quoted word for word from a public page with a link to that page, plus a live "open now / closes at" badge that knows the holiday closures. When the pages don't say, it **does not guess**: it names the right office and number. Emergencies go to 911 and Poison Control, crisis to 988, medical-advice questions to a clinician, personal record lookups to the right office, WIC to Willow.
2. **For staff: a website fix list.** A prioritized, printable list (with CSV download) of the conflicts, gaps and stale pages, each with the exact quotes and suggested replacement text. This is useful even if the helper is never published.

## How well it works

On 70 realistic questions written and locked in before the helper ever saw them, it was right **82.9%** of the time on the first try (plain keyword search: 51%), and **98.6%** after fixing the general patterns those misses exposed. It gave **0 confident wrong answers** to questions the pages can't answer, and sent **100%** of emergency, crisis, medical and personal-record questions to the right place. 300 test questions in total; methods and every miss are in the Evals tab.

## What it costs and needs

- **Hosting:** one static file (about 2 MB). No server, database, cookies, accounts or tracking. Can live on the existing site or any static host; a one-line script adds an "Ask a question" button to any page.
- **Upkeep:** a weekly job re-crawls the public pages (honoring the site's robots.txt), re-checks every quote, and opens a review item when a cited page changes. Any answer whose quote no longer matches is paused automatically until staff confirm it.
- **Cost per question:** $0 (no AI model in the answer path). An optional AI step for unusual questions exists but is off by default.

## What I'm asking for

1. A yes or no on whether DOH-Orange wants this, and the right contact (communications or web team).
2. Someone to review the fix list: confirming the correct STD hours, dental number and TB cutoff would immediately help callers, whether or not the helper goes live.
3. If yes: permission to show it as a pilot on one page (Vital Statistics or Immunizations are the highest-volume candidates), with the "unofficial" notice until it is reviewed.

Contact: Joshua, [email]. The code, data and test questions are all available for review.
