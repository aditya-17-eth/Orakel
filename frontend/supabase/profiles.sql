-- Orakel user profiles (wallet-keyed).
--
-- Run this in the same Supabase project that backs the indexer (where
-- contract_events lives). Like contract_events, the table is RLS-locked to the
-- service_role; the Next.js server routes (which hold SUPABASE_SERVICE_ROLE_KEY)
-- are the only reader/writer. Writes are additionally gated by a wallet-signature
-- check in POST /api/profile before they ever reach this table.

create table if not exists public.profiles (
  wallet_address text primary key,
  display_name   text,
  avatar_url     text,
  bio            text,
  updated_at     timestamptz not null default now(),
  constraint profiles_display_name_len check (display_name is null or char_length(display_name) <= 40),
  constraint profiles_avatar_len       check (avatar_url is null or char_length(avatar_url) <= 300),
  constraint profiles_bio_len          check (bio is null or char_length(bio) <= 160)
);

alter table public.profiles enable row level security;
-- No anon/authenticated policies on purpose: only the service_role bypasses RLS,
-- so profiles are reachable exclusively through the server routes.
