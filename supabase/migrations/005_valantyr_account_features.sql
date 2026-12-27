-- Wallet profiles and bounded test VUSD faucet state. Applies to the Valantyr
-- testnet index project without altering the existing event index or rankings.
begin;

create table if not exists public.profiles (
  wallet_address text primary key,
  display_name text,
  avatar_url text,
  bio text,
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_len check (display_name is null or char_length(display_name) <= 40),
  constraint profiles_avatar_len check (avatar_url is null or char_length(avatar_url) <= 300),
  constraint profiles_bio_len check (bio is null or char_length(bio) <= 160)
);
alter table public.profiles enable row level security;
revoke all on table public.profiles from public, anon, authenticated;
grant select, insert, update on table public.profiles to service_role;

create table if not exists public.faucet_requests (
  wallet text primary key,
  last_requested_at timestamptz not null
);
alter table public.faucet_requests enable row level security;
revoke all on table public.faucet_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.faucet_requests to service_role;

create or replace function public.claim_faucet_slot(p_wallet text, p_cooldown_seconds integer)
returns table(allowed boolean, next_available_at timestamptz)
language plpgsql security invoker set search_path = ''
as $$
declare v_now timestamptz := now();
begin
  if p_wallet is null or length(p_wallet) = 0 or p_cooldown_seconds is null or p_cooldown_seconds < 60 then
    raise exception 'Invalid faucet slot parameters';
  end if;
  insert into public.faucet_requests(wallet, last_requested_at)
    values(p_wallet, v_now)
    on conflict(wallet) do update set last_requested_at = excluded.last_requested_at
    where public.faucet_requests.last_requested_at <= v_now - make_interval(secs => p_cooldown_seconds);
  if found then
    return query select true, v_now;
  else
    return query select false, (select last_requested_at + make_interval(secs => p_cooldown_seconds)
      from public.faucet_requests where wallet = p_wallet);
  end if;
end;
$$;

create or replace function public.release_faucet_slot(p_wallet text)
returns void language sql security invoker set search_path = ''
as $$ delete from public.faucet_requests where wallet = p_wallet; $$;

revoke all on function public.claim_faucet_slot(text, integer) from public, anon, authenticated;
revoke all on function public.release_faucet_slot(text) from public, anon, authenticated;
grant execute on function public.claim_faucet_slot(text, integer) to service_role;
grant execute on function public.release_faucet_slot(text) to service_role;

commit;
