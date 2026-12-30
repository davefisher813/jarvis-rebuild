import { useEffect, useState } from "react";
import type { MoreRoute } from "./routes";
import { CorePage, CoreLine } from "../core/CorePage";
import { lineMark, type LineIcon } from "../shared/lineIcons";
import { useProfile } from "../data/NotesProvider";

// SETTINGS IS A CLOSED LIST OF FIVE, IN THIS ORDER (Dave's W18 ruling, adopted 26 December 2026 and relayed by Alfred: "(1) You: his name and a
// 'Here's what I've noticed about how you work, correct me' door; (2) Your subscription; (3) Where your information comes from; (4) Your data, two
// doors only: Take your data and Delete your information; (5) Voice and speaking. A control enters Settings only if it is about the user or their
// account and changes rarely. Never in Settings: per-AI freedom rows, notification or check-in rhythm controls, appearance or theme pickers, any
// 'advanced' section."). It supersedes Build B's sixteen lines in four groups (25 December). Nothing was deleted: a page that left this list
// lives with its own subject and is found by name in the sidebar's search (settings/homes.ts says where each one went). A sixth line here needs
// his word, and settings/closedFive.test.tsx fails on one.
export const SETTINGS_FIVE: { route: MoreRoute; label: string; icon: LineIcon; facts: string[] }[] = [
  { route: "account", label: "You", icon: "account", facts: [] },
  { route: "subscription", label: "Your Subscription", icon: "receipt", facts: [] },
  { route: "connections", label: "Where Your Information Comes From", icon: "link", facts: [] },
  { route: "yourdata", label: "Your Data", icon: "database", facts: ["Take Your Data", "Delete Your Information"] },
  { route: "voice", label: "Voice and Speaking", icon: "mic", facts: [] },
];

/** The profile when there is one to read. The page also renders where no profile service is mounted (a bare render). */
function useOptionalProfile() {
  try { return useProfile(); } catch { return null; }
}

export default function SettingsPage({ onNavigate }: { onNavigate: (r: MoreRoute) => void }) {
  const svc = useOptionalProfile();
  const [who, setWho] = useState("");
  useEffect(() => {
    let on = true;
    void svc?.get().then((p) => { if (on) setWho(p?.name?.trim() ?? ""); });
    return () => { on = false; };
  }, [svc]);
  return (
    <CorePage title="Settings" lead="What is yours here: you, your plan and your information.">
      {/* A closed list has no groups, so no section head: the five stand on the page margin like every other line (haigen-kit rule 14). */}
      <section className="core-sect" aria-label="Settings"><div className="core-lines">
        {SETTINGS_FIVE.map((i) => (
          <CoreLine key={i.route} mark={lineMark(i.icon)} title={i.label} onOpen={() => onNavigate(i.route)}
            facts={i.route === "account" && who ? [who] : i.facts} />
        ))}
      </div></section>
    </CorePage>
  );
}
