-- pay-method.sql 다음에 실행합니다. 여러 번 실행해도 되고 기존 행은 바꾸거나 지우지 않습니다. 새 앱을 배포하기 전에 먼저 실행하세요.
-- 지출 분류에 기념품·팁을 더하고, 일정 없이 따로 적는 예정 지출 표를 만듭니다. 기준은 js/model.js 의 EXPENSE_CATEGORIES, normalizeExtra 와 같습니다.
begin;

-- 옛 분류 check(이름이 다를 수 있음)를 찾아 빼고 넓은 것으로 바꿉니다.
do $$
declare old record;
begin
  for old in
    select conname from pg_constraint
    where contype = 'c' and conrelid = 'public.trip_wallet_expenses'::regclass and pg_get_constraintdef(oid) like '%입장료%'
  loop
    execute format('alter table public.trip_wallet_expenses drop constraint %I', old.conname);
  end loop;
end $$;
alter table public.trip_wallet_expenses
  add constraint trip_wallet_expenses_category_v3 check (category in ('식비', '교통', '숙소', '입장료', '쇼핑', '기념품', '팁', '기타'));

create table if not exists public.trip_wallet_extras (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id <> ''),
  category text not null check (category in ('식비', '교통', '숙소', '입장료', '쇼핑', '기념품', '팁', '기타')),
  title text not null check (btrim(title) <> '' and char_length(title) <= 80),
  currency text not null check (currency in ('EGP', 'KRW', 'USD')),
  amount numeric(16, 2) not null check (amount > 0 and amount <= 1000000000000),
  pay_method text check (pay_method in ('현금', '카드')),
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  check (currency <> 'KRW' or amount = trunc(amount))
);

alter table public.trip_wallet_extras enable row level security;
revoke all on public.trip_wallet_extras from anon, public;
grant select, insert, update, delete on public.trip_wallet_extras to authenticated;

drop policy if exists "Users manage their planned extras" on public.trip_wallet_extras;
create policy "Users manage their planned extras"
  on public.trip_wallet_extras for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;

notify pgrst, 'reload schema';
