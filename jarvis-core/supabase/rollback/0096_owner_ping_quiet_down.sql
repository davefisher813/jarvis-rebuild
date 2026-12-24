-- Takes 0096 back: 0092's own take answers again, and quiet hours are no longer read for his phone's ping. A ping already settled as
-- QUIET stays as it is (the ledger is a record). Safe to run twice.
begin;
do $$
begin
  if to_regprocedure('public.owner_ping_take_0092(integer)') is not null then
    drop function if exists owner_ping_take(integer);
    alter function owner_ping_take_0092(integer) rename to owner_ping_take;
    revoke all on function owner_ping_take(integer) from public, anon, authenticated;
    grant execute on function owner_ping_take(integer) to service_role;
  end if;
end $$;
drop function if exists owner_ping_rule_set(text, text, text, text[]);
drop function if exists owner_ping_quiet(uuid, text, timestamptz);
drop function if exists owner_ping_quiet_live();
drop table if exists owner_ping_rule;
commit;
