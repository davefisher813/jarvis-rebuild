import { useEffect, useRef, useState } from "react";
import { Mic } from "../shared/icons";
import { cleanPaste, markPasted } from "../chat/pastedWords";

export default function HomeTalk({ send, mic }: { send: (text: string) => void; mic: () => void }) {
  const [draft, edit] = useState("");
  const pasted = useRef<string | null>(null);
  const box = useRef<HTMLTextAreaElement | null>(null);
  // The box grows with what is in it, so a pasted list keeps its lines and can be seen before it is sent.
  useEffect(() => { const b = box.current; if (!b) return; b.style.height = "auto"; if (b.scrollHeight > b.clientHeight) b.style.height = `${Math.min(b.scrollHeight, 140)}px`; }, [draft]);
  const go = () => {
    if (!draft.trim()) return;
    markPasted(pasted.current && draft.includes(pasted.current) ? pasted.current : null);
    pasted.current = null;
    send(draft.trim());
    edit("");
  };
  return <form className="quietHome inputbar" onSubmit={e => { e.preventDefault(); go(); }}>
    <div className="compose">
      <textarea ref={box} rows={1} enterKeyHint="send" aria-label="Say something to HAiGEN" placeholder="Tell HAiGEN what you need…" value={draft}
        onChange={e => edit(e.target.value)}
        onPaste={e => { pasted.current = cleanPaste(e.clipboardData.getData("text")); }}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); go(); } }} />
      {draft.trim() ? <button type="submit" aria-label="Send">↑</button> :
        <button type="button" key="mic" aria-label="Voice capture" onClick={mic}><Mic size={18} /></button>}
    </div>
  </form>;
}
