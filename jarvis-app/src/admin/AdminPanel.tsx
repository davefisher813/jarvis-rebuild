import { KindGlyph } from "../shared/anatomy";
import { Fragment, useEffect, useState } from "react";
import { ShieldAlert } from "../shared/icons";
import { formatUSD } from "../ai/tokenLog";
import type { AdminService, AdminUser, AdminUsage, AdminBilling, AdminFeedbackItem } from "./AdminService";
import { pct, type AdminMetrics } from "./adminMetrics";
import { ERROR_TOP, ERROR_WINDOW, type AdminErrorGroup } from "./adminErrors";
import type { AdminConnections } from "./adminConnections";
import { pressable } from "../shared/pressable";
import { Switch, Head, Card, Row } from "../settings/kit";
import { FormSheet, Group, Row as SheetRow } from "../shared/FormSheet";
import ChangeSheet, { type ChangeLine } from "../shared/ChangeSheet";
import { Calendar, Link2, User, Wallet } from "../shared/icons";
import { lineCase } from "../shared/casing";
import SkeletonRows from "../shared/SkeletonRows";
import type { AdminProbe } from "./useIsAdmin";
import LargeTitleNav from "../shared/LargeTitleNav";
import type { LineIcon } from "../shared/lineIcons";
import type { ReactNode } from "react";

function platformLabel(p: string): string {
  return p === "ios" ? "iOS" : p === "web" ? "Web" : "Other";
}

// THE PAGE WEARS THE SIGNED LOOK (D3 A, D4 A, D5 B; moved 29 December 2026, it was debt in core/exceptions.ts). It opens with its name
// large and one sentence, under the app's own bar with the one Back; every section is the kit's head; every count and every account is a
// plain line with a small icon, on the page and not in a box. What it loads, writes and asks first did not change.
/** The page's one sentence: what an admin comes here to see. */
const LEAD = "Who uses HAiGEN, what it costs and what has gone wrong.";

function Page({ lead, onBack, children }: { lead: string; onBack?: () => void; children?: ReactNode }) {
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Admin" lead={lead} back="More" onBack={() => onBack?.()} />
      {children}
      <div className="screen-foot" />
    </div>
  );
}

/** One count: its name at the left, the number in ink at the right. A number with no state is ink, never the row's grey (§AM). */
function Stat({ icon, label, value }: { icon: LineIcon; label: string; value: ReactNode }) {
  return <Row icon={icon} label={label} value={<span className="fact"><b>{value}</b></span>} />;
}

