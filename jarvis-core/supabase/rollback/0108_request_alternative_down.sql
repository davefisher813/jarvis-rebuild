-- Undo of 0108 (an ask carries its alternative). The two functions set aside come back under their own names, exactly as they were,
-- and the column goes, with whatever alternatives were written in it: a request keeps its payload, its hash, its reason and its state.
-- Safe to run twice.
begin;
do $$
begin
  if to_regprocedure('public.jarvis_request_before_0108(uuid,uuid,jsonb)') is not null then
    drop function if exists public.continuity_request(uuid, uuid, jsonb);
    alter function public.jarvis_request_before_0108(uuid, uuid, jsonb) rename to continuity_request;
    revoke all on function public.continuity_request(uuid, uuid, jsonb) from public, anon, authenticated;
    grant execute on function public.continuity_request(uuid, uuid, jsonb) to service_role;
  end if;
  if to_regprocedure('public.jarvis_request_json_before_0108(work_request)') is not null then
    drop function if exists public.jarvis_request_json(work_request);
    alter function public.jarvis_request_json_before_0108(work_request) rename to jarvis_request_json;
    revoke all on function public.jarvis_request_json(work_request) from public, anon, authenticated;
  end if;
end $$;
alter table if exists work_request drop constraint if exists work_request_alternative_check;
alter table if exists work_request drop column if exists alternative;
commit;
