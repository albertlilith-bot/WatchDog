create table if not exists public.healthcheck (
  id integer primary key,
  created_at timestamptz not null default now()
);

insert into public.healthcheck (id)
values (1)
on conflict (id) do nothing;

alter table public.healthcheck enable row level security;

revoke all on table public.healthcheck from anon;
grant select on table public.healthcheck to anon;

drop policy if exists "Allow anonymous healthcheck read"
on public.healthcheck;

create policy "Allow anonymous healthcheck read"
on public.healthcheck
for select
to anon
using (id = 1);
