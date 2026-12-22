-- Rollback of 0088. It repairs 0077 to what 0077 always said, so there is no earlier good state to go back to. To take stage tracking away
-- altogether, use 0077's own rollback. The definitions it replaced are kept in tests/fixtures/live_stage_drift.sql, and any rows they
-- held are in work_stage_before_0088.
select 'nothing to roll back' as result;
