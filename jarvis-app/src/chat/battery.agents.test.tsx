// @vitest-environment jsdom
// THE BATTERY, FOR HIS ASSISTANTS COMING IN (Dave through Alfred, 26 December 2026: "When an agent enters HAiGEN it automatically checks the schedule, reminders, and
// idle or due items, and surfaces what matters ... in the same conversation, under the same rules as the rest of your build (receipts, Undo, no dead ends). Include
// it in the whole-battery test"). Two assistants have been in by the real edge function; every line below is typed into the real conversation three times: the AI on,
// off, and out of reach. The answers come from the server's own record and his own things, so all three are the same answer, and the model is never asked.
import { describe, expect, it } from "vitest";
import { room, talk, told, WAYS, type Step } from "./agentRoom.test.kit";
import { asked, fresh, s, writes } from "./battery.test.kit";

const OLD = "Call Mom Was for Sat, Dec 12 (?:Dot: )?“Old and never marked done” Pay the Ref Was for Mon, Dec 14 (?:Dot: )?“Old and never marked done” Book the Bus Was for Wed, Dec 16 (?:Dot: )?“Old and never marked done”";
const VAN = "Book the Van 3 Days Late (?:Dot: )?“Nobody has booked it and practice is Tuesday”", FILM = "Film Session Today at 7:00 PM (?:Claude: )?“It has no place on it”", CLEAR = "Say “clear them” to take them off your list Open Needs You";
const ALL = new RegExp(`^Your Assistants Flagged 5 Things ${CLEAR} ${OLD} ${VAN} ${FILM}$`), DOTS = new RegExp(`^Dot Flagged 4 Things ${CLEAR} ${OLD} ${VAN}$`), CLAUDES = new RegExp(`^Claude Flagged 1 Thing Say “clear it” to take it off your list Open Needs You ${FILM}$`);
const LOOKED = /^Yes · Claude and Dot Had Your Day in Front of Them Today Claude · Today at 5:45 PM · Flagged 1 Thing Dot · Today at 5:45 PM · Flagged 4 Things Each One Gets Your Schedule, Reminders and What Is Due the Moment It Comes In Open Assistants$/;
const SEE = "Your schedule, your reminders, your open tasks and who you are waiting on Left out · Money, health, goals, notes and anything in a private area They can flag things to you · Nothing of yours changes without your tap Open Assistants$";
const DUE = /^1 Late or Due Today Open Needs You Book the Van 3 Days Late$/;
const DID = /^Dot · Came In Today at 5:45 PM · Flagged 4 Things Claude · Came In Today at 5:45 PM · Flagged 1 Thing Say “what did they flag” to see those Open Needs You$/;
const NEVER = /intake_grant_set \{"p_connection":"[\w-]+","p_day":"never"\}$/, FREE = /intake_grant_set \{"p_connection":"[\w-]+","p_day":"free"\}$/;
const OLD_DONE = ["~ task Book the Van", "~ task Call Mom", "~ task Pay the Ref", "~ task Book the Bus"];

const asks = (says: RegExp, ...lines: string[]) => { for (const line of lines) for (const way of WAYS) it(`"${line}", the AI ${way}`, async () => { await talk(way, [[line, says]]); }); };
const talks = (...all: [name: string, ...steps: Step[]][]) => { for (const [name, ...steps] of all) for (const way of WAYS) it(`${name}, the AI ${way}`, async () => { await talk(way, steps); }); };

describe("what they flagged: each by its own name, why it is still in front of him, and what was said about it", () => {
  asks(ALL, "what did my agents flag", "what have my assistants flagged for me", "what's flagged", "anything flagged today?", "did my agents flag anything", "show me what my agents flagged", "what did my assistants notice about my day", "what are my agents seeing", "how many things did my agents flag", "what did the team flag", "what did you flag");
  asks(DOTS, "what did Dot flag", "did Dot find anything on my schedule", "what's Dot flagging");
  asks(CLAUDES, "what did Claude flag");
  asks(new RegExp(`^Dot and Claude Flagged 5 Things ${CLEAR} ${OLD} ${VAN} ${FILM}$`), "what did Dot and Claude flag");
  asks(/^Dot Flagged Book the Van · Today at 5:45 PM “Nobody has booked it and practice is Tuesday” · 3 Days Late Open Needs You/, "why did Dot flag the van");
  asks(/^Dot Flagged Call Mom · Today at 5:45 PM “Old and never marked done” · Was for Sat, Dec 12 Open Needs You/, "who flagged call mom");
});

