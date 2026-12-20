-- OJLC 試作：講師がつけた話すパートの点数
-- 1回の受験につき、講師1人が1行。足すだけ。既存の表にはさわらない。
create table if not exists public.ojlc_scores (
  attempt_id uuid not null references public.ojlc_attempts(id) on delete cascade,
  rater_id uuid not null references auth.users(id) on delete cascade,
  rater_name text,
  scores jsonb not null default '{}'::jsonb,   -- 問題番号 → 点数
  note text,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, rater_id)
);

alter table public.ojlc_scores enable row level security;

-- 講師は、全員ぶんの点数を見られる（2人で見比べるため）
create policy ojlc_scores_teacher_read on public.ojlc_scores
  for select using (
    exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
  );

-- 講師は、自分の名前の点数だけ書ける。他の講師の点数は書きかえられない
create policy ojlc_scores_teacher_insert on public.ojlc_scores
  for insert with check (
    rater_id = auth.uid()
    and exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
  );

create policy ojlc_scores_teacher_update on public.ojlc_scores
  for update using (rater_id = auth.uid()) with check (
    rater_id = auth.uid()
    and exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.is_active)
  );

-- 受けた本人は、自分の受験についた点数を見られる（結果と証明書のページで使う）
create policy ojlc_scores_owner_read on public.ojlc_scores
  for select using (
    exists (select 1 from public.ojlc_attempts a where a.id = attempt_id and a.user_id = auth.uid())
  );
