// @vitest-environment jsdom
// WHERE A PIECE OF WORK STANDS, AND ITS PROOF (the agent layer, Phase 4, migration 0077). Astra's step 4: the software stages and the
// scheduling stages tracked separately. Dave's balance rule: a row says one thing; the stages are one tap away. Astra's addition: a
// failure is never buried. These hold the words a row says, that his approval puts the work in Waiting on You, that a failure leads in
// the warn colour, the rare earned line, and what his tap on the proof sheet sends.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import WorkSection, { WORK_WORDS } from "./WorkSection";
import HubFlow from "./HubFlow";
import StageSheet from "./StageSheet";
import { NotesProvider } from "../data/NotesProvider";
import { APPROVED_BY_TAP, nextStage, hisStage, trackFact, waitsOnHim, trackProgress } from "./stages";
import { tracksFor, type ContinuityOverview, type HubOverview, type RpcClient, type StageRecord, type TrackState, type VerifiedWork, type WorkItem } from "./hubClient";

afterEach(cleanup);
const NOW = new Date().toISOString();

const item = (over: Partial<WorkItem> = {}): WorkItem => ({
  id: "w1", title: "the agenda page", goal: "Ship the agenda page.", status: "in_progress", next_owner: "Alfred", waiting_on: null,
  due_at: null, safe_next: null, held: false, blocked_by: [], uncertain: null, updated_at: NOW, ...over,
});
const rec = (stage: StageRecord["stage"], over: Partial<StageRecord> = {}): StageRecord => ({ stage, outcome: "reached", evidence: `${stage} proof`, evidence_ref: null, by: "Astra", at: NOW, ...over });
const sw = (over: Partial<TrackState> = {}): TrackState => ({ track: "software", reached: null, reached_at: null, last: "verified", complete: false, failed: null, stages: [], ...over });
const board = (over: Partial<ContinuityOverview> = {}): ContinuityOverview => ({ items: [], holds: [], rulings: [], ...over });

describe("a track in words", () => {
  it("names the next stage, his own stage, and the one fact a row says", () => {
    expect(nextStage(sw())).toBe("approved");
    expect(waitsOnHim(sw())).toBe(true);
    const live = sw({ reached: "deployed", stages: [rec("approved"), rec("implemented"), rec("tested"), rec("merged"), rec("deployed")] });
    expect(nextStage(live)).toBe("verified");
    expect(hisStage(live)).toBe("verified");
    expect(waitsOnHim(live)).toBe(false);
    expect(trackFact(live)).toEqual({ text: "Live" });
    expect(nextStage(sw({ reached: "verified", complete: true }))).toBeNull();
    const cal: TrackState = { track: "schedule", reached: "written", reached_at: NOW, last: "read_back", complete: false, failed: null, stages: [] };
    expect(hisStage(cal)).toBe("read_back");
    expect(trackFact(cal)).toEqual({ text: "On the Calendar" });
    expect(trackFact(sw({ reached: "implemented", failed: { stage: "tested", evidence: "two failing", by: "CI", at: NOW } }))).toEqual({ text: "Tests Failed", tone: "warn" });
  });
});

describe("the scoreboard carries the stages", () => {
  it("a track waiting on his approval puts the work in Waiting on You", () => {
    render(<WorkSection work={board({ items: [item()], stages: { w1: [sw()] } })} />);
    expect([...document.querySelectorAll(".sh2 .t")].map((e) => e.textContent)).toEqual([WORK_WORDS.yours]);
  });

  it("a failure leads in the warn colour with what failed and its own words, and the row opens to the proof", () => {
    let opened: string | null = null;
    const t = sw({ reached: "implemented", failed: { stage: "tested", evidence: "two tests failing on the agenda", by: "CI", at: NOW } });
    render(<WorkSection work={board({ items: [item()], stages: { w1: [t] } })} onOpenWork={(w) => { opened = w.id; }} />);
    const line = screen.getByText("Tests Failed: Two Tests Failing on the Agenda");
    expect(line.className).toContain("warn");
    fireEvent.click(screen.getByText("The Agenda Page"));
    expect(opened).toBe("w1");
  });

  it("the earned line is rare: drawn at three verified this week, not at two", () => {
    const v = (id: string): VerifiedWork => ({ work_item_id: id, title: id, track: "software", stage: "verified", evidence: "x", evidence_ref: null, by: "Alfred", at: NOW });
    const { rerender } = render(<WorkSection work={board({ items: [item()], verified: [v("a"), v("b")] })} />);
    expect(screen.queryByText(WORK_WORDS.earned(2))).toBeNull();
    rerender(<WorkSection work={board({ items: [item()], verified: [v("a"), v("b"), v("c")] })} />);
    expect(screen.getByText("3 Pieces of Work Verified This Week")).toBeInTheDocument();
  });
});

