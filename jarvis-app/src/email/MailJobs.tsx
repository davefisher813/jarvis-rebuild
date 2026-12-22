import { KindGlyph } from "../shared/anatomy";
import { useEffect, useState } from "react";
import { useOptionalSession } from "../auth/AuthProvider";
import { supabase } from "../auth/supabaseClient";
import { labelMessage, readMessage, type RpcClient, type MessageDetail } from "./emailClient";

// Keep only the ids of confirmed provider moves in this tab, grouped by the original command.
// Message text is fetched through the signed-in mailbox when its group opens.
type Move = "archive" | "trash";
interface Job { at:number; op:Move; ids:string[] }
const key=(owner:string)=>"haigen.mail.jobs.v1:"+owner;
export function mailJobs(owner:string):Job[] {
  try {
    const jobs:Job[]=JSON.parse(sessionStorage.getItem(key(owner)) || "[]");
    return jobs.filter(j=>["archive","trash"].includes(j.op) && Array.isArray(j.ids) && j.ids.length &&
      Date.now()>=j.at && Date.now()-j.at<86400000);
  } catch { return []; }
}
export function updateJobs(owner:string, ids:string[], op?:Move) {
  if(!ids.length) return;
  const jobs=mailJobs(owner).map(j=>({...j,ids:j.ids.filter(id=>!ids.includes(id))})).filter(j=>j.ids.length);
  if(op) jobs.unshift({op,ids:[...new Set(ids)],at:Date.now()});
  try { sessionStorage.setItem(key(owner),JSON.stringify(jobs)); } catch { /* The original receipt still works. */ }
}
export function matchesMove(op:Move, labels:string[]) {
  return !labels.includes("INBOX") && labels.includes("TRASH")===(op==="trash");
}

function Item({id,job,owner,refresh}:{id:string;job:Job;owner:string;refresh:()=>void}) {
  const session=useOptionalSession();
  const [item,set]=useState<MessageDetail|null>(null);
  const [busy,wait]=useState(false);
  const [error,fail]=useState("");
  const client=supabase as unknown as RpcClient;
  async function check(reverse:boolean) {
    if(busy || !client || !session || session.user.id!==owner) return;
    wait(true);
    try {
      const r=await readMessage(client,id);
      if(!r.ok || r.value.id!==id || !matchesMove(job.op,r.value.provider_labels) ||
        !mailJobs(owner).some(j=>j.at===job.at && j.op===job.op && j.ids.includes(id))) {
        fail("Move unavailable · Check Email"); set(null); return;
      }
      if(!reverse) {set(r.value);fail("");return;}
      const back=await labelMessage(session.access_token,r.value.account,r.value.provider_id,job.op==="trash"?"untrash":"unarchive");
      if(!back.ok || back.value.message_id!==id || back.value.in_trash || (job.op==="archive" && !back.value.in_inbox)) {
        fail("Couldn’t verify Undo · Check Email"); set(null); return;
      }
      updateJobs(owner,[id]);refresh();
    } catch {fail("Couldn’t check move");set(null);}
    finally {wait(false);}
  }
  useEffect(()=>{void check(false);},[id,job,owner,session]);
  return <div className="hg-line">
    <KindGlyph kind="mail" />
    {item ? <><span>{item.subject || item.from_address}</span><button className="quietbtn" disabled={busy} onClick={()=>void check(true)}>Undo</button></> :
      <button className="quietbtn" disabled={busy || !session} onClick={()=>void check(false)}>{error || "Show Message"}</button>}
  </div>;
}

function JobLine({job,owner,refresh}:{job:Job;owner:string;refresh:()=>void}) {
  const [expanded,expand]=useState(false);
  return <details className="hg-group" onToggle={e=>expand(e.currentTarget.open)}>
    <summary>Mail · {job.ids.length} {job.op==="archive"?"Archived":"Moved to Trash"}</summary>
    {expanded && job.ids.map(id=><Item key={id} id={id} owner={owner} job={job} refresh={refresh}/>)}
  </details>;
}

export default function MailJobs({owner}:{owner:string}) {
  const [jobs,set]=useState(()=>mailJobs(owner));
  return <>{jobs.map(job=><JobLine job={job} key={job.at+job.ids[0]!} owner={owner} refresh={()=>set(mailJobs(owner))}/>)}</>;
}
