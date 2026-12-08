-- 講師が単語を出した相手に、まだアカウントがないとき。登録したら自分の単語リストに移す
create table if not exists public.vocab_pending (
  email text not null check (email = lower(email)),
  term text not null,
  reading text,
  meaning text not null,
  set_by uuid,
  created_at timestamptz not null default now(),
  primary key (email, term)
);
alter table public.vocab_pending enable row level security;
