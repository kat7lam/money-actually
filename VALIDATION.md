# Validation

Prepared from the original site's published version 10 (commit `8f0143cf745c67fb6056df3243867665538538ea`).

14 automated checks passed on November 28, 2026:

- Server persistence and session restoration.
- Alternating assignments and repeated start requests.
- Recovery from an interrupted write without duplicate spending or answer rows.
- Final reflections, optional fields, scores, and flagged repeat visits.
- Consent, form schema, revision, origin, and affordability validation.
- Lottery and investment settlement without rerolling on a retried request.
- Aggregate chart suppression and exclusion of private fields from chart responses.
- Session expiry and absence of a public researcher export endpoint.
- Safe handling of formula-like spreadsheet text and script-like response text.
- Relative asset paths for GitHub repository URLs.
- Client handling of acknowledged responses, unconfirmed saves, unrelated-origin messages, and missing configuration/storage.

Checks use a simulated SpreadsheetApp/HtmlService environment. A browser preview was attempted but the local preview connection timed out. A real Google Apps Script deployment, its permissions, browser embedding behavior, and live Sheet writes have **not** been verified in the owner's account. Follow the live save check in START_HERE.md before inviting participants.

The quiz does not start collecting responses until a valid deployment URL has been added to config.js. The original live website and its existing responses were not modified.
