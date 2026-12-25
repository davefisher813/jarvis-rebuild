import { useEffect, useState, type ReactNode } from "react";
import type { MoreRoute } from "./routes";
import { CorePage, CoreSection, CoreLine } from "../core/CorePage";
import { filledSettingsIcon } from "../shared/filledIcons";
import { lineMark, type LineIcon } from "../shared/lineIcons";
import { useProfile } from "../data/NotesProvider";

const svg = (children: ReactNode) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const Mag = () => svg(<><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>);

/** A page of the Settings flow, or one of the two sheets that belong to Needs You and are set from here. */
type Door = MoreRoute | "arrange" | "sidebar" | "permissions";
interface Item { label: string; route: Door; group: number; }
// TWELVE THINGS IN FOUR GROUPS (Dave's order of 24 December 2026, relayed by Alfred: "Settings: one door only, the gear by Dave's name", and
// "You (Account, Profile); The AI (AI Permissions and AI Control folded into one, plus Feedback Style); App (Appearance, Notifications,
// Arrange Needs You); Connected things (Connections, Email Signatures, Booking, Training Settings)"). AI Permissions opens from AI Control.
// This moves lines and nothing else: no setting's value or default changed. What HAiGEN Learned and System are not in his twelve; they
// stand at the end of the group they belong to, so nothing is lost. A line that has its own place here is no longer repeated inside
// another page, which is where the remodel (stage 7, audit item 19) had put four of them.
const ITEMS: Item[] = [
  { label: "Account", route: "account", group: 0 },
  { label: "Profile", route: "profile", group: 0 },
  { label: "AI Control", route: "aicontrol", group: 1 },
  // B, FOUR PAGES IN THE SAME FOUR GROUPS (Dave, 25 December 2026: "Build B"). What It Remembers was What HAiGEN Learned, When It Interrupts
  // You was Notifications, and AI Permissions came out of AI Control to be What HAiGEN May Do. What It Sees is new.
  { label: "What HAiGEN May Do", route: "maydo", group: 1 },
  { label: "What It Sees", route: "sees", group: 1 },
  { label: "What It Remembers", route: "learned", group: 1 },
  { label: "Feedback Style", route: "feedbackstyle", group: 1 },
  { label: "Appearance", route: "appearance", group: 2 },
  { label: "When It Interrupts You", route: "notifsettings", group: 2 },
  { label: "Arrange Needs You", route: "arrange", group: 2 },
  { label: "Arrange the Sidebar", route: "sidebar", group: 2 },
  { label: "System", route: "system", group: 2 },
  { label: "Connections", route: "connections", group: 3 },
  { label: "Email Signatures", route: "emailsignatures", group: 3 },
  { label: "Booking", route: "booking", group: 3 },
  { label: "Training Settings", route: "training", group: 3 },
];
/** Where a setting lives now, so a search for its old name still finds the page that holds it. */
const LIVES_IN: { label: string; route: Door }[] = [
  { label: "AI Permissions", route: "maydo" }, { label: "Chat Tools", route: "permissions" }, { label: "Brain", route: "brainsettings" },
  { label: "Notifications", route: "notifsettings" }, { label: "Alerts", route: "notifsettings" }, { label: "Quiet Hours", route: "notifsettings" }, { label: "What HAiGEN Learned", route: "learned" }, { label: "Privacy From the AI", route: "sees" },
  { label: "Backup", route: "system" }, { label: "Advanced", route: "system" }, { label: "Design Picks", route: "designpicks" }, { label: "About", route: "about" },
  { label: "Trash", route: "trash" }, { label: "Setup Questions", route: "setupsteps" }, { label: "Tour of HAiGEN", route: "tour" },
];
/** Each page's hue, for the line options that draw one (Design Picks, D5). */
const HUE: Partial<Record<Door, string>> = {
  account: "fam-people", training: "fam-training", connections: "fam-people",
};
const GROUPS = [0, 1, 2, 3];
/** The three with no glyph of their own in the settings set. */
const MARKS: Partial<Record<Door, LineIcon>> = { profile: "edit", arrange: "full", sidebar: "layout", permissions: "key", maydo: "hand", sees: "eye" };


