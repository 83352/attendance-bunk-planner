---
version: 1
slug: "src-app-portal-sync-page-tsx"
primary_target: "src/app/portal-sync/page.tsx"
related_targets: ["src/app/layout.tsx","src/app/page.tsx","src/app/error.tsx","src/app/not-found.tsx","src/app/loading.tsx"]
---

# dontbunk app: every screen and state

Scope: the whole frontend (`src/app/**`): sign-in, the signed-in page (questions, result, locked range, subjects, heads-up, calendar, day detail), the dialogs (How it works, Why, log-out confirm, maintenance), the install card, error, 404 and loading. Mode: Operate.

Audience and job: MGIT students on a phone between classes, one hand, asking "can I bunk today and still finish at 75%?". Task: sign in once, answer any unmarked periods, read the number, check a day.

Proof and content: the portal's exact counts and the student's own answers; nothing invented, no endorsement implied.

Constraints: every behaviour, data flow, auth path and copy fact stays. Data colour jobs stay (red only for absence). 44px targets, live result sentence, dialog focus management, hover only on hover devices, reduced motion, safe areas. Load-critical content never starts at opacity 0.

Chosen direction: **Refined current** (Transit line and Warm app were shown and rejected by the user). Keep today's identity and fix the audit findings inside it. The full contract is `.impeccable/review/direction-contract.md`; the approved comp is `.impeccable/mocks/decision/refined-current/index.html`.

Resolved: light and dark, following prefers-color-scheme (the ink header and the hard shadow, cream in dark, stay in both). The app icons and the link-preview card are drawn by `scripts/brand-assets.mjs` from one definition of the mark: a percent sign of two squares and a slash, cream and lime on an ink tile.

## Direction contract

THESIS: Today's dontbunk, tidied. Cream paper, black ink, lime and orange, Anton numbers. The heavy border and the hard offset shadow sit on only two things, the answer (the result card) and the one primary action; everything else is a quiet 1px slip or plain type on the page, so the answer leads.

OWN-WORLD: Printed paper and ink. Cream ground, paper panels, ink borders and square corners; Anton for numbers and titles, Inter for reading and pressing, mono only for machine facts (roll number, update stamp). Lime marks the student's budget, orange the primary action. Data colours keep their jobs: green present, amber bunked, red only absent and errors, slate holiday, teal exam, ochre Saturday, each also coded by shape.

STORY: The student sees the number first, trusts it because it is the portal's exact count, answers any unmarked periods in a few taps, and leaves within ten seconds or taps a day.

FIRST VIEWPORT: Phone, 375-390 px: the ink header; the result card with its tier band, the Anton number beside its sentence, the now line and the four stats. With unmarked periods, the questions lead and the result shows as a locked range. Sign-in: the question as the title, roll number, password, Keep me signed in, one orange Sign in.

FORM: Refined current, chosen over two other worlds by the user. Signature interaction: the result lifts onto its shadow as the number counts up; answering the last question folds the questions into one line and the blocks below glide into place.

FINISH: reviewed (finish review), documented (DESIGN.md), and checked in light and dark at 320, 375, 768 and 1280 px.
