const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-10-09" -> "9 Oct", day first like formatWeekdayDay. Display only — the app keeps ISO dates everywhere else. */
export function formatDay(iso: string): string {
  const [, month, day] = iso.split('-');
  const name = MONTHS[Number(month) - 1];
  return name && day ? `${Number(day)} ${name}` : iso;
}

/** "2026-11-13" -> "Fri 13 Nov". The weekday is worked out in UTC so the server and the browser agree. */
export function formatWeekdayDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}
