-- Takes 0116 back: reviewed marks, mail receipts and the grant are each phone's own again, as before 0116. The app stops asking by
-- itself, because the functions it asks are gone, and every phone keeps what it holds. The rows here are deleted with the tables:
-- a mark made on one phone and never seen by another is then only on the phone that made it. 0115's clock goes on without it.
-- Safe to run twice.
begin;
drop function if exists jarvis_receipts_expire(timestamptz);
drop function if exists grant_use(text, text, text, uuid);
drop function if exists grant_end(text, text, text);
drop function if exists grant_give(text, text, text);
drop function if exists grant_read();
drop function if exists mail_receipts_read();
drop function if exists mail_receipts_drop(text[]);
drop function if exists mail_receipts_put(text, text, text[], timestamptz);
drop function if exists receipt_marks_read(timestamptz);
drop function if exists receipt_marks_put(jsonb);
do $$ begin if to_regclass('public.owner_grant') is not null then execute 'drop function if exists jarvis_grant_json(owner_grant)'; end if; end $$;
drop function if exists jarvis_receipt_owner();
drop function if exists jarvis_grant_actions();
drop function if exists jarvis_receipt_limits();
drop table if exists owner_grant_use;
drop table if exists owner_grant;
drop table if exists mail_receipt;
drop table if exists receipt_mark;
commit;
