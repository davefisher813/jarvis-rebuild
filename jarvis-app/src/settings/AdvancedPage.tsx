import type { LineIcon } from "../shared/lineIcons";
import { Fragment, useCallback, useEffect, useState } from "react";
import { arrivalLines } from "../hub/roomTiming";
import LargeTitleNav from "../shared/LargeTitleNav";
import type { BrainMemoryRow } from "../ai/brainMemory";
import ClearMemorySheet, { clearMemory } from "./ClearMemorySheet";
import { useBackup, useBrainMemory, useChat, useSettings } from "../data/NotesProvider";
import { runBackupExport } from "../backup/runExport";
import { attemptWrite } from "../shared/guard";
import { showToast } from "../shared/toast";
import { clearLocalData } from "./clearLocalData";
import { Wrap, Head, Card, Row, DangerRow, Foot, Switch } from "./kit";
import { readDoneClearing, type DoneClearing } from "../bigger/doneClearing";
import { SETTING_DONE_CLEARING, SETTING_EMAIL_TASKS } from "../data/SettingsService";
import { readEmailTaskHome, type EmailTaskHome } from "../tasks/emailTasks";
import { useSubstrateReadiness } from "../substrate/useReadiness";
import { flagsOn } from "../substrate/flags";
import { CAPTURE_KINDS, type CaptureKind } from "../substrate/contracts";
import { fetchLatestBuild, readDevice, readoutLines, readoutText, type DeviceReading, type LatestBuild } from "../shared/deviceCheck";
import { startLines } from "../shared/startNote";
import { runningBundle } from "../shared/buildCheck";

// THE UNIFIED SUBSTRATE'S OWN READINESS (docs/jarvis-unified, slice 01). The
// one place the app says whether migration 0044 has been run and which
// destinations a card could save to. It never says ready on a guess: a
// missing function, a failed ask or an unregistered kind all read Not Ready.
const CAPTURE_LABEL: Record<CaptureKind, string> = {
  bill: "Bills to Money", receipt: "Receipts to Money", task: "Tasks", event: "Schedule", waiting: "Waiting",
};
const CAPTURE_ICON: Record<CaptureKind, LineIcon> = { bill: "money", receipt: "receipt", task: "task", event: "calendar", waiting: "mail" };
// What each line of This Device is about (shared/deviceCheck.ts, readoutLines). Every line that is a measurement wears the ruler.
const DEVICE_ICON: Record<string, LineIcon> = { "Running Build": "build", "Latest Build": "latest", "This Copy": "check", "Opened From": "globe", "Installed": "device",
  "Full Height Rule": "full", "Update Worker": "sync", "iOS": "apple", "Window": "window", "Visible Area": "eye", "Screen": "screen", "Shell": "layers", "Scroll Area": "layers",
  "Last Start": "clock", "Start 2": "clock", "Start 3": "clock", "Start 4": "clock", "Start 5": "clock", "Page Bar": "layers", "Tab Bar": "layers", "Room Post to Screen": "chat", "Job to Screen": "chat" };

// THE LAYER OUTLINES (issue 110, 2026-10-18). One switch draws a hairline round the shell, the scroll area, the page bar and
// the tab bar (styles/components.css, html[data-outline-layers]), so a screenshot of Life or any other page shows where each
// layer actually sits on THIS phone. It lives on the document, not in storage: closing the app puts it away.
const OUTLINE_ATTR = "data-outline-layers";

