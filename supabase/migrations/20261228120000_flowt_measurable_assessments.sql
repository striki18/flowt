-- Preserve approximate turn timestamps and rubric version for new assessments.
-- Store the final transcript, score and session state atomically; only the trusted
-- Edge Function can invoke this security-invoker RPC.
create or replace function public.flowt_finalize_session(
  p_workspace uuid, p_session uuid, p_duration_ms integer, p_turns jsonb, p_score jsonb
) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  v_status text;
  v_assessment uuid;
begin
  select status into v_status from public.flowt_sessions
    where id=p_session and workspace_id=p_workspace for update;
  if not found then raise exception 'Session not found'; end if;
  if v_status='completed' then return; end if;
  if v_status<>'in_progress' then raise exception 'Session not in progress'; end if;
  if p_duration_ms not between 0 and 1200000
    or jsonb_typeof(p_turns)<>'array'
    or jsonb_typeof(p_score->'skills')<>'array'
    or p_score->>'status' not in ('scored','insufficient_evidence','failed')
  then raise exception 'Invalid finalization'; end if;
  if (p_score->>'status'='scored') <> (jsonb_array_length(p_score->'skills')>0)
  then raise exception 'Invalid assessment evidence'; end if;
  insert into public.flowt_session_turns(session_id,ordinal,speaker,text,start_ms,end_ms)
    select p_session,(ordinality-1)::integer,turn->>'speaker',turn->>'text',
      case when (turn->>'startMs') ~ '^[0-9]{1,7}$' then (turn->>'startMs')::integer else null end,
      case when (turn->>'endMs') ~ '^[0-9]{1,7}$' then (turn->>'endMs')::integer else null end
    from jsonb_array_elements(p_turns) with ordinality as turns(turn,ordinality);
  insert into public.flowt_assessments(session_id,status,model,rubric_version,overall,feedback,details,assessed_at,failure_reason)
    values (p_session,p_score->>'status',p_score->>'model','flowt-v2',
      (p_score->>'overall')::numeric,p_score->>'feedback',
      p_score - 'status' - 'model' - 'overall' - 'feedback' - 'skills',
      now(),case when p_score->>'status'='failed' then p_score->>'feedback' end)
    returning id into v_assessment;
  insert into public.flowt_assessment_scores(assessment_id,skill_id,skill_label,score,evidence)
    select v_assessment,lower(skill->>'name'),skill->>'name',(skill->>'value')::numeric,skill->'evidence'
    from jsonb_array_elements(p_score->'skills') as skills(skill);
  update public.flowt_sessions set status='completed',finished_at=now(),duration_ms=p_duration_ms
    where id=p_session and workspace_id=p_workspace;
end;
$$;
revoke all on function public.flowt_finalize_session(uuid,uuid,integer,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.flowt_finalize_session(uuid,uuid,integer,jsonb,jsonb) to service_role;

