import { useEffect, useReducer } from "react";
import { useUserId } from "../data/NotesProvider";
import { storeFor } from "./tools/useChatTools";

export default function PendingReviews({ open }: { open: () => void }) {
  const user = useUserId();
  const store = user ? storeFor(user) : null;
  const [revision, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!store) return;
    const remove = store.subscribe(bump);
    const refresh = () => store.invalidate();
    window.addEventListener("storage", refresh);
    return () => { remove(); window.removeEventListener("storage", refresh); };
  }, [store]);
  useEffect(() => {
    if (!store) return;
    store.sweep();
    const at = Math.min(...store.list().filter(p => p.state === "open").map(p => p.expiresAt));
    if (!Number.isFinite(at)) return;
    const timer = setTimeout(() => store.sweep(), Math.max(0, at - Date.now()) + 25);
    return () => clearTimeout(timer);
  }, [store, revision]);
  const count = store?.list().filter(p => p.state === "open" && store.allowed(p)).length;
  if (!count) return null;
  return <div className="pad-x"><button type="button" className="btn btn-secondary btn-block" onClick={open}>
    Review Jarvis Changes ({count})
  </button></div>;
}
