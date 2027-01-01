begin;
drop trigger if exists catalog_unshare_change on item;
drop function if exists catalog_share(uuid,text,text,jsonb),catalog_training(catalog_connection,text,jsonb),
  catalog_unshare(),catalog_account(uuid),catalog_health(uuid);
drop table if exists catalog_entry,catalog_connection;
commit;
