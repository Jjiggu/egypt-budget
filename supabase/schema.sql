create table if not exists public.trip_wallet_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  budget_krw bigint not null default 0 check (budget_krw >= 0),
  egp_to_krw numeric(12, 4) not null default 24.8 check (egp_to_krw > 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.trip_wallet_expenses (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  spent_on date not null,
  category text not null check (category in ('식비', '교통', '숙소', '입장료', '쇼핑', '기타')),
  note text not null default '' check (char_length(note) <= 80),
  currency text not null check (currency in ('EGP', 'KRW')),
  amount numeric(16, 2) not null check (amount > 0),
  exchange_rate numeric(12, 4),
  won bigint not null check (won > 0),
  created_at timestamptz not null default now(),
  check (
    (currency = 'EGP' and exchange_rate is not null and exchange_rate > 0)
    or (currency = 'KRW' and exchange_rate is null)
  )
);

create index if not exists trip_wallet_expenses_user_date_idx
  on public.trip_wallet_expenses (user_id, spent_on desc, created_at desc);

alter table public.trip_wallet_settings enable row level security;
alter table public.trip_wallet_expenses enable row level security;

revoke all on public.trip_wallet_settings from anon, public;
revoke all on public.trip_wallet_expenses from anon, public;
grant select, insert, update, delete on public.trip_wallet_settings to authenticated;
grant select, insert, update, delete on public.trip_wallet_expenses to authenticated;

create policy "Users manage their wallet settings"
  on public.trip_wallet_settings for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users manage their own expenses"
  on public.trip_wallet_expenses for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
