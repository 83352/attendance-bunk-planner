import Link from 'next/link';
import { notFound } from 'next/navigation';
import Loading from '@/app/loading';
import NotFound from '@/app/not-found';
import { InstallPrompt } from '@/app/InstallPrompt';
import { PageShell } from '@/app/PageShell';
import { PortalSyncForm } from '@/app/portal-sync/PortalSyncForm';
import { ResumingNotice } from '@/app/portal-sync/ResumingNotice';
import { Arrive, DevTools, ErrorPreview, SeedAnswers, SeedPlans, SubjectsPreview } from './client';
import { PLANNER_VIEW } from '@/app/planner/view';
import { buildScenario, PLANNER_STATES, SCENARIOS, type Scenario } from './fixtures';

/**
 * Development only: every screen and state of the app with a made-up student,
 * so the design can be checked without a CampX sign-in. `/dev/states?s=budget`.
 * Add `&press=Log out` to click a control after load, `&still=1` to stop animation,
 * `&scheme=light` to keep the light palette on a machine set to dark (see DevTools) and
 * `&arrive=1` to bring the signed-in page in as a sign-in does (see Arrive). `&view=plan` opens the planner
 * screen over any signed-in scenario (the index lists its states).
 */
export default async function StatesPage({ searchParams }: PageProps<'/dev/states'>) {
  // Outside development this is the 404 screen (noindex). Its status is 200, not 404: the root loading.tsx
  // starts the response before this runs. Checked first, so the page stays prerendered rather than rendered per visit.
  if (process.env.NODE_ENV !== 'development') notFound();
  const { s, press, still, scheme, arrive } = await searchParams;
  const scenario = typeof s === 'string' && s in SCENARIOS ? (s as Scenario) : null;
  const tools = <DevTools press={typeof press === 'string' ? press : undefined} still={still === '1' ? 'all' : still === 'loops' ? 'loops' : undefined} light={scheme === 'light'} />;

  if (!scenario) {
    // Each whole row is the link, its scenario key on the right in mono.
    const row = (href: string, label: string, key: string) => (
      <li key={href}>
        <Link href={href} className="flex min-h-12 items-center justify-between gap-4 py-2 pr-3.5 pl-4 text-ink no-underline transition-colors duration-150 hover:bg-tile">
          <span className="text-[15px] leading-[1.3] font-semibold">{label}</span>
          <code className="shrink-0 font-mono text-meta text-muted">{key}</code>
        </Link>
      </li>
    );
    return (
      <PageShell>
        <h1 className="font-display text-h1 tracking-[.005em]">States</h1>
        {/* One slip of rows split by hairlines. */}
        <ul className="slip mt-3.5 max-w-[600px] divide-y divide-rule">
          {Object.entries(SCENARIOS).map(([key, label]) => row(`/dev/states?s=${key}`, label, key))}
        </ul>
        {/* The planner screen over a scenario: the view is in the address, as on the real page. */}
        <h2 className="section-title mt-7">Planner</h2>
        <ul className="slip mt-3 max-w-[600px] divide-y divide-rule">
          {PLANNER_STATES.map(([key, label]) => row(`/dev/states?s=${key}&${PLANNER_VIEW.key}=${PLANNER_VIEW.value}`, label, key))}
        </ul>
      </PageShell>
    );
  }

  if (scenario === 'loading') return <>{tools}<Loading /></>;
  if (scenario === 'not-found') return <>{tools}<NotFound /></>;
  if (scenario === 'error') return <>{tools}<ErrorPreview /></>;
  if (scenario === 'resuming') return <PageShell>{tools}<ResumingNotice /></PageShell>;

  const { state, answers, plans, subjects, install } = buildScenario(scenario);
  return (
    <PageShell>
      {tools}
      {answers !== undefined && <SeedAnswers answers={answers} />}
      {plans !== undefined && <SeedPlans plans={plans} />}
      {subjects
        ? <SubjectsPreview phase={subjects.phase} available={subjects.available} subjects={subjects.subjects} />
        : arrive
          ? <Arrive delayMs={arrive === 'click' ? null : Math.max(0, Number(arrive) || 0)}><PortalSyncForm initialState={state} canRemember /></Arrive>
          : <PortalSyncForm initialState={state} canRemember />}
      {install && <InstallPrompt preview={install} />}
    </PageShell>
  );
}
