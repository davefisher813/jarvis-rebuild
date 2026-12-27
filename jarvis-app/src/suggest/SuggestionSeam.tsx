import { useEffect, useState, type ReactNode } from "react";
import { useBrainDocs, useOptionalStrands, useProfile, useSettings, useUserId } from "../data/NotesProvider";
import { todayISO } from "../tasks/grouping";
import { readDurationCorrections } from "../today/planningPatterns";
import { appendHabit, dismissPattern } from "../today/patterns";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import { LineGlyph } from "../shared/lineIcons";
import OptionsSheet from "../shared/OptionsSheet";
import { KIND_NAME, confirmed, countWords, dismissed, pickOne, pullMemory, readMemory, seenNow, stopped, writeMemory, type Seen } from "./behaviour";

// THE ONE SUGGESTION, AT A SEAM (Dave's ruling, adopted 26 December 2026: "at most one card at a natural seam, only with a real observation and its
// count; answers are Confirm, Dismiss, or Stop suggesting this kind"). The seam is the foot of Needs You: he has read what needs him and what was
// done, and nothing is interrupted. It is never in the conversation, never over the box and never a toast.
//
// It is drawn in the page's own language: one line (the observation, and its count as the line's one grey fact), and a tap opens the three
// answers. With nothing counted, or learning turned off, the section is not drawn at all ("an empty section is not drawn").
export default function SuggestionSeam({ wrap }: {
  /** The page draws the section around the line, in its own section language, and only when there is a line to draw. */
  wrap: (line: ReactNode) => ReactNode;
}) {
  const owner = useUserId() ?? "local", profile = useProfile(), strands = useOptionalStrands(), docs = useBrainDocs(), settings = useSettings();
  const [seen, setSeen] = useState<Seen | null>(null);
  const [open, setOpen] = useState(false);
  const today = todayISO();
  useEffect(() => {
    let on = true;
    void Promise.all([profile.get(), pullMemory(owner, settings).catch(() => {})]).then(([p]) => {
      // Keep Learning off (Settings, You, what HAiGEN noticed) stops new suggestions as it stops everything else it learns.
      if (!on || p?.learning === false) return;
      setSeen(pickOne(seenNow({ checkin: p?.checkin, corrections: readDurationCorrections(), now: Date.now(), today }), readMemory(owner), today));
    }, () => {});
    return () => { on = false; };
  }, [profile, owner, today, settings]);
  if (!seen) return null;

  const done = (next: ReturnType<typeof readMemory>) => { writeMemory(owner, next, settings); setOpen(false); setSeen(null); };
  // CONFIRM: it becomes his own preference, in the same store and the same words, scoped as it was observed (one area's tasks, one weekday).
  // He finds it, fixes it or forgets it behind Settings, You, "Here's What I've Noticed About How You Work".
  const confirm = async () => {
    const s = seen;
    const ok = await attemptWrite(async () => {
      const area = /^plan-dur-(?:long|short)-(.+)$/.exec(s.id)?.[1];
      if (area && strands) {
        const evidence = readDurationCorrections().filter((c) => c.category === area).sort((a, b) => b.ts - a.ts).slice(0, 6)
          .map((c) => ({ day: todayISO(new Date(c.ts)), a: c.deltaMin }));
        if ((await strands.accept(s.saw, "routine", "task_timing", evidence, today)).outcome !== "full") return;
      }
      await docs.save("habits", appendHabit(await docs.get("habits"), s.saw, today));
    });
    if (!ok) return;
    dismissPattern(s.id, today);
    done(confirmed(readMemory(owner), s, today));
    showToast({ message: "Remembered \u00b7 Change It in Settings, You" });
  };
  const dismiss = () => { dismissPattern(seen.id, today); done(dismissed(readMemory(owner), seen, today)); };
  const stop = () => { const kind = seen.kind; done(stopped(readMemory(owner), kind, today)); showToast({ message: `Stopped \u00b7 ${KIND_NAME[kind]}` }); };

  return <>
    {wrap(<button className="hg-line" onClick={() => setOpen(true)}><LineGlyph name="idea" /><span className="hg-line-words">{seen.saw}<span className="detail">{countWords(seen.count)}</span></span></button>)}
    {open && <OptionsSheet title="Something I Noticed" onClose={() => setOpen(false)} rows={[
      { key: "saw", icon: "idea", label: seen.saw, value: countWords(seen.count) },
      // THE EVIDENCE GATE (suggest/gate.ts): where it was counted, and what it adds up to. One without both is never drawn at all.
      { key: "source", icon: "read", label: seen.source, ...(seen.impact ? { value: seen.impact } : {}) },
      { key: "confirm", icon: "check", label: "Confirm", value: "Remember It", onClick: () => void confirm() },
      { key: "dismiss", icon: "cancel", label: "Dismiss", onClick: dismiss },
      { key: "stop", icon: "off", label: "Stop Suggesting This Kind", onClick: stop },
    ]} />}
  </>;
}
