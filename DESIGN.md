---
name: dontbunk
description: Printed paper and ink. Cream ground, black ink, lime and orange, Anton numbers. The answer leads on a heavy frame; everything else is a quiet 1px slip.
colors:
  ground: "#f5f2e9"
  panel: "#fffdf7"
  field: "#ffffff"
  ink: "#111111"
  muted: "#55555a"
  faint: "#6a6a70"
  rule: "#d8d4ca"
  tile: "#f0ece1"
  skeleton: "#e6e1d3"
  lime: "#b7f14a"
  lime-ink: "#14261c"
  orange: "#ff4b00"
  on-orange: "#111111"
  tier-yellow: "#f4d035"
  tier-orange: "#ff8c1a"
  tier-red: "#d81a2a"
  tier-red-ink: "#ffffff"
  present-ink: "#05602f"
  absent-ink: "#a30c25"
  day-present: "#dbe8d8"
  day-amber: "#f4e6d5"
  day-absent: "#fcdcd5"
  notice: "#fff0e1"
  present: "#077a40"
  amber: "#b56d00"
  amber-ink: "#6b4300"
  absent: "#c8102e"
  error: "#a00d1e"
  error-tint: "#ffe1da"
  holiday: "#dce3ee"
  holiday-ink: "#34445f"
  exam: "#d6efe9"
  exam-ink: "#17675a"
  saturday: "#f3e4ad"
  saturday-ink: "#574300"
  header: "#111111"
  header-ink: "#f5f2e9"
  dark-ground: "#121110"
  dark-panel: "#1b1a17"
  dark-field: "#23211d"
  dark-ink: "#f2eee3"
  dark-muted: "#a8a59c"
  dark-faint: "#8e8b83"
  dark-rule: "#34322c"
  dark-tile: "#262420"
  dark-header: "#000000"
typography:
  hero:
    fontFamily: "Anton, Arial Narrow, sans-serif"
    fontSize: "96px"
    fontWeight: 400
    lineHeight: 0.9
    letterSpacing: "-0.01em"
  h1:
    fontFamily: "Anton, Arial Narrow, sans-serif"
    fontSize: "40px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.005em"
  stat:
    fontFamily: "Anton, Arial Narrow, sans-serif"
    fontSize: "30px"
    fontWeight: 400
    lineHeight: 1
    letterSpacing: "0.005em"
  section-title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  lead:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  small:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.4
  caption:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.3
  micro:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  none: "0px"
  dot: "9999px"
spacing:
  gap-xs: "4px"
  gap-sm: "12px"
  pad-card: "16px"
  pad-card-wide: "20px"
  column-gutter: "16px"
  column-gutter-wide: "32px"
components:
  button-primary:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.on-orange}"
    rounded: "{rounded.none}"
    padding: "0 20px"
    height: "54px"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0 14px"
    height: "44px"
  button-secondary-pressed:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
    rounded: "{rounded.none}"
    padding: "0 16px"
    height: "44px"
  input:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.none}"
    padding: "0 12px"
    height: "48px"
  checkbox-checked:
    backgroundColor: "{colors.lime}"
    size: "22px"
  slip:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.none}"
  frame:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.none}"
  site-header:
    backgroundColor: "{colors.header}"
    textColor: "{colors.header-ink}"
    height: "52px"
  calendar-day:
    backgroundColor: "{colors.tile}"
    textColor: "{colors.ink}"
    height: "46px"
  calendar-day-holiday:
    backgroundColor: "{colors.holiday}"
    textColor: "{colors.holiday-ink}"
  calendar-day-exam:
    backgroundColor: "{colors.exam}"
    textColor: "{colors.exam-ink}"
  calendar-day-saturday:
    backgroundColor: "{colors.saturday}"
    textColor: "{colors.saturday-ink}"
  calendar-day-today:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.panel}"
---

# Design System: dontbunk

## Overview

**Creative North Star: "The Printed Slip"**

