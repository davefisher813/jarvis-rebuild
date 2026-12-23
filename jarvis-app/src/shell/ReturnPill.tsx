import BackPill from "../shared/BackPill";
import { useNavOrigin } from "./navOrigin";

// THE WAY BACK, AT THE TOP LEFT OF EVERY PLACE (F4 A, signed by Dave 2026-12-20; in the build on his ruling of 2026-12-22). A place opens
// full screen over the conversation, and this is the way back to it. It was a pill at the foot of the page; the foot belongs to nothing now.
//
// Back is still the previous page (Dave 2026-09-22): a place opened from another place says that place's name and goes there. When the
// page's own back control already offers that way (it claims it, navOrigin's useLeaveVia), this one says Conversation instead: two ways,
// never two backs offering the same one. It is a cell of the shell's own top bar, so it covers nothing and nothing measures it.
export default function ReturnPill({ home }: { home?: () => void } = {}) {
  const nav = useNavOrigin();
  if (nav.claimed) return home ? <BackPill className="return-pill" label="Conversation" onClick={home} /> : null;
  if (nav.origin) return <BackPill className="return-pill" label={nav.origin.label} onClick={() => nav.back()} />;
  if (!home) return null;
  return <BackPill className="return-pill" label="Conversation" onClick={home} />;
}