describe("what they want from him", () => {
  asks(new RegExp(`^Your Assistants Need You for 5 Things Open Needs You ${OLD} ${VAN} ${FILM}$`), "what do my agents need from me", "do my agents have any questions for me", "what does the team need from me");
  asks(new RegExp(`^Dot Needs You for 4 Things Open Needs You ${OLD} ${VAN}$`), "what does Dot need from me");
  asks(/^Nothing Is Waiting for Your OK Open Assistants$/, "what needs my approval", "anything I need to approve?");
  for (const way of WAYS) it(`a question of theirs and something waiting for his OK lead, with who and what, the AI ${way}`, async () => {
    const { db } = await room(way);
    db.waiting.push({ id: "81000000-0000-4000-8000-000000000001", kind: "question", title: "Which van company do you want?", at: Date.now() } as never, { id: "82000000-0000-4000-8000-000000000001", kind: "request", title: "Order the balls", at: Date.now() } as never);
    expect(await told("what do my agents need from me")).toMatch(/^Your Assistants Need You for 7 Things Open Assistants Which van company do you want\? Question Dot .*Order the Balls.* Wants Your OK Dot Call Mom/i);
    expect(await told("what needs my approval")).toMatch(/^1 Thing Is Waiting for Your OK Say “what do my agents need from me” to see 1 question too Open Assistants .*Order the Balls/i);
    db.waiting.pop();
    expect(await told("what needs my approval")).toMatch(/^Nothing Is Waiting for Your OK Say “what do my agents need from me” to see 1 question too Open Assistants$/);
    expect(asked()).toBe(0);
  });
});

describe("what they have in hand, and what of it waits on him, by the same list as the Assistants page", () => {
  const board = (db: Awaited<ReturnType<typeof room>>["db"]) => db.jobs.push(
    { id: "83000000-0000-4000-8000-000000000001", title: "fix the booking page", next_owner: "Dot", status: "in_progress" },
    { id: "83000000-0000-4000-8000-000000000002", title: "draft the sponsor letter", next_owner: "Claude", status: "blocked", uncertain: "nobody has said how much to ask for" },
    { id: "83000000-0000-4000-8000-000000000003", title: "new practice schedule page", next_owner: "Dave", status: "ready", waiting_on: "pick one of the two layouts" });
  const HAND = "Fix the Booking Page Under Way Dot Draft the Sponsor Letter Blocked Claude: Nobody Has Said How Much to Ask For", YOURS = "New Practice Schedule Page Waits on You Pick One of the Two Layouts";
  for (const way of WAYS) it(`each job by its name, where it stands and whose it is, the AI ${way}`, async () => {
    const { db } = await room(way);
    board(db);
    for (const line of ["what are my agents working on", "what are my agents doing", "what jobs do my agents have open"]) expect(await told(line), line).toBe(`Your Assistants Have 2 Jobs in Hand Say “what do my agents need from me” to see what waits on you Open Assistants ${HAND}`);
    expect(await told("what are Dot and Claude working on")).toBe(`Dot and Claude Have 2 Jobs in Hand Open Assistants ${HAND}`);
    expect(await told("what's Dot working on")).toMatch(/^Working on Fix the Booking Page · Under Way I don’t see anything from Dot in the Room yet/);
    // The one whose next step is his is never left out of what they need, and nothing is said to be clear over it.
    expect(await told("what do my agents need from me")).toMatch(new RegExp(`^Your Assistants Need You for 6 Things Open Assistants ${YOURS} Call Mom`));
    expect(await told("what needs my approval")).toBe("Nothing Is Waiting for Your OK Say “what do my agents need from me” to see 1 job too Open Assistants");
    expect(await told("what does Claude need from me")).toMatch(/^Claude Needs You for 1 Thing Say “what do my agents need from me” to see 1 job too Open Needs You Film Session/);
    db.down.add("continuity_overview");
    expect(await told("what are my agents working on")).toMatch(/^Couldn’t read their open jobs · I won’t guess Dot · Came In Today at 5:45 PM/);
    expect([asked(), writes()]).toEqual([0, []]);
  });
});

