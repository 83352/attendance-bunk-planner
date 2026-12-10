import { describe, expect, it } from 'vitest';
import type { AttendanceResult } from '@/domain/attendance/types';
import { hasStaleStart, semesterPhase } from './semester-phase';

const result = (heldPeriods: number, remainingPeriods: number, regularRemainingPeriods = remainingPeriods) =>
  ({ heldPeriods, remainingPeriods, regularRemainingPeriods }) as AttendanceResult;

describe('semesterPhase', () => {
  it('waits when nothing is marked and no classes are listed, even with exams ahead', () => {
    expect(semesterPhase(result(0, 0), '2027-01-02', null)).toBe('waiting');
    expect(semesterPhase(result(0, 20, 0), '2027-01-02', '2027-05-08')).toBe('waiting');
  });

  it('has started when nothing is marked but classes are listed', () => {
    expect(semesterPhase(result(0, 120), '2027-01-04', '2027-05-08')).toBe('started');
  });

  it('is over once nothing is left and the last day has passed', () => {
    expect(semesterPhase(result(300, 0), '2026-12-14', '2026-12-12')).toBe('over');
    expect(semesterPhase(result(300, 0), '2026-12-14', null)).toBe('over');
  });

  it('keeps running on its last day, and while CampX has simply not listed later weeks', () => {
    expect(semesterPhase(result(300, 0), '2026-12-12', '2026-12-12')).toBe('running');
    expect(semesterPhase(result(300, 0), '2026-12-01', '2026-12-12')).toBe('running');
    expect(semesterPhase(result(300, 40), '2026-12-01', '2026-12-12')).toBe('running');
  });
});

describe('hasStaleStart', () => {
  const entry = (start?: string) => ({ start, holidays: [], specialSaturdays: [], exams: [] });
  it('flags a start more than about seven months old', () => {
    expect(hasStaleStart(entry('2026-07-06'), '2026-12-10')).toBe(false);
    expect(hasStaleStart(entry('2026-07-06'), '2027-02-10')).toBe(true);
    expect(hasStaleStart(entry(), '2030-01-01')).toBe(false);
    expect(hasStaleStart(null, '2030-01-01')).toBe(false);
  });
});
