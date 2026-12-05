-- Record every error students hit, not just sign-outs: slow or failing CampX
-- calls, CampX changing shape, failed sign-ins and unhandled server errors.
-- `detail` holds the reason (e.g. "wrong-password", an error's name and
-- message, or the route that crashed). Still never roll numbers or tokens.

alter table public.portal_events drop constraint portal_events_kind_check;
alter table public.portal_events add constraint portal_events_kind_check check (kind in (
  'expired',      -- CampX 401: signed out
  'refused',      -- CampX 403: sign-in kept
  'logout',       -- student tapped Log out
  'no_cookie',    -- browser sent no readable sign-in
  'slow',         -- a CampX call timed out
  'contract',     -- CampX no longer answers the way dontbunk expects (maintenance shown)
  'portal_error', -- any other failed CampX call
  'login_failed', -- sign-in refused (wrong password, MFA, rate limit, CampX down)
  'server_error'  -- unhandled error anywhere on the server
));

alter table public.portal_events add column detail text check (char_length(detail) <= 300);

create index portal_events_kind_created_at_idx on public.portal_events (kind, created_at desc);

drop function public.log_portal_event(text, integer, text, integer, text);

create function public.log_portal_event(p_kind text, p_status integer, p_endpoint text, p_age_min integer, p_source text, p_detail text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_events (kind, status, endpoint, age_min, source, detail)
  values (p_kind, p_status, p_endpoint, p_age_min, p_source, p_detail);
$$;

revoke all on function public.log_portal_event(text, integer, text, integer, text, text) from public;
grant execute on function public.log_portal_event(text, integer, text, integer, text, text) to anon;
