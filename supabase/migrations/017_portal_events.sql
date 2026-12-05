-- Why students get signed out: one row per sign-out (or kept sign-in after a
-- 403), written by the server through log_portal_event(). Diagnostics only:
-- no roll numbers, tokens or attendance, just the cause, the CampX endpoint
-- path and how old the session was.
--
-- Continues the numbering this database already has from the earlier
-- Supabase app (001-016, now on the `portal` branch).

create table public.portal_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  -- expired: CampX 401 · refused: CampX 403, sign-in kept · logout: tapped Log out · no_cookie: browser sent no readable sign-in
  kind text not null check (kind in ('expired', 'refused', 'logout', 'no_cookie')),
  status smallint check (status between 100 and 599),
  endpoint text check (char_length(endpoint) <= 200),
  age_min integer check (age_min between 0 and 525600),
  -- Which deployment wrote it: "production:abc1234", "preview:…" or "local".
  source text not null check (char_length(source) <= 100)
);

create index portal_events_created_at_idx on public.portal_events (created_at desc);

-- No policies: nobody reads or writes the table directly through the API.
-- Read it from the dashboard; write only through the function below.
alter table public.portal_events enable row level security;
revoke all on public.portal_events from anon, authenticated;

create function public.log_portal_event(p_kind text, p_status integer, p_endpoint text, p_age_min integer, p_source text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.portal_events (kind, status, endpoint, age_min, source)
  values (p_kind, p_status, p_endpoint, p_age_min, p_source);
$$;

revoke all on function public.log_portal_event(text, integer, text, integer, text) from public;
grant execute on function public.log_portal_event(text, integer, text, integer, text) to anon;
