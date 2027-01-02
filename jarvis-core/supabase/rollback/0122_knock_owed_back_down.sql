-- 0122 has no undo of its own, on purpose. It puts back a function that 0110 made and 0110's rule calls: taking it away again is
-- the fault it mends (every sweep fails, no door is knocked). To go back past it, run rollback/0110_knock_for_everyone_down.sql,
-- which replaces both wake functions with 0107's.
select 1;
