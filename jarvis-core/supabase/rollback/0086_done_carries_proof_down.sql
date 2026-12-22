-- Rollback of 0086: 0077's checkpoint and stages read, word for word. No row changes.
create or replace function continuity_checkpoint(p_owner uuid, p_connection uuid, p_work uuid, p_expected_revision integer, p_update jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare t jsonb;
begin
  if p_work is not null and p_update->>'status' = 'done' then
    for t in select x from jsonb_array_elements(jarvis_stages_json(p_work)) x loop
      if not (t->>'complete')::boolean then
        return jsonb_build_object('error', 'NOT_VERIFIED', 'track', t->>'track', 'needs', t->>'last', 'reached', t->'reached');
      end if;
    end loop;
  end if;
  return jarvis_checkpoint_0075(p_owner, p_connection, p_work, p_expected_revision, p_update);
end;
$$;

create or replace function jarvis_stages_json(p_work uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select coalesce(jsonb_agg(t) filter (where t is not null), '[]'::jsonb)
    from (select jarvis_track_json(p_work, 'software') t union all select jarvis_track_json(p_work, 'schedule')) x;
$$;
drop function if exists jarvis_proof_missing(uuid, uuid, jsonb);
drop function if exists jarvis_effect_proved(uuid, uuid);
