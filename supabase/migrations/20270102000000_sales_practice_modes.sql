alter table public.flowt_sessions
  drop constraint flowt_sessions_session_mode_check,
  add constraint flowt_sessions_session_mode_check
    check (session_mode in ('call', 'opener', 'objection', 'probing', 'pitching', 'closing', 'permission', 'follow-up', 'gatekeeper', 'ai-screener'));
