import type { Instrumentation } from 'next';

/**
 * Every unhandled server error, on any page, action or route, is recorded in
 * Supabase's `portal_events` (see src/lib/portal/event-log.ts) as well as
 * Vercel's own logs, which are kept for only an hour. Records the route and
 * the error, never request headers or cookies.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { describeError, recordPortalEvent } = await import('./lib/portal/event-log');
  const digest = typeof error === 'object' && error !== null && 'digest' in error ? ` (digest ${String(error.digest)})` : '';
  await recordPortalEvent({
    kind: 'server_error',
    endpoint: `${request.method} ${request.path.split('?')[0]}`,
    detail: `${context.routeType} ${context.routePath}: ${describeError(error)}${digest}`,
  });
};
