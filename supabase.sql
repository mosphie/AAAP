-- =====================================================================
--  AAT database for Supabase
--  Paste this whole file into Supabase → SQL Editor → New query → Run.
--  Safe to run again after changes (it replaces functions and policies).
--
--  BEFORE YOU RUN IT, change these to match config.js:
--    1. Admin email(s): in is_admin() below            (config.js adminEmails)
--    2. Fees: cr, sr and min_fee in orders_validate()  (config.js commissionRate,
--       serviceFeeRate, minServiceFeeCents)
--    3. Terms version: in current_terms_version()      (config.js legal.termsVersion)
--       Change it whenever the Terms or Privacy Policy change: everyone must then
--       accept again before they can list or order.
-- =====================================================================

-- ---------- tables: one row per record, its fields in a JSON column ----------
create table if not exists public.profiles        (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.private_details (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.suspensions     (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.listings        (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.orders          (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.messages        (id text primary key, order_id text not null references public.orders(id) on delete cascade, data jsonb not null default '{}'::jsonb);
create table if not exists public.reviews         (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.searches        (id text primary key, data jsonb not null default '{}'::jsonb);
create table if not exists public.audit           (id text primary key, data jsonb not null default '{}'::jsonb);
-- Consent records are append-only evidence of what each person agreed to, and when (server time).
create table if not exists public.consents        (id text primary key, data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
create table if not exists public.reports         (id text primary key, data jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());

create index if not exists orders_consumer_idx on public.orders ((data->>'consumerId'));
create index if not exists orders_provider_idx on public.orders ((data->>'providerId'));
create index if not exists messages_order_idx  on public.messages (order_id);
create index if not exists reviews_reviewee_idx on public.reviews ((data->>'revieweeId'));
create index if not exists consents_user_idx on public.consents ((data->>'userId'), (data->>'doc'), created_at desc);

-- ---------- helper functions ----------
-- ADMIN EMAILS: replace you@example.com (keep the quotes; add more separated by commas).
-- An admin must: be on this list, have a confirmed email, AND have logged in with two-step sign-in (aal2).
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select lower(coalesce(auth.jwt()->>'email', '')) = any (array['you@example.com'])
     and coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
     and exists (select 1 from auth.users u where u.id = auth.uid()
                 and u.email_confirmed_at is not null and lower(u.email) = lower(auth.jwt()->>'email'));
$$;

-- LOGIN RULE: anyone who turned on two-step sign-in must have entered their code (aal2) before changing anything.
create or replace function public.mfa_ok() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;

create or replace function public.me() returns text
language sql stable as $$ select auth.uid()::text $$;

create or replace function public.is_suspended() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.suspensions where id = auth.uid()::text);
$$;

-- LOGIN RULE LOG-02: email confirmed before listing, ordering, messaging or reviewing.
create or replace function public.verified() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null);
$$;

-- TERMS VERSION: must equal legal.termsVersion in config.js.
create or replace function public.current_terms_version() returns text
language sql immutable as $$ select '2026-12-10' $$;

-- The person's latest decision on each required agreement must be "accepted" for the current version.
create or replace function public.terms_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select bool_and(coalesce((
    select (c.data->>'accepted')::boolean and c.data->>'version' = public.current_terms_version()
    from public.consents c where c.data->>'userId' = auth.uid()::text and c.data->>'doc' = d
    order by c.created_at desc limit 1), false))
  from unnest(array['terms','privacy','community']) as d;
$$;

-- AGE GATE: the person confirmed at sign-up that they are 18 or over.
create or replace function public.age_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.private_details where id = auth.uid()::text and (data->>'ageVerified')::boolean is true);
$$;

-- Distance between two 64-bit photo fingerprints (16 hex characters).
create or replace function public.hamming64(a text, b text) returns int
language sql immutable as $$
  select case when a ~ '^[0-9a-f]{16}$' and b ~ '^[0-9a-f]{16}$'
    then bit_count(('x' || a)::bit(64) # ('x' || b)::bit(64))::int else 64 end;
$$;

create or replace function public.keys_only(d jsonb, allowed text[]) returns boolean
language sql immutable as $$
  select coalesce(bool_and(k = any (allowed)), true) from jsonb_object_keys(d) as k;
$$;

create or replace function public.profile_ok(d jsonb) returns boolean
language sql immutable as $$
  select public.keys_only(d, array['name','suburb','postcode','bio','isBusiness','businessName','createdAt'])
     and length(coalesce(d->>'name', '')) between 1 and 40
     and length(coalesce(d->>'bio', '')) <= 400;
$$;

create or replace function public.private_ok(d jsonb) returns boolean
language sql immutable as $$
  select public.keys_only(d, array['phone','abn','email','addresses','ageVerified','ageMethod','ageVerifiedAt','marketing','analytics','onboardedAt','blocked'])
     and (d->'addresses' is null or jsonb_array_length(d->'addresses') <= 10)
     and (d->'blocked' is null or jsonb_array_length(d->'blocked') <= 500);
$$;

create or replace function public.listing_ok(d jsonb) returns boolean
language sql immutable as $$
  select d->>'type' in ('rent','buy','service')
     and jsonb_typeof(d->'price') = 'number' and (d->>'price')::numeric > 0 and (d->>'price')::numeric <= 10000000
     and length(coalesce(d->>'title', '')) between 1 and 80
     and length(coalesce(d->>'description', '')) <= 2000
     and jsonb_typeof(d->'photos') = 'array' and jsonb_array_length(d->'photos') <= 4
     and jsonb_typeof(d->'quantity') = 'number' and (d->>'quantity')::numeric >= 0
     and (d->'photoHashes' is null or (jsonb_typeof(d->'photoHashes') = 'array' and jsonb_array_length(d->'photoHashes') <= 4));
$$;

-- ---------- row level security ----------
alter table public.profiles        enable row level security;
alter table public.private_details enable row level security;
alter table public.suspensions     enable row level security;
alter table public.listings        enable row level security;
alter table public.orders          enable row level security;
alter table public.messages        enable row level security;
alter table public.reviews         enable row level security;
alter table public.searches        enable row level security;
alter table public.audit           enable row level security;
alter table public.consents        enable row level security;
alter table public.reports         enable row level security;

-- Least privilege: logged-out visitors can only read public listings, profiles and reviews, and log a search.
-- Everything else needs a login, and Row Level Security (below) decides row by row.
grant usage on schema public to anon, authenticated;
revoke all on all tables in schema public from anon;
grant select on public.profiles, public.listings, public.reviews to anon;
grant insert on public.searches to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke update, delete on public.consents from authenticated;     -- consent records can never be changed
revoke delete on public.audit from authenticated;                -- nor the admin audit log

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public'
    and tablename in ('profiles','private_details','suspensions','listings','orders','messages','reviews','searches','audit','consents','reports')
  loop execute format('drop policy %I on public.%I', r.policyname, r.tablename); end loop;
end $$;

-- Profiles: public names and suburbs. You write only your own.
create policy profiles_read   on public.profiles for select using (true);
create policy profiles_insert on public.profiles for insert to authenticated with check (id = public.me() and public.profile_ok(data));
create policy profiles_update on public.profiles for update to authenticated using (id = public.me()) with check (id = public.me() and public.profile_ok(data));
create policy profiles_delete on public.profiles for delete to authenticated using (public.is_admin());

-- Private details (phone, ABN, addresses): only the owner, plus admins (read only) for disputes and safety.
create policy private_all on public.private_details for all to authenticated
  using (id = public.me()) with check (id = public.me() and public.private_ok(data));
create policy private_admin_read on public.private_details for select to authenticated using (public.is_admin());

-- Suspensions: admins write; the person can see their own.
create policy susp_read  on public.suspensions for select to authenticated using (id = public.me() or public.is_admin());
create policy susp_write on public.suspensions for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Listings: anyone browses; verified, unsuspended people create; providers edit; admins moderate.
create policy listings_read   on public.listings for select using (true);
create policy listings_insert on public.listings for insert to authenticated with check (
  public.verified() and not public.is_suspended() and public.age_ok() and public.terms_ok()
  and data->>'providerId' = public.me() and data->>'status' in ('active','review') and public.listing_ok(data));
create policy listings_update on public.listings for update to authenticated
  using (data->>'providerId' = public.me() or public.is_admin())
  with check ((data->>'providerId' = public.me() and public.listing_ok(data)) or public.is_admin());
create policy listings_delete on public.listings for delete to authenticated
  using (data->>'providerId' = public.me() or public.is_admin());

-- Orders: only the two parties and admins see them. Triggers below check amounts and changes.
create policy orders_read   on public.orders for select to authenticated using (
  data->>'consumerId' = public.me() or data->>'providerId' = public.me() or public.is_admin());
create policy orders_insert on public.orders for insert to authenticated with check (
  public.verified() and not public.is_suspended() and public.age_ok() and public.terms_ok() and data->>'consumerId' = public.me());
create policy orders_update on public.orders for update to authenticated
  using (data->>'consumerId' = public.me() or data->>'providerId' = public.me() or public.is_admin())
  with check (data->>'consumerId' = public.me() or data->>'providerId' = public.me() or public.is_admin());
create policy orders_delete on public.orders for delete to authenticated using (public.is_admin());

-- Messages: only the two parties (and admins, for disputes).
create policy messages_read on public.messages for select to authenticated using (
  public.is_admin() or exists (select 1 from public.orders o where o.id = messages.order_id
    and (o.data->>'consumerId' = public.me() or o.data->>'providerId' = public.me())));
create policy messages_insert on public.messages for insert to authenticated with check (
  public.verified() and data->>'from' = public.me() and length(coalesce(data->>'text', '')) between 1 and 1000
  and exists (select 1 from public.orders o where o.id = messages.order_id
    and (o.data->>'consumerId' = public.me() or o.data->>'providerId' = public.me())));

-- Reviews: one per person per completed order, between its two parties.
create policy reviews_read   on public.reviews for select using (true);
create policy reviews_insert on public.reviews for insert to authenticated with check (
  public.verified() and data->>'reviewerId' = public.me()
  and id = (data->>'orderId') || '_' || public.me()
  and jsonb_typeof(data->'rating') = 'number' and (data->>'rating')::int between 1 and 5
  and length(coalesce(data->>'text', '')) <= 500
  and exists (select 1 from public.orders o where o.id = reviews.data->>'orderId' and o.data->>'status' = 'completed'
    and ((o.data->>'consumerId' = public.me() and reviews.data->>'revieweeId' = o.data->>'providerId')
      or (o.data->>'providerId' = public.me() and reviews.data->>'revieweeId' = o.data->>'consumerId'))));
create policy reviews_delete on public.reviews for delete to authenticated using (public.is_admin());

-- Search log (for supply-gap reports): anyone can add; only admins read.
create policy searches_insert on public.searches for insert with check (
  length(coalesce(data->>'q', '')) <= 120 and jsonb_typeof(data->'results') = 'number');
create policy searches_admin on public.searches for select to authenticated using (public.is_admin());
create policy searches_delete on public.searches for delete to authenticated using (public.is_admin());

-- Consents: each person adds their own records and can read them. Nobody edits or deletes them.
create policy consents_insert on public.consents for insert to authenticated with check (
  data->>'userId' = public.me()
  and data->>'doc' in ('terms','privacy','community','marketing','analytics','age18')
  and jsonb_typeof(data->'accepted') = 'boolean'
  and data->>'version' = public.current_terms_version()
  and public.keys_only(data, array['userId','doc','version','accepted','method','at']));
create policy consents_read on public.consents for select to authenticated using (data->>'userId' = public.me() or public.is_admin());

-- Reports (stolen photos, scams, prohibited items): verified people report; only admins read and close them.
create policy reports_insert on public.reports for insert to authenticated with check (
  public.verified() and data->>'reporterId' = public.me() and data->>'status' = 'open'
  and length(coalesce(data->>'details', '')) <= 1000 and length(coalesce(data->>'reason', '')) between 1 and 80);
create policy reports_admin_read   on public.reports for select to authenticated using (public.is_admin());
create policy reports_admin_update on public.reports for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Audit log: admins append and read. Nobody edits or deletes.
create policy audit_insert on public.audit for insert to authenticated with check (public.is_admin() and data->>'by' = public.me());
create policy audit_read   on public.audit for select to authenticated using (public.is_admin());

-- TWO-STEP SIGN-IN GATE (restrictive: applies on top of every rule above).
-- Someone with an authenticator app who hasn't entered today's code can browse, but can't change anything.
do $$ declare t text; begin
  foreach t in array array['profiles','private_details','suspensions','listings','orders','messages','reviews','searches','audit','consents','reports'] loop
    execute format('create policy zz_mfa_insert on public.%I as restrictive for insert to authenticated with check (public.mfa_ok())', t);
    execute format('create policy zz_mfa_update on public.%I as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
    execute format('create policy zz_mfa_delete on public.%I as restrictive for delete to authenticated using (public.mfa_ok())', t);
    execute format('create policy zz_mfa_private_read on public.%I as restrictive for select to authenticated using (%s)', t,
      case when t in ('private_details','orders','messages','consents') then 'public.mfa_ok()' else 'true' end);
  end loop;
end $$;

-- ---------- triggers ----------
-- New orders: price, fees, delivery option, stock and booking dates must all match the listing.
create or replace function public.orders_validate() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cr numeric := 0.10;      -- provider commission   (config.js commissionRate)
  sr numeric := 0.05;      -- consumer service fee  (config.js serviceFeeRate)
  min_fee bigint := 0;     -- minimum service fee, in cents (config.js minServiceFeeCents)
  o jsonb := new.data; l jsonb; units int; sub bigint; dfee bigint; sf bigint; com bigint;
begin
  select data into l from public.listings where id = o->>'listingId' for update;
  if l is null or l->>'status' <> 'active' then raise exception 'This listing is no longer available.'; end if;
  if o->>'providerId' is distinct from l->>'providerId' or o->>'providerId' = auth.uid()::text then raise exception 'You can''t order your own listing.'; end if;
  if o->>'type' is distinct from l->>'type' or (o->>'price')::bigint <> (l->>'price')::bigint then raise exception 'The price has changed. Refresh and try again.'; end if;
  if o->>'status' <> 'requested' then raise exception 'New orders start as requests.'; end if;
  if exists (select 1 from public.private_details p where p.id = l->>'providerId'
             and coalesce(p.data->'blocked', '[]'::jsonb) ? (o->>'consumerId')) then
    raise exception 'This provider isn''t taking orders from you.'; end if;
  units := (o->>'units')::int;
  if units is null or units < 1 then raise exception 'Invalid quantity.'; end if;
  sub := (l->>'price')::bigint * units;
  if (o->>'subtotal')::bigint <> sub then raise exception 'The total doesn''t match. Refresh and try again.'; end if;
  dfee := case o->>'method'
    when 'delivery'   then case when (l->>'delivery')::boolean   then coalesce((l->>'deliveryFee')::bigint, 0) end
    when 'collection' then case when (l->>'collection')::boolean then 0 end
    when 'onsite'     then case when l->>'type' = 'service'      then 0 end end;
  if dfee is null or (o->>'deliveryFee')::bigint <> dfee then raise exception 'That collection or delivery option isn''t available.'; end if;
  sf := greatest(round(sub * sr)::bigint, min_fee);
  com := round(sub * cr)::bigint;
  if (o->>'serviceFee')::bigint <> sf or (o->>'commission')::bigint <> com
     or (o->>'total')::bigint <> sub + dfee + sf or (o->>'providerPayout')::bigint <> sub - com + dfee
     or (o->>'platformRevenue')::bigint <> sf + com then
    raise exception 'The fees don''t match AAT''s current fees. Refresh and try again.';
  end if;
  if l->>'type' = 'buy' and coalesce((l->>'quantity')::int, 0) < units then
    raise exception 'Only % left. Lower the quantity.', coalesce(l->>'quantity', '0');
  end if;
  if l->>'type' = 'rent' and exists (select 1 from jsonb_array_elements(coalesce(l->'booked', '[]'::jsonb)) b
      where (o->>'start')::bigint < (b->>'end')::bigint and (o->>'end')::bigint > (b->>'start')::bigint) then
    raise exception 'Those dates are already booked. Pick different times.';
  end if;
  return new;
end $$;
drop trigger if exists orders_validate on public.orders;
create trigger orders_validate before insert on public.orders for each row execute function public.orders_validate();

-- Order changes: money never changes; each party may change only certain fields.
create or replace function public.orders_guard() returns trigger
language plpgsql as $$
declare k text; allowed text[]; who text := auth.uid()::text;
begin
  if current_setting('aat.system', true) = 'on' or public.is_admin() then return new; end if;
  if who is null then raise exception 'Please log in.'; end if;
  if new.id <> old.id then raise exception 'Not allowed.'; end if;
  if who = old.data->>'providerId' then
    allowed := array['status','providerPhone','acceptedAt','handedOverAt','handoverNote','handoverPhoto','returnedAt',
                     'returnNote','returnPhoto','completedAt','cancelReason','updatedAt','history','dispute'];
    if new.data->>'status' not in ('requested','accepted','handedover','completed','declined','refunded') then
      raise exception 'Invalid status.'; end if;
  elsif who = old.data->>'consumerId' then
    allowed := array['status','cancelReason','updatedAt','history','dispute'];
    if new.data->>'status' <> old.data->>'status'
       and not (old.data->>'status' = 'requested' and new.data->>'status' = 'cancelled') then
      raise exception 'You can only cancel a request before the provider accepts it.'; end if;
  else
    raise exception 'Not allowed.';
  end if;
  for k in select key from jsonb_each(old.data || new.data) loop
    if (old.data->k) is distinct from (new.data->k) and not (k = any (allowed)) then
      raise exception 'The field "%" can''t be changed.', k; end if;
  end loop;
  return new;
end $$;
drop trigger if exists orders_guard on public.orders;
create trigger orders_guard before update on public.orders for each row execute function public.orders_guard();

-- Listings: an AAT removal or review can't be undone by the provider; stock never goes below zero;
-- photos that match another provider's photos send the listing to review (stolen-photo protection).
create or replace function public.listings_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare admin boolean := public.is_admin(); h text;
begin
  if tg_op = 'UPDATE' and not admin then
    if old.data->>'status' = 'removed' and new.data->>'status' <> 'removed' then
      raise exception 'This listing was removed by AAT. Contact support.'; end if;
    if old.data->>'status' = 'review' and new.data->>'status' not in ('review','removed') then
      raise exception 'This listing is waiting for AAT review.'; end if;
  end if;
  if coalesce((new.data->>'quantity')::numeric, 0) < 0 then raise exception 'Stock can''t go below zero.'; end if;
  if not admin and new.data->'photoHashes' is not null then
    for h in select jsonb_array_elements_text(new.data->'photoHashes') loop
      if exists (select 1 from public.listings o, jsonb_array_elements_text(coalesce(o.data->'photoHashes', '[]'::jsonb)) x
                 where o.id <> new.id and o.data->>'providerId' <> new.data->>'providerId'
                   and coalesce(o.data->>'status', '') <> 'removed' and public.hamming64(h, x) <= 6) then
        new.data := new.data || jsonb_build_object('status', 'review');
        exit;
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists listings_guard on public.listings;
create trigger listings_guard before insert or update on public.listings for each row execute function public.listings_guard();

-- ---------- server functions: stock and bookings change in one atomic step ----------
create or replace function public.accept_order(p_order text, p_phone text, p_history jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare o jsonb; l jsonb; units int; now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not public.mfa_ok() then raise exception 'Enter your two-step sign-in code first.'; end if;
  select data into o from public.orders where id = p_order for update;
  if o is null then raise exception 'Order not found.'; end if;
  if o->>'providerId' <> auth.uid()::text then raise exception 'Only the provider can accept this request.'; end if;
  if o->>'status' <> 'requested' then raise exception 'This request is no longer open.'; end if;
  if public.is_suspended() then raise exception 'Your account is suspended.'; end if;
  select data into l from public.listings where id = o->>'listingId' for update;
  if l is null then raise exception 'This listing no longer exists. Decline the request instead.'; end if;
  units := (o->>'units')::int;
  if o->>'type' = 'buy' then
    if coalesce((l->>'quantity')::int, 0) < units then
      raise exception 'You only have % left. Decline, or update your stock first.', coalesce(l->>'quantity', '0'); end if;
    update public.listings set data = data || jsonb_build_object('quantity', (l->>'quantity')::int - units, 'updatedAt', now_ms)
      where id = o->>'listingId';
  elsif o->>'type' = 'rent' then
    if exists (select 1 from jsonb_array_elements(coalesce(l->'booked', '[]'::jsonb)) b
        where (o->>'start')::bigint < (b->>'end')::bigint and (o->>'end')::bigint > (b->>'start')::bigint) then
      raise exception 'These dates clash with a booking you already accepted.'; end if;
    update public.listings set data = data || jsonb_build_object(
        'booked', coalesce(l->'booked', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('start', o->'start', 'end', o->'end', 'orderId', p_order)),
        'updatedAt', now_ms)
      where id = o->>'listingId';
  end if;
  update public.orders set data = data || jsonb_build_object('status', 'accepted', 'providerPhone', p_phone,
      'acceptedAt', now_ms, 'updatedAt', now_ms, 'history', p_history)
    where id = p_order;
end $$;

-- Cancels a paid order, or completes a returned rental, and frees its stock or dates.
create or replace function public.release_order(p_order text, p_patch jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare o jsonb; l jsonb; now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  if not public.mfa_ok() then raise exception 'Enter your two-step sign-in code first.'; end if;
  select data into o from public.orders where id = p_order for update;
  if o is null then raise exception 'Order not found.'; end if;
  if o->>'providerId' <> auth.uid()::text and not public.is_admin() then raise exception 'Only the provider can do this.'; end if;
  if o->>'status' not in ('accepted', 'handedover') then raise exception 'This order isn''t in progress.'; end if;
  if p_patch->>'status' not in ('refunded', 'completed') then raise exception 'Invalid status.'; end if;
  select data into l from public.listings where id = o->>'listingId' for update;
  if l is not null and o->>'type' = 'buy' and p_patch->>'status' = 'refunded' then
    update public.listings set data = data || jsonb_build_object('quantity', coalesce((l->>'quantity')::int, 0) + (o->>'units')::int, 'updatedAt', now_ms)
      where id = o->>'listingId';
  elsif l is not null and o->>'type' = 'rent' then
    update public.listings set data = data || jsonb_build_object('booked',
        coalesce((select jsonb_agg(b) from jsonb_array_elements(coalesce(l->'booked', '[]'::jsonb)) b where b->>'orderId' <> p_order), '[]'::jsonb),
        'updatedAt', now_ms)
      where id = o->>'listingId';
  end if;
  update public.orders set data = data || p_patch where id = p_order;
end $$;

-- RIGHT TO ERASURE (GDPR art. 17 / APP 11): deletes the account and personal data.
-- Completed orders are kept for 7 years (tax law) with the person's name and contact details removed.
-- Consent records are kept as evidence of what was agreed.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare me text := auth.uid()::text; gone text := 'Former member';
begin
  if me is null then raise exception 'Please log in.'; end if;
  if not public.mfa_ok() then raise exception 'Enter your two-step sign-in code first.'; end if;
  if exists (select 1 from public.orders where (data->>'consumerId' = me or data->>'providerId' = me)
             and data->>'status' in ('requested','accepted','handedover')) then
    raise exception 'Finish or cancel your open orders first, then delete your account.'; end if;
  perform set_config('aat.system', 'on', true);
  update public.orders set data = data || jsonb_build_object('consumerName', gone, 'consumerPhone', '', 'address', '') where data->>'consumerId' = me;
  update public.orders set data = data || jsonb_build_object('providerName', gone, 'providerPhone', '') where data->>'providerId' = me;
  update public.messages set data = data || jsonb_build_object('fromName', gone) where data->>'from' = me;
  update public.reviews set data = data || jsonb_build_object('reviewerName', gone) where data->>'reviewerId' = me;
  delete from public.listings where data->>'providerId' = me;
  delete from public.private_details where id = me;
  delete from public.profiles where id = me;
  insert into public.audit (id, data) values (gen_random_uuid()::text,
    jsonb_build_object('action', 'account_deleted', 'target', me, 'by', me, 'at', (extract(epoch from now()) * 1000)::bigint));
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- RETENTION: deletes search logs older than 24 months. Run it monthly, e.g. with Supabase Cron:
--   select cron.schedule('purge-searches', '0 3 1 * *', 'select public.purge_old_searches()');
create or replace function public.purge_old_searches() returns void
language sql security definer set search_path = public as $$
  delete from public.searches where (data->>'at')::bigint < (extract(epoch from now() - interval '24 months') * 1000)::bigint;
$$;
revoke all on function public.purge_old_searches() from public, anon, authenticated;

revoke all on function public.accept_order(text, text, jsonb) from public, anon;
revoke all on function public.release_order(text, jsonb) from public, anon;
grant execute on function public.accept_order(text, text, jsonb) to authenticated;
grant execute on function public.release_order(text, jsonb) to authenticated;

-- ---------- live updates (realtime) ----------
do $$ declare t text; begin
  foreach t in array array['profiles','suspensions','listings','orders','messages','reviews','searches','audit','consents','reports'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; when undefined_object then null; end;
  end loop;
end $$;

-- Helper functions are for the database's own rules, not for calling from outside.
revoke all on function public.hamming64(text, text), public.keys_only(jsonb, text[]) from anon;

-- Done. Check: Table Editor shows 11 tables, each marked "RLS enabled".
-- Then run Advisors › Security Advisor: it should list no errors.
