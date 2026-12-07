# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

MGIT engineering students, mostly on their phones, often between classes. Their job: find out whether they can skip a class (bunk) today and still finish the semester at 75% attendance, the college minimum, and what to do if they are already below it.

## Product Purpose

dontbunk signs in to the CampX student portal as the student, reads their real attendance counts and timetable, and answers "how many more periods can I miss and still end at 75%?". Success is a student trusting that number enough to act on it, and never getting caught short because of it.

## Positioning

- **Exact bunk count:** works from the portal's raw held/attended counts, never its rounded percentage, and turns them into "you can miss N more periods".
- **Knows the future calendar:** counts holidays, exams and working Saturdays the portal hasn't published yet (hand-entered overrides).
- **Recovery plan:** when a student is below 75%, says how long to attend everything to get back.
- **Faster and simpler than the portal:** one sign-in, one screen, built for a phone.

## Operating Context

- Students sign in with their CampX roll number and password; "Keep me signed in" is ticked by default. CampX ends sign-ins after about a day.
- Past periods the portal hasn't marked yet are asked about, so the number stays exact.
- Views: the result (bunk budget, days you can miss, bunks per week, recovery), per-subject attendance, and a semester calendar with attendance marks, holidays, exams and working Saturdays.
- Can be added to the phone's home screen (PWA install prompt).

## Capabilities and Constraints

- Data comes only from CampX's unofficial API (MGIT tenant). If the portal's responses change shape, the site shows a maintenance notice instead of a wrong number.
- All "today" logic is IST; today's attendance is never counted because it isn't final.
- Exam periods count toward the percentage but are never bunkable.
- The password is used for sign-in only and kept (encrypted) only while "Keep me signed in" is on.

## Brand Commitments

- Name: **dontbunk** (lowercase).
- Voice: friendly student slang, casual and a bit cheeky, like a friend who did the maths. The numbers themselves stay exact and are never joked about.

## Evidence on Hand

- No testimonials, user counts or endorsements exist. Do not invent them, and do not imply MGIT or CampX endorse dontbunk.

## Product Principles

1. The number must be right. When dontbunk can't be sure, it says so (asks, or shows maintenance) rather than guessing.
2. Answer first: the bunk count is the first thing a student sees.
3. Phone-first: everything works one-handed on a small screen.
4. Talk like a classmate, calculate like an accountant.
