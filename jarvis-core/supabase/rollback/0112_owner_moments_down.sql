-- Undo of 0112 (the interrupt ping with the app shut). Stop its clock first (ops/owner_moment_cron.sql says how). Puts every ping's words
-- back as they were, takes the moments away, and writes off any moment ping still due. The kind stays in owner_ping's check: a sent one
-- may be on the ledger. Safe to run twice.
begin;
do $$
begin
  if to_regprocedure('public.owner_ping_words_before_0112(uuid,text,uuid)') is not null then
    drop function if exists public.owner_ping_words(uuid, text, uuid);
    alter function public.owner_ping_words_before_0112(uuid, text, uuid) rename to owner_ping_words;
  end if;
end $$;
drop function if exists owner_moment_sweep();
drop function if exists owner_moments_set(jsonb);
drop function if exists owner_moment_limits();
drop table if exists owner_moment;
update owner_ping set state = 'skipped', code = 'GONE' where kind = 'moment' and state = 'due';
commit;
