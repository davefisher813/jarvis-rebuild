import {Mic} from "../shared/icons";
import {useEffect,useRef,useState} from "react";
import {useBarClearance} from "../shared/useBarClearance";
import {useDictation} from "../shared/useDictation";
import {describeRows,spokenWorkout,type SpokenRow,type VoiceLift} from "./spokenWorkout";

// The microphone is mounted before navigation. Its first tap starts audio
// in the user gesture. Only a final transcript may prepare a confirmation.
export default function WorkoutMic({lifts,index,single,save,fallback,onBusy,label="Speak Set",docked=true}:{
  lifts:VoiceLift[]; index:number; single?:(words:string)=>void;
  save?:(rows:SpokenRow[])=>boolean; fallback?:()=>void; onBusy?:(v:boolean)=>void; label?:string; docked?:boolean;
}){
  const [pending,setPending]=useState<SpokenRow[]>([]);
  const [typed,type]=useState<string|null>(null);
  const [hint,hintAt]=useState("");
  const consumed=useRef(false);
  function accept(words:string){
    const rows=save?spokenWorkout(words,lifts,index):null;
    if(rows && (rows.length>1||rows[0]!.sets>1||rows[0]!.index!==index)){
      setPending(rows);
    }else if(!single || (save && /\b(and|then|plus|sets)\b|[;]/i.test(words))){
      hintAt("Which lift, weight and reps?");
    }else single(rows ? rows[0]!.load+" for "+rows[0]!.reps : words);
  }
  const mic=useDictation({onText:(words,end)=>{
    if(!end||consumed.current)return;
    consumed.current=true;
    if(mic.status==="listening")mic.stop();
    accept(words);
  }});
  // It stands over the Log bar, so the page and the receipt make room for it (selection.css, --mic-h).
  const bar=useBarClearance(docked?"mic":"mic-face");
  const listening=mic.status==="listening", busy=mic.status==="transcribing";
  useEffect(()=>{onBusy?.(listening||busy||pending.length>0||!!hint)},[onBusy,listening,busy,pending,hint]);
  return <div className={"workout-mic"+(docked?" workout-mic-dock":"")} ref={bar}>
    <button type="button" className="btn btn-primary btn-block" disabled={busy} aria-pressed={listening} onClick={()=>{
      if(listening){mic.stop();return}
      setPending([]);hintAt("");consumed.current=false;
      if(mic.supported)mic.start();
      else if(fallback)fallback();
      else type("");
    }}><Mic className="ic" aria-hidden="true"/>{listening?"Stop Listening":busy?"Writing It Down…":label}</button>
    {typed!==null&&<><input className="input" autoFocus aria-label="Dictate With Keyboard" placeholder="Use Your Keyboard Mic" value={typed} onChange={e=>type(e.target.value)}/>
      <button className="chip" onClick={()=>{accept(typed);type(null)}}>Review</button></>}
    {(mic.error||hint)&&<div role="alert">{mic.error||hint}</div>}
    {hint&&<button className="chip" onClick={()=>hintAt("")}>Dismiss</button>}
    {pending.length>0&&save&&<>
      <div className="workout-readback" role="status">{describeRows(pending)}</div>
      <button className="chip" onClick={()=>{if(save(pending))setPending([]);else hintAt("Workout changed · Review your lifts")}}>Log Sets</button>
      <button className="chip" onClick={()=>setPending([])}>Dismiss</button>
    </>}
  </div>
}
