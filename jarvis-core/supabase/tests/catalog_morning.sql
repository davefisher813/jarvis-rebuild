begin;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
do $$
declare a uuid:=auth.uid(); b uuid:='00000000-0000-0000-0000-00000000000b';
  due_at timestamptz:='2027-03-14 11:00:00Z'; gid uuid; d uuid; r jsonb; t uuid;
begin
  -- Untrusted access cannot create a grant for somebody else.
  begin perform catalog_inbox(b,'allow','UTC'); raise exception 'wrong account'; exception when insufficient_privilege then null; end;
  r:=catalog_inbox(a,'allow','America/New_York'); gid:=(r->>'grant')::uuid;
  assert gid is not null and (r->>'count')::int=0;
  assert not (catalog_inbox(a,'reserve',null,gid,'delete')->>'ok')::boolean;
  for j in 1..5 loop
    r:=catalog_inbox(a,'reserve',null,gid,'add'); t:=(r->>'token')::uuid;
    assert t is not null,r::text;
  end loop;
  assert not (catalog_inbox(a,'reserve',null,gid,'move')->>'ok')::boolean;
  perform catalog_inbox(a,'release',null,t);
  assert (catalog_inbox(a,'reserve',null,gid,'complete')->>'ok')::boolean;
  -- Spring forward: this report covers the 23-hour local interval.
  update catalog_grant set starts=due_at-interval '24 hours',ends=due_at+interval '7 days',writes='{}' where owner_id=a;
  perform catalog_clock(due_at-interval '1 second');
  assert not exists(select 1 from catalog_digest where owner_id=a and report_day='2027-03-14');
  delete from catalog_digest where owner_id=a;
  delete from owner_ping where owner_id=a and kind='digest';
  perform catalog_clock(due_at);
  perform catalog_clock(due_at);
  select id into strict d from catalog_digest where owner_id=a;
  assert exists(select 1 from catalog_digest where id=d and published=due_at and changes='[]' and attempts=1);
  assert (select count(*) from owner_ping where source_id=d)=1;
  assert owner_ping_words(a,'digest',d)->>'url' like '%digest%';
  -- Exercise the actual closed-app worker and its failure callback.
  insert into push_device(owner_id,endpoint,p256dh,auth) values(a,'https://device.example.test/push','fixture','fixture');
  update owner_ping set created_at=now() where source_id=d;
  r:=owner_ping_take();
  assert exists(select 1 from jsonb_array_elements(r) j where j->>'kind'='digest' and j->>'url' like '%'||d::text),r::text;
  assert (select tries=1 and taken_at='infinity' from owner_ping where source_id=d);
  perform owner_ping_settle((select id from owner_ping where source_id=d),'failed');
  assert (select state='failed' from owner_ping where source_id=d);
  assert (catalog_inbox(a,'read')->>'paused')::boolean;
  perform catalog_clock(due_at+interval '4 minutes');
  assert (select incident='retry' and attempts=1 from catalog_digest where id=d);
  perform catalog_clock(due_at+interval '5 minutes');
  assert (select attempts=2 from catalog_digest where id=d);
  assert (select state='due' from owner_ping where source_id=d);
  perform owner_ping_take();
  assert (select tries=2 and taken_at='infinity' from owner_ping where source_id=d);
  perform owner_ping_settle((select id from owner_ping where source_id=d),'failed');
  perform catalog_clock(due_at+interval '6 minutes');
  perform owner_ping_take();
  assert (select tries=2 and state='failed' from owner_ping where source_id=d);
  assert (select incident='missing' and attempts=2 from catalog_digest where id=d);
  update owner_ping set state='sent' where source_id=d;
  perform catalog_clock(due_at+interval '11 hours');
  assert (select incident is null from catalog_digest where id=d);
  perform catalog_clock(due_at+interval '12 hours');
  assert (select incident='unread' from catalog_digest where id=d);
  assert (catalog_inbox(a,'ack',null,d)->>'ok')::boolean;
  assert not (catalog_inbox(a,'ack',null,d)->>'ok')::boolean;
  for j in 0..4 loop
    insert into item(owner_id,entity_type,data) values(a,'chat_message',jsonb_build_object('role','jarvis','text','never copy',
      'provenance',jsonb_build_object('ask',jsonb_build_object('act','{}','state','done','at',extract(epoch from due_at-j*interval '1 hour')*1000))));
  end loop;
  insert into item(owner_id,entity_type,data) values(a,'chat_message','{"role":"jarvis","text":"private","provenance":{"ask":{"state":"open"}}}');
  r:=catalog_report(a,due_at-interval '23 hours',due_at);
  assert jsonb_array_length(r->'changes')=3 and jsonb_array_length(r->'issues')>=1 and r::text not like '%never copy%',r::text;
  -- Exact target id, even when the message has its own deduplication key.
  insert into item(owner_id,entity_type,data) values (a,'chat_message',jsonb_build_object(
    'role','jarvis','clientId','not-the-row-id','provenance',jsonb_build_object('ask',jsonb_build_object(
      'back','{}','state','done','at',extract(epoch from due_at+interval '1 second')*1000)))) returning id into t;
  r:=catalog_report(a,due_at-interval '23 hours',due_at+interval '1 second');
  assert r#>>'{changes,0,id}'=t::text,r::text;
  -- A clock restart before 7 AM must still notice the prior local report.
  delete from catalog_digest where owner_id=a;
  update catalog_grant set last_day=null,starts=due_at-interval '1 minute',ends=due_at+interval '24 hours' where owner_id=a;
  perform catalog_clock(due_at+interval '19 hours');
  assert (select count(*)=1 from catalog_digest where owner_id=a and report_day='2027-03-14' and incident='unread');
  perform catalog_inbox(a,'revoke');
  assert not exists(select 1 from catalog_grant where owner_id=a);
