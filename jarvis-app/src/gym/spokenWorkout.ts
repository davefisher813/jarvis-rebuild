import { normalizeHeard } from "./voiceSet";

export type VoiceLift = {name:string; unit?:string; kind?:string; skipped?:boolean};
export type SpokenRow = {index:number; name:string; load:number; unit:string; reps:number; sets:number};

const numbers = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const key = (s:string) => normalizeHeard(s).replace(/(?<!s)s$/, "");
const units = (s:string) => /^(kg|kilo)/i.test(s) ? "kg" : "lb";

// Match whole clauses only. Never treat a fragment of a mixed request as a workout.
export function spokenWorkout(raw:string, lifts:readonly VoiceLift[], current?:number): SpokenRow[] | null {
  if (raw.includes("?") || raw.length > 1600) return null;
  const parts = raw.trim().replace(/^(?:log(?: my workout)?|i (?:just )?did|logged)\b[ :,]*/i,"")
    .split(/\s*(?:[,;]|\.(?!\d))?\s*\b(?:and then|then|and|plus)\b\s*|;|[,.]\s+(?=[a-z])/i);
  if (parts.length>16) return null;
  const rows:SpokenRow[]=[];
  for (const part of parts) {
    const line=normalizeHeard(part).replace(/\b[a-z]+\b/g,w=>numbers.includes(w)?String(numbers.indexOf(w)):w);
    const pair=/^(.*?)(?:(\d+) sets? (?:of )?)?(\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)?\s*(?:for|x|by|times)\s*(\d+)(?: reps?)?$/.exec(line);
    const repsFirst=/^(.*?)(\d+) sets? of (\d+)(?: reps?)? at (\d+(?:\.\d+)?)\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)?$/.exec(line);
    const match=pair??repsFirst;
    if(!match)return null;
    const label=match[1]!.trim().replace(/ at$/,"");
    const hits=lifts.flatMap((x,i)=>!x.skipped && key(x.name)===key(label)?[i]:[]);
    const index=label?(hits.length===1?hits[0]:undefined):(rows.at(-1)?.index??current);
    if(index===undefined)return null;
    const x=lifts[index];
    if(!x||x.skipped||(x.kind&&x.kind!=="weight_reps"))return null;
    const load=Number(match[pair?3:4]), reps=Number(match[pair?5:3]), sets=Number(match[2]??1);
    const said=match[pair?4:5];
    if(![load,reps,sets].every(Number.isFinite) || load<0||load>5000||reps<1||reps>999||sets<1||sets>20)return null;
    if(x.unit && (!/^(lbs?|pounds?|kgs?|kilos?|kilograms?)$/i.test(x.unit)||said && units(said)!==units(x.unit)))return null;
    rows.push({index,name:x.name,load,reps,sets,unit:units(x.unit||said||"lb")});
  }
  return rows;
}
export const describeRows=(rows:SpokenRow[])=>rows.map(r=>r.name+" · "+(r.sets>1?r.sets+" Sets of ":"")+r.load+" "+(r.unit==="lb"?"Lb":"Kg")+" × "+r.reps).join(" · ");