/** The profile when there is one to read. The page also renders where no profile service is mounted (a bare
 *  render), and an Account row without a name is still an Account row. */
function useOptionalProfile() {
  try { return useProfile(); } catch { return null; }
}


/** What each page holds now (remodel stage 7: what survived moved to its real home), said under its name. */
const HOLDS: Partial<Record<Door, string[]>> = {
  account: ["Setup Questions", "Tour of HAiGEN"], notifsettings: ["Alerts", "Quiet Hours"],
  learned: ["Brain"], system: ["Backup", "Trash", "Advanced", "Design Picks", "About"],
};
const GROUP_TITLE = ["You", "The AI", "App", "Connected Things"];

// SETTINGS, IN THE STACK'S LANGUAGE (the remodel's finish, Alfred 2026-12-19, on Dave's walk: "Settings is the old list"; audit
// item 26). The rules he sets for HAiGEN, said once at the top; each page is a plain line under a quiet head with what it holds
// beneath it. No icon tiles, no grouped-table cards. The search still finds a setting by its old name.
export default function SettingsPage({ onNavigate, onArrange, onArrangeSidebar, onPermissions }: { onNavigate: (r: MoreRoute) => void; /** The two sheets of Needs You; without the page behind them, their lines are not drawn. */ onArrange?: (() => void) | undefined; onArrangeSidebar?: (() => void) | undefined; onPermissions?: (() => void) | undefined }) {
  const [q, setQ] = useState("");
  const svc = useOptionalProfile();
  const [who, setWho] = useState("");
  useEffect(() => {
    let on = true;
    void svc?.get().then((p) => { if (on) setWho(p?.name?.trim() ?? ""); });
    return () => { on = false; };
  }, [svc]);
  const has = (i: { route: Door }) => (i.route === "arrange" ? !!onArrange : i.route === "sidebar" ? !!onArrangeSidebar : i.route === "permissions" ? !!onPermissions : true);
  const go = (d: Door) => (d === "arrange" ? onArrange?.() : d === "sidebar" ? onArrangeSidebar?.() : d === "permissions" ? onPermissions?.() : onNavigate(d));
  const ql = q.trim().toLowerCase();
  const found = ql ? LIVES_IN.filter((i) => has(i) && i.label.toLowerCase().includes(ql)).map((i) => ({ ...i, group: 4 })) : [];
  const rows = [...GROUPS.flatMap((g) => ITEMS.filter((i) => has(i) && i.group === g && (!ql || i.label.toLowerCase().includes(ql)))), ...found];
  const anyMatch = rows.length > 0;
  const groups = ql ? [{ title: "Found", items: rows }] : GROUPS.map((g) => ({ title: GROUP_TITLE[g]!, items: rows.filter((i) => i.group === g) })).filter((g) => g.items.length > 0);
  return (
    <CorePage kicker="Your Rules" title="Settings" lead="HAiGEN works inside what you set here."
      tools={<div className="settings-search"><div className="search-bar"><Mag /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search Settings" /></div></div>}>
      {groups.map((g) => (
        <CoreSection key={g.title} title={g.title}>
          {g.items.map((i) => (
            <CoreLine key={i.label} mark={MARKS[i.route] ? lineMark(MARKS[i.route]!) : { hue: HUE[i.route] ?? "fam-shared", glyph: filledSettingsIcon(i.route === "system" ? "advanced" : i.route) }} title={i.label} onOpen={() => go(i.route)}
              facts={[...(i.route === "account" && who ? [who] : []), ...(ql ? [] : HOLDS[i.route] ?? [])]} />
          ))}
        </CoreSection>
      ))}
      {!anyMatch && <div className="empty-state"><div className="empty-title">No Settings Match "{q}"</div>
        <button className="quiet-action" onClick={() => setQ("")}>Clear the Search</button></div>}
    </CorePage>
  );
}
