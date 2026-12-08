import { formatDay } from '@/lib/format-date';
import type { PortalSyncResult } from '@/lib/portal/campx-client';

/** A timetable column head: muted, with an ink rule under it drawn as a shadow so it stays with the sticky row. */
const TH = 'py-1.5 pr-3 font-semibold whitespace-nowrap text-muted shadow-[inset_0_-1px_0_var(--color-edge)]';
const TD = 'py-1.5 pr-3 align-top';

/** Every field the portal gave us, grouped by endpoint — for checking by eye against the portal's own pages. */
export function RawDataDump({ data }: { data: PortalSyncResult }) {
  return (
    <div className="grid divide-y divide-rule font-mono text-[12px] leading-[1.45]">
      <Section title={`Portal call timings (server) — ${data.callTimings.length} calls`}>
        <Table rows={[...data.callTimings.map((call): [string, unknown] => [call.label, `${call.status} · ${call.ms} ms`]), ['Slowest call', `${Math.max(0, ...data.callTimings.map((call) => call.ms))} ms`]]} />
      </Section>

      <Section title={`Current semester (auto-detected): ${data.currentSemNo}`}>
        <p className="text-muted">Not typed anywhere — read from the portal&rsquo;s own my-all-semester-attendance response.</p>
      </Section>

      <Section title="Primary attendance (my-secondary-attendance)">
        <Table rows={Object.entries(data.primaryAttendance)} />
      </Section>

      <Section title={`Timetable (this semester, own sessions only) — ${data.timetable.length} sessions`}>
        <div className="max-h-[400px] overflow-auto overscroll-contain">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-panel">
              <tr>
                <th className={TH}>Date</th>
                <th className={TH}>Day</th>
                <th className={TH}>Time</th>
                <th className={TH}>Periods</th>
                <th className={TH}>Subject</th>
                <th className={TH}>Group</th>
                <th className={TH}>Suspended</th>
                <th className={TH}>Attended</th>
              </tr>
            </thead>
            <tbody>
              {data.timetable.map((session, index) => (
                <tr key={index} className="border-b border-rule last:border-b-0">
                  <td className={`${TD} whitespace-nowrap`}>{formatDay(session.date)}</td>
                  <td className={TD}>{session.day.slice(0, 3)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{session.fromTime.slice(0, 5)}–{session.toTime.slice(0, 5)}</td>
                  <td className={TD}>{session.periods.join(',')}</td>
                  <td className={TD}>{session.subjectName}</td>
                  <td className={TD}>{session.groupName ?? '—'}</td>
                  <td className={TD}>{session.isSuspended ? 'yes' : ''}</td>
                  <td className={TD}>{session.attended === null ? '—' : session.attended ? 'attended' : 'bunked'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

/** One endpoint's block: a sans title over its mono data, split from the next by a hairline (never a box in a box). */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 py-3.5 first:pt-0 last:pb-0">
      <h3 className="mb-1.5 font-sans text-[13px] leading-[1.3] font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Table({ rows }: { rows: [string, unknown][] }) {
  return (
    <table className="w-full border-collapse text-left">
      <tbody>
        {rows.map(([key, value]) => (
          <tr key={key} className="border-b border-rule last:border-b-0">
            <td className="py-1.5 pr-3 align-top font-semibold">{key}</td>
            <td className="py-1.5 align-top break-all text-muted">{String(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
