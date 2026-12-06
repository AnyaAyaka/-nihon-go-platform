-- 単語練習：講師が出した単語と、生徒が自分で足した単語
-- 既存のテーブルにはさわらない。足すだけ。
-- 追加は必ずサーバー（/api/vocab/*）から。無料25語の上限をサーバーで確かめるため、
-- 生徒が直接 insert する許可は出さない。

create table if not exists public.vocab_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('self', 'teacher')),
  term text not null,
  reading text,
  meaning text not null,
  set_by uuid references auth.users(id) on delete set null,
  class_id uuid,
  box smallint not null default 0,
  due_on date not null default current_date,
  right_streak integer not null default 0,
  wrong_count integer not null default 0,
  last_seen timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, term)
);

create index if not exists vocab_words_user_due on public.vocab_words (user_id, due_on);

alter table public.vocab_words enable row level security;

-- 本人は自分の単語を見る、練習の記録を更新する、消す
create policy vocab_words_own_read on public.vocab_words
  for select using (user_id = auth.uid());
create policy vocab_words_own_update on public.vocab_words
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy vocab_words_own_delete on public.vocab_words
  for delete using (user_id = auth.uid());

-- 更新で変えていいのは練習の記録だけ。出どころや持ち主は変えられない
create or replace function public.vocab_words_keep_owner()
returns trigger language plpgsql set search_path = public as $$
begin
  new.user_id := old.user_id;
  new.source := old.source;
  new.set_by := old.set_by;
  new.class_id := old.class_id;
  new.created_at := old.created_at;
  return new;
end $$;

drop trigger if exists vocab_words_keep_owner on public.vocab_words;
create trigger vocab_words_keep_owner before update on public.vocab_words
  for each row execute function public.vocab_words_keep_owner();

-- AIの自動入力と写真読み取りの、1日の回数。サーバーだけが読み書きする（ポリシーなし）
create table if not exists public.vocab_ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  photos integer not null default 0,
  lookups integer not null default 0,
  primary key (user_id, day)
);
alter table public.vocab_ai_usage enable row level security;
