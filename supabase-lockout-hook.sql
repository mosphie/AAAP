-- AAT: lock an account for 15 minutes after 5 wrong passwords in a row.
-- OPTIONAL. Supabase "Password Verification Attempt" hooks need the Team or Enterprise plan.
-- On the Free and Pro plans, AAT still has: Supabase's per-IP rate limits, CAPTCHA (Turnstile),
-- and the app's own slow-down after 5 failed tries.
--
-- HOW TO TURN IT ON
-- 1. SQL Editor › New query › paste this file › Run.
-- 2. Authentication › Hooks › Add hook › "Password Verification Attempt" › type Postgres ›
--    schema public › function hook_password_verification_attempt › Create.
-- 3. Test: enter a wrong password 5 times. The 6th try says to wait 15 minutes, even with the right password.

create table if not exists public.password_failed_attempts (
  user_id uuid primary key,
  fails int not null default 0,
  last_failed_at timestamptz not null default now()
);
alter table public.password_failed_attempts enable row level security;   -- no policies: the app can't read it
revoke all on public.password_failed_attempts from anon, authenticated, public;

create or replace function public.hook_password_verification_attempt(event jsonb) returns jsonb
language plpgsql as $$
declare
  uid uuid := (event->>'user_id')::uuid;
  max_fails constant int := 5;
  lock_for constant interval := interval '15 minutes';
  rec public.password_failed_attempts;
begin
  select * into rec from public.password_failed_attempts where user_id = uid;

  -- Still locked: refuse, even if this password is right.
  if rec.user_id is not null and rec.fails >= max_fails and now() - rec.last_failed_at < lock_for then
    return jsonb_build_object('error', jsonb_build_object('http_code', 429,
      'message', 'Too many wrong passwords. For your safety this account is locked for 15 minutes. You can reset your password instead.'));
  end if;

  if (event->>'valid')::boolean then
    delete from public.password_failed_attempts where user_id = uid;   -- right password: start counting again
    return jsonb_build_object('decision', 'continue');
  end if;

  -- Wrong password: count it (the count restarts after a quiet 15 minutes).
  insert into public.password_failed_attempts as p (user_id, fails, last_failed_at) values (uid, 1, now())
  on conflict (user_id) do update
    set fails = case when now() - p.last_failed_at > lock_for then 1 else p.fails + 1 end,
        last_failed_at = now();
  return jsonb_build_object('decision', 'continue');
end $$;

-- Only Supabase Auth may run the hook or touch the table.
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_password_verification_attempt(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_password_verification_attempt(jsonb) from authenticated, anon, public;
grant all on table public.password_failed_attempts to supabase_auth_admin;
