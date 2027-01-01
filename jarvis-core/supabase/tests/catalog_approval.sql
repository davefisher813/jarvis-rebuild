-- After the migration chain and substrate_fixtures.sql. No live data.
begin;
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"ai_allowed":true}' where id='00000000-0000-0000-0000-00000000000a';
set local role service_role;
do $$
declare
  who uuid := '00000000-0000-0000-0000-00000000000a';
  agent uuid := '50000000-0000-0000-0000-00000000000a';
  q jsonb := '{"request_id":"alt","operation":"task.create","payload":{"text":"Read"},"reason":"Due","alternative":"Defer"}';
  r jsonb;
begin
  r := continuity_request(who,agent,q);
  assert r->>'status' = 'pending', r::text;
  r := continuity_request(who,agent,q);
  assert r->>'alternative' = 'Defer' and not (r->'payload' ? 'alternative'), r::text;
  assert continuity_request(who,agent,q - 'alternative')->>'error' = 'IDEMPOTENCY_CONFLICT';
  assert continuity_request(who,agent,q || '{"alternative":" "}'::jsonb)->>'error' = 'INVALID_PAYLOAD';
end $$;
rollback;
