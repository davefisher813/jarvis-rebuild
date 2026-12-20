-- 0079: the key door (Dave's order of 20 December 2026, relayed by Alfred: "Set it up so they're all wired in. Both Claude and
-- ChatGPT have agents now too.").
--
-- Until now a key could be made only by Alfred in the SQL Editor (AGENT-KEYS.md). This lets the owner, signed in, key one of his OWN
-- assistants from its Hub page. The key is made on his device and never leaves it except to the assistant he hands it to; this
-- function receives only its SHA-256 hash, the same as agent_connection_verify (0045) stores. Nothing here can read a key back.
--
--   * owner only (auth.uid()), never a revoked connection, never another owner's;
--   * the capabilities are fixed to AGENT-KEYS.md's recommendation, read_context and propose: a change an assistant asks for still
--     waits for his card, and his tiers (0078) still govern every method;
--   * keying again replaces the key at once (rotation), and bumps auth_epoch so anything bound to the old key is stale;
--   * one receipt, "Connected Assistant", with no hash in its words.
-- Additive: one function. Rollback: rollback/0079_agent_key_door_down.sql.

create or replace function connection_key_set(p_connection uuid, p_token_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid := auth.uid();
  c agent_connection%rowtype;
  epoch integer;
begin
  if owner is null then return jsonb_build_object('error', 'AUTH_REQUIRED'); end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error', 'INVALID_PAYLOAD'); end if;
  select * into c from agent_connection where id = p_connection and owner_id = owner for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if c.status = 'revoked' then return jsonb_build_object('error', 'CONNECTION_REVOKED'); end if;
  if exists (select 1 from jarvis_private.agent_credential where token_hash = p_token_hash and connection_id <> c.id) then
    return jsonb_build_object('error', 'INVALID_PAYLOAD');
  end if;
  update agent_connection
     set status = 'connected', transport = 'https', verified_capabilities = array['read_context', 'propose']::text[],
         capability_verified_at = now(),
         auth_epoch = case when exists (select 1 from jarvis_private.agent_credential where connection_id = c.id) then auth_epoch + 1 else auth_epoch end
   where id = c.id
  returning auth_epoch into epoch;
  insert into jarvis_private.agent_credential (connection_id, owner_id, token_hash)
  values (c.id, owner, p_token_hash)
  on conflict (connection_id) do update set token_hash = excluded.token_hash, rotated_at = now();
  perform jarvis_record(owner, 'connection_key', 'user', null, left('Connected Assistant · ' || c.display_name, 200), 'system', 'confirmed',
                        encode(sha256(convert_to(c.id::text || ':' || epoch::text, 'UTF8')), 'hex'), 'key:' || c.id::text || ':' || epoch::text,
                        c.display_name, 'verified_jarvis');
  return jsonb_build_object('connection_id', c.id, 'status', 'connected', 'auth_epoch', epoch, 'display_name', c.display_name);
end;
$$;

revoke all on function connection_key_set(uuid, text) from public, anon, service_role;
grant execute on function connection_key_set(uuid, text) to authenticated;
