import { currentIstDate } from './calendar';

// Hyderabad, where the college is.
const LATITUDE = 17.385;
const LONGITUDE = 78.4867;
// The sun's centre sits 90.833 degrees from straight up at sunrise and sunset: its edge on the horizon, plus refraction.
const ZENITH = 90.833;

const rad = (degrees: number) => (degrees * Math.PI) / 180;
const deg = (radians: number) => (radians * 180) / Math.PI;

/** The sun's declination (degrees) and the equation of time (minutes) at a UTC instant: the NOAA solar calculator's formulas. */
function sunAt(ms: number): { declination: number; equationOfTime: number } {
  const t = (ms / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const meanLongitude = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const meanAnomaly = rad(357.52911 + t * (35_999.05029 - 0.0001537 * t));
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const centre =
    Math.sin(meanAnomaly) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * meanAnomaly) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * meanAnomaly) * 0.000289;
  const node = rad(125.04 - 1934.136 * t);
  const apparentLongitude = rad(meanLongitude + centre - 0.00569 - 0.00478 * Math.sin(node));
  const meanObliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliquity = rad(meanObliquity + 0.00256 * Math.cos(node));
  const declination = deg(Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude)));
  const y = Math.tan(obliquity / 2) ** 2;
  const l0 = rad(meanLongitude);
  const equationOfTime =
    4 *
    deg(
      y * Math.sin(2 * l0) -
        2 * eccentricity * Math.sin(meanAnomaly) +
        4 * eccentricity * y * Math.sin(meanAnomaly) * Math.cos(2 * l0) -
        0.5 * y * y * Math.sin(4 * l0) -
        1.25 * eccentricity * eccentricity * Math.sin(2 * meanAnomaly),
    );
  return { declination, equationOfTime };
}

/** The moment the sun crosses the horizon on an IST date: the rise, or the set. */
function horizonCrossing(date: string, rising: boolean): Date {
  const [year, month, day] = date.split('-').map(Number);
  const midnight = Date.UTC(year, month - 1, day);
  // Start from solar noon, then refine twice: the sun's position at the event itself, not at noon, is what counts.
  let minutes = 720 - 4 * LONGITUDE;
  for (let pass = 0; pass < 3; pass++) {
    const { declination, equationOfTime } = sunAt(midnight + minutes * 60_000);
    const cosHourAngle =
      Math.cos(rad(ZENITH)) / (Math.cos(rad(LATITUDE)) * Math.cos(rad(declination))) -
      Math.tan(rad(LATITUDE)) * Math.tan(rad(declination));
    // Hyderabad's sun always rises and sets; the clamp only guards the arithmetic.
    const hourAngle = deg(Math.acos(Math.min(1, Math.max(-1, cosHourAngle))));
    minutes = 720 - 4 * (LONGITUDE + (rising ? hourAngle : -hourAngle)) - equationOfTime;
  }
  return new Date(midnight + minutes * 60_000);
}

/** Sunrise and sunset in Hyderabad on an IST date (YYYY-MM-DD), as instants. Good to about a minute. */
export function hyderabadSunTimes(date: string): { sunrise: Date; sunset: Date } {
  return { sunrise: horizonCrossing(date, true), sunset: horizonCrossing(date, false) };
}

/**
 * Is the sun up in Hyderabad at `now`? Today is the IST date, so a device set to another time zone
 * gets the same answer as everyone else.
 */
export function isDaytimeInHyderabad(now: Date): boolean {
  const { sunrise, sunset } = hyderabadSunTimes(currentIstDate(now));
  return now >= sunrise && now < sunset;
}
