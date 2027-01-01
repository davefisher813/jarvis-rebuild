-- Run after the migration chain and fixtures/substrate_fixtures.sql.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
do $$
declare a uuid:=auth.uid(); b uuid:='00000000-0000-0000-0000-00000000000b';
  m jsonb:=jsonb_build_object('id','message-1','at',now()-interval '1 minute','destination','money'); r jsonb;
begin
  r:=catalog_sync(a,array['one','two'],jsonb_build_array(m));
  assert r->'reviews' ? 'one' and r#>>'{moves,0,destination}'='money',r::text;
  r:=catalog_sync(a,array['two'],jsonb_build_array(m));
  assert jsonb_array_length(r->'reviews')=2 and jsonb_array_length(r->'blocked')=0;
  r:=catalog_sync(a,'{}',jsonb_build_array(m||jsonb_build_object('at',now(),'destination','other','previous','lists')));
  assert r->'blocked' ? 'message-1' and r#>>'{moves,0,destination}'='money';
  r:=catalog_sync(a,'{}',jsonb_build_array(m||jsonb_build_object('at',now(),'destination',null,'previous','money','basis',m->>'at','reversed',true,'displayedAt',m->>'at')));
  assert r#>>'{moves,0,destination}' is null and jsonb_array_length(r->'blocked')=0;
  assert (r#>>'{moves,0,reversed}')::boolean and (r#>>'{moves,0,displayedAt}')::timestamptz=(m->>'at')::timestamptz;
  r:=catalog_sync(a,array(select 'entry-'||n from generate_series(1,250) n),'[]');
  assert jsonb_array_length(r->'reviews')=200;
  begin perform catalog_sync(b,'{}','[]'); raise exception 'crossed accounts'; exception when insufficient_privilege then null; end;
  begin perform catalog_purge(); raise exception 'untrusted clock'; exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claim.sub',b::text,true);
  assert catalog_sync(b,'{}','[]')='{"reviews":[],"moves":[],"blocked":[]}'::jsonb;
end $$;
reset role;
do $$
declare a uuid:='00000000-0000-0000-0000-00000000000a'; mem uuid:=gen_random_uuid(); pkg uuid:=gen_random_uuid();
  act uuid; old_at timestamptz:=now()-interval '365 days';
begin
  insert into item(owner_id,id,entity_type,data) values(a,mem,'brain_memory','{"text":"test"}');
  insert into context_package(owner_id,id,job_id,manifest,expires_at,auth_epoch,package_hash)
    values(a,pkg,'a0000000-0000-0000-0000-00000000000a',jsonb_build_array(jsonb_build_object('resource_id',mem)),now()+interval '1 day',1,'fixture');
  insert into jarvis_private.context_snapshot values(pkg,a,'fixture',now()+interval '2 days',now());
  delete from item where id=mem;
  assert not exists(select 1 from jarvis_private.context_snapshot where package_id=pkg);
  assert exists(select 1 from context_package where id=pkg and status='revoked');
  insert into item(owner_id,entity_type,data) values
    (a,'chat_message',jsonb_build_object('receipt',true,'ts',old_at)),
    (a,'chat_message',jsonb_build_object('receipt',true,'ts',old_at+interval '1 second')),
    (a,'chat_message',jsonb_build_object('text','keep','ts',old_at,'provenance','{"operation":{"id":"r","state":"saved"}}'::jsonb)),
    (a,'chat_message',jsonb_build_object('text','open','ts',old_at,'provenance','{"ask":{"state":"open","at":1}}'::jsonb));
  -- Age one completed action, one unresolved action and one chain with a
  -- more recent terminal result. Only the first chain is due for expiry.
  for k in 1..3 loop
    insert into action (id,owner_id,kind,actor_kind,initiated_by_user_id,verb,surface,state,payload_hash,idempotency_key)
      values(gen_random_uuid(),a,'capture_task','user',a,'Added','email',case when k=2 then 'outcome_unknown' else 'confirmed' end,'fixture','expiry-'||k)
      returning id into act;
    insert into receipt_event(owner_id,action_id,sequence,state,exact_verb,actor_kind,initiated_by_user_id,scope_summary,assurance,occurred_at)
      values(a,act,1,'confirmed','Added','user',a,'fixture','verified_jarvis',old_at);
    if k=3 then
      insert into receipt_event(owner_id,action_id,sequence,state,exact_verb,actor_kind,initiated_by_user_id,scope_summary,assurance,occurred_at)
        values(a,act,2,'confirmed','Added','user',a,'fixture','verified_jarvis',old_at+interval '1 second');
    end if;
  end loop;
  perform catalog_purge();
  assert not exists(select from receipt_event e join action x on x.id=e.action_id where x.idempotency_key='expiry-1');
  assert (select count(*) from receipt_event e join action x on x.id=e.action_id where x.idempotency_key in ('expiry-2','expiry-3'))=3;
  assert (select count(*) from item where owner_id=a and data->>'receipt'='true')=1;
  assert exists(select 1 from item where owner_id=a and data->>'text'='keep' and data#>'{provenance,operation}' is null);
  assert exists(select 1 from item where owner_id=a and data#>>'{provenance,ask,state}'='open');
end $$;
rollback;
