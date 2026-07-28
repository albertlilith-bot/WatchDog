create table if not exists public.watchdog_workspaces (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint watchdog_workspaces_slug_format
    check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$')
);

comment on table public.watchdog_workspaces is
  'Tenant/workspace container for Infra Watchdog settings. A single user can belong to multiple workspaces.';

create table if not exists public.watchdog_members (
  workspace_id bigint not null references public.watchdog_workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  label text,
  created_at timestamptz not null default now(),

  constraint watchdog_members_role_check
    check (role in ('owner', 'editor', 'runner')),
  constraint watchdog_members_primary_key
    primary key (workspace_id, user_id)
);

comment on table public.watchdog_members is
  'Membership table for Infra Watchdog workspaces. Owners/editors manage settings; runners read services for GitHub Actions.';

create table if not exists public.watchdog_services (
  id bigint generated always as identity primary key,
  workspace_id bigint not null references public.watchdog_workspaces(id) on delete cascade,
  service_id text not null,
  display_name text not null,
  provider text not null default 'supabase',
  check_type text not null default 'supabase_rest_healthcheck',
  target_url text not null,
  supabase_anon_key text not null,
  notes text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  expected_path text not null default '/rest/v1/healthcheck?select=id&id=eq.1&limit=1',
  expected_body_pattern text not null default '"id"[[:space:]]*:[[:space:]]*1',
  schedule_label text not null default 'daily',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint watchdog_services_service_id_format
    check (service_id ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$'),
  constraint watchdog_services_provider_check
    check (provider in ('supabase')),
  constraint watchdog_services_check_type_check
    check (check_type in ('supabase_rest_healthcheck')),
  constraint watchdog_services_target_url_check
    check (target_url ~ '^https://[a-z0-9-]+\.supabase\.co/?$'),
  constraint watchdog_services_anon_key_check
    check (
      length(supabase_anon_key) between 20 and 4096
      and supabase_anon_key !~ '^sb_secret_'
    ),
  constraint watchdog_services_expected_path_check
    check (expected_path like '/rest/v1/%'),
  constraint watchdog_services_schedule_label_check
    check (schedule_label in ('daily')),
  constraint watchdog_services_workspace_service_unique
    unique (workspace_id, service_id)
);

comment on table public.watchdog_services is
  'Tenant-scoped configuration inventory for Infra Watchdog. Stores project URLs and anon/publishable keys only; never service_role keys or private tokens.';

comment on column public.watchdog_services.supabase_anon_key is
  'Use only Supabase anon or publishable keys for read-only health checks. Do not store service_role or secret keys here.';

create table if not exists public.watchdog_service_status (
  service_id bigint primary key references public.watchdog_services(id) on delete cascade,
  status text not null default 'unknown',
  checked_at timestamptz,
  http_status integer,
  latency_ms integer,
  message text,
  updated_at timestamptz not null default now(),

  constraint watchdog_service_status_status_check
    check (status in ('green', 'red', 'unknown')),
  constraint watchdog_service_status_http_status_check
    check (http_status is null or http_status = 0 or (http_status between 100 and 599)),
  constraint watchdog_service_status_latency_check
    check (latency_ms is null or latency_ms >= 0)
);

comment on table public.watchdog_service_status is
  'Latest traffic-light status for each monitored service. Green means last check passed, red means it failed, unknown means it has not been checked yet.';

create index if not exists watchdog_members_user_id_idx
on public.watchdog_members (user_id);

create index if not exists watchdog_services_workspace_id_idx
on public.watchdog_services (workspace_id);

create index if not exists watchdog_services_enabled_idx
on public.watchdog_services (enabled);

create index if not exists watchdog_service_status_status_idx
on public.watchdog_service_status (status);

create or replace function public.set_watchdog_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create schema if not exists watchdog_private;

revoke all on schema watchdog_private from public;

create or replace function watchdog_private.is_workspace_creator(target_workspace_id bigint)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.watchdog_workspaces workspace
    where workspace.id = target_workspace_id
      and workspace.created_by = auth.uid()
  );
