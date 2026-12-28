-- Private per-workspace snapshot. Only the verified edge function can write it.
create table if not exists public.flowt_sync (
  workspace_id uuid primary key references public.flowt_workspaces(id) on delete cascade,
  revision uuid not null default gen_random_uuid(),
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.flowt_sync enable row level security;
revoke all on public.flowt_sync from public,anon,authenticated;
grant select,insert,update,delete on public.flowt_sync to service_role;

