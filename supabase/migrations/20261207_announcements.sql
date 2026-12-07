-- 送ったお知らせの記録（同じ人に二重に送らないため）
create table if not exists public.announcement_sends (
  announcement text not null,
  email text not null,
  sent_at timestamptz not null default now(),
  primary key (announcement, email)
);
alter table public.announcement_sends enable row level security;
