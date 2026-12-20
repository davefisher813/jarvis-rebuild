-- Rollback for 0079: the key door goes; keys already made keep working (they live in jarvis_private.agent_credential, 0045).
drop function if exists connection_key_set(uuid, text);