describe("the proof sheet", () => {
  const overview: HubOverview = { ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] };
  function rig(t: TrackState) {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const table: Record<string, (a: Record<string, unknown>) => unknown> = {
      hub_overview: () => overview,
      decision_dependencies_check: () => ({ suggested: 0 }),
      continuity_overview: () => board({ items: [item()], stages: { w1: [t] } }),
      stage_record: (a) => ({ id: "s9", work_item_id: a.p_work, stages: [t] }),
    };
    const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args ?? {} }); const f = table[fn]; return f ? { data: f(args ?? {}), error: null } : { data: null, error: { message: "no such function" } }; } };
    return { client, calls };
  }
  let n = 0;
  const mount = (client: RpcClient) => { n += 1; render(<NotesProvider userId={`stage-${n}-${Date.now()}`}><HubFlow onBack={() => {}} client={client} /></NotesProvider>); };
  const save = () => document.querySelector<HTMLButtonElement>(".sheet-bar-save")!;

  it("shows each stage with its proof and who gave it, and his It Works sends his words as the verified stage", async () => {
    const live = sw({ reached: "deployed", stages: [rec("approved", { by: "Dave" }), rec("implemented"), rec("tested"), rec("merged"), rec("deployed")] });
    const { client, calls } = rig(live);
    mount(client);
    fireEvent.click(await screen.findByText("The Agenda Page"));
    await waitFor(() => expect(save().textContent).toBe("It Works"));
    const sheet = document.querySelector(".form-sheet")!;
    expect(sheet.textContent).toContain("The Proof");
    expect(sheet.textContent).toContain("Live");
    expect(sheet.textContent).toContain("Deployed Proof");
    expect(sheet.textContent).toContain("By Astra");
    expect(save().className).toContain("dim");
    fireEvent.click(save());
    expect(calls.some((c) => c.fn === "stage_record")).toBe(false);
    fireEvent.change(screen.getByLabelText("Your words"), { target: { value: "opened it on my phone" } });
    fireEvent.click(save());
    await waitFor(() => expect(calls.some((c) => c.fn === "stage_record")).toBe(true));
    expect(calls.find((c) => c.fn === "stage_record")!.args).toEqual({ p_work: "w1", p_track: "software", p_stage: "verified", p_outcome: "reached", p_evidence: "opened it on my phone" });
  });

  it("a stage that is not his has nothing to give: the save only closes", async () => {
    const { client, calls } = rig(sw({ reached: "approved", stages: [rec("approved", { by: "Dave" })] }));
    mount(client);
    fireEvent.click(await screen.findByText("The Agenda Page"));
    await waitFor(() => expect(save().textContent).toBe("Done"));
    expect(screen.queryByLabelText("Your words")).toBeNull();
    fireEvent.click(save());
    expect(calls.some((c) => c.fn === "stage_record")).toBe(false);
  });

  // Found live on 27 December 2026: an assistant's Approved was refused unless it cited one of his direct rulings, and the sheet gave him
  // no Approve on a job with no step yet, so a build could never start its steps. His own hand starts them. The first fix offered that
  // Approve on EVERY open job with no step, so a job that was no build could be given a build's tracker (Dot's review, the same day).
  // Now a job says it is a build when it is opened (0102), and only such a job is his to start.
  const declared = (starts: "ask" | "free" | "never" = "ask") => tracksFor({ tracks: { w1: { track: "software", scope: null, starts } } }, "w1");

  it("a build with no step yet is his to approve with one tap, and the record says it was his tap", () => {
    const given: Array<[string, string, string]> = [];
    render(<StageSheet work={item()} tracks={declared()} onGive={(t, st, w) => { given.push([t, st, w]); }} onCancel={() => {}} />);
    expect(save().textContent).toBe("Approve");
    expect(save().className, "one tap: it is not dimmed for want of words").not.toContain("dim");
    fireEvent.click(save());
    expect(given).toEqual([["software", "approved", APPROVED_BY_TAP]]);
  });

  it("words he adds to his approval go as he wrote them", () => {
    const given: Array<[string, string, string]> = [];
    render(<StageSheet work={item()} tracks={declared()} onGive={(t, st, w) => { given.push([t, st, w]); }} onCancel={() => {}} />);
    fireEvent.change(screen.getByLabelText("Your words"), { target: { value: "go ahead" } });
    fireEvent.click(save());
    expect(given).toEqual([["software", "approved", "go ahead"]]);
  });

  it("a build with no step draws no empty section of steps", () => {
    render(<StageSheet work={item()} tracks={declared()} onGive={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".form-sheet")!.textContent).not.toContain("The Work");
    cleanup();
    render(<StageSheet work={item()} tracks={[sw({ reached: "approved", stages: [rec("approved", { by: "Dave" })] })]} onGive={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".form-sheet")!.textContent, "and a build with a step still lists it").toContain("The Work");
  });

  it("a job that never said it is a build has no Approve: nobody can hang a build's tracker on other work", () => {
    const given: unknown[] = [];
    render(<StageSheet work={item()} tracks={[]} onGive={(...a) => { given.push(a); }} onCancel={() => {}} />);
    expect(save().textContent).toBe("Done");
    expect(screen.queryByLabelText("Your words")).toBeNull();
    fireEvent.click(save());
    expect(given).toEqual([]);
  });

  it("a build the assistant starts itself is not his to approve", () => {
    render(<StageSheet work={item()} tracks={declared("free")} onGive={() => {}} onCancel={() => {}} />);
    expect(save().textContent).toBe("Done");
  });

  it("an approval the assistant gave itself under his switch says so on the stage", () => {
    const t = sw({ reached: "approved", stages: [rec("approved", { by: "Duet", evidence_ref: "standing" })] });
    render(<StageSheet work={item()} tracks={[t]} onGive={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".form-sheet")!.textContent).toContain("Free to Start Builds");
    cleanup();
    render(<StageSheet work={item()} tracks={[sw({ reached: "approved", stages: [rec("approved", { by: "Dave" })] })]} onGive={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".form-sheet")!.textContent).not.toContain("Free to Start Builds");
    cleanup();
    render(<StageSheet work={item()} tracks={[sw({ reached: "approved", stages: [rec("approved", { by: "Duet", evidence_ref: "37053aa7-0dab-42ea-8c5d-b87575c6ea6c" })] })]} onGive={() => {}} onCancel={() => {}} />);
    expect(document.querySelector(".form-sheet")!.textContent, "and an older one given with a ruling cited says what the assistant did, never that the ruling covered it").toContain("Cited Your Ruling");
    expect(document.querySelector(".form-sheet")!.textContent).not.toContain("Under Your Ruling");
  });

  it("a build its assistant put in front of him waits on him, whatever that assistant's switch says", () => {
    const opened: TrackState[][] = [];
    render(<WorkSection work={board({ items: [item({ next_owner: "Dave", status: "waiting" })], tracks: { w1: { track: "software", scope: null, starts: "free" } } })} onOpenWork={(_w, t) => { opened.push(t); }} />);
    const row = document.querySelector('[data-work="w1"]')!;
    expect([...row.querySelectorAll(".fact-warn, .warn")].map((n) => n.textContent)).toContain("Waiting on Your Approval");
    fireEvent.click(screen.getByText("The Agenda Page"));
    expect(hisStage(opened[0]![0]!), "and its sheet is handed a track he can approve").toBe("approved");
  });

  // The live database has no 0102 until it is applied. Until then a job cannot say what it is, so the one job an assistant has put in
  // front of him (next owner Dave) can still be started by his tap. With 0102 the board carries `tracks` and this door is shut.
  it("before 0102 only a job waiting on him can be started, and after it only a job that said it is a build", async () => {
    const overview: HubOverview = { ai: "ok", connections: [], projects: [], proposals: [], decisions: [], email_review_count: 0, exploration_notes: [] };
    const open = async (b: ContinuityOverview) => {
      const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
      const table: Record<string, (a: Record<string, unknown>) => unknown> = {
        hub_overview: () => overview, decision_dependencies_check: () => ({ suggested: 0 }), continuity_overview: () => b,
        stage_record: (a) => ({ id: "s9", work_item_id: a.p_work, stages: [] }),
      };
      const client: RpcClient = { rpc: async (fn, args) => { calls.push({ fn, args: args ?? {} }); const f = table[fn]; return f ? { data: f(args ?? {}), error: null } : { data: null, error: { message: "no such function" } }; } };
      mount(client);
      fireEvent.click(await screen.findByText("The Agenda Page"));
      await waitFor(() => expect(document.querySelector(".form-sheet")).not.toBeNull());
      return calls;
    };
    // Before 0102, waiting on him: his to start.
    let calls = await open(board({ items: [item({ next_owner: "Dave", status: "waiting" })] }));
    expect(save().textContent).toBe("Approve");
    fireEvent.click(save());
    await waitFor(() => expect(calls.some((c) => c.fn === "stage_record")).toBe(true));
    expect(calls.find((c) => c.fn === "stage_record")!.args).toEqual({ p_work: "w1", p_track: "software", p_stage: "approved", p_outcome: "reached", p_evidence: APPROVED_BY_TAP });
    cleanup();
    // Before 0102, an assistant's own job in hand: not his to start.
    await open(board({ items: [item()] }));
    expect(save().textContent).toBe("Done");
    cleanup();
    // With 0102 and a job that said nothing, even one waiting on him: no Approve.
    await open(board({ items: [item({ next_owner: "Dave", status: "waiting" })], tracks: {} }));
    expect(save().textContent).toBe("Done");
    cleanup();
    // With 0102 and a job that said it is a build: his one tap.
    calls = await open(board({ items: [item()], tracks: { w1: { track: "software", scope: null, starts: "ask" } } }));
    expect(save().textContent).toBe("Approve");
    fireEvent.click(save());
    await waitFor(() => expect(calls.some((c) => c.fn === "stage_record")).toBe(true));
  });

  it("finished work with no step has nothing to give", () => {
    for (const status of ["done", "cancelled"] as const) {
      const { unmount } = render(<StageSheet work={item({ status })} tracks={[]} onGive={() => {}} onCancel={() => {}} />);
      expect(save().textContent, status).toBe("Done");
      expect(screen.queryByLabelText("Your words"), status).toBeNull();
      unmount();
    }
  });
});

