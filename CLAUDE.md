# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Commands

```bash
npm run dev         # start dev server (http://localhost:3000)
npm run build        # production build
npm run lint          # eslint
npm run typecheck    # tsc --noEmit
npm test              # vitest run (all tests, once)
npx vitest run src/domain/attendance/engine.test.ts   # run a single test file
npx vitest run -t "recovery"                           # run tests matching a name pattern
npx next typegen     # regenerate Next.js route types (CI runs this before typecheck)
node scripts/brand-assets.mjs          # redraw the icons and the link-preview card (needs a connection, for fonts)
```

CI (`.github/workflows/ci.yml`) runs, in order: `next typegen` → `lint` → `typecheck` → `test` → `build`, on pushes to `main` and on pull requests.

## Branches

`main` is the portal-sync app described below. `portal` holds the previous `main`: a section-picker calculator backed by Supabase with an admin panel. They were swapped, so older history and docs may describe the Supabase app.

## Architecture

**The data comes from CampX, not a database.** `src/lib/portal/campx-client.ts` is a thin client for the CampX student portal's unofficial API (MGIT tenant headers). `signIn` uses the password for exactly one request and never stores or logs it; `loadPortalData` fetches the current semester, the primary attendance counts and the classroom timetable; `loadSubjects` fetches the slow per-subject summary, which is loaded only when the student opens Subjects. `resolveOwnSessions` drops the other batch's concurrent lab when a section splits. Callers go through `src/lib/portal/portal-cache.ts`, an in-memory per-session cache: the semester for 12 h, the first screen for 2 min, and subjects for 10 min. Failures are never cached, and `forgetSession` runs on log-out or an expired session.

**Stale tabs after a deploy.** A page loaded before a deploy can't call the new deployment's server actions. Client callers catch that with `actionFailureMessage` / `isStalePage` (`src/lib/action-errors.ts`) and ask the student to reload, rather than showing the error page or a "CampX is slow" notice.

**Every portal response is shape-checked.** `getJson` runs each body through a checker in `src/lib/portal/contract.ts`, which throws `PortalContractError` if a field dontbunk reads is missing or has the wrong type, or if an endpoint is gone (404/405/410). That error becomes `{ status: 'maintenance' }` and the page shows the blocking `MaintenanceNotice`. Only check fields that are actually read: checking an unused field risks locking students out over a harmless portal change.

**Site-wide maintenance switch.** `src/lib/maintenance.ts` exports `SITE_UNDER_MAINTENANCE`, read on the server only. When it's on, `src/app/layout.tsx` renders the notice instead of any page, `portal-sync/page.tsx` skips all portal work, and both server actions refuse. `MAINTENANCE_MODE=off|on` overrides it per deployment.

**One production address.** Production builds redirect every other address of a deployment (its own URL, the team and branch URLs) to `dontbunk.vercel.app` (`redirects()` in `next.config.ts`, keyed on `VERCEL_ENV`). Previews keep their own address, so a preview link shows the preview; don't move this rule back into `vercel.json`, which can't tell the two apart.

