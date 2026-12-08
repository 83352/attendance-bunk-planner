# dontbunk

Can I bunk today? dontbunk signs in to the CampX student portal as the student, reads their attendance and timetable, and works out how many periods they can still miss and finish the semester at 75%, the college minimum.

Built for MGIT's CampX workspace.

## Features

- One sign-in with the CampX roll number and password; the student stays signed in on that device until they log out
- Safe bunk count, days you can miss, bunks per week, and how many classes in a row get you back to 75%
- Asks about past periods the portal hasn't marked yet, so the number is exact
- Per-subject attendance against 75%
- Semester calendar with attendance marks, holidays, exams and working Saturdays
- Plan bunks ahead in the Planner: time away, whole days or single classes, with where you'd finish and any dip under 75% on the way
- Light and dark themes: follows the device, with a switch in the header that remembers the choice
- Holidays, exams and special Saturdays the portal hasn't published yet, added by hand (see below)
- Switches itself off with an "under maintenance" notice if the portal's responses change shape
- IST-aware date logic (`Asia/Kolkata`); today is never counted, because its attendance isn't final

## Requirements

- Node.js 22 or newer
- npm

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. Signing in needs a real CampX account.

## Environment variables

| Variable | Needed | What it does |
| --- | --- | --- |
| `SESSION_SECRET` | Production | Long random string used to encrypt the sign-in cookie. Without it, sign-in still works for that visit only: students are asked again next time and the Subjects list isn't available. Changing it signs everyone out. |
| `REMEMBER_SECRET` | Production, optional | Long random string, different from `SESSION_SECRET`, used to encrypt the details kept by "Keep me signed in". Without it the checkbox isn't shown. Changing it ends every saved sign-in until each student signs in again. |
| `NEXT_PUBLIC_SITE_URL` | Optional | Public URL for metadata, `robots.txt` and the sitemap. Defaults to `https://dontbunk.vercel.app`. |
| `MAINTENANCE_MODE` | Optional | `off` lets a deployment through while the maintenance switch is on; `on` forces maintenance. See below. |
| `NEXT_PUBLIC_SHOW_DATA_CHECK` | Optional | `1` shows the "Data check" panel and per-call portal timings, for debugging against the portal. |
| `PORTAL_TIMING_LOG` | Optional | `1` (or `true`) logs each portal call's status and duration in production (always on in development). |

Locally, put them in `.env.local`. Never commit it. On Vercel, environment changes apply on the next deploy.

## Maintenance switch

`src/lib/maintenance.ts` turns the whole site off: every page shows "dontbunk will be back soon" and sign-in is refused on the server. It is off right now. To close the site, set `ON_BY_DEFAULT` to `true` and push. `MAINTENANCE_MODE` overrides it per deployment, as above.

Separately, the site switches itself off for a student whose portal responses no longer match what dontbunk expects (`src/lib/portal/contract.ts`), so a changed portal shows a maintenance notice instead of a wrong number. The server logs which endpoint and field failed, never any student data.

## Updating the calendar

The portal is often late to publish a holiday, a special Saturday or the next exam's dates. Add them to `src/lib/portal/calendar-overrides.json`, keyed by CampX semester number (`"4"` for semester 4), and push:

```json
"start": "2026-11-30",
"holidays": [{ "name": "Dussehra vacation", "start": "2026-10-19", "end": "2026-10-23" }],
"specialSaturdays": [{ "date": "2026-10-10", "copiedWeekday": 5 }],
"exams": [{ "name": "Mid 2", "start": "2026-11-02", "end": "2026-11-07", "periodsPerDay": 2 }],
"ignoredSessions": [{ "date": "2026-07-18", "subjectName": "Node JS/React JS/Django", "fromTime": "11:15", "reason": "Portal bug" }]
```

Dates are `YYYY-MM-DD`; `copiedWeekday` is 1 (Monday) to 5 (Friday). `start` is the semester's first day: anything dated before it is ignored, so one semester's entries never carry into the next. Add a new entry when a semester begins. The portal always wins once it publishes the same thing, so stale entries are harmless.