/** `embedded`: drawn inside the System page (remodel stage 7), without its own bar, and without a second Export (Backup's is above it). */
export default function AdvancedPage({ onBack, onLearningLab, embedded }: { onBack: () => void; onLearningLab?: () => void; embedded?: boolean }) {
  const chat = useChat();
  const brain = useBrainMemory();
  // THIS DEVICE (issue 110): what build this copy is and what the screen measures, read from the phone itself.
  const stamp = { id: typeof __BUILD_ID__ === "string" ? __BUILD_ID__ : "dev", date: typeof __BUILD_DATE__ === "string" ? __BUILD_DATE__ : "" };
  const bundle = runningBundle(import.meta.url);
  const [reading, setReading] = useState<DeviceReading>(() => readDevice(bundle));
  const [latest, setLatest] = useState<LatestBuild | null | "checking">("checking");
  const [outline, setOutline] = useState(() => document.documentElement.hasAttribute(OUTLINE_ATTR));
  const measure = useCallback(() => setReading(readDevice(bundle)), [bundle]);
  const askLatest = useCallback(() => { setLatest("checking"); void fetchLatestBuild().then(setLatest); }, []);
  useEffect(() => {
    measure();
    askLatest();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, [measure, askLatest]);
  // The Room's live timings sit with the device's own readout, so Copy carries them (hub/roomTiming).
  const lines = [...readoutLines(reading, stamp, latest), ...startLines(), ...arrivalLines()];
  const toggleOutline = () => {
    const root = document.documentElement;
    if (root.hasAttribute(OUTLINE_ATTR)) root.removeAttribute(OUTLINE_ATTR); else root.setAttribute(OUTLINE_ATTR, "");
    setOutline(root.hasAttribute(OUTLINE_ATTR));
    measure();
  };
  const copyReadout = () => {
    const text = readoutText(lines);
    const done = navigator.clipboard?.writeText(text);
    if (!done) { showToast({ error: true, message: "Couldn't Copy" }); return; }
    done.then(() => showToast({ message: "Readout Copied" })).catch(() => showToast({ error: true, message: "Couldn't Copy" }));
  };
  const backup = useBackup();
  // Export Data exports (slice 09 QA, 2026-10-04: it opened the Backup page). The same file Backup makes, the same
  // honest answer: a count when the file left the app, nothing when the share sheet was dismissed.
  const [exporting, setExporting] = useState(false);
  const exportNow = async () => {
    if (exporting) return;
    setExporting(true);
    const r = await runBackupExport(backup);
    setExporting(false);
    if (r.kind === "sent") showToast({ message: `Exported ${r.count} ${r.count === 1 ? "Item" : "Items"}` });
    else if (r.kind === "failed") showToast({ error: true, message: "Export Failed · Try Again" });
  };
  const settings = useSettings();
  // WHO SAYS A THING IS DONE (Dave 2026-09-12: "the user should be able to
  // decide if it automatically clears or needs permission"). Off is Ask First,
  // which is the 2026-09-09 ruling and the default; on hands the decision back
  // to the arithmetic. One switch, because there are only two answers, and it
  // covers projects and goals together: they are the same question.
  const [doneClearing, setDoneClearing] = useState<DoneClearing>(() => readDoneClearing());
  const setClearing = (next: DoneClearing) => {
    setDoneClearing(next);
    void settings?.set(SETTING_DONE_CLEARING, next);
  };
  // WHERE A TASK MADE FROM AN EMAIL GOES (Dave 2026-09-13: "it should be an
  // option but not default"). Off keeps them under From Email.
  const [emailHome, setEmailHomeState] = useState<EmailTaskHome>(() => readEmailTaskHome());
  const setEmailHome = (next: EmailTaskHome) => {
    setEmailHomeState(next);
    void settings?.set(SETTING_EMAIL_TASKS, next);
  };
  // THE UNIFIED SUBSTRATE'S OWN ROWS SHOW ONLY WHEN A FLAG IS ON (slice 09, the
  // pre-merge review): with every flag off this screen is exactly what it was,
  // and no readiness call is made for a section nobody sees.
  const flags = flagsOn();
  // Keep the runtime keys intact. The Settings row uses readable names.
  const flagLabels = flags.map(key => key.split("_").map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" "));
  const readiness = useSubstrateReadiness(flags.length > 0);
  const [confirm, setConfirm] = useState(false);
  // THE BUILDER'S ROWS ARE BEHIND ONE LINE (25 December 2026, the visual critique: about twenty of them opened his System page). What is his to
  // read stays out: whether this copy is up to date. The rest opens under Diagnostics, exactly as it was, and closes again.
  const [diag, setDiag] = useState(false);
  const mine = lines.filter((l) => l.label === "This Copy");
  const drawLine = (l: (typeof lines)[number]) => (
    <Row key={l.label} icon={DEVICE_ICON[l.label] ?? "ruler"} label={l.label} value={<>{l.parts.map((p, i) => <Fragment key={i}>{i > 0 ? " " : ""}<span className="fact">{p}</span></Fragment>)}</>} />
  );
  // What HAiGEN remembers from chat, listed before the chat goes (M4). Null: nothing asked.
  const [chatClearing, setChatClearing] = useState<BrainMemoryRow[] | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const askDeleteChat = () => attemptWrite(async () => {
    setChatClearing((await brain.list()).filter((r) => r.data.source === "manual-chat"));
  });
  const deleteChat = async (rows: BrainMemoryRow[], keep: Set<string>) => {
    if (chatBusy) return;
    setChatBusy(true);
    setChatClearing(null);
    const ok = await attemptWrite(async () => {
      const n = await chat.clearAll();
      const { failed } = await clearMemory(brain, rows, keep);
      if (failed) { showToast({ message: `${failed} ${failed === 1 ? "Memory" : "Memories"} Left · Try Again` }); return; }
      showToast({ message: n === 0 ? "No Chat History" : `Deleted ${n} ${n === 1 ? "Message" : "Messages"}` });
    });
    if (!ok) showToast({ error: true, message: "Couldn't Delete · Try Again" });
    setChatBusy(false);
  };
  return (
    <Wrap embedded={embedded}>
      {!embedded && <LargeTitleNav title="Advanced" lead="The tools for when something looks wrong." back="Settings" onBack={onBack} />}
      <Head label="This Device" actions={diag ? [
        { label: "Copy", onClick: copyReadout },
        { label: "Measure", onClick: () => { measure(); askLatest(); } },
      ] : []} />
      <Card>
        {mine.map(drawLine)}
        <Row icon="ruler" label="Diagnostics" value={diag ? "Hide" : "Show"} onClick={() => setDiag(!diag)} />
        {diag && <>
          {lines.filter((l) => !mine.includes(l)).map(drawLine)}
          <Switch icon="layers" label="Outline the Layers"
            meta="Shell Red, Scroll Green, Page Bar Blue"
            on={outline}
            onToggle={toggleOutline} />
        </>}
      </Card>
      <Head label="Projects and Goals" />
      <Card>
        <Switch icon="check" label="Clear Done Automatically"
          meta="Off, a Finished Project or Goal Waits for You to Close It"
          on={doneClearing === "auto"}
          onToggle={() => setClearing(doneClearing === "auto" ? "ask" : "auto")} />
      </Card>
      <Head label="Tasks From Email" />
      <Card>
        <Switch icon="task" label="Add to Your Task List"
          meta="Off, They Wait Under From Email in Tasks"
          on={emailHome === "list"}
          onToggle={() => setEmailHome(emailHome === "list" ? "email" : "list")} />
      </Card>
      {/* C-39 (Astra, 2026-09-12): the numbers behind each detector moved
          here from What HAiGEN Knows, which now says one word per row. */}
      <Head label="Brain" />
      <Card>
        <Row icon="lab" label="Learning Lab" chev onClick={onLearningLab} />
      </Card>
      {diag && flags.length > 0 && (<>
      <Head label="Unified Substrate" />
      <Card>
        <Row icon="database" label="Database" value={!readiness ? "Checking" : readiness.migration === "applied" ? "Migration 0044 Applied" : readiness.migration === "missing" ? "Migration 0044 Not Applied" : "Couldn't Check"} />
        {CAPTURE_KINDS.map((k) => <Row key={k} icon={CAPTURE_ICON[k]} label={CAPTURE_LABEL[k]} value={readiness?.kinds[k].state === "ready" ? "Ready" : "Not Ready"} />)}
        {/* The flags are a list, so they wrap on the row's own line: as a value they squeezed the label to one letter a line (Alfred's
            live check, 2026-12-19). */}
        <Row icon="flag" label="Flags" meta={flagLabels.length ? flagLabels.join(", ") : undefined} value={flagLabels.length ? undefined : "None"} />
      </Card>
      </>)}
      <Head label="Data" />
      <Card>
        {!embedded && <Row icon="export" label="Export Data" value={exporting ? "Exporting" : "JSON"} onClick={() => void exportNow()} disabled={exporting} />}
        {/* Which commit this build came from. Exists so "is my phone on the
            new build?" is a ten-second look instead of a debugging session:
            that question has now been guessed at twice and guessed wrong. */}
        <Row icon="build" label="Build" value={typeof __BUILD_ID__ === "string" ? <><span className="fact">{__BUILD_ID__}</span>{" "}<span className="fact date">{__BUILD_DATE__}</span></> : "dev"} />
      </Card>
      <div className="set-gap"><Card>
        <DangerRow icon="trash" label="Delete Chat History" onClick={() => void askDeleteChat()} disabled={chatBusy} />
      </Card></div>
      <div className="set-gap"><Card>
        {!confirm
          ? <DangerRow icon="trash" label="Clear Local Data" onClick={() => setConfirm(true)} />
          : <DangerRow icon="trash" label="Tap Again to Confirm" onClick={() => { clearLocalData(); location.reload(); }} />}
      </Card></div>
      <Foot><span className="slip-warn">This device only · No undo</span></Foot>
      {!embedded && <div className="screen-foot" />}
      {chatClearing && <ClearMemorySheet title="Delete Chat History" verb="Delete" rows={chatClearing}
        note={chatClearing.length ? "These were saved from chat, and what is left off goes with it for good" : "Every message goes for good"}
        onCancel={() => setChatClearing(null)} onConfirm={(keep) => void deleteChat(chatClearing, keep)} />}
    </Wrap>
  );
}
