import { describe, expect, it } from 'vitest';
import { hyderabadSunTimes, isDaytimeInHyderabad } from './sun';

// Reference times for Hyderabad (17.385N, 78.4867E) from the sunrise-sunset.org API
// (api.sunrise-sunset.org/json?lat=17.385&lng=78.4867&date=...&formatted=0), fetched 2026-12-09.
// timeanddate.com could not be read, so these are the only published values checked against.
const REFERENCE = [
  { date: '2026-03-20', sunrise: '2026-03-20T00:50:09Z', sunset: '2026-03-20T12:56:58Z' },
  { date: '2026-06-21', sunrise: '2026-06-21T00:12:43Z', sunset: '2026-06-21T13:22:56Z' },
  { date: '2026-09-23', sunrise: '2026-09-23T00:35:03Z', sunset: '2026-09-23T12:41:54Z' },
  { date: '2026-12-09', sunrise: '2026-12-09T01:04:38Z', sunset: '2026-12-09T12:11:54Z' },
];
const minutesApart = (a: Date, b: string) => Math.abs(a.getTime() - Date.parse(b)) / 60_000;

describe('hyderabadSunTimes', () => {
  it.each(REFERENCE)('matches the published times on $date to within 2 minutes', ({ date, sunrise, sunset }) => {
    const times = hyderabadSunTimes(date);
    expect(minutesApart(times.sunrise, sunrise)).toBeLessThan(2);
    expect(minutesApart(times.sunset, sunset)).toBeLessThan(2);
  });

  it('puts the sun up for about 11 to 13 and a half hours every day of the year, longest in June', () => {
    let longest = '';
    let longestHours = 0;
    for (let month = 1; month <= 12; month++) {
      for (const day of [1, 15]) {
        const date = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const { sunrise, sunset } = hyderabadSunTimes(date);
        const hours = (sunset.getTime() - sunrise.getTime()) / 3_600_000;
        expect(hours).toBeGreaterThan(10.9);
        expect(hours).toBeLessThan(13.5);
        // Sunrise falls between 5 and 7 am IST, sunset between 5:15 and 7:15 pm IST.
        const istRise = (sunrise.getTime() / 60_000 + 330) % 1440;
        const istSet = (sunset.getTime() / 60_000 + 330) % 1440;
        expect(istRise).toBeGreaterThan(5 * 60);
        expect(istRise).toBeLessThan(7 * 60);
        expect(istSet).toBeGreaterThan(17 * 60 + 15);
        expect(istSet).toBeLessThan(19 * 60 + 15);
        if (hours > longestHours) [longest, longestHours] = [date, hours];
      }
    }
    expect(longest).toBe('2026-06-15');
  });

  it('works on a leap day and on the year ends', () => {
    for (const date of ['2028-02-29', '2026-01-01', '2026-12-31']) {
      const { sunrise, sunset } = hyderabadSunTimes(date);
      expect(sunset.getTime()).toBeGreaterThan(sunrise.getTime());
    }
  });
});

describe('isDaytimeInHyderabad', () => {
  it('is night until sunrise, day from it, and night again from sunset', () => {
    const { sunrise, sunset } = hyderabadSunTimes('2026-12-09');
    expect(isDaytimeInHyderabad(new Date(sunrise.getTime() - 1))).toBe(false);
    expect(isDaytimeInHyderabad(sunrise)).toBe(true);
    expect(isDaytimeInHyderabad(new Date(sunset.getTime() - 1))).toBe(true);
    expect(isDaytimeInHyderabad(sunset)).toBe(false);
  });

  it('is day at noon and night at midnight IST', () => {
    expect(isDaytimeInHyderabad(new Date('2026-12-09T12:00:00+05:30'))).toBe(true);
    expect(isDaytimeInHyderabad(new Date('2026-12-09T00:00:00+05:30'))).toBe(false);
    expect(isDaytimeInHyderabad(new Date('2026-12-09T23:30:00+05:30'))).toBe(false);
  });

  it('does not depend on the device time zone: it is the instant that counts', () => {
    // 07:00 IST is 01:30 UTC and 20:30 the evening before in New York: day for everyone.
    const instant = new Date('2026-06-21T07:00:00+05:30');
    expect(isDaytimeInHyderabad(instant)).toBe(true);
    expect(isDaytimeInHyderabad(new Date(instant.toISOString()))).toBe(true);
    // 04:00 IST on the same date is before sunrise, though already past noon in California's previous day.
    expect(isDaytimeInHyderabad(new Date('2026-06-21T04:00:00+05:30'))).toBe(false);
  });
});
