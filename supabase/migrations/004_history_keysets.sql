-- Optional query acceleration. No data, policies, or API signatures change.
-- Matching topic and contract first lets Postgres stream pages in ledger order.
create index if not exists contract_events_market_history_idx
  on public.contract_events (contract_id, (topics ->> 1), ledger, event_id);

create index if not exists contract_events_wallet_history_idx
  on public.contract_events (contract_id, (topics ->> 2), ledger desc, event_id desc);
