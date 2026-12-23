-- schema.sql → plans.sql 다음에 실행합니다. 더하기만 하며 여러 번 실행해도 됩니다. 기존 행은 바꾸거나 지우지 않습니다.
-- 이전 앱도 이 SQL 뒤에 그대로 동작합니다(새 열은 모두 비워 둘 수 있거나 기본값이 있음). 새 앱을 배포하기 전에 먼저 실행하세요.
-- check 기준은 js/model.js 와 같고, 열과 앱 항목의 짝은 js/logic/sync.js 의 TABLES 에 있습니다.
begin;

-- 통화에 USD 추가: EGP 를 적어 둔 옛 check(통화 목록, 환율 짝)만 찾아 빼고 넓은 것으로 바꿉니다.
do $$
declare old record;
begin
  for old in
    select conrelid::regclass as tbl, conname from pg_constraint
    where contype = 'c' and conrelid in ('public.trip_wallet_expenses'::regclass, 'public.trip_wallet_plans'::regclass)
      and pg_get_constraintdef(oid) like '%EGP%'
  loop
    execute format('alter table %s drop constraint %I', old.tbl, old.conname);
  end loop;
end $$;
alter table public.trip_wallet_expenses
  add constraint trip_wallet_expenses_currency_v2 check (currency in ('EGP', 'KRW', 'USD')),
  add constraint trip_wallet_expenses_rate_v2 check (
    (currency in ('EGP', 'USD') and exchange_rate is not null and exchange_rate > 0)
    or (currency = 'KRW' and exchange_rate is null)
  );
alter table public.trip_wallet_plans
  add constraint trip_wallet_plans_currency_v2 check (currency in ('EGP', 'KRW', 'USD'));

-- plan_id 는 일정을 지워도 지출이 남도록 외래 키로 묶지 않습니다.
alter table public.trip_wallet_expenses
  add column if not exists method text check (method in ('현금', '카드')),
  add column if not exists plan_id text;

alter table public.trip_wallet_plans
  add column if not exists end_time text check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  add column if not exists city text not null default '' check (char_length(city) <= 40),
  add column if not exists lat double precision check (lat between -90 and 90),
  add column if not exists lng double precision check (lng between -180 and 180),
  add column if not exists place_id text,
  add column if not exists from_place text not null default '' check (char_length(from_place) <= 80),
  add column if not exists to_place text not null default '' check (char_length(to_place) <= 80),
  add column if not exists vehicle text not null default '' check (char_length(vehicle) <= 80);
alter table public.trip_wallet_plans drop constraint if exists trip_wallet_plans_point_v2;
alter table public.trip_wallet_plans add constraint trip_wallet_plans_point_v2 check ((lat is null) = (lng is null));

alter table public.trip_wallet_settings
  add column if not exists trip_title text not null default '이집트 여행' check (btrim(trip_title) <> '' and char_length(trip_title) <= 40),
  add column if not exists starts_on date check (starts_on between '2000-01-01' and '2100-12-31'),
  add column if not exists ends_on date check (ends_on between '2000-01-01' and '2100-12-31'),
  add column if not exists usd_to_krw numeric(12, 4) not null default 1338 check (usd_to_krw > 0);
alter table public.trip_wallet_settings drop constraint if exists trip_wallet_settings_dates_v2;
alter table public.trip_wallet_settings add constraint trip_wallet_settings_dates_v2 check (ends_on >= starts_on and ends_on <= starts_on + 90);

create table if not exists public.trip_wallet_saved (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  place_id text not null check (btrim(place_id) <> '' and char_length(place_id) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.trip_wallet_checks (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  group_name text not null default '기타' check (group_name in ('필수', '예약', '짐', '현지', '기타')),
  title text not null check (btrim(title) <> '' and char_length(title) <= 80),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.trip_wallet_saved enable row level security;
alter table public.trip_wallet_checks enable row level security;
revoke all on public.trip_wallet_saved from anon, public;
revoke all on public.trip_wallet_checks from anon, public;
grant select, insert, update, delete on public.trip_wallet_saved to authenticated;
grant select, insert, update, delete on public.trip_wallet_checks to authenticated;

drop policy if exists "Users manage their saved places" on public.trip_wallet_saved;
create policy "Users manage their saved places"
  on public.trip_wallet_saved for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their checklist" on public.trip_wallet_checks;
create policy "Users manage their checklist"
  on public.trip_wallet_checks for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;

-- PostgREST 가 새 열과 테이블을 바로 알아보게 합니다.
notify pgrst, 'reload schema';