describe("proof keeps its evidence exact", () => {
  it("title-cases the words and leaves a commit, a file and an address as given", async () => {
    const { proofCase } = await import("./stages");
    expect(proofCase("commit 8def165 on main")).toBe("Commit 8def165 on Main");
    expect(proofCase("version.json shows 8def165")).toBe("version.json Shows 8def165");
    expect(proofCase("opened it on my phone")).toBe("Opened It on My Phone");
  });
});

describe("he stops a job (0085)", () => {
  it("asks twice, and finished work has no such door", () => {
    let stopped = 0;
    const { rerender } = render(<StageSheet work={item()} tracks={[]} onGive={() => {}} onStop={() => { stopped++; }} onCancel={() => {}} />);
    fireEvent.click(screen.getByText("Stop This Job"));
    expect(stopped).toBe(0);
    fireEvent.click(screen.getByText("Tap Again to Stop It"));
    expect(stopped).toBe(1);
    rerender(<StageSheet work={item({ status: "done" })} tracks={[]} onGive={() => {}} onStop={() => {}} onCancel={() => {}} />);
    expect(screen.queryByText(/Stop/)).toBeNull();
  });
});

it("a blank stage from the server is no stage, not a crash (found live, 22 December)", () => {
  render(<WorkSection work={{ items: [item()], questions: [], holds: [], rulings: [], stages: { w1: [null, null] } } as unknown as ContinuityOverview} onOpenWork={() => {}} />);
  expect(screen.getByText("The Agenda Page")).toBeInTheDocument();
});

