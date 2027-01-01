begin;
do $$ begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname in ('haigen-morning','haigen-receipt-expiry');
  end if;
  if to_regprocedure('public.owner_ping_words_0109(uuid,text,uuid)') is not null then
    drop function owner_ping_words(uuid,text,uuid);
    alter function owner_ping_words_0109(uuid,text,uuid) rename to owner_ping_words;
  end if;
end $$;
drop trigger if exists catalog_delivery_only on owner_ping;
drop function if exists catalog_delivery(),catalog_clock(timestamptz),catalog_inbox(uuid,text,text,uuid,text),catalog_report(uuid,timestamptz,timestamptz);
delete from owner_ping where kind='digest';
alter table owner_ping drop constraint if exists owner_ping_kind_check;
alter table owner_ping add constraint owner_ping_kind_check check(kind in ('message','question','request','trouble','test'));
drop table if exists catalog_digest,catalog_grant;
commit;