describe("who has looked, and who may", () => {
  asks(LOOKED, "is anyone looking at my schedule", "did anybody check my schedule today", "did my agents look at my day", "who looked at my reminders today", "which agents looked at my schedule today", "did the team look at my schedule");
  asks(/^Dot · Today at 5:45 PM · Flagged 4 Things Each One Gets/, "when did Dot last check my calendar");
  asks(/^Yes · Dot Had Your Day in Front of It Today/, "has Dot checked in today");
  asks(new RegExp(`^Yes · Dot Can See Your Day ${SEE}`), "can Dot see my schedule", "does Dot know about my reminders");
  asks(new RegExp(`^Dot and Claude Can See Your Day ${SEE}`), "who can see my calendar", "which of my agents can see my reminders", "do my agents have access to my calendar", "what can my agents see");
  asks(new RegExp(`^Yes · Dot and Claude Can See Your Day ${SEE}`), "can Dot and Claude see my schedule");
  asks(DID, "what did my agents do today", "anything new from my agents", "what's new with my agents", "catch me up on what my agents did");
  asks(new RegExp(`^No Job Is in Hand Right Now ${DID.source.slice(1)}`), "what are my agents working on", "what are my agents doing right now", "what jobs do my agents have open");
  asks(/^Dot · Came In Today at 5:45 PM · Flagged 4 Things Say/, "did Dot do anything today", "any news from Dot");
  for (const way of WAYS) it(`one that cannot see his day is said to be out, and nobody who has not been in is said to have looked, the AI ${way}`, async () => {
    await talk(way, [
      ["can Dot see my schedule", /^No · Dot Cannot See Your Day · Its Page in Assistants Turns That On Open Assistants$/],
      ["who can see my schedule", /^Claude Can See Your Day Dot Cannot · Its Page in Assistants Turns That On Your schedule/],
      ["did anybody look at my schedule", /^Not Yet · None of Them Has Come In Claude · Has Not Come In Yet Dot Cannot See Your Day · Its Page in Assistants Turns That On Open Assistants$/],
      ["did Dot look at my schedule", /^No Dot Cannot See Your Day · Its Page in Assistants Turns That On Open Assistants$/],
      ["what did my agents flag", /^Nothing Is Flagged Right Now Claude Goes Through Your Day Each Time It Comes In Open Assistants$/],
      ["what did my agents do today", /^Nothing From Your Assistants Today None of Them Has Come In Yet Open Assistants$/],
    ], { raise: false, day: ["never", "free"] });
  });
});

describe("what needs him, whoever asks", () => {
  asks(DUE, "what needs me", "what needs my attention", "does anything need me", "is anything waiting on me", "what do you need from me", "is there anything I should know about", "what do I need to know today");
});

describe("what he says to do about it: at once, with a receipt, and undo takes it back", () => {
  talks(
    ["clear them, undo, and they are back", ["what did my agents flag", ALL], ["clear them", /^Cleared 5 Flagged Things · Your Records Are as They Were Open Needs You$/], ["undo", /^Undoing: Cleared 5 Things$/], ["what did my agents flag", ALL]],
    ["clear them, and they are gone from the list", ["what did my agents flag", ALL], ["clear them", /^Cleared 5 Flagged Things/], ["what did my agents flag", /^Nothing Is Flagged Right Now Dot and Claude Go Through Your Day Each Time They Come In Open Assistants$/]],
    ["the second one, and only that one", ["what did my agents flag", ALL], ["clear the second one", /^Cleared 1 Flagged Thing/], ["what did they flag", /^Your Assistants Flagged 4 Things (?!.*Pay the Ref)/]],
    ["one assistant's", ["clear Dot's flags", /^Cleared 4 Flagged Things/], ["what did my agents flag", CLAUDES]],
    ["one by its name", ["dismiss the van flag", /^Cleared 1 Flagged Thing/], ["what did Dot flag", /^Dot Flagged 3 Things (?!.*Van)/]],
    ["unflag one", ["unflag the van", /^Cleared 1 Flagged Thing/]],
    ["mark them done, and undo", ["what did my agents flag", ALL], ["mark them done", /^Done: 4 Tasks Book the Van Call Mom Pay the Ref Book the Bus Undo/, { writes: OLD_DONE }], ["undo", /^$/, { writes: OLD_DONE }], ["what did my agents flag", ALL]],
    ["everything they flagged, in one line", ["mark everything my agents flagged done", /^Done: 4 Tasks/, { writes: OLD_DONE }]],
    ["deleting is a card with the names on it", ["what did my agents flag", ALL], ["delete them", /^Delete 4 Tasks\? Book the Van Call Mom Pay the Ref Book the Bus Delete 4 Tasks Not Now$/, { card: true }]],
    ["deleting what one of them flagged", ["delete what Dot flagged", /^Delete 4 Tasks\?/, { card: true }]],
    ["deleting one of them by its name", ["delete the van thing Dot flagged", /^Delete This Task\? Book the Van/, { card: true }]],
    ["nothing of that name", ["stop flagging my vitamins", /^Nothing Flagged Has “vitamins” in It Nothing Was Cleared Open Needs You$/]],
    ["stop all of it: where that is, and what to say", ["stop flagging things", /^Each One’s Page in Assistants Turns That Off Say “don’t let my agents see my day” to turn it off for all of them Open Assistants$/]],
  );
});

