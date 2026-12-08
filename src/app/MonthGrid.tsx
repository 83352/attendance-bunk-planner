'use client';

import { Fragment } from 'react';
import type { MonthCalendarData } from '@/domain/schedule/calendar';
import { formatDay, formatWeekdayDay } from '@/lib/format-date';
import { CheckIcon, CrossIcon, HalfIcon } from './icons';
import type { PortalTimetableSession } from '@/lib/portal/campx-client';
import { dayHasDetails } from '@/lib/portal/month-data';
import { answerKey, type Answer } from '@/lib/portal/saved-answers';
import { Phrases } from './Phrases';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const WEEKDAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];


/**
 * Attendance is coded by shape as well as colour (so it reads without colour
 * vision, and in sunlight): tick = attended, half circle = bunked a period,
 * cross = absent all day. Day types get a letter: H holiday, E exam, W working Saturday.
 * A day ahead with planned bunks shows how many periods: −2.
 */
function AttendanceMark({ kind }: { kind: 'attended' | 'bunked' | 'absent' }) {
  if (kind === 'attended') return <CheckIcon size={14} className="text-present" />;
  if (kind === 'bunked') return <HalfIcon size={14} className="text-amber" />;
  return <CrossIcon size={14} className="text-absent" />;
}

function DayTypeMark({ letter }: { letter: 'H' | 'E' | 'W' }) {
  return <span aria-hidden="true" className="text-micro font-extrabold">{letter}</span>;
}
const ATTENDANCE_LABEL = { attended: 'Attended every period', bunked: 'Bunked at least one period', absent: 'Absent (every period bunked)' } as const;

type MonthGridProps = {
  data: MonthCalendarData;
  showHeading?: boolean;
  /** The day's real sessions from the portal timetable, keyed by ISO date. Enables tap-to-expand. */
  sessionsByDate?: Map<string, PortalTimetableSession[]>;
  /** Today (YYYY-MM-DD, India): tells upcoming classes from ones that are waiting to be marked. */
  todayIso: string;
  expandedDay?: string | null;
  onDayClick?: (iso: string) => void;
  /** Periods the student can answer from the tapped day (keys from answerKey), and the handler. */
  answerableKeys?: ReadonlySet<string>;
  onAnswer?: (session: PortalTimetableSession, answer: Answer) => void;
  /** Classes the student can plan to bunk from the tapped day (keys from answerKey), the planned ones, and the handler. */
  plannableKeys?: ReadonlySet<string>;
  plannedKeys?: ReadonlySet<string>;
  onPlan?: (keys: string[], planned: boolean) => void;
  /** What the plan does to the result ("9 more you can bunk"), for the tapped day's last line. */
  planEffect?: string | null;
};

/**
 * One month's day grid: period count, and colored markers for holidays,
 * exams, and working Saturdays. Tapping a day shows its real classes.
 */
