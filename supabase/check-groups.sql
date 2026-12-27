-- extras.sql 다음에 실행합니다. 여러 번 실행해도 되고 기존 행은 바꾸거나 지우지 않습니다. 새 앱을 배포하기 전에 먼저 실행하세요.
-- 준비물 묶음을 잘게 나눕니다. 기준은 js/model.js 의 CHECK_GROUPS 와 같고, '짐' 은 옛 행과 옛 앱이 쓰므로 남겨 둡니다.
begin;

-- 옛 묶음 check(이름이 다를 수 있음)를 찾아 빼고 넓은 것으로 바꿉니다.
do $$
declare old record;
begin
  for old in
    select conname from pg_constraint
    where contype = 'c' and conrelid = 'public.trip_wallet_checks'::regclass and pg_get_constraintdef(oid) like '%필수%'
  loop
    execute format('alter table public.trip_wallet_checks drop constraint %I', old.conname);
  end loop;
end $$;
alter table public.trip_wallet_checks
  add constraint trip_wallet_checks_group_v2 check (group_name in ('필수', '예약', '짐', '전자기기', '약·건강', '세면·화장품', '옷·신발', '러닝', '생활용품', '현지', '기타'));

commit;

notify pgrst, 'reload schema';
