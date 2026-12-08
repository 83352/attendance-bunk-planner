const TIME_ZONE = 'Asia/Kolkata';

function parseDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

export function datesBetween(start: string, end: string): string[] {
  const dates: string[] = [];
  for (let date = parseDate(start); date <= parseDate(end); date.setUTCDate(date.getUTCDate() + 1)) {
    dates.push(date.toISOString().slice(0, 10));
  }
  return dates;
}

export function dateInRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

/** Today's date (YYYY-MM-DD) in India, whatever time zone the server or browser is in. */
export function currentIstDate(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export type MonthDayCell = {
  day: number;
  iso: string;
  /** A neighbouring month's day, shown so the first and last weeks run on. */
  outsideMonth: boolean;
  count: number;
  inSemester: boolean;
  isHoliday: boolean;
  isExam: boolean;
  isSpecialSaturday: boolean;
  isToday: boolean;
  holidayName?: string;
  examName?: string;
  /**
   * How the student's day went once every class that day is marked: every
   * period attended, at least one period bunked, or absent (every period
   * bunked). Undefined for future days or days not fully marked.
   */
  attendance?: 'attended' | 'bunked' | 'absent';
  /** A period that already ended is waiting for the student to say whether they attended it. */
  needsAnswer?: boolean;
  /** Periods the student has planned to bunk that day, from the calendar. */
  plannedBunks?: number;
};

export type MonthCalendarData = {
  year: number;
  /** 0-indexed, matches Date#getUTCMonth(). */
  month: number;
  /** The previous month's last days, so day 1 lands on its weekday column (Sunday-start). */
  leadingCells: MonthDayCell[];
  dayCells: MonthDayCell[];
  /** The next month's first days, to finish the last week. */
  trailingCells: MonthDayCell[];
  totalPeriods: number;
};

/** `date` moved by `days` (negative goes back), as YYYY-MM-DD. */
export function addDays(date: string, days: number): string {
  const moved = parseDate(date);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}
