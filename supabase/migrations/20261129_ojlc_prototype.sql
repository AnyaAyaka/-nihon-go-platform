-- OJLC 試作：受験の記録と、話すパートの録音の置き場所
-- 既存のテーブルにはさわらない。足すだけ。

-- 1) 受験1回ぶんの記録
create table if not exists public.ojlc_attempts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  version text not null,
  taker_name text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  answers jsonb not null default '{}'::jsonb,       -- 聞くと読むの答え
  listening_points numeric,
  reading_points numeric,
  recordings jsonb not null default '{}'::jsonb,    -- 問題番号 → 録音ファイルの場所
  user_agent text
);

alter table public.ojlc_attempts enable row level security;

-- 本人は、自分の記録を作る、見る、更新する
create policy ojlc_attempts_own on public.ojlc_attempts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 講師は、全員の記録を見る（採点のため）。書きかえはできない
create policy ojlc_attempts_teacher_read on public.ojlc_attempts
  for select using (
    exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
  );

-- 2) 録音の置き場所。非公開（URLを知っていても聞けない）
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ojlc-recordings', 'ojlc-recordings', false, 10485760,
        array['audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do nothing;

-- 本人は、自分のフォルダにだけ録音を置ける
create policy ojlc_rec_insert_own on storage.objects
  for insert to authenticated with check (
    bucket_id = 'ojlc-recordings' and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 聞けるのは、本人と講師だけ
create policy ojlc_rec_read on storage.objects
  for select to authenticated using (
    bucket_id = 'ojlc-recordings' and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
    )
  );
