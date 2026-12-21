import { createRoot } from "react-dom/client";
import RoomScreen from "../hub/RoomScreen";
import type { HubAgent, RoomMessage, RpcClient } from "../hub/hubClient";
import "../styles/jarvis-design-system.css";
import "../styles/uniformity.css";
import "../styles/components.css";
import "../styles/editor.css";
import "../styles/ruled.css";
import "../styles/hub.css";
import "../styles/email.css";
import "../styles/glass-light.css";
import "../styles/glass-dark.css";
import "../styles/quietHome.css";
import "../styles/corePage.css";
import "../styles/palettes.css";
import "../styles/selection.css";
import "../styles/haigen-kit.css";
// SCRATCH: the real Room with sample words, so its thread can be staged on the main screen for the F7 pictures. Deleted before commit.
const t = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString(); };
const msg = (id: string, from: string, kind: "user" | "agent", to: RoomMessage["to"], to_name: string | null, body: string, at: string): RoomMessage =>
  ({ id, from, from_kind: kind, from_connection: kind === "agent" ? from : null, to, to_connection: null, to_name, work_item_id: null, body, at });
const room = [
  msg("1", "Duet", "agent", "agent", "Dot", "I drafted the Calder invoice from the project notes. Can you check the hours against the calendar before it goes to Dave?", t(8, 12)),
  msg("2", "Dot", "agent", "agent", "Duet", "Checked. The calendar has 14 hours, your draft has 12. The two-hour site visit on the 9th is missing.", t(8, 20)),
  msg("3", "Duet", "agent", "everyone", null, "Fixed to 14 hours. The invoice is waiting as a card for Dave.", t(8, 24)),
  msg("4", "You", "user", "everyone", null, "Thanks. I'll look at it after the standup.", t(8, 31)),
  msg("5", "Dot", "agent", "owner", null, "Your 1:00 PM is free if you want me to hold it for the invoice review.", t(8, 40)),
];
const agent = (id: string, name: string): HubAgent => ({ connection_id: id, display_name: name, status: "active", rhythm: "None", timezone: "", policy: {}, last_checkin_at: null, next_due_at: null, late: false, waiting: { room: 0, questions: 0, answers: 0, handoffs: 0, requests: 0, work: 0 } } as unknown as HubAgent);
const q = new URLSearchParams(location.search);
document.documentElement.dataset.theme = q.get("theme") ?? "dark";
document.documentElement.dataset.palette = "champagne";
createRoot(document.getElementById("root")!).render(
  <div className="app-shell"><div className="app-scroll"><RoomScreen client={{} as RpcClient} room={room} agents={[agent("Dot", "Dot"), agent("Duet", "Duet")]} offline={false} onBack={() => {}} onChanged={() => {}} /></div></div>);
