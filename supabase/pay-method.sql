-- files.sql 다음에 실행합니다. 더하기만 하며 여러 번 실행해도 됩니다. 새 앱을 배포하기 전에 먼저 실행하세요.
-- 일정마다 현장에서 낼 수단(현금·카드). 비워 두면 정하지 않은 것입니다. 기준은 js/model.js 의 PAY_METHODS 와 같습니다.
begin;

alter table public.trip_wallet_plans
  add column if not exists pay_method text check (pay_method in ('현금', '카드'));

commit;

notify pgrst, 'reload schema';
