-- 0113: HIS OWN MARKS ON A ROOM MESSAGE, ON EVERY PHONE OF HIS (builder D, 29 December 2026).
--
-- A star, a pin and a reaction on a Room message were kept on the one phone that made them (hub/roomMarks.ts, 26 December 2026): "another
-- phone of his does not show them". This gives them one small place on the server that is his alone.
--
-- What this does:
--   room_mark          one row per message he has marked: star, pin, reactions, and when it last changed. A row with nothing in it is a
--                      mark taken off, kept so his other phone learns of it. It holds no word of the message and no word of his.
--   room_marks_put()   his phone's changes, signed in. The newer change of a message wins, by the time the change was made, so a phone
--                      that was offline never writes over a newer one. A message that is not in his Room is left out and said.
--   room_marks()       his own marks, with who said each message, its first words and its time read from the Room's own record, so a
--                      phone that never saw the message can name it.
-- THE ROOM'S RECORD IS NOT TOUCHED: nothing here writes agent_room_message, no delivery, no ping and no knock comes of a mark, and no
-- assistant can read one: there is no policy on the table, no gateway method reads it, and both functions answer only his own sign-in.
-- Needs the Room with its seats (0078, 0089) and nothing numbered 01xx. Safe to run twice. Undo: rollback/0113_room_marks_down.sql. Proof: tests/roommarks.sh.

begin;
do $$
begin
  if to_regclass('public.agent_room_message') is null
     or not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'agent_room_message' and column_name = 'author_seat') then
    raise exception '0113 stopped, nothing changed. The Room with its seats (0078, 0089) is not here.';
  end if;
end $$;

create table if not exists room_mark (
  owner_id uuid not null,
  message_id uuid not null references agent_room_message (id) on delete cascade,
  star text check (star is null or length(star) between 1 and 40),
  pin text check (pin is null or length(pin) between 1 and 40),
  react text[] not null default '{}' check (cardinality(react) <= 12 and length(array_to_string(react, '')) <= 96),
  changed_at timestamptz not null,
  saved_at timestamptz not null default clock_timestamp(),
  primary key (owner_id, message_id)
);
create index if not exists room_mark_saved_idx on room_mark (owner_id, saved_at desc);
alter table room_mark enable row level security;
revoke all on table room_mark from public, anon, authenticated;
grant all on table room_mark to service_role;

create or replace function room_marks_put(p_marks jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x jsonb; mid uuid; at_ timestamptz; rx text[]; took int := 0; skipped int := 0; k int;
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_marks is null or jsonb_typeof(p_marks) <> 'array' or jsonb_array_length(p_marks) > 200 then
    return jsonb_build_object('error', 'INVALID_INPUT');
  end if;
  for x in select * from jsonb_array_elements(p_marks) loop
    begin
      mid := (x->>'id')::uuid;
      at_ := least((x->>'at')::timestamptz, clock_timestamp());   -- a phone whose clock runs ahead never outranks every later change
      rx := coalesce((select array_agg(v) from jsonb_array_elements_text(case when jsonb_typeof(x->'react') = 'array' then x->'react' else '[]'::jsonb end) v), '{}');
    exception when others then
      return jsonb_build_object('error', 'INVALID_INPUT');
    end;
    if mid is null or at_ is null or length(coalesce(x->>'star', 'x')) > 40 or length(coalesce(x->>'pin', 'x')) > 40
       or cardinality(rx) > 12 or length(array_to_string(rx, '')) > 96 then
      return jsonb_build_object('error', 'INVALID_INPUT');
    end if;
    if not exists (select 1 from agent_room_message m where m.id = mid and m.owner_id = me) then skipped := skipped + 1; continue; end if;
    insert into room_mark (owner_id, message_id, star, pin, react, changed_at)
    values (me, mid, nullif(x->>'star', ''), nullif(x->>'pin', ''), rx, at_)
    on conflict (owner_id, message_id) do update
      set star = excluded.star, pin = excluded.pin, react = excluded.react, changed_at = excluded.changed_at, saved_at = clock_timestamp()
      where room_mark.changed_at < excluded.changed_at;
    get diagnostics k = row_count; took := took + k;
  end loop;
  return jsonb_build_object('ok', true, 'took', took, 'skipped', skipped, 'at', clock_timestamp());
end;
$$;

create or replace function room_marks()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  return jsonb_build_object('ok', true, 'at', clock_timestamp(), 'marks', coalesce((
    select jsonb_agg(jsonb_build_object('id', k.message_id, 'star', k.star, 'pin', k.pin, 'react', to_jsonb(k.react), 'at', k.changed_at,
        'who', case when m.author_kind = 'user' then 'You' else coalesce(nullif(m.author_seat, ''), m.author_display) end,
        'text', left(m.body, 280), 'said_at', m.created_at) order by k.saved_at desc)
      from (select * from room_mark r where r.owner_id = me order by r.saved_at desc limit 500) k
      join agent_room_message m on m.id = k.message_id and m.owner_id = me), '[]'::jsonb));
end;
$$;

revoke all on function room_marks_put(jsonb) from public, anon, service_role;
grant execute on function room_marks_put(jsonb) to authenticated;
revoke all on function room_marks() from public, anon, service_role;
grant execute on function room_marks() to authenticated;

commit;
