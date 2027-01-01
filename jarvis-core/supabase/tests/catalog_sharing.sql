-- Local fixtures only. The stub lacks the verified email field Supabase supplies.
begin;
alter table auth.users add column if not exists email_confirmed_at timestamptz;
update auth.users set email_confirmed_at=now() where email in ('a@example.test','b@example.test');
insert into auth.users(id,email,email_confirmed_at) values('00000000-0000-0000-0000-00000000000c','c@example.test',now());
do $$
declare a uuid:='00000000-0000-0000-0000-00000000000a'; b uuid:='00000000-0000-0000-0000-00000000000b';
  c uuid:='00000000-0000-0000-0000-00000000000c'; r jsonb; code jsonb; as_client jsonb; as_coach jsonb;
  plan jsonb:='{"version":"20261220.1","plan":{"id":"p","client":"Athlete","coach":"Trainer","lifts":[{"name":"Row"}]}}';
  body jsonb; draft jsonb; entry jsonb; chosen jsonb; saved uuid; consent uuid;
begin
  assert not has_table_privilege('authenticated','catalog_entry','select');
  assert not has_function_privilege('authenticated','catalog_health(uuid)','execute');
  assert not has_function_privilege('anon','catalog_share(uuid,text,text,jsonb)','execute');
  perform set_config('request.jwt.claim.sub',b::text,true);
  begin perform catalog_share(a,'coach','list'); raise exception 'wrong account'; exception when insufficient_privilege then null; end;
  code:=jsonb_build_object('code',catalog_share(b,'coach','invite')->>'code');
  assert catalog_share(b,'coach','check',code)='{"ok":false}';
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert catalog_share(a,'parent','check',code)='{"ok":false}';
  assert catalog_share(a,'coach','check',code)->>'peer'='b@example.test';
  assert catalog_share(a,'coach','connect',code)='{"ok":false}';
  r:=catalog_share(a,'coach','connect',code||'{"peer":"b@example.test"}');
  assert r#>>'{links,0,client}'='true',r::text;
  as_client:=jsonb_build_object('peer','b@example.test','link',r#>>'{links,0,id}');
  as_coach:=as_client||'{"peer":"a@example.test"}';
  assert catalog_share(a,'coach','check',code)='{"ok":false}';
  assert catalog_share(a,'coach','publish',as_client||jsonb_build_object('kind','plan','body',plan))='{"ok":false}';
  perform set_config('request.jwt.claim.sub',c::text,true);
  assert catalog_share(c,'coach','list')->'links'='[]';
  assert catalog_share(c,'coach','disconnect',as_client)='{"ok":false}';
  perform set_config('request.jwt.claim.sub',b::text,true);
  r:=catalog_share(b,'coach','publish',as_coach||jsonb_build_object('kind','plan','body',plan));
  entry:=r#>'{links,0,entries,0}';
  assert entry->>'kind'='plan',r::text;
  body:=plan||jsonb_build_object('session',jsonb_build_object('plan',plan->'plan','id','s','signed','','time','',
    'actual','[{"author":"Trainer","reps":5}]'::jsonb));
  draft:=as_coach||jsonb_build_object('kind','draft','body',body);
  assert catalog_share(b,'coach','publish',draft)='{"ok":false}';
  assert catalog_share(b,'coach','permit',as_coach||entry)='{"ok":false}';
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert catalog_share(a,'coach','permit',as_client||entry)#>>'{links,0,permission}'=entry->>'id';
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert catalog_share(b,'coach','publish',jsonb_set(draft,'{body,session,actual,0,author}','"Athlete"'))='{"ok":false}';
  assert catalog_share(b,'coach','publish',jsonb_set(draft,'{body,session,signed}','"Athlete"'))='{"ok":false}';
  r:=catalog_share(b,'coach','publish',draft);
  assert r->>'ok'='true',r::text;
  select x into entry from jsonb_array_elements(r#>'{links,0,entries}') x where x->>'kind'='draft';
  assert catalog_share(b,'coach','publish',draft)='{"ok":false}';
  r:=catalog_share(b,'coach','publish',draft||jsonb_build_object('revision',entry->>'revision'));
  assert r->>'ok'='true',r::text;
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert catalog_share(a,'coach','accept',as_client||entry)='{"ok":false}';
  select x into entry from jsonb_array_elements(r#>'{links,0,entries}') x where x->>'kind'='draft';
  r:=catalog_share(a,'coach','accept',as_client||entry);
  assert r->>'ok'='true' and r#>>'{links,0,permission}' is null;
  body:=jsonb_set(jsonb_set(body,'{session,signed}','"Athlete"'),'{session,time}','"2027-01-01T13:00:00Z"');
  assert catalog_share(a,'coach','publish',as_client||jsonb_build_object('kind','log','body',
    jsonb_set(body,'{session,actual,0,reps}','10')))='{"ok":false}';
  assert catalog_share(a,'coach','publish',as_client||jsonb_build_object('kind','log','body',body))->>'ok'='true';
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert catalog_share(b,'coach','publish',as_coach||jsonb_build_object('kind','log','body',body))='{"ok":false}';
  assert catalog_share(b,'coach','publish',draft||jsonb_build_object('revision',entry->>'revision'))='{"ok":false}';
  assert jsonb_array_length(catalog_share(b,'coach','list')#>'{links,0,entries}')=3;
  r:=catalog_share(b,'coach','disconnect',as_coach);
  assert r#>>'{links,0,ended}' is not null and r#>'{links,0,entries}'='[]';
  assert not exists(select from catalog_entry);
  code:=jsonb_build_object('code',catalog_share(b,'parent','invite')->>'code');
  perform set_config('request.jwt.claim.sub',a::text,true);
  insert into item(owner_id,entity_type,data) values(a,'health_consent',
    '{"grants":[{"category":"medication","granted":true},{"category":"mind","granted":true}]}') returning id into consent;
  insert into item(owner_id,entity_type,data) values(a,'health_took_it',
    '{"category":"medication","at":987654321,"amount":"private","medId":"private","note":"private"}') returning id into saved;
  insert into item(owner_id,entity_type,data) values(a,'health_lights_out','{"category":"mind","at":123}'),
    (a,'health_call_it','{"category":"load","at":234,"rpe":6}');
  r:=catalog_share(a,'parent','connect',code||'{"peer":"b@example.test"}');
  assert jsonb_array_length(r->'choices')=1 and r::text not like '%private%',r::text;
  as_client:=jsonb_build_object('peer','b@example.test','link',r#>>'{links,0,id}','records',r->'choices');
  chosen:=r#>'{choices,0}';
  assert catalog_share(a,'parent','health',as_client||jsonb_build_object('records',
    jsonb_build_array(chosen,jsonb_set(chosen,'{body,at}','0'))))='{"ok":false}';
  assert not exists(select from catalog_entry);
  assert catalog_share(a,'parent','health',as_client)->>'ok'='true';
  perform set_config('request.jwt.claim.sub',b::text,true);
  r:=catalog_share(b,'parent','list');
  assert r#>'{links,0,entries,0,body}'=chosen->'body' and r::text not like '%private%';
  update item set data='{"grants":[]}' where id=consent;
  assert catalog_share(b,'parent','list')#>'{links,0,entries}'='[]';
  update item set data='{"grants":[{"category":"medication","granted":true}]}' where id=consent;
  assert catalog_share(b,'parent','list')#>'{links,0,entries}'='[]';
  perform set_config('request.jwt.claim.sub',a::text,true);
  assert catalog_share(a,'parent','health',as_client)->>'ok'='true';
  delete from item where id=saved;
  assert not exists(select from catalog_entry);
end $$;
rollback;