**Sign-in lifecycle** (`src/app/portal-sync/`). `actions.ts` has one server action, `syncFromPortal`, which handles sign-in and log-out by `intent`, plus `fetchSubjects`. Failed sign-ins are rate limited in memory (`rate-limit.ts`; per instance, so best effort). `session.ts` stores the portal's session token, plus the roll number, as AES-256-GCM-encrypted, deflated JSON split across `dontbunk_portal.0`, `.1`, … cookies (browsers drop a cookie over about 4 KB), keyed from `SESSION_SECRET`. Without the secret in production, nothing is stored: the student is signed in for that visit only (`kept: false`), the portal session is ended right away (with `after`), and the Subjects card says it isn't available rather than sending them back to sign-in. `PortalSyncForm` switches between the login card, the maintenance notice and the result. Issues found later (an expired session, a contract failure in Subjects) are raised through `onLateIssue`. CampX ends every sign-in after about a day (`tokenExpiry` at login, kept as `PortalSession.expiresAt`) and has no refresh. "Keep me signed in" (`remember.ts`, a checkbox ticked by default, only offered when `REMEMBER_SECRET` is set) keeps the roll number and password AES-256-GCM-encrypted in the `dontbunk_remember` cookie, tied to a `remembered_sign_ins` row (migration 019, reached only through its token-checking RPCs) whose one-time token is swapped on every re-sign-in, with a fixed 30-day end; when CampX answers 401, the page renders `{ status: 'resuming' }` and `PortalSyncForm` calls the action with intent `resume` (a page render can't set cookies), while `fetchSubjects` signs back in itself. A refused saved password deletes the cookie; log-out deletes it too.

**Calendar overrides patch the portal.** `src/lib/portal/calendar-overrides.json`, keyed by CampX semester number, holds hand-entered holidays, special Saturdays, exams and buggy sessions to ignore. Each entry's optional `start` is the semester's first day; `loadCalendarOverrides` drops anything dated before it, so a past semester's working Saturdays are never synthesized (and asked about) in the next one. `patchedTimetable` (`to-calculation-input.ts`) only fills gaps: it drops ungraded sessions on holidays and synthesizes special-Saturday and future exam sessions (flagged `synthetic`). Once the portal publishes the same thing, its rows win. `buildCalculationInput` turns portal data, the student's answers about ungraded past periods (kept in localStorage, `saved-answers.ts`) and the overrides into the domain's `CalculationRequest`.

**Domain layer is framework-free.** `src/domain/schedule/` (date helpers and calendar types) and `src/domain/attendance/` (bunk/recovery calculations) have no React or portal imports and are unit-tested next to the source. `calculateAttendance` takes the portal's exact held/attended counts (never its rounded percentage), one entry per future period, and the exam ranges. Exam periods count toward the percentage but are never bunkable: the bunk budget is capped at the regular periods left. Business rule changes belong here first; UI just renders `AttendanceResult`.

**Calendar day-type precedence**: holiday > exam > working/special Saturday > the portal's own rows. `patchedTimetable` applies it to what the result counts, and `portalMonthData` (`src/lib/portal/month-data.ts`, rendered by `MonthGrid`/`MonthCalendar`) to what the calendar shows; keep them in the same order, or the calendar and the result will disagree.

**Batches.** `resolveOwnSessions` (`campx-client.ts`) keeps one row per time slot where it can: a graded row first, then the student's batch (by group name), then a subject they've been graded in. Rows left for the same subject are one class listed per batch, so only one is kept.

**All "today" logic goes through IST, not wall-clock time.** `currentIstDate()` in `calendar.ts` converts via `Intl.DateTimeFormat` with `Asia/Kolkata`, and dates are compared as IST date strings. Today itself is always excluded from the future periods (attendance for today isn't final yet); today's classes that have ended but aren't marked are asked about. The client's clock comes from `useNow` (`src/lib/use-now.ts`): it starts at the server's `serverNow` so hydration matches, then ticks each minute, so a tab left open picks up ended classes and a new day. Pass `todayIso` down rather than calling `new Date()` in render.

**Debug-only UI.** The "Data check" panel (`RawDataDump`) and per-call timings under sync errors are hidden unless `NEXT_PUBLIC_SHOW_DATA_CHECK=1` (`src/lib/data-check.ts`).

**Dev states page.** `/dev/states?s=<scenario>` (development only; `notFound()` otherwise) renders every screen and state with a made-up student, so design work needs no CampX sign-in. `press=Label|Label` clicks controls after load, `still=1` stops all motion (and hides the Next dev badge) for screenshots, `scheme=light` forces the light palette on a dark machine, `arrive=1|<ms>|click` mounts the page as a sign-in would so arrival motion plays.

**Tailwind v4 tokens, one CSS-first theme.** `src/app/styles/tokens.css` defines the whole design system via `@theme` (colors, shadows, animations) and `@utility` blocks — there's no `tailwind.config.js`. Only the token colors exist (`bg-ground`/`bg-panel`/`bg-field`, `text-ink`/`text-muted`/`text-faint`, `border-edge`/`border-rule`, `bg-lime`, `bg-orange`, the tier, data and calendar colors); never a raw color in a component. There are two palettes, light and dark, behind the `dark` custom variant (see the light/dark switch below). The heavy border and the hard offset shadow belong to the result card and the one primary action only; everything else is a 1px `slip` or plain type. The body sets `overflow-wrap: break-word`, so a long portal word wraps instead of widening the page. Animations are `--animate-*` theme keys (used as `animate-*` classes). Dialogs and `<details>` dropdowns are animated globally there, and a global `prefers-reduced-motion` rule switches all motion off except a short fade on the dialog scrim. Dialog panels animate by transform only, never opacity.

**Motion is for what arrives.** The first paint is shown as is; entrance motion plays only for blocks that mount after the page is up (`useArrivedLater`, `useHydrated` in `src/lib/use-arrived-later.ts`). After a sign-in the result card lifts in and its number counts up; restored from saved answers (`restored`) it only fades in (`animate-appear`) with its final number. When the last question is answered, the blocks below glide to their new places (`fold.ts`, FLIP, transforms only). When one block replaces another (questions and their summary, the result), focus moves to the new block's heading or button, without scrolling.

**A returning student's first paint.** Saved answers live in localStorage, which the server can't read, so the page draws both the questions and the answered view (the summary plus `ResultSkeleton`, the same skeleton `loading.tsx` uses), and an inline script (`keptAnswersScript`) marks the parent `data-kept-answers` before the first paint; CSS on `data-until-read` shows one of them. No question flashes and folds away on a reload.

**Planned bunks.** The calendar's day view lets a student plan bunks per class or for the whole day. Plans are `answerKey`s in localStorage (`dontbunk.portal.plans`, `saved-answers.ts`), pruned to `plannableSessions` (after today, not suspended, no exam days). `buildCalculationInput` flags those periods `plannedBunk`; `calculateAttendance` takes them off the budget (`maximumBunks`), reports `planOverBudgetBy` (the result turns red) and `finalPercentageAsPlanned`, and recovery counts only unplanned periods. The server can't read plans either: with no questions left, the page draws the plain result and a skeleton, and `keptPlansScript` marks `data-kept-plans` before the first paint so CSS (`data-until-read="planned|unplanned"`) shows the right one; after hydration the card remounts with the plan counted.

**Light/dark switch.** `tokens.css` defines the `dark` variant: `<html data-scheme="dark">`, or the system's dark scheme unless `data-scheme="light"`; the dark palette is written once under `@variant dark`. `schemeScript` (`src/lib/scheme.ts`, inline in `<head>`) sets `data-scheme` from localStorage `dontbunk.scheme` before the first paint. `SchemeToggle` in the header flips it with a View Transition crossfade (plus a 300 ms timer, because a tab that isn't drawing never runs the transition's callback); picking the system's own scheme forgets the choice. Its icon and label are picked by CSS, so the server render never mismatches.

**Page frame and brand assets.** `PageShell` (header, content column, footer) wraps every page. The icons (`icon.svg`, `favicon.ico`, `apple-icon.png`, `public/icon-512*.png`) and `public/og-card.png` are drawn by `scripts/brand-assets.mjs` from one definition of the mark; rerun it rather than editing the images. The custom `phone:` breakpoint (`--breakpoint-phone: 650px`) is a `min-width` variant like any standard Tailwind breakpoint, i.e. `phone:*` classes apply at **≥650px** (wide screens), while unprefixed classes are the baseline that also covers real small phones. This reads backwards from the name — verify with a real narrow-viewport check before assuming a `phone:` override is mobile-specific.

**Lines of facts.** A left-aligned line of " · "-separated facts ("Sat 5 Dec · 13:40 · 3 periods", "You're at 81.93% now · 75% needed") goes through `Phrases` (`src/app/Phrases.tsx`) rather than inline text: it wraps only between phrases, and no line starts or ends with a dot.
