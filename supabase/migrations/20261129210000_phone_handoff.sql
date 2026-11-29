-- "Open on your phone": a host signed in on a laptop scans a QR and the phone
-- is signed in as them. Each code works once, for 3 minutes. Server only.
create table public.handoffs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  email      text,
  next_path  text not null check (next_path ~ '^/[A-Za-z0-9/_?=&.-]*$' and char_length(next_path) <= 300),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 minutes',
  used_at    timestamptz
);
create index handoffs_user on public.handoffs (user_id, created_at desc);
alter table public.handoffs enable row level security;
revoke all on public.handoffs from public, anon, authenticated;
grant all on public.handoffs to service_role;
