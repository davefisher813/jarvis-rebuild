-- 0095: a decision he revoked leaves an assistant's context (10/10 item 16, 24 December 2026).
--
-- Astra's item 16: "Support correction, forgetting and scoped access across sessions and seats ... revoke it and verify it drops out of
-- downstream context and search." In the app a revoked decision is out of every list, search and the AI's context the moment he revokes
-- it, because all of them read DecisionService.list(). One reader is not the app: the project brief an assistant is handed
-- (jarvis_context_rows, 0045) reads the rows itself. It already left out a decision that was replaced ('supersededById'). It now leaves
-- out one that was revoked ('revokedAt') the same way. Nothing else in the function moves: it is 0045's text with that one line added.
--
-- A revoked decision is not deleted: the record stays, with when it was revoked, and he can put it back. The hash a person approves is
-- still computed from these rows (jarvis_context_shape), so a brief previewed before a revoke and issued after it no longer matches and
-- is refused as changed, which is the right answer.
-- Needs 0045. Safe to run twice. No row is rewritten.
begin;

do $$
begin
  if to_regprocedure('jarvis_context_rows(uuid,uuid,uuid[],text[])') is null then
    raise exception '0095 stopped, nothing changed. It needs 0045.';
  end if;
end $$;

create or replace function jarvis_context_rows(p_owner uuid, p_job uuid, p_resources uuid[], p_fields text[])
returns table (resource_id uuid, entity_type text, revision bigint, fields text[], redactions text[], data jsonb, bytes integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  j job%rowtype;
  want_all boolean := p_resources is null or cardinality(p_resources) = 0;
begin
  select * into j from job where id = p_job and owner_id = p_owner;
  if not found then return; end if;
  if j.project_id is not null then
    return query
      with scope as (
        select i.id, i.entity_type, i.updated_at, i.data
          from item i
         where i.owner_id = p_owner
           and (i.id = j.project_id
                or (i.entity_type = 'task' and i.data ->> 'projectId' = j.project_id::text and coalesce((i.data ->> 'done')::boolean, false) = false)
                or (i.entity_type = 'decision_record' and (
                      i.data ->> 'linkedId' = j.project_id::text
                      or exists (select 1 from jsonb_array_elements(coalesce(i.data -> 'links', '[]'::jsonb)) l where l ->> 'id' = j.project_id::text))
                    and i.data ->> 'supersededById' is null
                    and i.data ->> 'revokedAt' is null))
           and (want_all or i.id = any(p_resources))
      ),
      shaped as (
        select s.id, s.entity_type, s.updated_at,
               (select coalesce(array_agg(f order by f), '{}') from unnest(jarvis_context_fields(s.entity_type)) f
                 where (p_fields is null or cardinality(p_fields) = 0 or f = any(p_fields))) as fields,
               (select coalesce(array_agg(f order by f), '{}') from unnest(coalesce(p_fields, '{}')) f
                 where not (f = any(jarvis_context_fields(s.entity_type)))) as redactions,
               s.data,
               (select v.statement from decision_version v where v.item_id = s.id and v.owner_id = p_owner and v.status = 'active' limit 1) as statement,
               (select v.rationale from decision_version v where v.item_id = s.id and v.owner_id = p_owner and v.status = 'active' limit 1) as rationale
          from scope s
      )
      select sh.id, sh.entity_type,
             (extract(epoch from sh.updated_at) * 1000000)::bigint,
             sh.fields, sh.redactions,
             (select coalesce(jsonb_object_agg(f, case f when 'statement' then to_jsonb(sh.statement) when 'rationale' then to_jsonb(sh.rationale) else sh.data -> f end), '{}'::jsonb)
                from unnest(sh.fields) f
               where case f when 'statement' then sh.statement is not null when 'rationale' then sh.rationale is not null else sh.data ? f end) as data,
             0
        from shaped sh
       order by case sh.entity_type when 'project' then 0 when 'decision_record' then 1 else 2 end, sh.updated_at desc;
  else
    return query
      select m.id, 'email_message'::text,
             (extract(epoch from m.updated_at) * 1000000)::bigint,
             (select coalesce(array_agg(f order by f), '{}') from unnest(jarvis_context_fields('email_message')) f
               where (p_fields is null or cardinality(p_fields) = 0 or f = any(p_fields))),
             (select coalesce(array_agg(f order by f), '{}') from unnest(coalesce(p_fields, '{}')) f
               where not (f = any(jarvis_context_fields('email_message')))),
             (select coalesce(jsonb_object_agg(f, case f
                  when 'subject' then to_jsonb(m.subject)
                  when 'from_address' then to_jsonb(m.from_address)
                  when 'from_name' then to_jsonb(m.from_name)
                  when 'internal_date' then to_jsonb(m.internal_date)
                  when 'snippet' then to_jsonb(m.snippet)
                  when 'body' then to_jsonb((select b.sanitized_text from email_message_body b where b.message_id = m.id and b.owner_id = p_owner))
                end), '{}'::jsonb)
                from unnest((select coalesce(array_agg(f order by f), '{}') from unnest(jarvis_context_fields('email_message')) f
                              where (p_fields is null or cardinality(p_fields) = 0 or f = any(p_fields)))) f),
             0
        from email_message m
       where m.owner_id = p_owner
         and m.deleted_at is null
         and m.id = any(j.resource_ids)
         and (want_all or m.id = any(p_resources))
       order by m.internal_date desc;
  end if;
end;
$$;

commit;
