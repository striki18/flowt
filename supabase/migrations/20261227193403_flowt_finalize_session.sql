-- Store the final transcript, score and session state atomically; only the trusted
-- Edge Function can invoke this security-invoker RPC.
create function public.flowt_finalize_session(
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
  insert into public.flowt_session_turns(session_id,ordinal,speaker,text)
    select p_session,(ordinality-1)::integer,turn->>'speaker',turn->>'text'
    from jsonb_array_elements(p_turns) with ordinality as turns(turn,ordinality);
  insert into public.flowt_assessments(session_id,status,model,rubric_version,overall,feedback,details,assessed_at,failure_reason)
    values (p_session,p_score->>'status',p_score->>'model','flowt-v1',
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

-- Tool reset/replacement is also atomic; a failed write cannot erase existing
-- allowance history. This function is callable only by the trusted backend.
create function public.flowt_replace_tools(p_workspace uuid, p_used jsonb)
returns void language plpgsql security invoker set search_path = ''
as $$
begin
  perform 1 from public.flowt_workspaces where id=p_workspace for update;
  if not found then raise exception 'Workspace not found'; end if;
  if jsonb_typeof(p_used)<>'object' then raise exception 'Invalid tool status'; end if;
  delete from public.flowt_tool_usage where workspace_id=p_workspace;
  insert into public.flowt_tool_usage(workspace_id,tool_id,used_at)
    select p_workspace,key, (value || '-01T12:00:00Z')::timestamptz
    from jsonb_each_text(p_used);
end;
$$;
revoke all on function public.flowt_replace_tools(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.flowt_replace_tools(uuid,jsonb) to service_role;
