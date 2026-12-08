import { describe, expect, it } from 'vitest';
import { formatDay, formatWeekdayDay } from './format-date';

describe('formatDay', () => {
  it('shows the day, then the month', () => expect(formatDay('2026-10-09')).toBe('9 Oct'));
});

describe('formatWeekdayDay', () => {
  it('shows weekday, day and month', () => expect(formatWeekdayDay('2026-11-13')).toBe('Fri 13 Nov'));
  it('passes a bad date through', () => expect(formatWeekdayDay('soon')).toBe('soon'));
});