// The master-account panel. Gated by isAdmin for UX; the real boundary is the
// server (privileged endpoint + RLS). When the source is unavailable (no server
// yet) each section says so honestly rather than inventing numbers.
export default function AdminPanel({ isAdmin, probe, onRecheck, source, onBack }: {
  isAdmin: boolean;
  /** What the server's admin check has said so far. Omitted means it has answered: isAdmin is the answer. */
  probe?: AdminProbe;
  onRecheck?: () => void;
  source: AdminService;
  onBack?: () => void;
}) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usage, setUsage] = useState<AdminUsage | null>(null);
  const [billing, setBilling] = useState<AdminBilling | null>(null);
  // UP-LAUNCH-16 (2026-09-05): what testers wrote. Loaded beside the rest but
  // tolerated separately: an older deploy has no /api/admin/feedback, and one
  // missing section must not blank the whole panel.
  const [feedback, setFeedback] = useState<AdminFeedbackItem[] | null>(null);
  // UP-LAUNCH-17 (2026-09-05): the launch numbers, loaded the same tolerant
  // way as Feedback so an older deploy without the endpoint says so instead
  // of blanking the panel.
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  // 2026-10-05: what crashed, grouped by fingerprint. Loaded the same tolerant
  // way: a deploy without the endpoint, or without the client_error table, says
  // so in the section and leaves every other section alone.
  const [errors, setErrors] = useState<AdminErrorGroup[] | null>(null);
  // Foundation Fix Spec 3 (2026-10-07): sign-in health, loaded the same tolerant way.
  const [connections, setConnections] = useState<AdminConnections | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Row tap (Dave 2026-09-15, "I want all rows clickable"; 2026-10-05, locked: no pill on a row, the tap opens the
  // row's sheet and the sheet holds every action). A user row's one verb locks someone out, so it is NOT a swipe: it
  // sits behind a tap and a sheet, where it cannot be done by a stray thumb. The sheet is the account's details too.
  const [openUser, setOpenUser] = useState<string | null>(null);
  // THE ACCOUNT IS NAMED BEFORE IT CHANGES (fine:97 "Preview affected accounts and confirm"; Dave, 22 December 2026: where a pick and the
  // current app disagree, the pick wins). Both changes here land on somebody else's account, so both ask on a sheet with its address on it.
  const [asking, setAsking] = useState<{ user: AdminUser; what: "status" | "ai" } | null>(null);
  const sheetUser = users.find((u) => u.id === openUser);

  useEffect(() => {
    if (!isAdmin || !source.available) return;
    let on = true;
    (async () => {
      try {
        const [u, us, b] = await Promise.all([source.listUsers(), source.usage(), source.billing()]);
        if (!on) return;
        setUsers(u); setUsage(us); setBilling(b);
        try {
          const f = await source.feedback();
          if (on) setFeedback(f);
        } catch { /* the section says so for itself */ }
        try {
          const m = await source.metrics();
          if (on) setMetrics(m);
        } catch { /* the section says so for itself */ }
        try {
          const e = await source.errors();
          if (on) setErrors(e);
        } catch { /* the section says so for itself */ }
        try {
          const c = await source.connections?.();
          if (on && c) setConnections(c);
        } catch { /* the section says so for itself */ }
      } catch (e) {
        if (on) setError((e as Error).message || "Could Not Load Admin Data");
      }
    })();
    return () => { on = false; };
  }, [isAdmin, source]);

  // PLUMB-F-21 (2026-09-05): the row flipped, the write failed, the error
  // line appeared, and the row still read the way the failed write meant to
  // leave it. On this screen that reads as an account that has been disabled
  // and has not been.
  const toggle = async (u: AdminUser) => {
    const next = u.status === "active" ? "disabled" : "active";
    const was = u.status;
    setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, status: next } : x)));
    try {
      await source.setUserStatus(u.id, next);
    } catch (e) {
      setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, status: was } : x)));
      setError((e as Error).message || "Action Failed");
    }
  };

  // THE ADMIN SWITCH FOR AI (Dave 2026-09-30): same shape as the row above, the
  // row flips first and goes back if the write fails, so the panel never says an
  // account has AI when the server did not save it.
  const toggleAi = async (u: AdminUser) => {
    const next = !u.aiAllowed;
    setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, aiAllowed: next } : x)));
    try {
      await source.setUserAiAllowed(u.id, next);
    } catch (e) {
      setUsers((xs) => xs.map((x) => (x.id === u.id ? { ...x, aiAllowed: !next } : x)));
      setError((e as Error).message || "Action Failed");
    }
  };

  // Slice 09 QA (2026-10-04): the door opens for everyone now, so the screen
  // has to tell "still asking" and "could not ask" apart from a real no.
  if (!isAdmin && probe === "checking") {
    return <Page lead="Checking your access…" onBack={onBack}><SkeletonRows rows={3} /></Page>;
  }

  if (!isAdmin && probe === "error") {
    return (
      <Page lead={LEAD} onBack={onBack}>
        <div className="empty-state">
          <div className="empty-icon"><ShieldAlert className="ic" /></div>
          <div className="empty-title">Couldn't Check Access</div>
          <div className="empty-sub">The Admin Server Did Not Answer</div>
          <button className="btn btn-secondary" onClick={onRecheck}>Try Again</button>
        </div>
      </Page>
    );
  }

  if (!isAdmin) {
    return (
      <Page lead={LEAD} onBack={onBack}>
        <div className="empty-state">
          <div className="empty-icon"><ShieldAlert className="ic" /></div>
          <div className="empty-title">Not Authorized</div>
          <div className="empty-sub">Master Account Only</div>
        </div>
      </Page>
    );
  }

  // A section with nothing to draw says why on the page, under its own head, never in a box.
  const serverNote = (
    <div className="empty-state empty-compact">
      <div className="empty-title">Live Data Needs the Admin Server</div>
      <div className="empty-sub">Usage + Billing · Wired at Launch</div>
    </div>
  );

  return (
    <Page lead={LEAD} onBack={onBack}>
      {source.sample && <div className="pad-x"><div className="adm-banner">Sample Data, for Layout Preview Only</div></div>}
      {error && <div className="pad-x conn-error">{error}</div>}

      {/* SECTION HEADS ARE .sh2 (§AM F7, 2026-10-05): this screen drew them as a
          .grp eyebrow, a second head style the catalog does not have. */}
      <Head label="Usage" />
      {!source.available ? serverNote : (
        <Card>
          <Stat icon="everyone" label="Users" value={usage?.totalUsers ?? "-"} />
          <Stat icon="check" label="Active" value={usage?.activeUsers ?? "-"} />
          <Stat icon="add" label="Signups 7d" value={usage?.signups7d ?? "-"} />
          <Stat icon="ai" label="AI Calls 30d" value={usage?.aiCalls30d ?? "-"} />
          {/* UP-PLAT-04 (2026-09-06): the bill, not just the call count. A
              dash when nothing was measured or a model in the window has no
              price: an unpriced estimate is not an estimate. */}
          <Stat icon="money" label="AI Cost 30d" value={usage?.aiCost30d != null ? formatUSD(usage.aiCost30d) : "-"} />
        </Card>
      )}

      {/* Per account, biggest first, only accounts that ran something, so a
          runaway is visible the day it starts instead of at the invoice. An
          empty list means nobody spent anything, which is why there is no
          row rather than a column of zeros. */}
      {source.available && !!usage?.spend?.length && (
        <>
          <Head label="AI Spend 30d" />
          <Card>
            {usage.spend.map((s) => (
              <div className="row" key={s.id}>
                <KindGlyph kind="money" />
                <div className="row-grow">
                  <div className="conn-name">{s.email}</div>
                  {/* §AM: the call count is the row's one grey. A cost is a
                      number with no state, so it is white; a model the price
                      table does not know needs the admin to add it, so it is
                      amber, on the facts line rather than in the value slot. */}
                  <div className="facts">
                    <span className="fact">{`${s.calls} ${s.calls === 1 ? "Call" : "Calls"}`}</span>
                    {s.usd == null && <span className="fact warn">Not Priced</span>}
                  </div>
                </div>
                {s.usd != null && <span className="money-amt">{formatUSD(s.usd)}</span>}
              </div>
            ))}
          </Card>
        </>
      )}

      <Head label="Billing" />
      {!source.available ? serverNote : (
        <Card>
          <Stat icon="money" label="MRR" value={billing ? "$" + billing.mrr : "-"} />
          <Stat icon="receipt" label="Subscribers" value={billing?.activeSubs ?? "-"} />
          <Stat icon="timer" label="Trialing" value={billing?.trialing ?? "-"} />
        </Card>
      )}

      {/* UP-LAUNCH-17: the three questions the milestones are written in,
          answered from rows this app already writes. Every one of them is a
          dash rather than a zero when there is nobody to count yet: an
          invented number here is a decision made on a lie. */}
      <Head label="Metrics" />
      {!source.available ? serverNote : metrics === null ? (
        <div className="empty-state empty-compact">
          <div className="empty-title">Metrics Are Not Loaded</div>
          <div className="empty-sub">This Deploy Has No Metrics Endpoint Yet</div>
        </div>
      ) : (
        <>
          <Card>
            <Stat icon="check" label="Finished Onboarding" value={pct(metrics.onboardingRate)} />
            <Stat icon="calendar" label="Active This Week" value={metrics.weeklyActive} />
            <Stat icon="redo" label={"Came Back Next Day" + (metrics.d1Basis ? " (" + metrics.d1Basis + ")" : "")} value={pct(metrics.d1)} />
            <Stat icon="history" label={"Came Back Day 7" + (metrics.d7Basis ? " (" + metrics.d7Basis + ")" : "")} value={pct(metrics.d7)} />
            <Stat icon="ai" label="AI Calls per Active" value={metrics.aiCallsPerActive ?? "-"} />
            <Stat icon="add" label="Signups 7d" value={metrics.signups7d} />
            {/* The funnel behind "Finished onboarding", one number per line,
                the way every other count on this screen is drawn. */}
            <Stat icon="play" label="Started Intake" value={metrics.funnel.started} />
            <Stat icon="check" label="Finished Intake" value={metrics.funnel.finished} />
            <Stat icon="off" label="Skipped Intake" value={metrics.funnel.skipped} />
          </Card>
          {metrics.truncated && (
            <div className="pad-x"><div className="list-floor">History Too Long, Return Numbers Withheld</div></div>
          )}
        </>
      )}

      <Head label="Feedback" count={feedback?.length || undefined} />
      {!source.available ? serverNote : feedback === null ? (
        <div className="empty-state empty-compact">
          <div className="empty-title">Feedback Is Not Loaded</div>
          <div className="empty-sub">This Deploy Has No Feedback Endpoint Yet</div>
        </div>
      ) : feedback.length === 0 ? (
        <div className="empty-state empty-compact"><div className="empty-title">Nothing Sent Yet</div><div className="empty-sub">What People Send From Support Shows Here</div></div>
      ) : (
        <Card>
          {feedback.map((f) => {
            // The parts come NAMED (2026-09-26). They were one list read by
            // position, build first, and a report with no build drew its
            // template as the white build number.
            const { build, from } = f.meta;
            return (
              <div className="row" key={f.id}>
                <KindGlyph kind="note" />
                <div className="row-grow">
                  <div className="conn-name adm-feedback">{f.text}</div>
                  {/* §AK/§AM: one grey on the line. The build number is a
                      number with no state that is scanned for (which deploy
                      a report predates), so it is white. An attached crash
                      is red and comes before the context so the ellipsis
                      never takes it. Template and device read as one fact,
                      who sent it from where, and that is the row's one grey.
                      The stylesheet draws the separators; no string carries
                      one (F3). A row with none of these shows no line. */}
                  {(build || f.lastError || from.length > 0) && (
                    <div className="facts">
                      {build && <span className="fact"><b>{build}</b></span>}
                      {f.lastError && <span className="fact red">Last Error</span>}
                      {from.length > 0 && <span className="fact">{lineCase(from.join(" on "))}</span>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      )}
      {feedback !== null && feedback.length >= 50 && (
        <div className="pad-x"><div className="list-floor">Showing the Newest 50</div></div>
      )}

      {/* 2026-10-05: crashes, so a real failure on a phone is something an
          admin can read instead of a line in a log that is gone by morning.
          One row per bug, not per report: the count is how many times the
          newest 200 reports hit it. The count is the row's red fact (a crash
          is a state), the platform and the build are what you scan for, and
          the date of the last one is the neutral date. Only the top of the
          list is drawn; the SQL editor has the rest and the stacks. */}
      <Head label="Errors" count={errors?.length || undefined} />
      {!source.available ? serverNote : errors === null ? (
        <div className="empty-state empty-compact">
          <div className="empty-title">Errors Are Not Loaded</div>
          <div className="empty-sub">This deploy has no errors endpoint yet</div>
        </div>
      ) : errors.length === 0 ? (
        <div className="empty-state empty-compact"><div className="empty-title">No Crashes Yet</div><div className="empty-sub">A Crash Shows Here With Its Platform and Date</div></div>
      ) : (
        <Card>
          {errors.slice(0, ERROR_TOP).map((g) => (
            <div className="row" key={g.fingerprint}>
              <KindGlyph kind="insight" />
              <div className="row-grow">
                <div className="conn-name adm-feedback">{g.name}{g.message ? ": " + g.message : ""}</div>
                <div className="facts">
                  <span className="fact red">{g.count} {g.count === 1 ? "Time" : "Times"}</span>
                  <span className="fact">{platformLabel(g.platform)}</span>
                  {g.build && <span className="fact"><b>{g.build}</b></span>}
                  <span className="fact date">Last {g.lastSeen.slice(0, 10)}</span>
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}
      {errors !== null && errors.length > ERROR_TOP && (
        <div className="pad-x"><div className="list-floor">Showing the top {ERROR_TOP} of {errors.length}</div></div>
      )}
      {errors !== null && errors.length > 0 && (
        <div className="pad-x"><div className="list-floor">Counts are from the newest {ERROR_WINDOW} reports</div></div>
      )}

      {/* Foundation Fix Spec 3 (2026-10-07): the connection-health line. One line of totals, then one row per sign-in that
          is not healthy: a lost grant first, with its incident ID (the one in the error sink and on the person's
          notification), then one that is only failing. A healthy account is a count, never a row. */}
      <Head label="Connections" count={connections?.rows.length || undefined} />
      {!source.available ? serverNote : connections === null ? (
        <div className="empty-state empty-compact">
          <div className="empty-title">Connections Are Not Loaded</div>
          <div className="empty-sub">This Deploy Has No Connections Endpoint Yet</div>
        </div>
      ) : (
        <Card>
          <Row icon="link" label={`${connections.healthy} of ${connections.total} ${connections.total === 1 ? "Sign-In" : "Sign-Ins"} Healthy`} />
          {connections.rows.map((c) => (
            <div className="row" key={c.email}>
              <KindGlyph kind="mail" />
              <div className="row-grow">
                <div className="conn-name adm-feedback">{c.email}</div>
                <div className="facts">
                  <span className="fact red">{c.kind === "auth" ? "Needs Reconnecting" : `${c.failures} Failures`}</span>
                  {c.incident && <span className="fact"><b>{c.incident}</b></span>}
                  {c.code && <span className="fact">{c.code}</span>}
                  {c.since && <span className="fact date">{c.kind === "auth" ? "Since" : "Last Good"} {c.since.slice(0, 10)}</span>}
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}

      <Head label="Users" count={users.length || undefined} />
      {!source.available ? serverNote : users.length === 0 ? (
        <div className="empty-state empty-compact"><div className="empty-title">No Users Yet</div><div className="empty-sub">Each Account Shows Here Once It Signs Up</div></div>
      ) : (
        <Card>
          {users.map((u) => (
            <Fragment key={u.id}>
            <div className="row" {...pressable(() => setOpenUser(u.id))}>
              <KindGlyph kind="person" />
              <div className="row-grow">
                <div className="conn-name">{u.email}{u.role === "admin" && <span className="adm-role">admin</span>}</div>
                {/* §AK/§AM: the plan is the row's one grey. The join date and
                    the account id (what an admin looks a user up by) are in the
                    row's sheet, with Disable or Enable: the row says only what
                    it is, and a tap says the rest. The status is not repeated
                    here either. */}
                <div className="facts">
                  <span className="fact">{lineCase(u.plan)}</span>
                </div>
              </div>
              <div className="chev" />
            </div>
            {/* 2026-10-05 (the catalog gate): the meta line was "On · a@b.com", a
                middle dot typed into a meta string (§AM F3), the account's email
                again right under the row that already names it, and "On" beside a
                switch that says on. A row with nothing to say shows nothing; the
                switch's own name still carries the email for a screen reader. */}
            <Switch icon="ai" label="AI Allowed" on={u.aiAllowed} onToggle={() => setAsking({ user: u, what: "ai" })} ariaLabel={`AI allowed for ${u.email}`} />
            </Fragment>
          ))}
        </Card>
      )}
      {sheetUser && (
        <FormSheet title="Account" onCancel={() => setOpenUser(null)} onSave={() => setOpenUser(null)} saveLabel="Done">
          <Group label={sheetUser.email}>
            <SheetRow tone="blue" glyph={<User className="ic" />} label="Status"><span className="bill-val">{lineCase(sheetUser.status)}</span></SheetRow>
            <SheetRow tone="green" glyph={<Wallet className="ic" />} label="Plan"><span className="bill-val">{lineCase(sheetUser.plan)}</span></SheetRow>
            <SheetRow tone="orange" glyph={<Calendar className="ic" />} label="Joined"><span className="bill-val">{sheetUser.createdAt.slice(0, 10)}</span></SheetRow>
            <SheetRow tone="indigo" glyph={<Link2 className="ic" />} label="Account Id"><span className="bill-val">{sheetUser.id}</span></SheetRow>
          </Group>
          {/* THE ROW'S ONE VERB, in its sheet (Dave 2026-10-05): Disable, or Enable once it is disabled. */}
          <Group className="xs-actions">
            <SheetRow label={sheetUser.status === "active" ? "Disable Account" : "Enable Account"} onClick={() => { const u = sheetUser; setOpenUser(null); setAsking({ user: u, what: "status" }); }} />
          </Group>
        </FormSheet>
      )}
      {asking && <ChangeSheet {...adminChange(asking.user, asking.what)} about={asking.user.email} onCancel={() => setAsking(null)}
        onConfirm={() => { const { user, what } = asking; setAsking(null); void (what === "ai" ? toggleAi(user) : toggle(user)); }} />}
    </Page>
  );
}

/** What this change does to that account, in words, for the sheet that asks. */
export function adminChange(u: AdminUser, what: "status" | "ai"): { title: string; verb: string; lines: ChangeLine[] } {
  if (what === "ai") return u.aiAllowed
    ? { title: "Turn AI Off", verb: "Turn Off", lines: [{ key: "ai", icon: "ai", label: "AI Stops on This Account", meta: "They Cannot Turn It Back On" }, { key: "rest", icon: "database", label: "Everything Else Stays", meta: "Their Records and Sign-In Do Not Change" }] }
    : { title: "Turn AI On", verb: "Turn On", lines: [{ key: "ai", icon: "ai", label: "AI Is Allowed on This Account", meta: "Their Own AI Setting Decides the Rest" }] };
  return u.status === "active"
    ? { title: "Disable Account", verb: "Disable", lines: [{ key: "in", icon: "lock", label: "They Cannot Sign In", meta: "Until an Admin Enables the Account" }, { key: "rest", icon: "database", label: "Their Records Stay", meta: "Nothing Is Deleted" }] }
    : { title: "Enable Account", verb: "Enable", lines: [{ key: "in", icon: "key", label: "They Can Sign In Again", meta: "With Everything They Had" }] };
}