## Calculation rules

Calendar precedence for each day:

1. Holiday: zero periods
2. Exam day: the exam's periods
3. Working Saturday: copies another weekday's timetable
4. Normal weekday: the student's own timetable from the portal
5. Other weekend: zero periods

Today is excluded. Planning starts tomorrow and runs to the end of the semester.

The counts are the portal's own held and attended periods, plus the student's answers for periods it hasn't marked yet. Exam periods count toward the percentage but can't be bunked, so the bunk budget never exceeds the regular periods left.

Planned bunks come off the bunk budget in the Planner; the main result never changes because of a plan. Only regular periods after today can be planned, never exam periods, and unplanned classes in between count as attended. A plan bigger than the budget shows how far over it is and the percentage it would finish at, and puts a red dot on the Planner button; the recovery count covers only the periods not planned as bunks.

The rules come from MGIT's academic regulations: clause 6 of MR-25 (students admitted from 2025) and clause 8 of MR-22 (earlier batches) say the same thing.

- A student needs 75% aggregate attendance across all credit and mandatory courses to sit the Semester End Examinations. This is the overall figure, not each subject's, which is why the Subjects list is for information only.
- Appearing for a theory course's internal (mid-term) exam earns two periods of attendance for that course. The calendar models a mid-term week as two attended periods a day, which matches when there's one theory exam a day.
- From 65% to under 75%, the Institute Academic Committee may condone the shortage on medical grounds, for a fee. Below 65% is never condoned. Without condonation, the student is detained and that semester's registration is cancelled. dontbunk plans to 75% and never counts on condonation.

## Security

- The CampX password is never logged or saved in a database. By default it is used for one sign-in request and then dropped.
- CampX ends every sign-in after about a day and offers no way to renew one. Unless a student unticks "Keep me signed in" (ticked by default), they have their roll number and password kept, AES-256-GCM-encrypted with a key from `REMEMBER_SECRET`, in an httpOnly cookie on their device, so the server can sign them back in. Each saved sign-in has a row in Supabase (`remembered_sign_ins`, migration 019) with only a random id and the hash of a one-time token from the cookie: every automatic re-sign-in swaps the token, an old token coming back revokes the sign-in, and it ends 30 days after that sign-in at most. Log out, or CampX refusing the saved password, revokes it and deletes the cookie. Without `REMEMBER_SECRET` or the Supabase settings the option isn't shown.
- What keeps a student signed in is the portal's own session token, encrypted (AES-256-GCM) in an httpOnly cookie on their device. Log out revokes it at the portal and deletes it.
- Failed sign-ins are rate limited per roll number and per address. This lives in each server instance's memory, so it slows guessing rather than stopping it.
- Answers to "did you attend?" questions, planned bunks and the light/dark choice stay in the student's browser.

## Project structure

```text
src/app/                 Pages and UI components
src/app/portal-sync/     Sign-in, server actions, session cookie, result screens
src/domain/              Calendar and attendance business logic (framework-free)
src/lib/portal/          CampX client, response checks, calendar overrides, portal-to-domain mapping
src/lib/maintenance.ts   Site-wide maintenance switch
```

## Validation

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

CI runs the same steps on every push to `main` and on pull requests.

## Deployment

Vercel, in the Mumbai region (`bom1`, see `vercel.json`). Set `SESSION_SECRET` (and `REMEMBER_SECRET` for Keep me signed in) for Production and Preview.

Production builds also redirect every other address a production deployment answers on (its own URL, the branch and team URLs) to the same path on `dontbunk.vercel.app`, so students only ever use the production site (`redirects()` in `next.config.ts`, on when Vercel sets `VERCEL_ENV=production`). Preview deployments keep their own address, so a preview link shows that preview.

## Branches

- `main`: this app.
- `portal`: the previous `main`, the section-picker calculator with a Supabase admin panel.

## License

This project is private unless a license is added by the repository owner.
