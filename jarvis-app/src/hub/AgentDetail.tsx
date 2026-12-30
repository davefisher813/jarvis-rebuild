// H4 AGENT DETAIL (IMPLEMENTATION-SPEC.md 09, 04). Name and status, the
// selected project, the three modes with their exact ceiling, what is
// shared now, Share context, Revoke access. A mode change is a mode change:
// the answer is the capability summary, never a new grant. Revoke shows
// what stops, then is immediate, server side, and says what it cannot do.

import type { LineIcon } from "../shared/lineIcons";
import { KindGlyph } from "../shared/anatomy";
import { useEffect, useState } from "react";
import ChangeSheet, { type ChangeLine } from "../shared/ChangeSheet";
import OptionsSheet from "../shared/OptionsSheet";
import { ByFreedom, type FreedomRow } from "../core/picks";
import PageHeader from "../shared/PageHeader";
import { Foot, Menu } from "../settings/kit";
import { showToast } from "../shared/toast";
import { haptics } from "../shared/haptics";
import { modeSummary } from "../substrate/authz/engine";
import type { AgentMode } from "../substrate/contracts";
import { revokeAgent } from "../substrate/agentClient";
import { agentKeyHash, makeAgentKey } from "./agentKey";
import { KeySheet, ReplaceKeySheet } from "./sheets";
import { COMMAND_LINES } from "../substrate/commands/errors";
import { ADMIN_OFF, MODES, MODE_LABEL, NOTHING_SHARED, PICK_PROJECT_FIRST, PREVIEW_AI_OFF, PREVIEW_CONTEXT, PREVIEW_OFFLINE, PREVIEW_REVOKED, REVOKE, REVOKE_NOTE, KEY_MAKE, KEY_REPLACE, STATUS_WORD, TRANSPORT_WORD, HUB_TITLE } from "./copy";
import { setMode, connectWithKey, agentHubSet, agentWaiting, buildGrants, buildGrantSet, type AgentWaiting, type BuildTier, type HubAction, type HubAgent, type HubConnection, type HubGrant, type HubProject, type HubTier, type Rhythm, type RpcClient } from "./hubClient";
import { intakeDigest, intakeGrantSet } from "../intake/ownerSide";
import { ACTIONS, ACTION_WORDS, BUILD_GRANT_WORDS, CHECKIN_WORDS, DAY_GRANT_WORDS, DAY_WORDS, HALF_HOURS, HUB_CLOSED, NOT_OFFERED, NOT_OFFERED_ACCOUNT, RHYTHM_WORDS, TIERS_FOOT, TIERS_FOR, TIERS_HEAD, TIER_WORDS, WAITING_WORDS, clockWords, momentFacts, waitingRows, withEvery } from "./hubWords";
import { dayLabel, timeOf, whenFacts } from "./format";
import HubFacts, { type HubFact, type HubFactInput } from "./HubFacts";
import { titleCase } from "../shared/casing";
import { QUIET_WORDS, setRoomQuiet, useRoomQuiet } from "./roomQuiet";

// 2026-10-05 (catalog gate, R1, R3, R6, R8 and the casing rule). The Status
// row, the mode rows and the grant rows each drew a middle-dotted string or a
// stack of grey lines. Now: the status row is the transport (its one grey) and
// the last use or the revoke time (a neutral time, small caps). A mode row is
// ONE grey line, what it may do, with the sentence every mode ends on
// ("Saves and Sends Still Need Your Tap") said once under the group as its
// note, not four times. A grant row is the record count (a white number), the
// fields it carries (the one grey, in Title Case, not the raw keys) and when it
// ends (small caps); a grant with no end says nothing, because "For This
// Project" only repeated the row's own title.
export function statusFacts(c: Pick<HubConnection, "transport" | "last_used_at" | "revoked_at">): HubFactInput[] {
  return [
    { text: TRANSPORT_WORD[c.transport] },
    c.last_used_at && { text: `Last Used ${dayLabel(c.last_used_at)} ${timeOf(c.last_used_at)}`.trim(), tone: "date" },
    ...(c.revoked_at ? whenFacts(c.revoked_at) : []),
  ];
}
export const modeCeiling = (m: AgentMode): string => modeSummary(m).slice(0, -1).join(", ");
export function grantFacts(g: Pick<HubGrant, "record_count" | "fields" | "expires_at">): HubFactInput[] {
  return [
    { text: g.record_count === 1 ? "1 Record" : `${g.record_count} Records`, strong: true },
    g.fields.length > 0 && { text: g.fields.map((f) => titleCase(f.replace(/_/g, " "))).join(", ") },
    g.expires_at && { text: `Until ${dayLabel(g.expires_at)} ${timeOf(g.expires_at)}`.trim(), tone: "date" },
  ];
}

