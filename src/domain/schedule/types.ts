export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Holiday = {
  name: string;
  start: string;
  end: string;
};

export type SpecialSaturday = {
  date: string;
  copiedWeekday: Weekday;
};

export type ExamPeriod = {
  name: string;
  start: string;
  end: string;
  periodsPerDay: 2 | 4;
};

/** One period still to come. The engine only needs to know which day it falls on. */
export type DatedPeriod = {
  date: string;
  weekday: Weekday;
};
