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
import { nextStage, hisStage, trackFact, waitsOnHim, trackProgress } from "./stages";
import type { ContinuityOverview, HubOverview, RpcClient, StageRecord, TrackState, VerifiedWork, WorkItem } from "./hubClient";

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

  // Found live on 27 December 2026: an assistant's Approved is refused unless it cites one of his direct rulings, and the sheet gave him
  // no Approve on a job with no step yet, so a build could never start its steps. His own hand starts them.
  it("a job with no step yet is his to approve, and his words go as the work's first step", () => {
    const given: Array<[string, string, string]> = [];
    render(<StageSheet work={item()} tracks={[]} onGive={(t, st, w) => { given.push([t, st, w]); }} onCancel={() => {}} />);
    expect(save().textContent).toBe("Approve");
    fireEvent.click(save());
    expect(given, "nothing is given without his words").toEqual([]);
    fireEvent.change(screen.getByLabelText("Your words"), { target: { value: "go ahead" } });
    fireEvent.click(save());
    expect(given).toEqual([["software", "approved", "go ahead"]]);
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

  it("only what waits on him is loud, and a job with no track draws no tracker", () => {
    render(<WorkSection work={board({ items: [item(), item({ id: "w2", title: "the wake path" })], stages: { w1: [sw()] } })} />);
    const his = document.querySelector('[data-work="w1"]')!;
    expect([...his.querySelectorAll(".fact-warn, .warn")].map((n) => n.textContent)).toContain("Waiting on Your Approval");
    expect(document.querySelector('[data-work="w2"] .hub-prog')).toBeNull();
  });
});