// THE PROGRESS TRACKER (Dave, in the Room, 26 December 2026: "We should make it so users automatically get progress trackers for builds").
describe("every job with a track gets a tracker, read from its own stage records", () => {
  it("counts the steps reached of the steps there are, names the step in hand, and never a percent", () => {
    expect(trackProgress(sw())).toEqual({ done: 0, total: 6, now: "Waiting on Your Approval" });
    expect(trackProgress(sw({ reached: "approved" }))).toEqual({ done: 1, total: 6, now: "Building" });
    expect(trackProgress(sw({ reached: "implemented" }))).toEqual({ done: 2, total: 6, now: "Testing" });
    expect(trackProgress(sw({ reached: "deployed" }))).toEqual({ done: 5, total: 6, now: "Live, Not Checked Yet" });
    expect(trackProgress(sw({ reached: "verified", complete: true }))).toEqual({ done: 6, total: 6, now: null });
    expect(trackProgress({ ...sw({ reached: "approved" }), track: "schedule", last: "read_back" })).toEqual({ done: 2, total: 4, now: "Going on the Calendar" });
  });

  it("a failed step names no step in hand: the failure's own line says what failed", () => {
    const t = sw({ reached: "implemented", failed: { stage: "tested", evidence: "two tests fail", by: "Astra", at: NOW } });
    expect(trackProgress(t)).toEqual({ done: 2, total: 6, now: null });
  });

  it("the job's line shows its steps over a meter and says the step in hand, with nothing set up by anyone", () => {
    render(<WorkSection work={board({ items: [item()], stages: { w1: [sw({ reached: "implemented", reached_at: NOW })] } })} />);
    const row = document.querySelector('[data-work="w1"]')!;
    expect(row.querySelector(".hub-prog")!.textContent).toBe("2 of 6");
    expect(row.querySelector(".hub-prog")!.getAttribute("aria-label")).toBe("2 of 6 steps done");
    expect((row.querySelector(".hub-prog .hg-meter > i") as HTMLElement).style.width).toMatch(/^33\.3/);
    expect(row.textContent).toContain("Testing");
    expect(row.textContent).not.toMatch(/%/);
  });

  // "We should make it so users automatically get progress trackers for builds": a job that says it is a build wears its tracker the
  // moment it is opened, before anyone has recorded a step (0102).
  it("a build wears its tracker the moment it is opened: nothing of six, waiting on his approval, under Waiting on You", () => {
    render(<WorkSection work={board({ items: [item()], tracks: { w1: { track: "software", scope: null, starts: "ask" } } })} />);
    const row = document.querySelector('[data-work="w1"]')!;
    expect(row.querySelector(".hub-prog")!.textContent).toBe("0 of 6");
    expect((row.querySelector(".hub-prog .hg-meter > i") as HTMLElement).style.width).toBe("0%");
    expect([...row.querySelectorAll(".fact-warn, .warn")].map((n) => n.textContent)).toContain("Waiting on Your Approval");
    expect([...document.querySelectorAll(".sh2 .t")].map((e) => e.textContent)).toEqual([WORK_WORDS.yours]);
  });

  it("a build the assistant is free to start says Starting, quietly, and does not wait on him", () => {
    const t = tracksFor({ tracks: { w1: { track: "software", scope: null, starts: "free" } } }, "w1")[0]!;
    expect(trackProgress(t)).toEqual({ done: 0, total: 6, now: "Starting" });
    expect(hisStage(t)).toBeNull();
    expect(waitsOnHim(t)).toBe(false);
    render(<WorkSection work={board({ items: [item()], tracks: { w1: { track: "software", scope: null, starts: "free" } } })} />);
    const row = document.querySelector('[data-work="w1"]')!;
    expect(row.querySelector(".hub-prog")!.textContent).toBe("0 of 6");
    expect(row.textContent).toContain("Starting");
    expect([...row.querySelectorAll(".fact-warn, .warn")].map((n) => n.textContent)).not.toContain("Waiting on Your Approval");
    expect([...document.querySelectorAll(".sh2 .t")].map((e) => e.textContent)).not.toContain(WORK_WORDS.yours);
  });

  it("a recorded stage is the truth: what the job said it is only stands in until the first one", () => {
    const b = { stages: { w1: [sw({ reached: "approved" })] }, tracks: { w1: { track: "software" as const, scope: null, starts: "free" as const } } };
    expect(tracksFor(b, "w1")).toEqual([sw({ reached: "approved" })]);
    expect(tracksFor({ stages: {}, tracks: {} }, "w1")).toEqual([]);
    expect(tracksFor({}, "w1")).toEqual([]);
    expect(tracksFor({ tracks: { w1: { track: "research" as never, scope: null, starts: "ask" } } }, "w1"), "a word that is no track draws nothing").toEqual([]);
    expect(tracksFor({ tracks: { w1: { track: "schedule", scope: null, starts: "ask" } } }, "w1")[0]).toMatchObject({ track: "schedule", last: "read_back", reached: null });
  });

  it("only what waits on him is loud, and a job with no track draws no tracker", () => {
    render(<WorkSection work={board({ items: [item(), item({ id: "w2", title: "the wake path" })], stages: { w1: [sw()] } })} />);
    const his = document.querySelector('[data-work="w1"]')!;
    expect([...his.querySelectorAll(".fact-warn, .warn")].map((n) => n.textContent)).toContain("Waiting on Your Approval");
    expect(document.querySelector('[data-work="w2"] .hub-prog')).toBeNull();
  });
});
