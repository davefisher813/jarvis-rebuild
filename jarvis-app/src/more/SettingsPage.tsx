import { useEffect, useState, type ReactNode } from "react";
import type { MoreRoute } from "./routes";
import { CorePage, CoreSection, CoreLine } from "../core/CorePage";
import { filledSettingsIcon } from "../shared/filledIcons";
import { useProfile } from "../data/NotesProvider";

const svg = (children: ReactNode) => (
  <svg className="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{children}</svg>
);
const Mag = () => svg(<><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>);

interface Item { label: string; route: MoreRoute; group: number; }
// SECTIONS ARE LABELED, ALWAYS (universal sectioning law, Dave 2026-08-18:
// "I want universal rules"). These groups used to be whitespace clusters;
// FOUR CARDS, NOT ONE LONG ONE (Dave 2026-10-05, "he opens the app and finds nothing": thirteen rows in one card
// read as an undifferentiated list). The groups are still headless (2026-08-19, "just list the settings"); the gap
// between the cards is the boundary: you, how the app looks and sounds, what JARVIS knows and connects to, the system.
// SIX PAGES AND ONE SYSTEM PAGE (remodel stage 7, Alfred's audit item 26: "Keep Account, Appearance, AI Control, Connections,
// Training, What HAiGEN Learned. Edit Tabs goes (the tab bar goes), Email Sections goes (HAiGEN files email). Backup and Advanced
// fold into one system page."). The rest moved to their real homes (item 19): Notifications inside Account, Feedback Style inside
// Appearance, Email Signatures and Booking inside Connections, Brain inside What HAiGEN Learned, About inside System, Areas on
// Life (Life is Areas only). The search finds them where they live.
const ITEMS: Item[] = [
  { label: "Account", route: "account", group: 0 },
  { label: "Appearance", route: "appearance", group: 1 },
  { label: "Training", route: "training", group: 1 },
  { label: "Connections", route: "connections", group: 2 },
  { label: "AI Control", route: "aicontrol", group: 2 },
  { label: "What HAiGEN Learned", route: "learned", group: 2 },
  { label: "System", route: "system", group: 3 },
];
/** Where a setting lives now, so a search for its old name still finds the page that holds it. */
const LIVES_IN: { label: string; route: MoreRoute }[] = [
  { label: "Notifications", route: "notifsettings" }, { label: "Feedback Style", route: "feedbackstyle" },
  { label: "Email Signatures", route: "emailsignatures" }, { label: "Booking", route: "booking" }, { label: "Brain", route: "brainsettings" },
  { label: "Backup", route: "system" }, { label: "Advanced", route: "system" }, { label: "Design Picks", route: "designpicks" }, { label: "About", route: "about" },
  { label: "Trash", route: "trash" }, { label: "Setup Questions", route: "setupsteps" }, { label: "Tour of HAiGEN", route: "tour" },
];
/** Each page's hue, for the line options that draw one (Design Picks, D5). */
const HUE: Partial<Record<MoreRoute, string>> = {
  account: "blue", appearance: "purple", training: "orange", connections: "teal", aicontrol: "indigo", learned: "yellow",
};
const GROUPS = [0, 1, 2, 3];


/** The profile when there is one to read. The page also renders where no profile service is mounted (a bare
 *  render), and an Account row without a name is still an Account row. */
function useOptionalProfile() {
  try { return useProfile(); } catch { return null; }
}


/** What each page holds now (remodel stage 7: what survived moved to its real home), said under its name. */
const HOLDS: Partial<Record<MoreRoute, string[]>> = {
  account: ["Notifications", "Setup Questions", "Tour of HAiGEN"], appearance: ["Feedback Style"], connections: ["Email Signatures", "Booking"],
  learned: ["Brain"], system: ["Backup", "Trash", "Advanced", "Design Picks", "About"],
};
const GROUP_TITLE = ["You", "How It Looks and Learns", "HAiGEN", "The App"];

// SETTINGS, IN THE STACK'S LANGUAGE (the remodel's finish, Alfred 2026-12-19, on Dave's walk: "Settings is the old list"; audit
// item 26). The rules he sets for HAiGEN, said once at the top; each page is a plain line under a quiet head with what it holds
// beneath it. No icon tiles, no grouped-table cards. The search still finds a setting by its old name.
export default function SettingsPage({ onNavigate }: { onNavigate: (r: MoreRoute) => void }) {
  const [q, setQ] = useState("");
  const svc = useOptionalProfile();
  const [who, setWho] = useState("");
  useEffect(() => {
    let on = true;
    void svc?.get().then((p) => { if (on) setWho(p?.name?.trim() ?? ""); });
    return () => { on = false; };
  }, [svc]);
  const ql = q.trim().toLowerCase();
  const found = ql ? LIVES_IN.filter((i) => i.label.toLowerCase().includes(ql)).map((i) => ({ ...i, group: 4 })) : [];
  const rows = [...GROUPS.flatMap((g) => ITEMS.filter((i) => i.group === g && (!ql || i.label.toLowerCase().includes(ql)))), ...found];
  const anyMatch = rows.length > 0;
  const groups = ql ? [{ title: "Found", items: rows }] : GROUPS.map((g) => ({ title: GROUP_TITLE[g]!, items: rows.filter((i) => i.group === g) })).filter((g) => g.items.length > 0);
  return (
    <CorePage kicker="Your Rules" title="Settings" lead="HAiGEN works inside what you set here."
      tools={<div className="settings-search"><div className="search-bar"><Mag /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search Settings" /></div></div>}>
      {groups.map((g) => (
        <CoreSection key={g.title} title={g.title}>
          {g.items.map((i) => (
            <CoreLine key={i.label} mark={{ hue: HUE[i.route] ?? "graphite", glyph: filledSettingsIcon(i.route === "system" ? "advanced" : i.route) }} title={i.label} onOpen={() => onNavigate(i.route)}
              facts={[...(i.route === "account" && who ? [who] : []), ...(ql ? [] : HOLDS[i.route] ?? [])]} />
          ))}
        </CoreSection>
      ))}
      {!anyMatch && <div className="empty-state"><div className="empty-title">No Settings Match "{q}"</div>
        <button className="quiet-action" onClick={() => setQ("")}>Clear the Search</button></div>}
    </CorePage>
  );
}