describe("who may see his day is his to say here, and undo puts it back", () => {
  talks(
    ["not Dot, and back", ["don't let Dot see my schedule", /^Dot Cannot See Your Day Now It is not told what is on your schedule or what is due Open Assistants$/, { server: NEVER }], ["can Dot see my schedule", /^No · Dot Cannot See Your Day/], ["undo", /^Undoing: Dot Cannot See Your Day Now$/, { server: FREE }], ["can Dot see my schedule", /^Yes · Dot Can See Your Day/]],
    ["none of them", ["don't let my agents see my day", /^Dot and Claude Cannot See Your Day Now They are not told/, { server: /^(?:intake_grant_set .*never"\}\n?){2}$/ }], ["who can see my day", /^None of Your Assistants Can See Your Day/]],
    ["both by name, then one of them again", ["don't let Dot or Claude see my schedule", /^Dot and Claude Cannot See Your Day Now/, { server: /^(?:intake_grant_set .*never"\}\n?){2}$/ }], ["let Dot see my schedule", /^Dot Can See Your Day Now Your schedule, your reminders/, { server: FREE }], ["who can see my schedule", /^Dot Can See Your Day Claude Cannot · Its Page in Assistants Turns That On/]],
    ["off and on again by it", ["turn off Dot's access to my schedule", /^Dot Cannot See Your Day Now/, { server: NEVER }], ["turn it back on", /^Dot Can See Your Day Now/, { server: FREE }]],
    ["said other ways", ["hide my schedule from Dot", /^Dot Cannot See Your Day Now/, { server: NEVER }], ["let Dot see my schedule again", /^Dot Can See Your Day Now/, { server: FREE }], ["revoke Dot's access to my calendar", /^Dot Cannot See Your Day Now/, { server: NEVER }], ["let all my agents see my day", /^Dot Can See Your Day Now/, { server: FREE }]],
    ["already so, and nothing is sent", ["let Dot see my schedule", /^Dot Can See Your Day Already Open Assistants$/]],
  );
});

describe("a line for one of them still goes to that one, and his players are not his agents", () => {
  for (const way of WAYS) {
    for (const line of ["Dot, look at my schedule", "have Dot look at my schedule and tell me what to move", "tell Dot to stop flagging my vitamins"]) it(`"${line}" goes to Dot, the AI ${way}`, async () => {
      const { db } = await room(way);
      expect(await told(line)).toMatch(/^Sent to Dot · The answer will show up here/);
      expect(db.calls.some((c) => /room_(?:say|post)/.test(c.path))).toBe(true);
      expect(writes()).toEqual([]);
    });
    it(`"flag football practice Tuesday at 5" is a practice, the AI ${way}`, async () => {
      await room(way);
      expect(await told("flag football practice Tuesday at 5")).toMatch(/^Saved: Flag Football Practice Tue, Dec 29, 5:00 PM/);
      expect((await s.schedule.listEvents()).filter((e) => e.data.title === "Flag Football Practice")).toHaveLength(1);
    });
  }
});

describe("what the server cannot say is said to be unread, and never empty", () => {
  for (const way of WAYS) it(`with the server not answering, the AI ${way}`, async () => {
    const { db } = await room(way);
    for (const fn of ["intake_digest", "agent_hub_overview", "continuity_overview", "room_state"]) db.down.add(fn);
    fresh();
    for (const [line, says] of [["what did my agents flag", /^Couldn’t read what your assistants flagged · Nothing is worked out from it/], ["can Dot see my schedule", /Couldn’t read|can’t (?:read|reach)/i], ["did anybody look at my schedule", /^Couldn’t read when your assistants last came in · I won’t guess/], ["clear what my agents flagged", /^Couldn’t read what your assistants flagged · Nothing was cleared/], ["what do my agents need from me", /^Couldn’t read what your assistants are waiting on/]] as const) expect(await told(line), line).toMatch(says);
    expect(writes()).toEqual([]);
    expect(db.calls.some((c) => /grant_set|dismiss/.test(c.path))).toBe(false);
  });
});
