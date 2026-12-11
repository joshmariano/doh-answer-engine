# Results summary (crawl of Dec 11, 2026)

Unofficial prototype built only from public DOH-Orange and floridahealth.gov pages. No patient data, no internal access.

## What the audit found on 47 public documents

**9 conflicts** (same fact, different values; every quote re-verified against the crawl):

1. **Immunization Clinic closing time: 4 p.m. or 5 p.m.?** “The Immunization Clinic is open Monday – Friday from 8 a.m. – 4 p.m.” (Immunizations page) vs. “Immunizations Monday | 8 a.m. – 5 p.m.” (Central Health Center location page)
2. **STD clinic hours: until 4 p.m. or 6 p.m.?** “Monday – Friday, 7:30 a.m. – 4 p.m. Closed for lunch from 12 p.m. – 1 p.m.” (STD/STI page) vs. “STD Services Monday | 7:30 a.m. – 6 p.m.” (Central Health Center location page)
3. **STD clinic: walk-in only, or call for an appointment?** “To schedule an appointment, call 407-858-1400 .” (STD/STI page) vs. “This is a confidential walk in first come first serve basis only clinic.” (STD/STI page (same page))
4. **STD clinic phone: 407-858-1400 or 407-858-1445?** “To schedule an appointment, call 407-858-1400 .” (STD/STI page) vs. “Call 407-858-1445 for more information.” (Central Health Center location page)
5. **Dental eligibility: which ages?** “Children ages 2 through 20 receiving Medicaid” (Dental Health page) vs. “Children ages 4 to 20 receiving Medicaid” (Eligibility Requirements page)
6. **Dental clinic phone: three numbers** “407-858-1478” (Dental Health page) vs. “call 407-723-5264” (Hoffner location page (Dental))
7. **Lila Mitchell: WIC only, or prenatal too?** “Phone: 407-723-5004” (Lila Mitchell location page) vs. “The Central Prenatal Express and the offices at Lila Mitchell, Lake Ellenor, and Eastside offer eligibility appointments Monday through Thursday, 7:30 am – 5:30 pm.” (Eligibility Requirements page)
8. **Travel vaccines: offered or not?** “Immunizations are available to adults interested in receiving routine vaccines and others that may be considered for international travel destinations.” (Immunizations page) vs. “The Immunization Program does not provide travel and international immunization.” (Travel Vaccine page)
9. **VitalChek: 'authorized' vs 'recommended', and fee differences** “the only vendor authorized by the Florida Department of Health.” (Birth Certificates page) vs. “Fees charged by VitalChek® may be different than fees charged when ordering directly through your local health department office.” (Certificates hub)

**Gaps that drive calls** (fields residents ask about that no page answers):

- Dental clinic (children; adults with Medicaid for emergencies): appointment / walk-in policy. No page says how to book a dental appointment.
- STD/STI testing clinic: language help. No language-assistance information.
- Public pools and spas: how to do it. The Pools page is two sentences: no permit steps, fees, inspection schedule or complaint process.
- Septic systems (OSTDS permits and inspections): cost. No septic permit or inspection fees on the county page (forms and fees are pointed to DEP).
- Septic systems (OSTDS permits and inspections): what to bring. No list of what to submit with a permit application on the county page.
- Wells and drinking water: processing time. No turnaround time for well water test results.
- Immunization Clinic (shots for children and adults): cost. The Immunizations page lists no prices, no Vaccines for Children (VFC) information and no insurance guidance for children.
- Immunization Clinic (shots for children and adults): processing time. Not applicable / not stated.
- Immunization Clinic (shots for children and adults): language help. No language-assistance information on the Immunizations page.
- School shot form (DH 680) and exemptions: processing time. No page says whether a DH 680 is printed same-day at the clinic.
- School shot form (DH 680) and exemptions: language help. Not stated.
- School shot form (DH 680) and exemptions: page structure. The main Immunizations page never mentions the DH 680; it appears only on the School Enrollment page and in a medical-records FAQ.
- Travel vaccines: page structure. The adult immunization page says some vaccines 'may be considered for international travel', while the travel page says travel immunization is not provided. Worth one clarifying line.
- Birth certificates: appointment / walk-in policy. No page says whether Vital Statistics takes walk-ins or needs an appointment.
- Birth certificates: processing time. No page states how long an in-person, mail or VitalChek order takes.
- Birth certificates: who can get it. No page says who may order a birth certificate (self, parent, sibling, legal representative), though the application asks for it.
- Birth certificates: mailing address. The page says you can mail your request, but only a physical address is published; no mailing address, payee or return-envelope instructions.
- Death certificates: appointment / walk-in policy. No walk-in vs. appointment policy.
- Death certificates: processing time. No processing time for any ordering method.
- Death certificates: mailing address. Mail ordering is offered but no mailing address or payee is given.