$$;

create or replace function watchdog_private.is_workspace_member(target_workspace_id bigint)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.watchdog_members member
    where member.workspace_id = target_workspace_id
      and member.user_id = auth.uid()
  );
$$;

create or replace function watchdog_private.has_workspace_role(
  target_workspace_id bigint,
  allowed_roles text[]
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.watchdog_members member
    where member.workspace_id = target_workspace_id
      and member.user_id = auth.uid()
      and member.role = any(allowed_roles)
  );
$$;

create or replace function watchdog_private.can_access_service(
  target_service_id bigint,
  allowed_roles text[]
)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.watchdog_services service
    join public.watchdog_members member
      on member.workspace_id = service.workspace_id
    where service.id = target_service_id
      and member.user_id = auth.uid()
      and member.role = any(allowed_roles)
  );
$$;

drop trigger if exists set_watchdog_workspaces_updated_at
on public.watchdog_workspaces;

create trigger set_watchdog_workspaces_updated_at
before update on public.watchdog_workspaces
for each row
execute function public.set_watchdog_updated_at();

drop trigger if exists set_watchdog_services_updated_at
on public.watchdog_services;

create trigger set_watchdog_services_updated_at
before update on public.watchdog_services
for each row
execute function public.set_watchdog_updated_at();

drop trigger if exists set_watchdog_service_status_updated_at
on public.watchdog_service_status;

create trigger set_watchdog_service_status_updated_at
before update on public.watchdog_service_status
for each row
execute function public.set_watchdog_updated_at();

alter table public.watchdog_workspaces enable row level security;
alter table public.watchdog_members enable row level security;
alter table public.watchdog_services enable row level security;
alter table public.watchdog_service_status enable row level security;

revoke all on table public.watchdog_workspaces from anon;
revoke all on table public.watchdog_workspaces from authenticated;
revoke all on table public.watchdog_members from anon;
revoke all on table public.watchdog_members from authenticated;
revoke all on table public.watchdog_services from anon;
revoke all on table public.watchdog_services from authenticated;
revoke all on table public.watchdog_service_status from anon;
revoke all on table public.watchdog_service_status from authenticated;
revoke all on function public.set_watchdog_updated_at() from public;
revoke all on function watchdog_private.is_workspace_creator(bigint) from public;
revoke all on function watchdog_private.is_workspace_member(bigint) from public;
revoke all on function watchdog_private.has_workspace_role(bigint, text[]) from public;
revoke all on function watchdog_private.can_access_service(bigint, text[]) from public;

grant select, insert, update, delete on table public.watchdog_workspaces to authenticated;
grant usage, select on sequence public.watchdog_workspaces_id_seq to authenticated;
grant select, insert, update, delete on table public.watchdog_members to authenticated;
grant select, insert, update, delete on table public.watchdog_services to authenticated;
grant usage, select on sequence public.watchdog_services_id_seq to authenticated;
grant select, insert, update, delete on table public.watchdog_service_status to authenticated;
grant usage on schema watchdog_private to authenticated;
grant execute on function watchdog_private.is_workspace_creator(bigint) to authenticated;
grant execute on function watchdog_private.is_workspace_member(bigint) to authenticated;
grant execute on function watchdog_private.has_workspace_role(bigint, text[]) to authenticated;
grant execute on function watchdog_private.can_access_service(bigint, text[]) to authenticated;

drop policy if exists "Members can read their workspaces"
on public.watchdog_workspaces;

create policy "Members can read their workspaces"
on public.watchdog_workspaces
for select
to authenticated
using (
  created_by = (select auth.uid())
  or watchdog_private.is_workspace_member(watchdog_workspaces.id)
);

drop policy if exists "Users can create workspaces"
on public.watchdog_workspaces;

create policy "Users can create workspaces"
on public.watchdog_workspaces
for insert
to authenticated
with check ((select auth.uid()) = created_by);

drop policy if exists "Owners and editors can update workspaces"
on public.watchdog_workspaces;

