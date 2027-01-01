begin;
drop trigger if exists catalog_check_snapshot on jarvis_private.context_snapshot;
drop trigger if exists catalog_forget_item on item;
drop function if exists catalog_purge(), catalog_resolved(jsonb), catalog_snapshot_check(), catalog_forget(), catalog_sync(uuid,text[],jsonb);
drop table if exists catalog_review,catalog_mail_move;
commit;
