-- 学校が無料で使えるようにした人（メールアドレスで管理）
create table if not exists public.free_access (
  email text primary key check (email = lower(email)),
  note text,
  created_at timestamptz not null default now()
);
alter table public.free_access enable row level security;
-- ポリシーなし：サーバー（service role）からだけ読む
