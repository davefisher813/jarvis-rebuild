import { useEffect, useState } from "react";
import type { Renderers } from "./catalogRenderers";
import { todayISO } from "../tasks/grouping";
import { showToast } from "../shared/toast";
import ToastHost from "../shared/ToastHost";
import ClientList from "../doors/coach/ClientList";
import ClientPage from "../doors/coach/ClientPage";
import AssignSheet from "../doors/coach/AssignSheet";
import ClientToday from "../doors/client/ClientToday";
import SignupShare from "../doors/client/SignupShare";
import FinishAsked from "../doors/client/FinishAsked";
import { roster, firstPlan, loggedDay, COACH } from "./catalogPeople";

// The new surfaces, drawn from the real new components in src/doors with the catalog's invented people. Each marks the stage ready itself.

const noop = () => {};

function Ready({ children, after }: { children: React.ReactNode; after?: () => void }) {
  useEffect(() => {
    after?.();
    const t = setTimeout(() => document.querySelector(".cat-stage")?.setAttribute("data-catalog-ready", "1"), 600);
    return () => clearTimeout(t);
  }, [after]);
  return <>{children}</>;
}

function Signup({ shared }: { shared: boolean }) {
  const [name, setName] = useState("Maya Chen");
  return <SignupShare coach={COACH} name={name} onName={setName} sharedAt={shared ? todayISO() : undefined} onShare={noop} onNotNow={noop} onStop={noop} />;
}

export const PREVIEWS: Renderers = {
  "coach.clients": (state) => {
    const today = todayISO();
    return <Ready><ClientList roster={state === "first-run" ? [] : roster(today, { missed: state === "missed" })} today={today} onOpen={noop} onAdd={noop} /></Ready>;
  },
  "coach.client": (state) => {
    const today = todayISO();
    const people = roster(today, { missed: true });
    const p = state === "missed" ? people.find((x) => x.client.id === "c-sam")!
      : state === "first-run" ? { client: people.find((x) => x.client.id === "c-priya")!.client, plan: firstPlan(today), log: [] }
      : people[0]!;
    return <Ready><ClientPage client={p.client} plan={p.plan} log={p.log} today={today} onBack={noop} /></Ready>;
  },
  "coach.assign": (state) => {
    const today = todayISO();
    const priya = roster(today).find((x) => x.client.id === "c-priya")!.client;
    const plan = firstPlan(today);
    if (state === "landed") return <Ready><ClientToday plan={plan} log={[]} today={today} fresh onStart={noop} onOpenDay={noop} /></Ready>;
    if (state === "sent") {
      const fire = () => showToast({ message: "Sent Strength Block to Priya Nair", actionLabel: "Undo", onAction: noop });
      return <Ready after={fire}><ClientList roster={roster(today).map((x) => (x.client.id === "c-priya" ? { ...x, plan } : x))} today={today} onOpen={noop} onAdd={noop} /><ToastHost /></Ready>;
    }
    return <Ready><AssignSheet plan={plan} client={priya} onSend={noop} onCancel={noop} onPickPlan={noop} onPickClient={noop} onPickStart={noop} /></Ready>;
  },
  "client.signup": (state) => <Ready><Signup shared={state === "shared"} /></Ready>,
  "client.today": (state) => {
    const today = todayISO();
    const people = roster(today, { missed: true });
    const maya = people[0]!;
    const who = state === "rest" ? people.find((x) => x.client.id === "c-jordan")! : state === "missed" ? people.find((x) => x.client.id === "c-sam")! : maya;
    if (state === "first-run") return <Ready><ClientToday plan={null} log={[]} today={today} onStart={noop} onOpenDay={noop} /></Ready>;
    const todays = who.plan!.days.find((d) => d.date === today);
    const log = state === "done" && todays ? [...who.log, loggedDay(todays, 230)] : who.log;
    return <Ready><ClientToday plan={who.plan} log={log} today={today} onStart={noop} onOpenDay={noop} /></Ready>;
  },
  "client.finish-asked": (state) => {
    const today = todayISO();
    const maya = roster(today)[0]!;
    const day = maya.plan!.days.find((d) => d.date === today)!;
    const logged = loggedDay(day, 230, state === "part" ? { skip: 2 } : {});
    return <Ready><FinishAsked day={day} logged={logged} onDone={noop} /></Ready>;
  },
};
