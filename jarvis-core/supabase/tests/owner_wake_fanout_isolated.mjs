// Manual isolated regression: no live credentials, no provider calls.
// Run from repository root: npm install --prefix /tmp/haigen-wake-proof --ignore-scripts --no-audit --no-fund --save-exact @electric-sql/pglite@0.6.4
// node jarvis-core/supabase/tests/owner_wake_fanout_isolated.mjs /tmp/haigen-wake-proof/node_modules/@electric-sql/pglite/dist/index.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(pathToFileURL(process.argv[2]).href);
const read = p => readFileSync(new URL(p, import.meta.url), "utf8");
const extract = (text, name) => {
 const start = text.indexOf("create or replace function " + name + "(");
 assert(start >= 0, name);
 const end = text.indexOf("$$;", text.indexOf("as $$", start));
 assert(end >= 0, name);
 return text.slice(start, end + 3) + "\n";
};
const base87 = read("../migrations/0087_room_knock.sql");
const base89 = read("../migrations/0089_second_doors.sql");
const base101 = read("../migrations/0101_wake_held_back.sql");
const original = [
 extract(base87,"jarvis_knock_limits"), extract(base87,"jarvis_knock_root"),
 extract(base101,"jarvis_knock_owed"), extract(base101,"jarvis_knock_due"),
 extract(base89,"room_knock_take"),
].join("\n");
const candidate=read("../ops/owner_wake_fanout_candidate.sql");
const rollback=read("../ops/owner_wake_fanout_candidate_down.sql");
const fixture = `create table agent_connection(id uuid, status text);
create table agent_knock_door(owner_id uuid,connection_id uuid,kind text,address text,key_name text,created_at timestamptz,answers_for text,seat text,enabled boolean);
create table agent_room_message(id uuid,owner_id uuid,created_at timestamptz,to_seat text,author_connection uuid,author_seat text,to_connection uuid,author_kind text,to_kind text,purpose text,reply_to uuid);
create table agent_seat(owner_id uuid,connection_id uuid,holding_until timestamptz,seat text);
create table agent_room_delivery(message_id uuid,connection_id uuid,acked_at timestamptz,seat text);
create table agent_knock(id uuid default gen_random_uuid(),owner_id uuid,connection_id uuid,message_id uuid,root_id uuid,state text default 'asked',settled_at timestamptz,arrived_at timestamptz,asked_at timestamptz default clock_timestamp(),message_at timestamptz,wake_hash text);
create unique index agent_knock_once_idx on agent_knock(message_id,connection_id) where state <> 'refused';`;
const id = n => "00000000-0000-0000-0000-" + String(n).padStart(12,"0");
async function run(extra, expected, label) {
 const db = new PGlite();
 try {
 await db.exec(fixture + "\n" + original + "\n" + extra);
 const owner=id(1), msg=id(2), doors=[10,11,12,13].map(id);
 for (const conn of doors) {
  await db.query("insert into agent_connection values ($1,'connected')",[conn]);
  await db.query("insert into agent_knock_door values ($1,$2,'claude_task','trig_synthetic','claude',now()-interval '1 hour','','',true)",[owner,conn]);
 }
 const add=async (m,kind,from,to,reply)=>db.query("insert into agent_room_message values ($1,$2,now(),null,$3,null,$4,$5,case when $4::uuid is null then 'everyone' else 'agent' end,'question',$6)",[m,owner,from,to,kind,reply]);
 const take=async()=>(await db.query("select room_knock_take() r")).rows[0].r.length;
 const results=[];
 await add(msg,"user",null,null,null);
 results.push(await take(),await take());
 await db.exec("update agent_knock set state='answered'");
 await add(id(3),"agent",doors[0],doors[1],null);
 await add(id(4),"agent",doors[0],doors[2],id(3));
 results.push(await take());
 await db.exec("update agent_knock set state='answered'");
 await add(id(5),"user",null,doors[3],id(3));
 results.push(await take());
 await db.exec("update agent_knock set state='answered'");
 for(let i=0;i<24;i++){
  const n=Number((await db.query("select count(*) n from agent_knock")).rows[0].n);
  if(n>=24)break;
  await db.query("insert into agent_knock(owner_id,connection_id,message_id,root_id,state,message_at) values ($1,$2,$3,$3,'answered',now())",[owner,doors[i%4],id(100+i)]);
 }
 await add(id(6),"user",null,null,null);
 results.push(await take());
 assert.deepEqual(results,expected,label);
 console.log(label,results.join(","));
 } finally { await db.close(); }
}
await run("",[3,0,1,0,0],"original");
await run(candidate,[4,0,1,1,0],"candidate");
await run(candidate+"\n"+rollback,[3,0,1,0,0],"rollback");
