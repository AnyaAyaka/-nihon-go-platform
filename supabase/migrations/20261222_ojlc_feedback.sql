-- OJLC：受けた人のアンケート（テストの最後）。足すだけ。既存の表にはさわらない。
create table if not exists public.ojlc_feedback (
  attempt_id uuid primary key references public.ojlc_attempts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  difficulty text check (difficulty in ('too_easy','about_right','too_hard')),
  jlpt text check (jlpt in ('none','N5','N4','N3','N2','N1')),
  unclear text check (char_length(unclear) <= 2000),
  tech text check (char_length(tech) <= 2000),
  other text check (char_length(other) <= 2000),
  created_at timestamptz not null default now()
);

alter table public.ojlc_feedback enable row level security;

-- 受けた本人が、自分の受験にだけ1回書ける
create policy ojlc_feedback_owner_insert on public.ojlc_feedback
  for insert with check (
    user_id = auth.uid()
    and exists (select 1 from public.ojlc_attempts a where a.id = attempt_id and a.user_id = auth.uid())
  );

-- 本人は自分の答えを見られる（送ったかどうかの確認用）
create policy ojlc_feedback_owner_read on public.ojlc_feedback
  for select using (user_id = auth.uid());

-- 講師は全員ぶん見られる
create policy ojlc_feedback_teacher_read on public.ojlc_feedback
  for select using (
    exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
  );
