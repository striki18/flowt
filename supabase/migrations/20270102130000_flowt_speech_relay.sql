create table if not exists public.flowt_speech_jobs (
  id uuid primary key,
  audio text,
  result jsonb,
  claimed_at timestamptz,
  expires_at timestamptz not null default now() + interval '3 minutes'
);

create table if not exists public.flowt_speech_heartbeat (
  id boolean primary key check (id),
  seen_at timestamptz not null
);

alter table public.flowt_speech_jobs enable row level security;
alter table public.flowt_speech_heartbeat enable row level security;
revoke all on public.flowt_speech_jobs, public.flowt_speech_heartbeat from public, anon, authenticated;
grant select, insert, delete, update on public.flowt_speech_jobs, public.flowt_speech_heartbeat to service_role;

create or replace function public.flowt_claim_speech_job()
returns table(id uuid, audio text)
language sql
set search_path = ''
as $$
  delete from public.flowt_speech_jobs where expires_at <= now();
  insert into public.flowt_speech_heartbeat(id, seen_at) values (true, now())
    on conflict (id) do update set seen_at = excluded.seen_at;
  update public.flowt_speech_jobs job set claimed_at = now()
  where job.id = (
    select queued.id from public.flowt_speech_jobs queued
    where queued.claimed_at is null and queued.expires_at > now()
    order by queued.expires_at
    limit 1 for update skip locked
  )
  returning job.id, job.audio;
$$;

revoke all on function public.flowt_claim_speech_job() from public, anon, authenticated;
grant execute on function public.flowt_claim_speech_job() to service_role;
