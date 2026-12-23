-- schema.sql 다음에 실행합니다. check 기준은 plan-logic.js 의 normalizePlan 과 같습니다.
-- 앱 항목 → 열: date=starts_on, endDate=ends_on, time=start_time, status=booking_status, createdAt=created_at(ms ↔ timestamptz), 나머지는 같은 이름
create table if not exists public.trip_wallet_plans (
  id text primary key check (id <> ''),
  user_id uuid not null references auth.users (id) on delete cascade,
  starts_on date not null check (starts_on between '2000-01-01' and '2100-12-31'),
  ends_on date check (ends_on > starts_on and ends_on <= starts_on + 90 and ends_on <= '2100-12-31'),
  start_time text check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  category text not null check (category in ('항공', '이동', '숙소', '관광', '투어', '식사', '기타')),
  title text not null check (btrim(title) <> '' and char_length(title) <= 80),
  place text not null default '' check (char_length(place) <= 120),
  booking_status text not null default '미예약' check (booking_status in ('예약됨', '미예약', '확인 필요', '예약 불필요')),
  currency text not null default 'EGP' check (currency in ('EGP', 'KRW')),
  amount numeric(16, 2) check (amount >= 0 and amount <= 1000000000000),
  note text not null default '' check (char_length(note) <= 500),
  link text not null default '' check (link = '' or (link ~* '^https?://' and char_length(link) <= 500)),
  created_at timestamptz not null default now(),
  check (currency <> 'KRW' or amount is null or amount = trunc(amount))
);

create index if not exists trip_wallet_plans_user_date_idx
  on public.trip_wallet_plans (user_id, starts_on, created_at);

alter table public.trip_wallet_plans enable row level security;

revoke all on public.trip_wallet_plans from anon, public;
grant select, insert, update, delete on public.trip_wallet_plans to authenticated;

drop policy if exists "Users manage their own plans" on public.trip_wallet_plans;
create policy "Users manage their own plans"
  on public.trip_wallet_plans for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
