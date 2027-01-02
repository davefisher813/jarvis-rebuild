-- Track 3, migration 0008: A GUEST MOVES THEIR OWN BOOKING (fine:81, 29 December 2026).
--
-- THIS FILE IS FOR THE TRACK 3 PROJECT (where bookings live), never the live JARVIS project. See README.md beside it.
--
-- Dave's pick fine:81, "Booking cancellation": `Show policy then confirm and send receipt`, with his note "Reschedule and choice 1",
-- ruled 17 December (A2): build the pick as written and add a Reschedule option on that screen. Until now a guest could book and
-- cancel from their private link and nothing else; "to move it, reply to this email" put the work on the host.
--
-- What this adds:
--   1. THE OWNER'S POLICY, on the service's own row, where the gaps and the notice already live:
--        guest_change_notice_hours  how late a guest may move or cancel. 0 is "until it starts", which is what cancel has always done.
--        guest_max_moves            how many times a guest may move one booking. Null is no limit; 0 is never.
--   2. THE COUNT, on the booking: guest_moves, and when it last moved.
--   3. booking_guest_move: ONE STATEMENT MOVES IT. The row keeps its id and its range is replaced, so the old hour is free and the new
--      one is taken in the same instant, by the same exclusion constraint that has always refused a double booking. There is never a
--      moment with two bookings or with none. A clash is an answer ("TAKEN"), not a failure.
--   4. booking_guest_cancel: the same policy, for the cancel the guest already had.
--
-- Both functions are the server's alone (service_role). The public route checks the new start against the owner's own grid before it
-- calls; this checks the policy and the race, under a row lock, with the database's clock.
--
-- Until this is run the public route moves a booking with a plain update of the same row (still one statement, still refused on a
-- clash), under the default policy, and the owner's Booking page does not draw the two policy controls: there is nowhere to keep them.
-- Safe to run twice. Undo: drop the two functions and the four columns. Proof: tests/guestmove.sh.

begin;

do $$
begin
  if to_regclass('public.bookings') is null or to_regclass('public.bookable_types') is null then
    raise exception 'track3 0008 stopped, nothing changed. No bookings table here. This file is for the Track 3 project, after 0003.';
  end if;
end $$;

alter table bookable_types add column if not exists guest_change_notice_hours int not null default 0;
alter table bookable_types add column if not exists guest_max_moves int;
alter table bookings add column if not exists guest_moves int not null default 0;
alter table bookings add column if not exists moved_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'bookable_types_guest_policy_check') then
    alter table bookable_types add constraint bookable_types_guest_policy_check
      check (guest_change_notice_hours between 0 and 720 and (guest_max_moves is null or guest_max_moves between 0 and 20));
  end if;
end $$;

-- What stops a guest, in the order a person would say it. Null means nothing does.
create or replace function booking_guest_refusal(p_status text, p_start timestamptz, p_notice int, p_max int, p_moves int, p_now timestamptz, p_moving boolean)
returns text
language sql immutable
set search_path = public
as $$
  select case
    when p_status <> 'confirmed' then 'NOT_STANDING'
    when p_moving and p_start <= p_now then 'STARTED'
    when p_notice > 0 and p_start - make_interval(hours => p_notice) < p_now then 'TOO_LATE'
    when p_moving and p_max is not null and p_moves >= p_max then 'NO_MOVES_LEFT'
    else null
  end;
$$;

create or replace function booking_guest_move(p_booking uuid, p_start timestamptz, p_end timestamptz, p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings%rowtype;
  t bookable_types%rowtype;
  why text;
  was tstzrange;
begin
  if p_booking is null or p_start is null or p_end is null or p_end <= p_start then
    return jsonb_build_object('error', 'INVALID');
  end if;
  select * into b from bookings where id = p_booking for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into t from bookable_types where id = b.bookable_type_id;
  why := booking_guest_refusal(b.status, lower(b.time_range), coalesce(t.guest_change_notice_hours, 0), t.guest_max_moves, b.guest_moves, p_now, true);
  if why is not null then return jsonb_build_object('error', why); end if;
  if p_start <= p_now then return jsonb_build_object('error', 'INVALID'); end if;
  was := b.time_range;
  if lower(was) = p_start and upper(was) = p_end then
    return jsonb_build_object('moved', false, 'same', true, 'id', b.id, 'moves', b.guest_moves);
  end if;
  begin
    update bookings set time_range = tstzrange(p_start, p_end, '[)'), guest_moves = guest_moves + 1, moved_at = p_now where id = b.id;
  exception when exclusion_violation then
    return jsonb_build_object('error', 'TAKEN');
  end;
  return jsonb_build_object('moved', true, 'id', b.id, 'moves', b.guest_moves + 1,
    'was_start', lower(was), 'was_end', upper(was), 'start', p_start, 'end', p_end);
end;
$$;

create or replace function booking_guest_cancel(p_booking uuid, p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  b bookings%rowtype;
  t bookable_types%rowtype;
  why text;
begin
  select * into b from bookings where id = p_booking for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- Already off is a success, as it has always been: somebody who opens an old link is told the meeting is off, which it is.
  if b.status <> 'confirmed' then return jsonb_build_object('cancelled', true, 'already', true); end if;
  select * into t from bookable_types where id = b.bookable_type_id;
  why := booking_guest_refusal(b.status, lower(b.time_range), coalesce(t.guest_change_notice_hours, 0), t.guest_max_moves, b.guest_moves, p_now, false);
  if why is not null then return jsonb_build_object('error', why); end if;
  update bookings set status = 'cancelled' where id = b.id;
  return jsonb_build_object('cancelled', true, 'already', false);
end;
$$;

revoke all on function booking_guest_refusal(text, timestamptz, int, int, int, timestamptz, boolean) from public, anon, authenticated;
revoke all on function booking_guest_move(uuid, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function booking_guest_cancel(uuid, timestamptz) from public, anon, authenticated;
grant execute on function booking_guest_refusal(text, timestamptz, int, int, int, timestamptz, boolean) to service_role;
grant execute on function booking_guest_move(uuid, timestamptz, timestamptz, timestamptz) to service_role;
grant execute on function booking_guest_cancel(uuid, timestamptz) to service_role;

commit;
