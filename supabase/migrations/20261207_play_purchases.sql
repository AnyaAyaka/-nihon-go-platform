-- Google Play の購入トークン。アプリ内課金を Google に直接確かめるために使う。
-- 1つのトークンは最初に確かめた人のものになり、別のアカウントでは使えない。
-- サーバーだけが読み書きする（ポリシーなし）。
create table if not exists public.play_purchases (
  purchase_token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null,
  kind text not null check (kind in ('subs', 'inapp')),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists play_purchases_user on public.play_purchases (user_id, kind);
alter table public.play_purchases enable row level security;
