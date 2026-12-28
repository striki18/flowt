create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$
begin
  if not exists(select 1 from vault.secrets where name='flowt_audio_scheduler') then
    perform vault.create_secret(gen_random_uuid()::text || gen_random_uuid()::text,'flowt_audio_scheduler');
  end if;
end $$;
create or replace function public.flowt_cleanup_authorized(candidate text)
returns boolean language sql security definer set search_path = ''
as $$ select exists(select 1 from vault.decrypted_secrets where name='flowt_audio_scheduler' and decrypted_secret=candidate) $$;
revoke all on function public.flowt_cleanup_authorized(text) from public, anon, authenticated;
grant execute on function public.flowt_cleanup_authorized(text) to service_role;
create index if not exists flowt_recording_expiry_idx on public.flowt_recordings(created_at);
select cron.schedule('flowt-audio-expiry','*/10 * * * *',$job$
select net.http_post(
  url:='https://fupjihyuizrovtuipkro.supabase.co/functions/v1/flowt-audio-expiry',
  headers:=jsonb_build_object('Content-Type','application/json','x-flowt-job',
    (select decrypted_secret from vault.decrypted_secrets where name='flowt_audio_scheduler')),
  body:='{}'::jsonb, timeout_milliseconds:=55000
)
$job$);

