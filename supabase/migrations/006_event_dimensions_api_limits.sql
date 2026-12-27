-- Normalize query dimensions that were previously extracted by scanning JSONB
-- in application memory. Backfill existing rows, then keep them populated in
-- the indexer for indexed market and wallet lookups.
alter table public.contract_events
  add column if not exists market_id text,
  add column if not exists wallet text;

update public.contract_events
set
  market_id = coalesce(market_id, topics ->> 1),
  wallet = coalesce(
    wallet,
    case
      when jsonb_array_length(topics) >= 3
       and topics ->> 2 ~ '^G[A-Z2-7]{55}$'
      then topics ->> 2
      else null
    end
  )
where market_id is null or wallet is null;

create index if not exists contract_events_market_idx
  on public.contract_events (contract_id, market_id, ledger);

create index if not exists contract_events_wallet_idx
  on public.contract_events (contract_id, wallet, ledger desc)
  where wallet is not null;

-- Shared, server-only rate limiting for horizontally scaled route handlers.
create table if not exists public.api_rate_limits (
  bucket text not null,
  subject text not null,
  window_started_at timestamptz not null,
  hits integer not null check (hits > 0),
  primary key (bucket, subject)
);

alter table public.api_rate_limits enable row level security;
revoke all on table public.api_rate_limits from anon, authenticated;
grant all on table public.api_rate_limits to service_role;

create or replace function public.consume_api_rate_limit(
  p_bucket text,
  p_subject text,
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, reset_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  current_time timestamptz := now();
  cutoff timestamptz := current_time - make_interval(secs => p_window_seconds);
  current_hits integer;
  current_window timestamptz;
begin
  if p_limit < 1 or p_window_seconds < 1
     or char_length(p_bucket) > 80 or char_length(p_subject) > 200 then
    raise exception 'invalid rate-limit parameters';
  end if;

  insert into public.api_rate_limits(bucket, subject, window_started_at, hits)
  values (p_bucket, p_subject, current_time, 1)
  on conflict (bucket, subject) do update
  set
    window_started_at = case
      when api_rate_limits.window_started_at <= cutoff then current_time
      else api_rate_limits.window_started_at
    end,
    hits = case
      when api_rate_limits.window_started_at <= cutoff then 1
      else api_rate_limits.hits + 1
    end
  returning hits, window_started_at into current_hits, current_window;

  return query select
    current_hits <= p_limit,
    current_window + make_interval(secs => p_window_seconds);
end;
$$;

revoke all on function public.consume_api_rate_limit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, text, integer, integer)
  to service_role;
