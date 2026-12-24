# Room messages go whole, and once (0090)

Built 23 December 2026. Not applied live yet. Nothing here has touched the live database.

- **50000 characters**, was 4000, for Dave and for assistants. `0090_room_long_messages.sql` changes the table's check and the length check
  in `room_post`, `continuity_room_post` and `jarvis_room_post_0083` (what `continuity_room_post_seat` runs since 0085). Each function is
  rewritten from the definition in force on the database, so a live difference is kept. If a check is not the one it knows, it stops and
  changes nothing.
- **`room_post_once(p_body, p_to, p_key)`**: `room_post` under a key of his device's own. The same key again answers with the first message;
  nothing is written, nothing rings. The words of a repeat are not compared, so a changed message needs a new key. Signed in only.
- **Delivery is not touched.** `continuity_room_deliver`, its batch of 200 and its 30 second replay are as 0083 and 0085 left them, and
  the gateway hands over what the database answers. A bound on a hand-over by size was built with this and taken out on review: it could
  hold newer messages behind old unacknowledged ones, and it could record a message as delivered that was never shown. So one hand-over
  can be large when many long messages wait at once. A bound by size, if it is wanted, is its own piece of work.
- **Through the connector** a message was told twice, once in words and once in the JSON. The guide promises both, so both stay up to
  4000 characters. A longer one shows its first 400 characters in words and all of it in the JSON.
- **The gateway** takes 262144 bytes for `room.post` alone (`roomRequestBytes`). Every other method keeps 65536 and its own text limits.
  A refusal for length names the limit. Where the database still holds 4000 (the app deployed before 0090, or 0089 run after it), the
  refusal says so: "This Room still holds 4000 characters a message; this one has 9000."

Proof: `jarvis-core/supabase/tests/longroom.sh`, `jarvis-app/src/substrate/gateway/long.test.ts`.

## Alfred's steps

The app may be deployed before or after. 0090 is applied live (Alfred, 24 December 2026); before it, a post over 4000 characters was refused by the database.

**1. Apply.** Paste `jarvis-core/supabase/migrations/0090_room_long_messages.sql` from main into the SQL Editor and run it once. It is one
transaction and safe to run twice. "0090 stopped, nothing changed" means just that: send back the whole line, and do not edit the file.

**Run 0090 again after 0089, and after 0089's rollback.** 0089 was not applied live when this was written. Its file and its rollback both paste
`jarvis_room_post_0083` back whole with 4000 in it, so either one, run after 0090, puts assistants back at 4000 while Dave stays at 50000,
and says nothing. Each time 0089 or its rollback is run: run 0090 again, then the verify query below. The second run rewrites that one
check and leaves the rest alone. Until then `posts_hold_50000` reads false and an assistant's long post is refused with the 4000 line above.

**2. Verify (reads only).** One row, five columns, all true:

```sql
select
  (select count(*) = 1 from pg_constraint where conrelid = 'agent_room_message'::regclass and pg_get_constraintdef(oid) ~ 'btrim\(body\).*50000') as table_holds_50000,
  (select count(*) = 3 from pg_proc where proname in ('room_post', 'continuity_room_post', 'jarvis_room_post_0083') and prosrc ~* 'between\s+1\s+and\s+50000') as posts_hold_50000,
  (select count(*) = 1 from pg_proc where proname = 'room_post') as one_room_post,
  has_function_privilege('authenticated', 'room_post_once(text,uuid,text)', 'execute')
    and not has_function_privilege('anon', 'room_post_once(text,uuid,text)', 'execute') as once_is_signed_in_only,
  to_regclass('agent_room_client_key_idx') is not null as one_row_per_key;
```

**3. Record.**

```sql
insert into supabase_migrations.schema_migrations (version, name) values ('0090', 'room_long_messages') on conflict (version) do nothing;
```

**4. Roll back, if ever needed.** Run `jarvis-core/supabase/rollback/0090_room_long_messages_down.sql`, then
`delete from supabase_migrations.schema_migrations where version = '0090';`. No message is changed or removed. Posts hold 4000 again. The
table's own check stays at 50000 while a longer message is in the Room, because that message stays.