export function MonthGrid({ data, showHeading = true, sessionsByDate, todayIso, expandedDay, onDayClick, answerableKeys, onAnswer, plannableKeys, plannedKeys, onPlan, planEffect }: MonthGridProps) {
  const { year, month, leadingCells, dayCells, trailingCells } = data;

  const cells = [...leadingCells, ...dayCells, ...trailingCells];
  const rows: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  return (
    <div>
      {showHeading && <div className="section-title pl-1">{MONTH_NAMES[month]} {year}</div>}
      <div className="mt-3 mb-1.5 grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map((label) => <span key={label} className="text-center text-meta leading-none font-semibold text-muted">{label}</span>)}
      </div>
      {/* The weeks slide when the month changes (MonthCalendar sets the direction); the weekday row above stays put. */}
      <div className="grid gap-1 in-data-[month-dir=next]:animate-month-next in-data-[month-dir=prev]:animate-month-prev">
      {rows.map((row, rowIndex) => {
        const expandedCell = row.find((cell) => cell.iso === expandedDay);
        return (
          <div key={rowIndex}>
            <div className="grid grid-cols-7 gap-1">
              {row.map((cell) => (
                <DayCell
                  key={cell.iso}
                  cell={cell}
                  isExpanded={cell.iso === expandedDay}
                  isTappable={!!onDayClick && dayHasDetails(cell, sessionsByDate?.get(cell.iso)?.length ?? 0)}
                  onDayClick={onDayClick}
                />
              ))}
            </div>
            {expandedCell && (
              <DayExpansion
                cell={expandedCell}
                sessions={sessionsByDate?.get(expandedCell.iso) ?? []}
                todayIso={todayIso}
                answerableKeys={answerableKeys}
                onAnswer={onAnswer}
                plannableKeys={plannableKeys}
                plannedKeys={plannedKeys}
                onPlan={onPlan}
                planEffect={planEffect}
              />
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}

type DayCellProps = {
  cell: MonthCalendarData['dayCells'][number];
  isExpanded: boolean;
  isTappable: boolean;
  onDayClick?: (iso: string) => void;
};

function DayCell({ cell, isExpanded, isTappable, onDayClick }: DayCellProps) {
  const { day, iso, outsideMonth, count, inSemester, isHoliday, isExam, isSpecialSaturday, isToday, holidayName, examName, attendance, needsAnswer, plannedBunks } = cell;

  const empty = !inSemester || (count === 0 && !isHoliday && !isExam && !isSpecialSaturday);
  const detailKind: 'holiday' | 'exam' | 'special' | null = isHoliday ? 'holiday' : isExam ? 'exam' : isSpecialSaturday ? 'special' : null;

  // Tiles, not boxes. Today is ink, so it's found at a glance; a day with no college
  // reads plainly, like a calendar app's: no tile, a faint number. Red stays for absences.
  let tone = 'bg-tile text-ink';
  if (isToday) tone = 'bg-ink text-panel';
  else if (empty) tone = 'text-faint';
  else if (detailKind === 'holiday') tone = 'bg-holiday text-holiday-ink';
  else if (detailKind === 'exam') tone = 'bg-exam text-exam-ink';
  else if (detailKind === 'special') tone = 'bg-saturday text-saturday-ink';

  // Content is centred under a 4px top pad: the number lands 8px from the top whether or
  // not a dashed border is drawn, so numbers line up across the week. Wider screens get
  // taller tiles, so a 600px-wide calendar's days don't flatten into strips.
  const className = [
    'flex h-[46px] w-full flex-col items-center justify-center gap-[5px] pt-1 phone:h-14',
    tone,
    // The fill stops inside the dashed edge, so the dashes sit on the panel and read on any tile, today's ink one included.
    needsAnswer && 'border-[1.5px] border-dashed border-amber bg-clip-padding',
    // The tap area reaches halfway into each gap, so taps land on a day 46px wide on a 375px phone, where the tile itself is 42.
    isTappable && `relative after:absolute after:-inset-0.5 cursor-pointer transition-[scale] duration-200 ease-out hover:inset-ring active:scale-96 active:duration-100 ${isToday ? 'hover:inset-ring-panel' : 'hover:inset-ring-ink'}`,
    isExpanded && 'outline-2 outline-offset-2 outline-ink',
    // Another month's day is much fainter, so the weeks read on without competing with this month.
    outsideMonth && !isExpanded && 'opacity-[.42]',
  ].filter(Boolean).join(' ');

  const srDetail = [
    count > 0 ? `${formatDay(iso)}: ${count} period${count !== 1 ? 's' : ''}` : formatDay(iso),
    detailKind === 'holiday' ? `Holiday — ${holidayName ?? 'Holiday'}` : null,
    detailKind === 'exam' ? `Exam — ${examName ?? 'Exam'}` : null,
    detailKind === 'special' ? 'Working Saturday' : null,
    attendance ? ATTENDANCE_LABEL[attendance] : null,
    needsAnswer ? 'A period is waiting for your answer' : null,
    plannedBunks ? `${plannedBunks} period${plannedBunks !== 1 ? 's' : ''} planned to bunk` : null,
    isTappable ? 'Tap to see the classes' : null,
  ].filter(Boolean).join('. ');

  const handleClick = () => {
    if (isTappable && onDayClick) onDayClick(iso);
  };

  const content = (
    <>
      <span className={`text-[14px] leading-[15px] ${empty && !isToday ? 'font-medium' : 'font-bold'}`}>{day}</span>
      <span className="flex h-[14px] items-center gap-[3px]">
        {isToday ? (
          <span className="text-micro font-bold tracking-[.01em]">Today</span>
        ) : (
          <>
            {detailKind === 'holiday' && <DayTypeMark letter="H" />}
            {detailKind === 'exam' && <DayTypeMark letter="E" />}
            {detailKind === 'special' && <DayTypeMark letter="W" />}
            {attendance && <AttendanceMark kind={attendance} />}
            {needsAnswer && <span aria-hidden="true" className="text-[12px] leading-none font-extrabold text-amber-ink">?</span>}
            {!!plannedBunks && <span aria-hidden="true" className="text-[12px] leading-none font-extrabold text-amber-ink">−{plannedBunks}</span>}
          </>
        )}
      </span>
    </>
  );

  if (!isTappable) {
    return <div className={className} onClick={handleClick} aria-label={srDetail}>{content}</div>;
  }
  return (
    <button type="button" className={className} onClick={handleClick} aria-expanded={isExpanded} aria-label={srDetail}>
      {content}
    </button>
  );
}

/** "Upcoming" (hasn't happened) and "Not marked yet" (happened, portal hasn't marked it) are different states, so they get different labels. */
function sessionStatus(session: PortalTimetableSession, todayIso: string): { label: string; className: string; icon?: 'check' | 'half' } {
  if (session.isSuspended) return { label: 'Suspended', className: 'font-medium text-faint' };
  if (session.attended === true) return { label: 'Attended', icon: 'check', className: 'font-bold text-present' };
  if (session.attended === false) return { label: 'Bunked', icon: 'half', className: 'font-bold text-amber-ink' };
  if (session.date >= todayIso) return { label: session.synthetic ? 'Upcoming · not on portal yet' : 'Upcoming', className: 'font-medium text-muted' };
  return { label: session.synthetic ? 'Not on portal yet' : 'Not marked yet', className: 'font-medium text-muted' };
}

/** A long status ("Upcoming · not on portal yet") breaks only at its dot, never mid-phrase. */
function StatusLabel({ label }: { label: string }) {
  const parts = label.split(' · ');
  return parts.map((part, index) => (
    <Fragment key={index}>
      {index > 0 && ' '}
      <span className="inline-block">{part}{index < parts.length - 1 && ' ·'}</span>
    </Fragment>
  ));
}

type DayExpansionProps = Pick<MonthGridProps, 'todayIso' | 'answerableKeys' | 'onAnswer' | 'plannableKeys' | 'plannedKeys' | 'onPlan' | 'planEffect'> & {
  cell: MonthCalendarData['dayCells'][number];
  sessions: PortalTimetableSession[];
};

/**
 * The tapped day's real timetable rows, straight from the portal: a band between hairlines under that week, not a card.
 * On a day ahead each class gets a Bunk toggle, and the last line says what the plan does, with a whole-day toggle.
 */
function DayExpansion({ cell, sessions, todayIso, answerableKeys, onAnswer, plannableKeys, plannedKeys, onPlan, planEffect }: DayExpansionProps) {
  const dayLabel = formatWeekdayDay(cell.iso);
  const plannable = onPlan ? sessions.filter((session) => plannableKeys?.has(answerKey(session))) : [];
  const plannedHere = plannable.filter((session) => plannedKeys?.has(answerKey(session)));
  const periodsOf = (list: PortalTimetableSession[]) => list.reduce((sum, session) => sum + session.periods.length, 0);
  const wholeDay = plannable.length > 0 && plannedHere.length === plannable.length;
  return (
    <div className="mt-2.5 mb-1.5 animate-enter border-y border-rule">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1 pt-3 pb-2.5">
        <p className="text-[14px] leading-[18px] font-bold">
          {dayLabel}
          {cell.count > 0 && <span className="font-medium text-muted"> · {cell.count} period{cell.count !== 1 ? 's' : ''}</span>}
        </p>
        {cell.isHoliday && <p className="text-[13px] leading-[18px] font-bold text-holiday-ink">{cell.holidayName ?? 'Holiday'}</p>}
        {cell.isExam && <p className="text-[13px] leading-[18px] font-bold text-exam-ink">{cell.examName ?? 'Exam'}</p>}
        {cell.isSpecialSaturday && <p className="text-[13px] leading-[18px] font-bold text-saturday-ink">Working Saturday</p>}
      </div>
      {sessions.map((session, index) => {
        const key = answerKey(session);
        const time = session.fromTime.slice(0, 5);
        const status = sessionStatus(session, todayIso);
        const answerable = !!onAnswer && !!answerableKeys?.has(key);
        const canPlan = !!onPlan && !!plannableKeys?.has(key);
        const planned = canPlan && !!plannedKeys?.has(key);
        // A two-part status ("Upcoming · not on portal yet") would squeeze the subject to a sliver on a
        // phone, so there it goes under the subject; from 650px it has room in the right-hand column.
        const longStatus = status.label.includes(' · ');
        const notes = [session.periods.length > 1 ? `${session.periods.length} periods` : null, session.groupName, canPlan && session.synthetic ? 'not on portal yet' : null].filter(Boolean);
        // Beside a Bunk button, the first line drops to the middle of the button's label.
        const lineUp = canPlan ? 'pt-[13px]' : '';
        return (
          // Time | subject | status. The status column is capped, so a long status wraps rather than squeezing the subject.
          <div key={index} className="grid grid-cols-[auto_minmax(0,1fr)_fit-content(8.5rem)] items-start gap-x-3 border-t border-rule px-1 py-2.5">
            <span className={`text-small leading-[18px] font-bold ${lineUp}`}>{time}</span>
            <span className={`min-w-0 text-[14px] leading-[18px] font-semibold ${lineUp}`}>
              {session.subjectName}
              {notes.length > 0 && <span className="mt-0.5 block text-caption font-normal text-muted">{notes.join(' · ')}</span>}
            </span>
            {canPlan && (
              // Fixed width, so the half mark appearing doesn't shift the column.
              <button type="button" aria-pressed={planned} aria-label={`Bunk ${session.subjectName} at ${time}`} onClick={() => onPlan?.([key], !planned)} className="btn-secondary w-[88px] px-0">
                {planned && <HalfIcon size={14} className="animate-press-pop" />}Bunk
              </button>
            )}
            {!answerable && !canPlan && (
              <span className={`flex min-h-[18px] items-center gap-1.5 text-[13px] leading-[1.3] ${longStatus ? 'col-span-2 col-start-2 mt-0.5 phone:col-span-1 phone:col-start-3 phone:mt-0 phone:justify-end phone:text-right' : 'justify-end text-right'} ${status.className}`}>
                {status.icon === 'check' && <CheckIcon size={14} />}
                {status.icon === 'half' && <HalfIcon size={14} />}
                <span><StatusLabel label={status.label} /></span>
              </span>
            )}
            {answerable && (
              // The same pair as the questions above: pressed fills with ink and shows its mark (the check draws in, the half circle bounces).
              <div role="group" aria-label={`Did you attend ${session.subjectName}?`} className="col-span-2 col-start-2 mt-2.5 flex flex-wrap gap-2">
                <span className="basis-full text-caption text-muted">Not marked yet. Did you attend?</span>
                <button type="button" aria-pressed={session.attended === true} onClick={() => onAnswer(session, 'attended')} className="btn-secondary flex-1 phone:w-[124px] phone:flex-none">
                  {session.attended === true && <CheckIcon size={14} className="animate-draw" />}Attended
                </button>
                <button type="button" aria-pressed={session.attended === false} onClick={() => onAnswer(session, 'bunked')} className="btn-secondary flex-1 phone:w-[124px] phone:flex-none">
                  {session.attended === false && <HalfIcon size={14} className="animate-press-pop" />}Bunked
                </button>
              </div>
            )}
          </div>
        );
      })}
      {plannable.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-rule px-1 py-2.5">
          <span className="min-w-0 flex-1 basis-40 text-caption text-muted">
            {plannedHere.length > 0
              ? <Phrases parts={[`${periodsOf(plannedHere)} of ${periodsOf(plannable)} period${periodsOf(plannable) !== 1 ? 's' : ''} planned`, planEffect]} />
              : 'Planned bunks count in your result.'}
          </span>
          {plannable.length > 1 && (
            <button type="button" aria-pressed={wholeDay} onClick={() => onPlan?.(plannable.map(answerKey), !wholeDay)} className="btn-secondary">
              {wholeDay && <HalfIcon size={14} className="animate-press-pop" />}Bunk whole day
            </button>
          )}
        </div>
      )}
      {sessions.length === 0 && <p className="border-t border-rule px-1 py-2.5 text-small text-muted">{cell.isHoliday ? 'No classes: holiday.' : cell.isExam ? 'The portal hasn’t listed this exam’s sessions.' : 'No classes on the portal for this day.'}</p>}
    </div>
  );
}

/** The key, under the grid: attendance marks and the answer prompt on the left, day types and planned bunks on the right. */
export function CalendarLegend() {
  const item = 'flex items-center gap-2';
  const sample = 'grid size-[18px] shrink-0 place-items-center';
  const tile = `${sample} text-micro font-extrabold`;
  return (
    <div className="mt-3 grid grid-flow-col grid-cols-2 grid-rows-4 gap-x-3 gap-y-[7px] border-t border-rule px-1 pt-3 text-meta leading-[1.2] font-medium text-muted">
      <span className={item}><span className={sample}><AttendanceMark kind="attended" /></span>Attended</span>
      <span className={item}><span className={sample}><AttendanceMark kind="bunked" /></span>Bunked a period</span>
      <span className={item}><span className={sample}><AttendanceMark kind="absent" /></span>Absent all day</span>
      <span className={item}><span aria-hidden="true" className={`${tile} bg-holiday text-holiday-ink`}>H</span>Holiday</span>
      <span className={item}><span aria-hidden="true" className={`${tile} bg-exam text-exam-ink`}>E</span>Exam</span>
      <span className={item}><span aria-hidden="true" className={`${tile} bg-saturday text-saturday-ink`}>W</span>Working Saturday</span>
      <span className={`${item} col-start-1 row-start-4`}><span aria-hidden="true" className={`${sample} border-[1.5px] border-dashed border-amber text-[12px] leading-none font-extrabold text-amber-ink`}>?</span>Needs your answer</span>
      <span className={`${item} col-start-2 row-start-4`}><span aria-hidden="true" className={`${sample} text-[12px] leading-none font-extrabold text-amber-ink`}>−2</span>Planned bunks</span>
    </div>
  );
}