create policy "Owners and editors can update workspaces"
on public.watchdog_workspaces
for update
to authenticated
using (
  watchdog_private.has_workspace_role(watchdog_workspaces.id, array['owner', 'editor'])
)
with check (
  watchdog_private.has_workspace_role(watchdog_workspaces.id, array['owner', 'editor'])
);

drop policy if exists "Owners can delete workspaces"
on public.watchdog_workspaces;

create policy "Owners can delete workspaces"
on public.watchdog_workspaces
for delete
to authenticated
using (
  watchdog_private.has_workspace_role(watchdog_workspaces.id, array['owner'])
);

drop policy if exists "Users can read their own memberships"
on public.watchdog_members;

create policy "Users can read their own memberships"
on public.watchdog_members
for select
to authenticated
using (
  (select auth.uid()) = user_id
  or watchdog_private.has_workspace_role(watchdog_members.workspace_id, array['owner', 'editor'])
);

drop policy if exists "Users can claim owner role on their own workspace"
on public.watchdog_members;

create policy "Users can claim owner role on their own workspace"
on public.watchdog_members
for insert
to authenticated
with check (
  (
    user_id = (select auth.uid())
    and role = 'owner'
    and watchdog_private.is_workspace_creator(watchdog_members.workspace_id)
  )
  or (
    role in ('editor', 'runner')
    and watchdog_private.has_workspace_role(watchdog_members.workspace_id, array['owner'])
  )
);

drop policy if exists "Members can read workspace services"
on public.watchdog_services;

create policy "Members can read workspace services"
on public.watchdog_services
for select
to authenticated
using (
  watchdog_private.is_workspace_member(watchdog_services.workspace_id)
);

drop policy if exists "Owners and editors can insert workspace services"
on public.watchdog_services;

create policy "Owners and editors can insert workspace services"
on public.watchdog_services
for insert
to authenticated
with check (
  watchdog_private.has_workspace_role(watchdog_services.workspace_id, array['owner', 'editor'])
);

drop policy if exists "Owners and editors can update workspace services"
on public.watchdog_services;

create policy "Owners and editors can update workspace services"
on public.watchdog_services
for update
to authenticated
using (
  watchdog_private.has_workspace_role(watchdog_services.workspace_id, array['owner', 'editor'])
)
with check (
  watchdog_private.has_workspace_role(watchdog_services.workspace_id, array['owner', 'editor'])
);

drop policy if exists "Owners and editors can delete workspace services"
on public.watchdog_services;

create policy "Owners and editors can delete workspace services"
on public.watchdog_services
for delete
to authenticated
using (
  watchdog_private.has_workspace_role(watchdog_services.workspace_id, array['owner', 'editor'])
);

drop policy if exists "Members can read service status"
on public.watchdog_service_status;

create policy "Members can read service status"
on public.watchdog_service_status
for select
to authenticated
using (
  watchdog_private.can_access_service(watchdog_service_status.service_id, array['owner', 'editor', 'runner'])
);

drop policy if exists "Workspace roles can insert service status"
on public.watchdog_service_status;

create policy "Workspace roles can insert service status"
on public.watchdog_service_status
for insert
to authenticated
with check (
  watchdog_private.can_access_service(watchdog_service_status.service_id, array['owner', 'editor', 'runner'])
);

drop policy if exists "Workspace roles can update service status"
on public.watchdog_service_status;

create policy "Workspace roles can update service status"
on public.watchdog_service_status
for update
to authenticated
using (
  watchdog_private.can_access_service(watchdog_service_status.service_id, array['owner', 'editor', 'runner'])
)
with check (
  watchdog_private.can_access_service(watchdog_service_status.service_id, array['owner', 'editor', 'runner'])
);

drop policy if exists "Owners and editors can delete service status"
on public.watchdog_service_status;

create policy "Owners and editors can delete service status"
on public.watchdog_service_status
for delete
to authenticated
using (
  watchdog_private.can_access_service(watchdog_service_status.service_id, array['owner', 'editor'])
);