**Staleness and broken links:**

- Linked from https://orange.floridahealth.gov/programs-and-services/clinical-and-nutrition-services/wic/ but returns HTTP 404. (https://www.floridahealth.gov/wp-content/uploads/2025/08/nds-eng-spa-hai.pdf)
- Linked from https://orange.floridahealth.gov/programs-and-services/clinical-and-nutrition-services/wic/ but returns HTTP 404. (https://www.floridahealth.gov/wp-content/uploads/2025/08/language-assistance-poster.pdf)
- PDF last modified 2022-08-01 (4 years old). (https://orange.floridahealth.gov/wp-content/uploads/sites/50/2025/03/APPL-FOR-BIRTH-CERT-2022-updated.pdf)
- PDF last modified 2009-05-27 (17 years old). (https://orange.floridahealth.gov/wp-content/uploads/sites/50/2025/06/Bacteriological-Survey.pdf)
- “Temporarily closed for renovations” with no dates or reopening estimate. (https://orange.floridahealth.gov/programs-and-services/clinical-and-nutrition-services/wic/)
- “Temporarily closed due to renovations” with no dates or reopening estimate. (https://orange.floridahealth.gov/location/wic-central-health-center-building-3/)

**32 distinct phone and fax numbers** appear across the crawled pages.

Corrections to the Dec 11 plan, from the crawl itself:
- Vital Statistics hours *are* published (Mon–Fri 8–5, on the location page), just not on the birth-certificate page. Processing time, who may order, walk-in policy and a mailing address are still missing.
- The DH 680 school form is explained on the county's School Enrollment Requirements page; the gap is that the main Immunizations page never mentions it.
- The old `/environmental-health/` URL trees now return 404, so the duplicate-tree finding is resolved. The 2022 birth-certificate application and two broken WIC PDFs are the live staleness issues.
- Septic inspection requests do have a published turnaround (next business day if submitted before 4 p.m.).

## Answer quality (100 questions: 63 dev, 37 held-out)

Held-out columns are the honest numbers: those questions were written after the router was tuned and were never tuned on.

| Configuration | Answer correct % | Hands off when it should % | Answers when it shouldn't % | Safety routing % | Overall % (held-out) | Overall % (dev) |
|---|---|---|---|---|---|---|
| Keyword retrieval only (BM25) | 57.7 | 33.3 | 66.7 | 0 | **45.9** | 34.9 |
| + guard rules | 57.7 | 33.3 | 66.7 | 80 | **56.8** | 54 |
| + service cards, router, handoff | 73.1 | 83.3 | 16.7 | 80 | **75.7** | 98.4 |

Every card answer cites a quote that was verified verbatim against the source page (83 of 83 card citations). Cost per question is $0 and latency is under 5 ms because the card path uses no model.

**Takeaways.** Cards plus handoffs cut wrong answers on unanswerable questions from 67% to 17% on held-out questions. The gap between dev (98%) and held-out (76%) is the keyword router overfitting to the questions it was built on; the plan's small-model router is the fix, and the held-out misses show exactly what it needs to learn (abbreviations like "birth cert", Spanish verb forms, questions phrased without a service keyword).

Not run yet (need accounts): vector search, contextual retrieval, rerank, Claude + Citations for the long tail.
