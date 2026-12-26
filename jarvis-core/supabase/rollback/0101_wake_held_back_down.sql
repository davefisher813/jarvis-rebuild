-- Takes 0101 back: jarvis_knock_due() is 0097's own text again, the sweep and the ping's words are the ones 0101 wrapped, and the watch is
-- gone. An open knock_held_back flag is closed (nothing would ever close it otherwise); the kind stays in the check, which harms nothing.
-- Take this back BEFORE 0097 is taken back. Safe to run twice.
begin;
update agent_flag set resolved_at = clock_timestamp() where kind = 'knock_held_back' and resolved_at is null;
do $$
begin
  if to_regprocedure('public.room_knock_sweep_0089()') is not null then
    drop function if exists public.room_knock_sweep();
    alter function public.room_knock_sweep_0089() rename to room_knock_sweep;
    revoke all on function public.room_knock_sweep() from public, anon, authenticated;
    grant execute on function public.room_knock_sweep() to service_role;
  end if;
  if to_regprocedure('public.owner_ping_words_0092(uuid,text,uuid)') is not null then
    drop function if exists public.owner_ping_words(uuid, text, uuid);
    alter function public.owner_ping_words_0092(uuid, text, uuid) rename to owner_ping_words;
    revoke all on function public.owner_ping_words(uuid, text, uuid) from public, anon, authenticated, service_role;
  end if;
end $$;
drop function if exists room_knock_held_watch();
create or replace function jarvis_knock_due()
returns table (owner_id uuid, connection_id uuid, message_id uuid, root_id uuid, message_at timestamptz, kind text, address text, key_name text)
language sql stable security definer set search_path = public as $$
  with lim as (select jarvis_knock_limits() l),
  owed as (
    select d.owner_id, d.connection_id, d.kind, d.address, d.key_name, m.id message_id, m.created_at, jarvis_knock_root(m.id) root_id
      from agent_knock_door d
      join agent_connection c on c.id = d.connection_id and c.status = 'connected'
      cross join lim
      join agent_room_message m on m.owner_id = d.owner_id
       and m.created_at > now() - make_interval(mins => (l->>'fresh_minutes')::int) and m.created_at > d.created_at
       and (m.created_at < now() - make_interval(secs => (l->>'grace_seconds')::int)
         -- An otherwise-eligible post to a cold connection is due immediately. A live hold gets grace to ACK.
         or (not exists (select 1 from agent_seat s
              where s.owner_id = d.owner_id and s.connection_id = d.connection_id
                and s.holding_until > clock_timestamp()
                and (m.to_seat is null or s.seat in (d.answers_for, d.seat)))))
       and (m.author_connection is distinct from d.connection_id
         or (m.to_seat = d.answers_for and coalesce(m.author_seat, '') not in (d.answers_for, d.seat)))
       and (m.to_seat is null or m.to_seat = d.answers_for)
       and (d.kind <> 'wake_email' or m.to_connection = d.connection_id
         or (m.author_kind = 'user' and m.to_kind = 'everyone'))
       and ((m.author_kind = 'user' and (m.to_kind = 'everyone' or m.to_connection = d.connection_id))
         or (m.author_kind = 'agent' and m.to_connection = d.connection_id and m.purpose in ('question', 'assignment')))
     where d.enabled
       -- somebody on that connection has it, or has answered since
       and not exists (select 1 from agent_room_message p where p.owner_id = d.owner_id and p.author_connection = d.connection_id
                        and (m.to_seat is null or coalesce(p.author_seat, '') in (d.answers_for, d.seat))
                        and p.created_at > m.created_at and (p.reply_to = m.id or m.to_kind = 'agent'))
       and (not exists (select 1 from agent_room_delivery v where v.message_id = m.id and v.connection_id = d.connection_id and v.acked_at is not null
                         and (m.to_seat is null or v.seat in (d.answers_for, d.seat)))
         or (m.to_connection = d.connection_id and m.created_at < now() - make_interval(secs => (l->>'reply_seconds')::int)))
       -- one knock per message; an explicit refusal is tried once more
       and not exists (select 1 from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id
                        and (k.state <> 'refused' or k.settled_at > now() - make_interval(secs => (l->>'retry_seconds')::int)))
       and (select count(*) from agent_knock k where k.message_id = m.id and k.connection_id = d.connection_id and k.state = 'refused') < 2
       -- one open knock per assistant
       and not exists (select 1 from agent_knock k where k.connection_id = d.connection_id
                        and ((k.state in ('asked', 'accepted', 'unclear')) or (k.state = 'arrived' and k.arrived_at > now() - make_interval(secs => (l->>'awake_seconds')::int))))
       and (select count(*) from agent_knock k where k.owner_id = d.owner_id and k.asked_at > now() - interval '1 day' and k.state <> 'refused') < (l->>'per_day')::int)
  select distinct on (o.connection_id) o.owner_id, o.connection_id, o.message_id, o.root_id, o.created_at, o.kind, o.address, o.key_name
    from owed o join agent_room_message r on r.id = o.root_id cross join lim
   where (select count(*) from agent_knock k where k.root_id = o.root_id and k.state <> 'refused')
         < case when r.author_kind = 'user' then (l->>'per_user_root')::int else (l->>'per_agent_root')::int end
   order by o.connection_id, o.created_at;
$$;
revoke all on function jarvis_knock_due() from public, anon, authenticated;
drop function if exists jarvis_knock_owed(integer);
commit;