end $$;
rollback;

-- A restart across the autumn time change recovers each missing day.
begin;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
do $$
declare a uuid:=auth.uid(); due_at timestamptz:='2027-11-07 12:00:00Z'; u uuid;
begin
  perform catalog_inbox(a,'allow','America/New_York');
  update catalog_grant set starts=due_at-interval '26 hours',ends=due_at+interval '2 days' where owner_id=a;
  insert into item(owner_id,entity_type,data) values (a,'chat_message',jsonb_build_object('role','jarvis',
    'provenance',jsonb_build_object('ask',jsonb_build_object('act','{}','state','done',
      'at',extract(epoch from due_at-interval '24 hours 45 minutes')*1000)))) returning id into u;
  perform catalog_clock(due_at);
  perform catalog_clock(due_at+interval '30 seconds');
  assert (select count(*)=2 from catalog_digest where owner_id=a);
  assert (select due=due_at-interval '25 hours' and incident='unread' from catalog_digest where owner_id=a and report_day='2027-11-06');
  assert (select due=due_at and changes#>>'{0,id}'=u::text from catalog_digest where owner_id=a and report_day='2027-11-07');
  assert (select count(*)=1 from owner_ping where owner_id=a and kind='digest');
end $$;
rollback;

-- Inject a generation failure after a late start. A retry is owed five
-- minutes after the actual attempt, even when the clock itself was late.
begin;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-00000000000a',true);
create function pg_temp.reject_publication() returns trigger language plpgsql as $$
begin raise exception 'simulated unavailable publisher'; end $$;
create trigger fail_publish before update of published on catalog_digest for each row execute function pg_temp.reject_publication();
do $$
declare a uuid:=auth.uid(); due_at timestamptz:='2027-11-07 12:00:00Z'; d uuid;
begin
  perform catalog_inbox(a,'allow','America/New_York');
  update catalog_grant set starts=due_at-interval '1 hour',ends=due_at+interval '2 days' where owner_id=a;
  perform catalog_clock(due_at+interval '11 minutes');
  select id into strict d from catalog_digest where owner_id=a;
  perform catalog_clock(due_at+interval '15 minutes 59 seconds');
  assert (select attempts=1 and incident='retry' from catalog_digest where id=d);
  perform catalog_clock(due_at+interval '16 minutes');
  perform catalog_clock(due_at+interval '30 minutes');
  assert (select attempts=2 and incident='missing' from catalog_digest where id=d);
  assert not exists(select 1 from owner_ping where source_id=d);
  assert (catalog_inbox(a,'ack',null,d)->>'ok')::boolean;
  perform catalog_clock(due_at+interval '24 hours');
  select id into strict d from catalog_digest where owner_id=a and acknowledged is null;
  assert (select incident='retry' from catalog_digest where id=d);
  perform catalog_inbox(a,'revoke');
  perform catalog_clock(due_at+interval '24 hours 1 minute');
  assert (select attempts=1 and incident='missing' from catalog_digest where id=d);
  assert (catalog_inbox(a,'ack',null,d)->>'ok')::boolean;
end $$;
rollback;
