import { describe, expect, it } from "vitest";
import { carry, KNOWN, readTeam } from "./team";

const read = (t: string) => { const r = readTeam(t, KNOWN.map((m, i) => ({ ...m, connection: "c" + i }))); return r ? r.kind + ("member" in r && r.member ? ":" + r.member.name : "") : null; };

describe("which lines are for his agents", () => {
  it.each([
    ["Wait for Alfred", "one:Alfred"], ["wait for alfred on this", "one:Alfred"], ["Let's wait for Alfred before we decide", "one:Alfred"], ["Hold off until Alfred weighs in", "one:Alfred"], ["Ask Alfred", "one:Alfred"],
    ["Alfred?", "one:Alfred"], ["Alfred, what do you think", "one:Alfred"], ["What does Alfred think?", "one:Alfred"], ["Check with Tyrion", "one:Dot"], ["ok tell P1 the sidebar is slow", "one:P1"], ["Send this to Duet", "one:Duet"], ["That's up to Alfred", "one:Alfred"],
    ["Ask Dot and Alfred", "all"], ["Why don’t you challenge each others ideas", "all"], ["Brainstorm this as a team", "all"], ["When I say there's a problem ALL of you need to brainstorm in here and come up with a solution.", "all"],
    ["ask my agents what they think", "all"], ["What does the team think?", "all"], ["Tell my agents the briefing is wrong", "all"],
    ["Who is Alfred?", "who:Alfred"], ["Is Alfred here?", "who:Alfred"], ["This is supposed to be the app you all build as a team", "who"], ["Who are my agents", "who"], ["Is there a team?", "who"], ["Are you alone?", "who"], ["Who is here", "who"],
    ["What did Alfred say?", "said:Alfred"], ["Has Dot answered", "said:Dot"], ["what is P1 working on", "said:P1"],
  ])("%s → %s", (t, want) => expect(read(t)).toBe(want));

  // His life, his other people and his own tasks stay here.
  it.each([
    "Do Alfred Selections", "Schedule Tasks for Alfred", "Add Alfred to brain", "Remind me to ask Alfred", "Call Alfredo Delgado", "Ask Alfredo about the lease", "Tell the team practice is at 5", "Tell my team the bus leaves at 6",
    "Ask Josh about Friday", "Brainstorm names for the camp", "Challenge Marco to a race", "What's on today?", "Milk", "Dinner with the team Thursday 7pm", "Tell everyone practice is cancelled", "wait for the plumber",
  ])("%s is not for them", (t) => expect(read(t)).toBeNull());

  it("reads nothing as theirs when he has no agents", () => expect(readTeam("Wait for Alfred", [])).toBeNull());
});

describe("what goes with it", () => {
  it("carries the one message he leaned on, and nothing when he did not lean", () => {
    expect(carry("Wait for Alfred", "Save them as tasks?")).toContain("Save them as tasks?");
    expect(carry("Ask Alfred whether the workout redesign needs a coach view in the first release", "My weight is 200")).not.toContain("200");
    expect(carry("Challenge these", "x".repeat(6000)).length).toBeLessThanOrEqual(4000);
  });
});
