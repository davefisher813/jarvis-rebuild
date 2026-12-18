import { useState } from "react";
import { Mic } from "../shared/icons";

export default function HomeTalk({ send, mic }: { send: (text: string) => void; mic: () => void }) {
  const [draft, edit] = useState("");
  return <form className="quietHome inputbar" onSubmit={e => {
    e.preventDefault();
    if (!draft.trim()) return;
    send(draft.trim());
    edit("");
  }}>
    <div className="compose">
      <input aria-label="Say something to HAiGEN" placeholder="Tell HAiGEN what you need…" value={draft}
        onChange={e => edit(e.target.value)} />
      {draft.trim() ? <button type="submit" aria-label="Send">↑</button> :
        <button type="button" key="mic" aria-label="Voice capture" onClick={mic}><Mic size={18} /></button>}
    </div>
  </form>;
}
