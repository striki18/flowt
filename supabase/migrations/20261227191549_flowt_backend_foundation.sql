-- Flowt independent backend: original Studio functionality, personal-use testing.
-- The browser is deliberately not granted access to these tables. A trusted
-- server-side API will authorize the owner and use a server-only secret key.
-- No Gemini key, secret, practice data, or simulated assessment is seeded.

create table public.flowt_workspaces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (length(slug) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.flowt_settings (
  workspace_id uuid primary key references public.flowt_workspaces(id) on delete cascade,
  accent text not null default 'uk' check (accent in ('us', 'uk', 'au')),
  record_audio boolean not null default true,
  read_aloud boolean not null default true,
  reminder_enabled boolean not null default false,
  reminder_time time without time zone not null default '18:00',
  reminder_dismissed_on date,
  reminder_notified_on date,
  updated_at timestamptz not null default now()
);

create table public.flowt_tool_usage (
  workspace_id uuid not null references public.flowt_workspaces(id) on delete cascade,
  tool_id text not null check (length(tool_id) between 1 and 100),
  used_at timestamptz not null default now(),
  primary key (workspace_id, tool_id)
);

create table public.flowt_sessions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.flowt_workspaces(id) on delete cascade,
  track text not null check (track in ('train', 'flow')),
  item_id text not null check (length(item_id) between 1 and 100),
  title text not null check (length(title) between 1 and 200),
  session_mode text check (session_mode in ('call', 'opener', 'objection')),
  scenario_id text check (length(scenario_id) between 1 and 100),
  -- Preserve exercise and buyer configuration at the time of each attempt.
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  -- Real AI and explicitly imported history are distinguishable.
  source text not null default 'gemini' check (source in ('gemini', 'imported')),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'abandoned', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_ms integer not null default 0 check (duration_ms >= 0),
  -- Context is scoped to the workspace and retrieved by the trusted server.
  memory_summary text,
  created_at timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at),
  check (status = 'in_progress' or finished_at is not null),
  check (
    (track = 'train' and session_mode is null and scenario_id is null)
    or (track = 'flow' and session_mode is not null
      and ((session_mode = 'call' and scenario_id is not null)
        or (session_mode <> 'call' and scenario_id is null)))
  ),
  -- Recording metadata can use a composite foreign key to prevent workspace mismatch.
  unique (id, workspace_id)
);
create index flowt_sessions_workspace_started_idx
  on public.flowt_sessions (workspace_id, started_at desc);
create index flowt_sessions_workspace_item_idx
  on public.flowt_sessions (workspace_id, track, item_id, session_mode, scenario_id, started_at desc);

create table public.flowt_session_turns (
  session_id uuid not null references public.flowt_sessions(id) on delete cascade,
  ordinal integer not null check (ordinal >= 0),
  speaker text not null check (speaker in ('user', 'coach')),
  text text not null check (length(btrim(text)) > 0),
  start_ms integer check (start_ms >= 0),
  end_ms integer check (end_ms >= 0),
  transcript_source text not null default 'gemini'
    check (transcript_source in ('gemini', 'imported')),
  primary key (session_id, ordinal),
  check (end_ms is null or start_ms is null or end_ms >= start_ms)
);

create table public.flowt_assessments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.flowt_sessions(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'scored', 'insufficient_evidence', 'failed')),
  model text,
  rubric_version text,
  overall numeric(3,1),
  feedback text,
  next_exercise_id text,
  -- Structured repeated words, alternatives, evidence/quotes and suggested retry.
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  failure_reason text,
  assessed_at timestamptz,
  created_at timestamptz not null default now(),
  check (overall is null or overall between 1 and 10),
  check (
    (status = 'scored' and overall is not null
      and model is not null and btrim(model) <> ''
      and rubric_version is not null and btrim(rubric_version) <> ''
      and feedback is not null and btrim(feedback) <> ''
      and assessed_at is not null)
    or (status <> 'scored' and overall is null)
  )
);

create table public.flowt_assessment_scores (
  assessment_id uuid not null references public.flowt_assessments(id) on delete cascade,
  skill_id text not null check (length(skill_id) between 1 and 100),
  skill_label text not null check (length(skill_label) between 1 and 200),
  score numeric(3,1) not null check (score between 1 and 10),
  -- Excerpts should be attributable to the actual transcript or recording.
  evidence jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence) = 'array'),
  primary key (assessment_id, skill_id)
);

create table public.flowt_recordings (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique,
  workspace_id uuid not null,
  bucket_id text not null default 'flowt-recordings' check (bucket_id = 'flowt-recordings'),
  object_path text not null unique,
  mime_type text not null check (mime_type like 'audio/%'),
  byte_size bigint not null check (byte_size between 1 and 50000000),
  duration_ms integer check (duration_ms >= 0),
  created_at timestamptz not null default now(),
  foreign key (session_id, workspace_id)
    references public.flowt_sessions (id, workspace_id) on delete cascade,
  check (object_path like workspace_id::text || '/' || session_id::text || '/%')
);
create index flowt_recordings_workspace_idx on public.flowt_recordings (workspace_id);

-- Every API-exposed table has RLS enabled. No anonymous/authenticated grants or
-- policies are provided during personal-use testing, so a public repo/browser
-- key cannot read or modify user data. Only a trusted backend has access.
do $block$
declare
  table_name text;
begin
  foreach table_name in array array[
    'flowt_workspaces','flowt_settings','flowt_tool_usage','flowt_sessions',
    'flowt_session_turns','flowt_assessments','flowt_assessment_scores','flowt_recordings'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', table_name);
    execute format('grant select, insert, update, delete on table public.%I to service_role', table_name);
  end loop;
end
$block$;

-- Private mic-only recordings. No browser-facing storage.objects policy is
-- created. Playback will use short-lived signed URLs issued by the backend.
-- Object deletion must go through the Storage API; deleting metadata alone
-- does not delete the audio object.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('flowt-recordings', 'flowt-recordings', false, 50000000,
  array['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/x-wav',
        'audio/mpeg', 'audio/aac', 'audio/flac']);

-- Create an empty, dedicated personal workspace. No dummy sessions or scores.
with new_workspace as (
  insert into public.flowt_workspaces (slug)
  values ('personal') returning id
)
insert into public.flowt_settings (workspace_id)
select id from new_workspace;
