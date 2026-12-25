-- Takes 0099 back: 0096's own take answers again and every kind of ping rings, outside his quiet hours. The page stops offering the choices
-- by itself, because the function it asks is gone. A ping already settled as KIND stays as it is (the ledger is a record). Safe to run twice.
-- Take this back before 0096 is taken back.
begin;
do $$
begin
  if to_regprocedure('public.owner_ping_take_0092(integer)') is not null and to_regprocedure('public.owner_ping_quiet(uuid, text, timestamptz)') is not null then
    create or replace function owner_ping_take(p_limit integer default 20)
    returns jsonb language plpgsql security definer set search_path = public as $f$
    begin
      update owner_ping p set state = 'skipped', code = 'QUIET' where p.state = 'due' and owner_ping_quiet(p.owner_id, p.kind);
      return owner_ping_take_0092(p_limit);
    end;
    $f$;
    revoke all on function owner_ping_take(integer) from public, anon, authenticated;
    grant execute on function owner_ping_take(integer) to service_role;
  end if;
end $$;
drop function if exists owner_ping_kind_set(text, text);
drop function if exists owner_ping_kinds();
drop function if exists owner_ping_kind_live();
drop table if exists owner_ping_kind;
commit;
