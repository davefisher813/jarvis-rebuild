-- Undo of 0111 (the nightly proof). Stop its two jobs first (ops/wake_proof_cron.sql says how). Takes the run, the measure, the board and
-- the record away and closes any flag it raised. The proof's own messages stay in the Room's record, which is never edited. The flag kind
-- stays in the check: a closed flag of that kind may be on record. Safe to run twice.
begin;
drop function if exists wake_proof_board();
drop function if exists wake_proof_measure();
drop function if exists wake_proof_run(uuid);
drop function if exists jarvis_wake_proof_limits();
drop table if exists wake_proof;
update agent_flag set resolved_at = clock_timestamp() where kind = 'wake_proof_missed' and resolved_at is null;
commit;