dontbunk is cream paper and black ink. The page is a warm cream ground (#f5f2e9) under an ink header bar; supporting blocks are thin-ruled paper slips; one block, the answer, is a heavy-bordered frame that lifts onto a hard offset shadow. Corners are square everywhere. Anton sets the numbers and the page title, Inter does all reading and pressing, and a mono face appears only for machine facts (the roll number example, the "Updated 4:05 pm from CampX" stamp).

Density is phone-first: one column of at most 600px of content (632px with gutters), 16px gutters, blocks stacked with small gaps. The answer leads. When periods are unmarked, the questions frame leads instead and the result waits locked behind them. The voice is friendly student slang but the numbers are exact and never decorated.

A dark palette exists under `prefers-color-scheme: dark` (unless `<html data-scheme="light">`), with the same job for every colour; the ink and the hard shadow flip to cream, lime, orange and the tier bands keep their light values.

**Key Characteristics:**
- Two registers only: heavy frame (the answer) and 1px slip (everything else).
- Anton for numbers and titles, Inter for reading and pressing, mono for machine facts.
- Lime marks the student's budget and the safe tier; orange marks the one primary action.
- Data colours keep one job each, and every one is also coded by shape or letter.
- Motion is for what arrives after the page is up, never for first paint.

## Colors

A cream-and-ink paper palette with two loud brand colours and a set of single-purpose data colours.

### Primary
- **Signal Orange** (#ff4b00): the primary action and nothing else (Sign in, the one orange button per screen); also the text caret colour in inputs.
- **Budget Lime** (#b7f14a): the safe tier band, the wordmark's "bunk" on the header, the ticked checkbox, and text selection. It always carries Lime Ink (#14261c).

### Secondary (result tiers, always judged at 75%)
- The result card's top (title band, number, sentence and the lines under it) is filled with its tier colour, with that tier's ink on every line: Budget Lime with Lime Ink (11.9:1), Careful Yellow (#f4d035) with ink text (12.5:1), Tight Orange (#ff8c1a) with ink (8.1:1), Danger Red (#d81a2a) with white (5.1:1). The tier fills keep their light values in the dark palette. The page background is never tinted.
- **Careful Yellow** (#f4d035) with ink text: the Careful tier.
- **Tight Orange** (#ff8c1a) with ink text: the Tight tier. Distinct from Signal Orange; it is a status band, not an action.
- **Danger Red** (#d81a2a) with white text: the Danger tier band.

### Tertiary (data, one job each)
- **Present Green** (#077a40): attended marks, "signed in" dot, the answered count, the safe subjects count.
- **Bunked Amber** (#b56d00, text in #6b4300): bunked marks and the dashed border on days waiting for an answer.
- **Absent Red** (#c8102e): absence only. Error text and borders use the deeper Error Red (#a00d1e) on an Error Tint (#ffe1da) strip.
- **Day tints** (a past day's tile takes what happened): Attended #dbe8d8, Bunked #f4e6d5, Absent #fcdcd5 (dark #28382b, #3e331f, #432b27), each about 16% (20% dark) of the data colour over the panel. Marks on them use Present Ink (#05602f; dark #4cc38a), Amber ink and Absent Ink (#a30c25; dark #ff8585), 6:1 and up (5.3:1 and up dark). Precedence: today, holiday, exam, Saturday, attendance tint, plain; a day waiting for an answer and future days stay plain.
- **Heads up notice** (#fff0e1, dark #36291d): faint Tight Orange with a 1px Tight Orange edge.
- **Holiday Slate** (#dce3ee, ink #34445f), **Exam Teal** (#d6efe9, ink #17675a), **Saturday Ochre** (#f3e4ad, ink #574300): day-type calendar tiles.

### Neutral
- **Cream Ground** (#f5f2e9): the page. **Paper Panel** (#fffdf7): slips, frames, dialogs. **Field White** (#ffffff): inputs.
- **Printer's Ink** (#111111): text, every border, and the hard shadow. **Muted** (#55555a), **Faint** (#6a6a70, days without college and placeholders), **Rule** (#d8d4ca, hairlines inside a panel), **Tile** (#f0ece1, a calendar day with classes), **Skeleton** (#e6e1d3).
- **Header Ink Bar** (#111111) with cream text (#f5f2e9).
- Dark palette (frontmatter `dark-*`): ground #121110, panel #1b1a17, field #23211d, ink and shadow #f2eee3, header #000000; the data colours are lifted for contrast (present #4cc38a, amber #e8a317, absent #ff6b6b, error #ff8a80).

### Named Rules
**The One Orange Rule.** Orange means the primary action and only that. The Tight tier band is a different, lighter orange and never a button.
**The Red Is Absence Rule.** Red appears only for absent marks, the Danger tier, and errors. A holiday is slate, never red.
**The Shape Backs Colour Rule.** Every data colour is also coded: check for attended, half-mark for bunked, cross for absent, a letter or "?" on day tiles, a dashed border for a day awaiting an answer, ink fill for today.
**The Token Colours Only Rule.** Only the token palette exists (`--color-*: initial` clears Tailwind's defaults); never a raw colour in a component.

## Typography

**Display Font:** Anton (with Arial Narrow, sans-serif)
**Body Font:** Inter (with system-ui, sans-serif)
**Label/Mono Font:** JetBrains Mono (with ui-monospace)

**Character:** A condensed poster face for the numbers that matter, set against a plain, heavy-weighted UI sans. Tabular numerals are on by default in the body; Anton has no tabular figures, so large numbers are sized from their own advance widths to stay on one line.

### Hierarchy
- **Hero** (Anton 400, 96px max, line-height 0.9): the result number, fitted down per card width so a wide figure like 71.23% still fits a small phone.
- **H1** (Anton 400, 40px, 46px at 650px and up, 52px at 1024px and up, line-height 1): the sign-in question "Can I bunk?".
- **Stat** (Anton 400, 30px, line-height 1): the four numbers under the result; shrinks together when one is a date.
- **Section title** (Inter 800, 17px, 1.15, -0.01em): every block title ("Did you attend these?", "Subjects").
- **Lead** (Inter 700, 17.5px beside the hero number, 17px on wide sign-in): the sentence that explains the number.
- **Body** (Inter 400, 15px, 1.5): reading text. **Small** 13.5px, **caption** 12.5px, **meta** 12px: supporting notes and counts. 11px is the floor.
- **Label** (Inter 700, 14px): form labels and buttons (primary 17px / 800, secondary 14px / 700).
- **Mono** (JetBrains Mono 500, 12px): the roll number example and the "Updated ... from CampX" stamp, only.

### Named Rules
**The Machine Facts Only Rule.** Mono is reserved for what a machine produced (a roll number format, an update stamp, debug timings). It is never used for emphasis.
**The Wide Dash Rule.** Anton's en dash reads as a hyphen, so ranges in Anton use the `rng` span (scaled 1.7x horizontally).
**The Phrase Break Rule.** A line of " · "-separated facts ("Sat 5 Dec · 13:40 · 3 periods") wraps only between phrases, and no line starts or ends with a dot: set it with `Phrases` (`src/app/Phrases.tsx`), never as inline text.

## Layout

One centred content column (`page-column`): 16px side gutters and 632px max width, widening to 1144px with 32px gutters at 1024px and up for the two-column signed-in page. Header, main and footer all share the column so edges line up. The page is at least one screen tall so the footer rests at the bottom on short pages.

The custom `phone:` breakpoint is min-width 650px: it means wide screens, not phones. Unprefixed classes are the small-phone baseline; verify with a narrow viewport before assuming a `phone:` override is mobile-specific. The day pop-up is a bottom sheet below 650px and a full-height drawer down the right edge from 650px; the install overlay is full-screen at every width.

Spacing is tight and uniform: 16px card padding (20px at 650px and up), 14-16px between a card's inner rows, 4px gaps in the calendar grid. Blocks above a hard shadow carry `mb-1` because the 5px shadow eats the gap. Tap targets reach 44px (buttons 44px, inputs 48px, primary 54px; small links extend their hit area with a pseudo-element).

## Elevation & Depth

Flat by default; depth is structural, never ambient. There are no blurred shadows anywhere. Depth comes from three tiers of ink border plus a hard, unblurred offset shadow in the ink colour (cream in dark mode).

### Shadow Vocabulary
- **Frame** (`box-shadow: 5px 5px 0 var(--color-shadow)`, 3px border): the answer (result card), plus the other full-attention surfaces listed in the rule below.
- **Primary action** (`box-shadow: 4px 4px 0`, 3px border): the one orange button. Hover moves it -1px and grows the shadow to 5px; press moves it 3px,3px and shrinks the shadow to 1px; pending stays half pressed.
- **Pop** (`box-shadow: 3px 3px 0`, 2px border): small popovers (the info tip).
- **Input focus:** none. A focused field looks like any other (the owner's call, December 2026); an invalid one keeps its Error Red border.

### Named Rules
**The Two Things Rule.** As the build has it, the heavy 3px border and 5px hard shadow are the frame, and it is used on: the result card and its skeleton (the answer), the questions card when it leads or is reopened, dialog panels (How it works, Why dontbunk needs this, the maintenance notice), and the error and 404 cards. This is wider than "the answer and the one primary action": the primary action has its own 3px/4px shadow, and the other frames are full-attention surfaces that replace the page. Everything supporting stays a slip.
**The Slip Rule.** A supporting block (subjects, signed-in bar, sign-in form, notices) is a 1px ink border on paper with no shadow. Never add a hard shadow to a slip.
**The Lift Rule.** A frame arrives flat and lifts onto its shadow; the primary button's press is the same mark played backwards.

## Shapes

Square corners everywhere (`border-radius: 0`): panels, buttons, inputs, checkboxes, calendar tiles. The only round shapes are the 8px "signed in" status dot and the three loading dots. Borders carry the form language in four weights: 1px (slip, hairline dividers in `rule`), 2px (secondary and ink buttons, inputs, tier band divider, popovers), 3px (frame, primary button). Dialog bottom sheets drop their side and bottom borders and shadow so they sit flush to the screen edge. Day tiles are tiles, not boxes: filled, borderless, with a dashed amber edge only when an answer is owed.

## Components

### Buttons
- **Shape:** square (0px), Inter bold.
- **Primary:** orange fill, ink 3px border, 54px tall, full width, 17px / 800, hard shadow 4px. One per screen.
- **Secondary:** paper fill, 2px ink border, 44px tall, 14px / 700; hover tints to Tile; a pressed choice (`aria-pressed`) fills with ink and paper text.
- **Ink:** ink fill, paper text, 2px border: a confirming action.
- **Quiet:** an underlined text button (13.5px, 700) for minor actions; a muted variant (600) for secondary ones. Underline colour strengthens on hover.
- **Focus:** no ring anywhere, the browser's own included (the owner's call, December 2026). An outline a component draws on purpose, like the calendar's open day, still shows.

### Cards / Containers
- **Slip:** paper, 1px ink border, no shadow. Subjects, sign-in form, notices.
- **Frame:** paper, 3px ink border, 5px hard shadow, 16px padding (20px wide). The result card's top is filled with the tier colour and its own ink: a 40px title row holding the title and the tier word, a 2px divider beneath it, then the Anton number beside its sentence, the "You're at X% now · 75% needed" line and the mono update stamp, all on the tier fill. Below it sits a hairline-topped four-stat grid (two columns, four across once the card is 560px wide).
- **Popover (pop):** paper, 2px border, 3px shadow.

### Inputs / Fields
- **Style:** 48px tall, 2px ink border, Field White, 16px Inter 500, square, orange caret. A label above (14px bold) and, for the roll number, a mono hint.
- **Focus:** no outline and no shadow. **Error:** border turns Error Red, message below in 13px Error Red, a short shake on first appearance; form-level errors are an Error Tint strip with a cross icon.
- **Checkbox:** 22px square, 2px ink border, fills lime with an ink check that springs in. "Keep me signed in" is ticked by default.

### Navigation
The site header is a 52px ink bar spanning edge to edge (and under a notch) with the "dontbunk" wordmark in Anton 25px (the "bunk" in lime) at the left and the How-it-works trigger at the right, aligned to the page column. Header rule is the same ink in light, a #34322c hairline in dark.

### Calendar day tiles (signature)
A 46px tile (56px at 650px and up) with the day number and a shape mark: Tile fill for a day with classes, slate for a holiday, teal for an exam, ochre for a working Saturday, ink fill with paper text for today, no tile and a Faint number for a day without college. A day with a period awaiting an answer gets a dashed 1.5px amber border and a "?". Days in other months drop to 42% opacity. A tappable day's hit area reaches halfway into each 4px gap, so a 42px tile on a 375px phone takes taps 46px wide. A tapped day opens its classes in a modal pop-up, never in the grid: a bottom sheet below 650px, a full-height panel sliding in from the right edge from 650px up. Its header row is the day's title ("Mon 30 Nov · 7 periods") with Close; below it a hairline-ruled list with Attended / Bunked (or Bunk) secondary-button choices. The open day keeps its ink outline in the grid.

### Questions and arrival (signature)
Unmarked periods become a frame titled "Did you attend these?" with an "N of M answered" count. Answering the last one folds the frame into a one-line slip summary and the result lifts in; the blocks below glide to their new places (FLIP, transforms only, 420ms; a new block fades in after 240ms).

### Motion
- Easing: expo-out (`cubic-bezier(.16,1,.3,1)`) for almost everything; a light spring (about 4.5% overshoot) for lifts, dialogs, checks and sheets; a quick ease-in for exits.
- Arrival only: `animate-enter` (10px rise, 420ms) and `animate-lift` (560ms, flat to shadow) play only for blocks that mount after the page is up (`useArrivedLater`); first paint is shown as is. A result restored from saved answers only fades in (`animate-appear`, 180ms) with its final number. The result number counts up; the tier-filled top of the result card flashes once when an answer changes it.
- Dialog panels move by transform only (never opacity); the scrim fades.
- Reduced motion: slides, scales and loops are removed; arrivals become short fades, loading becomes a steady tint pulse, numbers land at once.

## Do's and Don'ts

### Do:
- **Do** keep the heavy frame (3px border, 5px hard unblurred shadow) to the answer, the leading questions, dialogs and the error and 404 cards; make every supporting block a 1px slip.
- **Do** use square corners (0px) on everything; only status and loading dots are round.
- **Do** use Anton only for numbers, the sign-in title and the wordmark; Inter for everything else; mono only for machine facts.
- **Do** use lime for the student's budget (safe tier, ticked box, wordmark accent) and orange for the single primary action.
- **Do** pair every data colour with a shape or letter, and keep red for absence, Danger and errors.
- **Do** take colours from the token palette and switch with `prefers-color-scheme`; verify new pairs at 4.5:1 for text and 3:1 for marks in both palettes.
- **Do** animate only content that arrives after the page is up, with transforms and opacity, and provide the reduced-motion fade.
- **Do** keep 44px minimum tap targets. **Don't** add focus rings or keyboard handling back unasked.

### Don't:
- **Don't** add blurred or ambient shadows, gradients, or rounded corners; depth is a hard offset shadow or nothing.
- **Don't** put a hard shadow on a slip, or a second orange button on a screen.
- **Don't** use a raw hex or a default Tailwind colour in a component.
- **Don't** use mono, Anton, or a system face for ordinary reading or labels.
- **Don't** colour a holiday red or signal state by colour alone.
- **Don't** play entrance motion on first-paint content, or let numbers jump while they count (size Anton numbers from their final text).
- **Don't** go below 11px type.
