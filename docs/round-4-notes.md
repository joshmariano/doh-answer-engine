# Round 4 notes (resident and UI stress tests)

- The engine keeps conversation context: `answer(q, kb, { lang, context })` returns `r.context` to pass into the next turn. `{ service: id, overview: true }` answers for a service the resident tapped.
- New routes: `clarify` (with `options`), `chat` (greeting/thanks), `guard:safety` (abuse, trafficking). `r.lead` carries a condolence, a Haitian Creole notice or a safety line.
- Known limits: safety routing is rule-based and caught 23 of 30 urgent messages in unseen wording on its first run; add a small model classifier before public use. Spanish text and the Creole notice need native-speaker review. Creole questions are understood by keyword only and answered in English.
- UI checks (Playwright + axe-core): no horizontal scroll at 320 px, 44 px tap targets on touch devices, keyboard-only flow, 0 WCAG 2.2 AA violations on all tabs and answer types, about 1 ms per answer.