/** The device's own time zone, for a rhythm said in his clock. */
const zone = (): string => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };

const LOSS_ICON: Record<HubAction, LineIcon> = { read: "read", talk: "chat", ask: "question", coordinate: "work", request: "edit" };
const TIER_ICON: Record<HubTier, LineIcon> = { free: "check", ask: "hand", never: "off" };

export default function AgentDetail({ client, connection, projects, aiAllowed, adminOff, offline, onBack, onChanged, onPreview, hubAgent = null, hubOpen = false }: {
  client: RpcClient;
  connection: HubConnection;
  projects: HubProject[];
  aiAllowed: boolean;
  /** An admin has switched AI off: the person cannot turn it back on, so the
   *  Preview toast must not tell them to (2026-10-05). */
  adminOff?: boolean;
  offline: boolean;
  onBack: () => void;
  onChanged: () => void | Promise<void>;
  onPreview: (connectionId: string, projectId: string) => void;
  /** This assistant in the hub (0078): its rhythm, its tiers, what waits for it. */
  hubAgent?: HubAgent | null;
  /** False until the hub answers: the three hub groups say when they open instead. */
  hubOpen?: boolean;
}) {
  const c = connection;
  const revoked = c.status === "revoked";
  const [projectId, setProjectId] = useState<string>(c.project_id ?? "");
  const [busy, setBusy] = useState<"mode" | "revoke" | "key" | null>(null);
  // THE KEY DOOR (0079): the key exists only here, between the tap and Done.
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [replaceAsk, setReplaceAsk] = useState(false);
  const keyed = c.status === "connected";
  const project = projects.find((p) => p.id === projectId) ?? null;

  // THE HUB (Dave, 18 Dec): his check-in rhythm and his three tiers for this assistant, and what it will be handed when it checks in.
  const [rhythm, setRhythm] = useState<Rhythm>(hubAgent?.rhythm ?? { every: "none" });
  const [policy, setPolicy] = useState<Record<HubAction, HubTier> | null>(hubAgent?.policy ?? null);
  const [tierFor, setTierFor] = useState<HubAction | null>(null);
  const [waiting, setWaiting] = useState<AgentWaiting | null>(null);
  useEffect(() => { if (hubAgent) { setRhythm(hubAgent.rhythm); setPolicy(hubAgent.policy); } }, [hubAgent]);
  // SEE YOUR DAY (0093; Dave, 24 December 2026: power is the user's setting). Whether this assistant is handed his schedule, what is late and
  // what has sat idle each time it comes in is his switch, per assistant. Null until the database answers: a database without 0093 draws no row.
  const [day, setDay] = useState<"free" | "never" | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  const [checks, setChecks] = useState<string[]>([]);
  useEffect(() => {
    let on = true;
    if (!hubOpen || revoked) { setDay(null); setChecks([]); return; }
    void intakeDigest(client).then((r) => {
      if (!on || !r.ok) return;
      setDay(r.value.grants.find((g) => g.connection === c.id)?.day ?? "never");
      setChecks(r.value.sections.find((x) => x.connection === c.id)?.lines ?? []);
    }, () => {});
    return () => { on = false; };
  }, [client, c.id, hubOpen, revoked]);
  const pickDay = (to: "free" | "never") => {
    setDayOpen(false);
    if (day === null || day === to) return;
    if (offline) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    haptics.selection();
    const was = day;
    setDay(to);
    void intakeGrantSet(client, c.id, to).then((r) => { if (!r.ok) { setDay(was); showToast({ error: true, message: COMMAND_LINES[r.code] }); } }, () => setDay(was));
  };
  // START A BUILD (0102; the same ruling: power is the user's setting). Whether a build this assistant opens waits on his Approve or
  // starts itself is his switch, per assistant, Ask Me until he moves it. Null until the database answers: one without 0102 draws no row.
  const [build, setBuild] = useState<BuildTier | null>(null);
  const [buildOpen, setBuildOpen] = useState(false);
  useEffect(() => {
    let on = true;
    if (!hubOpen || revoked) { setBuild(null); return; }
    void buildGrants(client).then((r) => { if (on && r.ok) setBuild(r.value.find((g) => g.connection === c.id)?.build ?? "ask"); }, () => {});
    return () => { on = false; };
  }, [client, c.id, hubOpen, revoked]);
  const pickBuild = (to: BuildTier) => {
    setBuildOpen(false);
    if (build === null || build === to) return;
    if (offline) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    haptics.selection();
    const was = build;
    setBuild(to);
    void buildGrantSet(client, c.id, to).then((r) => { if (!r.ok) { setBuild(was); showToast({ error: true, message: COMMAND_LINES[r.code] }); } }, () => setBuild(was));
  };
  // QUIET (0106; line 17 of his 26 December list): whether this assistant's messages buzz his phone is his switch, here on its own page and
  // in the Room's message menu. The server holds it, because the server sends the buzz. No row until the server says it reads the list.
  const quiet = useRoomQuiet(hubOpen && !revoked ? client : null);
  const pickQuiet = (to: string) => {
    const on = to === "quiet";
    if (!quiet.live || quiet.quiet.has(c.id) === on) return;
    if (offline) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    haptics.selection();
    void setRoomQuiet(c.id, on, client).then((ok) => { if (!ok) showToast({ error: true, message: QUIET_WORDS.failed }); });
  };
  useEffect(() => {
    let on = true;
    if (!hubOpen || revoked) { setWaiting(null); return; }
    void agentWaiting(client, c.id).then((r) => { if (on) setWaiting(r.ok ? r.value : null); });
    return () => { on = false; };
  }, [client, c.id, hubOpen, revoked, hubAgent]);
  const saveHub = async (nextRhythm: Rhythm, nextPolicy: Record<HubAction, HubTier>) => {
    if (offline) { showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    const was = { rhythm, policy };
    setRhythm(nextRhythm); setPolicy(nextPolicy);
    const r = await agentHubSet(client, c.id, nextRhythm, zone(), nextPolicy);
    if (!r.ok) { setRhythm(was.rhythm); setPolicy(was.policy); showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    await onChanged();
  };
  const pickTier = (a: HubAction, t: HubTier) => {
    setTierFor(null);
    if (!policy || policy[a] === t) return;
    haptics.selection();
    void saveHub(rhythm, { ...policy, [a]: t });
  };
  const freedomRows: FreedomRow[] = policy ? [
    ...(day ? [{ freedom: day, account: c.display_name, action: DAY_GRANT_WORDS.action, key: "day", onTap: () => setDayOpen(true) }] : []),
    ...(build ? [{ freedom: build, account: c.display_name, action: BUILD_GRANT_WORDS.action, key: "build", onTap: () => setBuildOpen(true) }] : []),
    ...ACTIONS.map((a) => ({ freedom: policy[a], account: c.display_name, action: ACTION_WORDS[a], key: a, onTap: () => setTierFor(a) })),
    ...NOT_OFFERED.map((n) => ({ freedom: "never" as const, account: NOT_OFFERED_ACCOUNT, action: n, key: n })),
  ] : [];
  const rows = waiting ? waitingRows(waiting) : [];
  const lastAt = hubAgent?.last_checkin_at ?? null;

  const pickMode = async (mode: AgentMode) => {
    if (mode === c.mode || revoked || busy || offline) return;
    haptics.selection();
    setBusy("mode");
    const r = await setMode(client, c, mode);
    setBusy(null);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    showToast({ message: `${MODE_LABEL[mode]} · ${modeSummary(mode).at(-1) ?? ""}` });
    await onChanged();
  };

  // WHAT STOPS, BEFORE IT STOPS (M093 "Connection > Preview loss of access > Revoke"; fine:60 "List permissions and revoke individually";
  // Dave, 22 December 2026: where a pick and the current app disagree, the pick wins). Turning one thing off is the tiers above; this is all of it.
  const [losing, setLosing] = useState(false);
  const lossLines: ChangeLine[] = [
    ...(policy ? ACTIONS.filter((a) => policy[a] !== "never").map((a) => ({ key: a, icon: LOSS_ICON[a], label: ACTION_WORDS[a], meta: TIER_WORDS[policy[a]] })) : []),
    ...c.grants.map((g) => ({ key: g.grant_id, icon: "project" as const, label: g.project_title ?? "Selected Records", meta: g.record_count === 1 ? "1 Shared Record" : `${g.record_count} Shared Records` })),
    ...(keyed ? [{ key: "key", icon: "key" as const, label: "Its Key", meta: "Stops Working at Once" }] : []),
    ...(rows.length > 0 ? [{ key: "waiting", icon: "hand" as const, label: WAITING_WORDS.head(c.display_name), meta: rows.length === 1 ? "1 Thing It Will Not Be Handed" : `${rows.length} Things It Will Not Be Handed` }] : []),
  ];
  const revoke = async () => {
    setLosing(false);
    if (revoked || busy || offline) return;
    setBusy("revoke");
    const r = await revokeAgent(client, c.id);
    setBusy(null);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    showToast({ message: `Revoked Access · ${c.display_name}` });
    await onChanged();
  };

  const makeKey = async () => {
    setReplaceAsk(false);
    if (revoked || busy || offline) { if (offline) showToast({ error: true, message: COMMAND_LINES.UNAVAILABLE }); return; }
    setBusy("key");
    const key = makeAgentKey();
    const r = await connectWithKey(client, c.id, await agentKeyHash(key));
    setBusy(null);
    if (!r.ok) { showToast({ error: true, message: COMMAND_LINES[r.code] }); return; }
    haptics.selection();
    setShownKey(key);
  };
  const keyDone = () => { setShownKey(null); void onChanged(); };

  // DIMMED, STILL TAPPABLE (2026-10-04; shared/SheetBar's rule: the tap is what
  // surfaces the missing thing). The row was natively disabled while its onClick
  // opened with the "Pick a Project First" toast, which a disabled button never
  // fires, so a new assistant (no project yet) showed a grey row that did
  // nothing and said nothing. The same went for AI off and for offline.
  const previewWhy = revoked ? PREVIEW_REVOKED : adminOff ? ADMIN_OFF : !aiAllowed ? PREVIEW_AI_OFF : offline ? PREVIEW_OFFLINE : !projectId ? PICK_PROJECT_FIRST : null;

  return (
    <div className="screen ruled hub">
      <PageHeader title={c.display_name} lead="What this assistant can see and do is set by you." back={HUB_TITLE} onBack={onBack} />

      <div className="sh2 sh2-quiet"><span className="t">Status</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        <div className="row"><div className="row-grow"><div className="conn-name">{STATUS_WORD[c.status] ?? c.status}</div>
          <HubFacts facts={statusFacts(c)} /></div></div>
        {/* row-tap: the row forwards to its own menu, which is the control */}
        <Menu icon="project" label="Project" meta="One Project, No Access to Your Whole Life" value={projectId} word={project?.title ?? "None"} ariaLabel="Project"
          options={projects.map((p) => ({ value: p.id, label: p.title }))} onPick={(k) => setProjectId(k)} off={revoked} />
      </div></div>

      <div className="sh2 sh2-quiet"><span className="t">Mode</span></div>
      <div className="pad-x"><div className="card list-card-ruled" role="radiogroup" aria-label="Mode">
        {MODES.map((m) => (
          <div key={m} className="row set-row" role="radio" aria-checked={c.mode === m} aria-disabled={revoked || offline || undefined} tabIndex={0}
            onClick={() => void pickMode(m)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); void pickMode(m); } }}>
            <div className="row-grow">
              <div className="conn-name">{MODE_LABEL[m]}</div>
              <HubFacts facts={[{ text: modeCeiling(m) }]} />
            </div>
            <div className={"radio" + (c.mode === m ? " on" : "")} />
          </div>
        ))}
      </div></div>
      <Foot>{modeSummary(MODES[0]!).at(-1)}</Foot>

      {!revoked && hubOpen && hubAgent && policy && <>
        <div className="sh2 sh2-quiet"><span className="t">{CHECKIN_WORDS.head}</span></div>
        <div className="pad-x"><div className="card list-card-ruled">
          <div className="row"><div className="row-grow">
            <div className="conn-name">{lastAt ? CHECKIN_WORDS.last : CHECKIN_WORDS.never}</div>
            <HubFacts facts={[
              lastAt && { text: momentFacts(lastAt).join(" "), tone: "date" },
              hubAgent.late ? { text: CHECKIN_WORDS.late, tone: "warn" } : hubAgent.next_due_at && { text: CHECKIN_WORDS.next(momentFacts(hubAgent.next_due_at).join(" ")), tone: "date" },
            ]} />
          </div></div>
          <Menu icon="sync" label={CHECKIN_WORDS.rhythm} value={rhythm.every} word={RHYTHM_WORDS[rhythm.every]} off={offline}
            options={(Object.keys(RHYTHM_WORDS) as Rhythm["every"][]).map((k) => ({ value: k, label: RHYTHM_WORDS[k] }))}
            onPick={(k) => void saveHub(withEvery(rhythm, k as Rhythm["every"]), policy)} />
          {rhythm.every === "week" && <Menu icon="calendar" label={CHECKIN_WORDS.day} value={String(rhythm.day)} word={DAY_WORDS[rhythm.day]} off={offline}
            options={DAY_WORDS.map((d, i) => ({ value: String(i), label: d }))}
            onPick={(k) => void saveHub({ ...rhythm, day: Number(k) }, policy)} />}
          {(rhythm.every === "day" || rhythm.every === "week") && <Menu icon="clock" label={CHECKIN_WORDS.clock} value={rhythm.at} word={clockWords(rhythm.at)} off={offline}
            options={HALF_HOURS.map((h) => ({ value: h, label: clockWords(h) }))}
            onPick={(k) => void saveHub({ ...rhythm, at: k }, policy)} />}
          {quiet.live && <Menu icon="bell" label={QUIET_WORDS.label} meta={QUIET_WORDS.meta} value={quiet.quiet.has(c.id) ? "quiet" : "buzz"} word={quiet.quiet.has(c.id) ? QUIET_WORDS.quiet : QUIET_WORDS.buzz} off={offline}
            options={[{ value: "buzz", label: QUIET_WORDS.buzz }, { value: "quiet", label: QUIET_WORDS.quiet }]} onPick={pickQuiet} />}
        </div></div>
        <Foot>{CHECKIN_WORDS.foot}</Foot>

        <div className="sh2 sh2-quiet"><span className="t">{TIERS_HEAD}</span></div>
        <div className="pad-x"><ByFreedom rows={freedomRows} /></div>
        <Foot>{TIERS_FOOT}</Foot>

        {day === "free" && checks.length > 0 && <>
          <div className="sh2 sh2-quiet"><span className="t">{DAY_GRANT_WORDS.checksHead}</span></div>
          <div className="pad-x"><div className="card list-card-ruled">
            {checks.map((line, i) => <div className="row" key={i}><KindGlyph kind="assistant" /><div className="row-grow"><div className="conn-name">{line}</div></div></div>)}
          </div></div>
          <Foot>{DAY_GRANT_WORDS.checksFoot(c.display_name)}</Foot>
        </>}

        <div className="sh2 sh2-quiet"><span className="t">{WAITING_WORDS.head(c.display_name)}</span></div>
        <div className="pad-x"><div className="card list-card-ruled">
          {rows.length === 0 && <div className="row"><div className="conn-name">{WAITING_WORDS.none}</div></div>}
          {rows.map((r) => (
            <div className="row" key={r.key}><KindGlyph kind="assistant" /><div className="row-grow">
              <div className="conn-name">{r.title}</div>
              <HubFacts facts={[{ text: r.fact }]} />
            </div></div>
          ))}
        </div></div>
        <Foot>{WAITING_WORDS.foot(c.display_name)}</Foot>
      </>}
      {!revoked && !hubOpen && <Foot>{HUB_CLOSED}</Foot>}

      <div className="sh2 sh2-quiet"><span className="t">What's Shared</span></div>
      <div className="pad-x"><div className="card list-card-ruled">
        {c.grants.length === 0 && <div className="row"><div className="conn-name">{NOTHING_SHARED}</div></div>}
        {c.grants.map((g) => (
          <div className="row" key={g.grant_id}>
            <KindGlyph kind="assistant" />
            <div className="row-grow">
              <div className="conn-name">{g.project_title ?? "Selected Records"}</div>
              <HubFacts facts={grantFacts(g)} />
            </div>
          </div>
        ))}
      </div></div>

      {/* THE AGENT'S OWN VERBS STAND UNDER IT (Dave 2026-10-05, rule 12: an action never sits alone in a box, and none sits
          inside a card). Preview Shared Context is dimmed and still tappable while it cannot act, and the tap says why
          (2026-10-04). It could not be the What's Shared head's capsule: the title lost its words to an ellipsis. */}
      <div className="hub-acts">
        <button type="button" className={"row-act" + (previewWhy ? " dim" : "")} aria-disabled={previewWhy ? true : undefined}
          onClick={() => { if (previewWhy) { showToast({ message: previewWhy }); return; } onPreview(c.id, projectId); }}>{PREVIEW_CONTEXT}</button>
        {!revoked && <button type="button" className="row-act" disabled={busy === "key" || offline}
          onClick={() => { if (keyed) setReplaceAsk(true); else void makeKey(); }}>{busy === "key" ? "Connecting…" : keyed ? KEY_REPLACE : KEY_MAKE}</button>}
        <button className="row-act hub-danger" disabled={revoked || busy === "revoke" || offline} onClick={() => setLosing(true)}>{busy === "revoke" ? "Revoking…" : REVOKE}</button>
      </div>
      <Foot>{REVOKE_NOTE}</Foot>
      <div className="screen-foot" />
      {losing && <ChangeSheet title={REVOKE} about={c.display_name} verb="Revoke" note={REVOKE_NOTE} onCancel={() => setLosing(false)} onConfirm={() => void revoke()}
        lines={lossLines.length > 0 ? lossLines : [{ key: "all", icon: "link", label: "Its Connection to HAiGEN", meta: "Nothing Is Shared With It Now" }]} />}
      {shownKey && <KeySheet name={c.display_name} agentKey={shownKey} onDone={keyDone} />}
      {replaceAsk && <ReplaceKeySheet name={c.display_name} busy={busy === "key"} onCancel={() => setReplaceAsk(false)} onSave={() => void makeKey()} />}
      {dayOpen && day && <OptionsSheet title={DAY_GRANT_WORDS.action} onClose={() => setDayOpen(false)}
        rows={(["free", "never"] as const).map((t) => ({ key: t, icon: TIER_ICON[t], label: TIER_WORDS[t], value: day === t ? "Chosen" : undefined, onClick: () => pickDay(t) }))} />}
      {buildOpen && build && <OptionsSheet title={BUILD_GRANT_WORDS.action} onClose={() => setBuildOpen(false)}
        rows={(["free", "ask", "never"] as const).map((t) => ({ key: t, icon: TIER_ICON[t], label: TIER_WORDS[t], value: build === t ? "Chosen" : undefined, onClick: () => pickBuild(t) }))} />}
      {tierFor && policy && <OptionsSheet title={ACTION_WORDS[tierFor]} onClose={() => setTierFor(null)}
        rows={TIERS_FOR[tierFor].map((t) => ({ key: t, icon: TIER_ICON[t], label: TIER_WORDS[t], value: policy[tierFor] === t ? "Chosen" : undefined, onClick: () => pickTier(tierFor, t) }))} />}
    </div>
  );
}
