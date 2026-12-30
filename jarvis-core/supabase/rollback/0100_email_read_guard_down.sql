-- Rollback of 0100: the guarded door, its triggers and its two working columns go, and jarvis_coverage_json is 0065's again.
-- No message, draft or record is touched. The app then reads as it did before 0100. A mailbox part way through a backlog starts from its last place.
drop function if exists email_sync_guarded(uuid, uuid, bigint, text, jsonb, text[], text, jsonb, jsonb);
drop trigger if exists google_tokens_signin_version on google_tokens;
drop function if exists jarvis_email_signin_version();
drop trigger if exists email_account_version on email_account;
drop function if exists jarvis_email_account_version();

create or replace function jarvis_coverage_json(a email_account)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'account_id', a.id, 'sync_state', a.sync_state, 'sync_epoch', a.sync_epoch, 'coverage_start', a.coverage_start,
    'verified_through_at', a.verified_through_at, 'last_sync_at', a.last_sync_at, 'cursor', a.cursor, 'crawl', a.coverage_crawl);
$$;

alter table email_account drop column if exists sync_read;
alter table email_account drop column if exists sync_version;
