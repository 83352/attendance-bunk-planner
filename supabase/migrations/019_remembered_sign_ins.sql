-- "Keep me signed in": one row per opted-in sign-in, so the server can rotate,
-- cap and revoke it. Nothing here can sign anyone in: the roll number and
-- password stay encrypted in the student's own cookie. The table holds only a
-- random id, the SHA-256 of the cookie's current one-time token (and the one
-- before it), which key encrypted it, and times.
--
--   - Every automatic re-sign-in swaps the token (remember_rotate). The old
--     token stops working; if it is ever shown again, someone copied the
--     cookie, so the whole sign-in is revoked and the student types their
--     password again. A token replaced in the last 2 minutes is let through
--     once ("stale"), so two tabs opening at the same time don't sign out.
--   - expires_at is fixed 30 days after the student ticked the box and is
--     never extended.
--   - key_version names the server key the cookie was encrypted with; changing
--     REMEMBER_SECRET retires every row made with the old one.
--
-- As with portal_events: no policies, so the API can't read or write the
-- table; the server goes through the functions below, and each one needs the
-- token itself (which only the student's cookie has), not just the id.

create table public.remembered_sign_ins (
  id uuid primary key,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  previous_token_hash text check (previous_token_hash ~ '^[0-9a-f]{64}$'),
  key_version text not null check (char_length(key_version) between 1 and 32),
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  rotated_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_reason text check (revoked_reason in ('logout', 'reused', 'key_changed', 'password_refused', 'mfa_required', 'turned_off'))
);

create index remembered_sign_ins_expires_at_idx on public.remembered_sign_ins (expires_at);

alter table public.remembered_sign_ins enable row level security;
revoke all on public.remembered_sign_ins from anon, authenticated;

-- The student ticked "Keep me signed in": start a sign-in that lasts 30 days.
-- Also clears out rows that ended more than a day ago.
create function public.remember_start(p_id uuid, p_token_hash text, p_key_version text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires timestamptz := now() + interval '30 days';
begin
  delete from public.remembered_sign_ins
  where expires_at < now() - interval '1 day' or revoked_at < now() - interval '1 day';
  insert into public.remembered_sign_ins (id, token_hash, key_version, expires_at)
  values (p_id, p_token_hash, p_key_version, v_expires);
  return v_expires;
end;
$$;

-- An automatic re-sign-in: swap the token. Returns one of
--   rotated     the token was current; p_new_token_hash is current now
--   stale       the token was replaced moments ago (another tab); nothing changed
--   reused      an old token came back: the sign-in is revoked
--   key_changed the cookie was made with another key: revoked
--   expired | revoked | unknown
create function public.remember_rotate(p_id uuid, p_token_hash text, p_new_token_hash text, p_key_version text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.remembered_sign_ins%rowtype;
begin
  select * into v_row from public.remembered_sign_ins where id = p_id for update;
  if not found then return 'unknown'; end if;
  if v_row.revoked_at is not null then return 'revoked'; end if;
  if v_row.expires_at <= now() then return 'expired'; end if;
  if v_row.key_version <> p_key_version then
    update public.remembered_sign_ins set revoked_at = now(), revoked_reason = 'key_changed' where id = p_id;
    return 'key_changed';
  end if;
  if v_row.token_hash = p_token_hash then
    update public.remembered_sign_ins
    set previous_token_hash = token_hash, token_hash = p_new_token_hash, rotated_at = now(), last_used_at = now()
    where id = p_id;
    return 'rotated';
  end if;
  if v_row.previous_token_hash = p_token_hash and v_row.rotated_at > now() - interval '2 minutes' then
    return 'stale';
  end if;
  update public.remembered_sign_ins set revoked_at = now(), revoked_reason = 'reused' where id = p_id;
  return 'reused';
end;
$$;

-- Log out, a refused saved password, or the box left unticked: end it for good.
create function public.remember_end(p_id uuid, p_token_hash text, p_reason text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.remembered_sign_ins
  set revoked_at = now(), revoked_reason = p_reason
  where id = p_id and revoked_at is null and (token_hash = p_token_hash or previous_token_hash = p_token_hash);
$$;

revoke all on function public.remember_start(uuid, text, text) from public;
revoke all on function public.remember_rotate(uuid, text, text, text) from public;
revoke all on function public.remember_end(uuid, text, text) from public;
grant execute on function public.remember_start(uuid, text, text) to anon;
grant execute on function public.remember_rotate(uuid, text, text, text) to anon;
grant execute on function public.remember_end(uuid, text, text) to anon;
