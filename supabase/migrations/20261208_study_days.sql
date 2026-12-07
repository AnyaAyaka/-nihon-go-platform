create table if not exists public.study_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  actions int not null default 1,
  primary key (user_id, day)
);
alter table public.study_days enable row level security;
create policy "own study days read" on public.study_days for select using (auth.uid() = user_id);
create policy "own study days add" on public.study_days for insert with check (auth.uid() = user_id);
create policy "own study days bump" on public.study_days for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
