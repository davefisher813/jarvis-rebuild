-- Undo of Track 3 0008 (a guest moves their own booking). For the Track 3 project only, never the live one.
-- What goes with it: each service's policy (how late, how many moves) and each booking's count of moves. No booking is touched: every
-- one stays at the hour it is at. The app then finds no booking_guest_move and moves a booking by the one guarded write it used before
-- 0008, under "any time, no limit", and the owner's two policy lines are not drawn.
begin;
drop function if exists booking_guest_cancel(uuid, timestamptz);
drop function if exists booking_guest_move(uuid, timestamptz, timestamptz, timestamptz);
drop function if exists booking_guest_refusal(text, timestamptz, int, int, int, timestamptz, boolean);
do $$
begin
  if to_regclass('public.bookable_types') is not null then
    alter table bookable_types drop constraint if exists bookable_types_guest_policy_check;
    alter table bookable_types drop column if exists guest_change_notice_hours;
    alter table bookable_types drop column if exists guest_max_moves;
  end if;
  if to_regclass('public.bookings') is not null then
    alter table bookings drop column if exists guest_moves;
    alter table bookings drop column if exists moved_at;
  end if;
end $$;
commit;
