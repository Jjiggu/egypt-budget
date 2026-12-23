-- v2.sql 다음에 실행합니다. 더하기만 하며 여러 번 실행해도 됩니다. 새 앱을 배포하기 전에 먼저 실행하세요.
-- 일정에 붙인 파일: 이름표는 trip_wallet_plans.files, 내용은 비공개 버킷 trip-files 의 <사용자 id>/<파일 id> 에 둡니다.
begin;

alter table public.trip_wallet_plans
  add column if not exists files jsonb not null default '[]'
    check (case when jsonb_typeof(files) = 'array' then jsonb_array_length(files) <= 10 else false end);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-files', 'trip-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 본인 폴더만 읽고, 올리고, 지웁니다. 덮어쓰기(update)는 쓰지 않아 열지 않습니다.
drop policy if exists "Users read their trip files" on storage.objects;
create policy "Users read their trip files" on storage.objects for select to authenticated
  using (bucket_id = 'trip-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users add their trip files" on storage.objects;
create policy "Users add their trip files" on storage.objects for insert to authenticated
  with check (bucket_id = 'trip-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Users delete their trip files" on storage.objects;
create policy "Users delete their trip files" on storage.objects for delete to authenticated
  using (bucket_id = 'trip-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;

notify pgrst, 'reload schema';
