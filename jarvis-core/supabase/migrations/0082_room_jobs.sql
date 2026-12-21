-- 0082: the Room's job cards (Build 1, the merged free-reign list, Dec 21: "job cards: who took it, what changed, Undo where reversible").
--
-- One read, owner only, nothing written: every request waiting on his card (newest first) and every request settled in the last 36 hours
-- (newest first, at most 40), each in the shape jarvis_request_json already gives the Hub. The device keeps the ones settled on its own
-- local today for "Done Today"; 36 hours covers every time zone's today. An Undo rides in the settled record's own `result.undo` (written
-- by the app at settle time, within request_settle's existing 4096-character bound), so a phone refresh draws the same receipt and the
-- same Undo. No table, column, grant on a table, or policy moves. Rollback: rollback/0082_room_jobs_down.sql. Proof: tests/roomjobs.sh.

create or replace function room_jobs()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object(
    'waiting', coalesce((select jsonb_agg(jarvis_request_json(r) order by r.created_at desc) from work_request r
                 where r.owner_id = me and r.status = 'pending'), '[]'::jsonb),
    'settled', coalesce((select jsonb_agg(j order by (j->>'settled_at')::timestamptz desc) from (
                 select jarvis_request_json(r) j from work_request r
                 where r.owner_id = me and r.status in ('done', 'failed', 'undone', 'declined', 'stale')
                   and r.settled_at > now() - interval '36 hours'
                 order by r.settled_at desc limit 40) s), '[]'::jsonb),
    'at', now());
end;
$$;

revoke all on function room_jobs() from public, anon, service_role;
grant execute on function room_jobs() to authenticated;
