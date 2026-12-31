import type { ReactNode } from "react";
import BackPill from "../shared/BackPill";
import { CorePage, CoreSection } from "../core/CorePage";
import type { LineIcon } from "../shared/lineIcons";
import GymLine from "./GymLine";
import type { HomeLift } from "./homeWords";

// TRAINING IS THE NEXT WORKOUT (24 December 2026, the workout redesign, pictures 01 and 04). It opened on the program: a door to all
// programs, a door to the exercises, a card for the next day, then the days again. Now the page IS the next day, by name, with every
// lift and the number it opens at, one button under it, and the rest of the gym as five plain lines below.

export interface Door { key: string; icon: LineIcon; title: string; facts?: ReactNode[]; right?: string; onOpen: () => void }

export const Doors = ({ title, doors }: { title: string; doors: Door[] }) => doors.length === 0 ? null : (
  <CoreSection title={title}>{doors.map((d) => <GymLine key={d.key} icon={d.icon} title={d.title} facts={d.facts ?? []} right={d.right} onOpen={d.onOpen} />)}</CoreSection>
);

export const AskCoach = ({ onAsk }: { onAsk: () => void }) => <button type="button" className="see-all" onClick={onAsk}>Ask Coach</button>;

export default function TrainingHome({ backLabel, onBack, kicker, title, lead, lifts, onDay, start, waiting, open, doors, more, onCoach, children }: {
  backLabel: string; onBack: () => void;
  kicker?: string; title: string; lead: string;
  lifts?: HomeLift[];
  /** A lift opens the day it belongs to. */
  onDay?: () => void;
  /** Start opens the first set, one tap (Dave, 31 December 2026: "Whatever is best"). `onTime` is the sheet that fits it to his time. */
  start?: { label: string; onStart: () => void; onTime?: (() => void) | undefined };
  /** What is in the workout he left open, under the button that goes back to it. */
  waiting?: string;
  /** A workout left open: it leads, because it is the one thing on this page with a clock behind it. */
  open?: Door | null;
  /** Ways to begin, when there is no program yet. */
  doors?: Door[];
  more: Door[];
  /** His coach, asked from here: it left the menu when the menu folded (24 December 2026). */
  onCoach?: (() => void) | undefined;
  /** Loading, or a load that failed, in place of the workout. */
  children?: ReactNode;
}) {
  return (
    <>
      <div className="nav-bar"><BackPill label={backLabel} onClick={onBack} /></div>
      <CorePage className="ruled health-ruled gym-page" title={title} lead={lead} {...(kicker ? { kicker } : {})} {...(onCoach ? { acts: <AskCoach onAsk={onCoach} /> } : {})}>
        <div className="gym-lines">
          {open && <GymLine icon={open.icon} title={open.title} facts={open.facts ?? []} right={open.right} on onOpen={open.onOpen} />}
          {lifts?.map((l) => <GymLine key={l.key} icon={l.pair ? "link" : "barbell"} title={l.name} facts={l.facts} right={l.right} {...(onDay ? { onOpen: onDay } : {})} />)}
        </div>
        {start && <div className="gym-start"><button type="button" className="wl-btn go" onClick={start.onStart}>{start.label}</button>{start.onTime && <button type="button" className="wl-btn gym-time" onClick={start.onTime}>Short on Time</button>}{waiting && <p className="gym-waiting"><span className="fact">Paused</span><span className="fact">{waiting}</span></p>}</div>}
        {children}
        {doors && <Doors title="Start With One" doors={doors} />}
        <Doors title="More" doors={more} />
      </CorePage>
    </>
  );
}
