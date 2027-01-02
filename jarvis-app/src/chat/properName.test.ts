// IS THAT THE NAME OF ANYTHING (properName.ts), and WAS ALL OF IT READ (accounted.ts). The names on the "no" side are ones the app really gave to things
// before 28 December 2026, out of lines written by somebody who had never seen it. The ones on the "yes" side are of the same shape and are names.
import { describe, expect, it } from "vitest";
import { doubtName } from "./properName";
import { notFound, short, unmet } from "./accounted";
import type { Read } from "./oneThing";
import type { Part } from "./wholeLine";

const OWN = ["Lesson with Eli", "Lesson with Arjun", "Lesson with Jaylen", "Winter Clinic", "Do Shoulder Exercises", "Dinner with Tessa"];
describe("a name with an order, a reason or somebody in it", () => {
  it.each([
    ["Clinic Runs Til 1 Now Not", "event", false], ["The L Screen's Ordered", "task", false], ["Reggie There", "event", false], ["Twice", "task", false], ["Just the Number", "task", false],
    ["Meds Reminder Weekdays Only", "task", false], ["Reminder Lock the Shed", "event", false], ["Hector's Allergic to Shellfish", "task", false], ["Cancel Dinner Tessa's Sick", "event", false],
    ["We Finally Got the Turf It's Monday Nights", "event", false], ["Back to Lifting", "event", false], ["Boyle Paid the Deposit", "task", false], ["Get a Cage Somewhere Else from 1 to 3", "task", true], ["Get Snacks and Dana Needs a Heads Up", "task", true], ["Make Practice Plan and Call It Drill List", "task", true],
    ["Throw on There Somewhere Find Out Who Fixes the Scoreboard", "task", true], ["That Shoulder One at Night", "task", false], ["Take Back the Mountain View Thing, They Apologized", "task", true], ["Get Rid of That Batting Tunnel Thing", "task", true], ["Reminders", "task", false], ["New Note. Bunt Defense", "task", false],
    ["Umpire Assignor Call, Make That", "event", false], ["My Knee Guy Wants Me Doing These Exercises", "ring", false],
    ["Alarm at 6 for Practice", "task", false], ["Take It Off", "event", false], ["Practice Plan Is Done, Take It Off, and to Print It", "task", false], ["Doubleheader vs Hawks and 130, Vets Field", "event", false],
  ] as const)("no: %s", (name, kind, verb) => { expect(doubtName(name, kind, { own: OWN, verb })).not.toBeNull(); });
  it.each([
    ["Give Eli an Extra Half Hour", "task", true], ["Flip Arjun and Jaylen", "task", true], ["Cancel Dinner with Tessa", "task", true],
  ] as const)("no, because it is one of his: %s", (name, kind, verb) => { expect(doubtName(name, kind, { own: OWN, verb })).toBe("some"); });
  it.each([
    ["Pick Up Theo's Cleats", "task", true], ["Dinner with Marco and Kim", "event", false], ["Theo's Game", "event", false], ["Pay the Ref $40", "task", true], ["Buy 3 Boxes of Balls", "task", true],
    ["12U Tryouts", "event", false], ["Ask Marco if He's Coming", "task", true], ["Tell Kim I'm Running Late", "task", true], ["The Rent Is Due", "ring", false], ["Ice for the Clinic", "ring", false], ["Move the Couch", "task", true],
    ["Find Out What They Want for It", "task", true], ["Buy the Shoes Theo Wants", "task", true], ["Order the Thing for the Sink", "task", true], ["Dr. Lee", "event", false], ["Return the Deposit", "task", true], ["Lunch at the Y", "event", false],
    ["Cancel Netflix", "task", true], ["Room 4", "event", false], ["Milk", "task", false], ["Kim", "event", false],
    ["Buy Milk, Eggs and Bread", "task", true], ["Buy Eggs, Cheese and Bread", "task", true], ["Marco Needs the Roster", "task", false], ["The Bank Needs a Call", "task", false], ["Alarm Company Coming", "event", false], ["Game 2 vs Hawks", "event", false], ["Phone Kim About the $40", "task", true],
  ] as const)("yes: %s", (name, kind, verb) => { expect(doubtName(name, kind, { own: OWN, verb })).toBeNull(); });
  it("asks about \"Be There\" while there is somebody to ask, and never throws the line out for it", () => { expect(doubtName("Be There", "event", { own: OWN, verb: false })).toBe("some"); });
  it("doubts what may be one of his only where nobody has looked yet", () => {
    expect(doubtName("Move the Couch", "task", { own: null, verb: true })).toBe("some");
    expect(doubtName("Move the Couch", "task", { own: OWN, verb: true })).toBeNull();
  });
});

const event = (title: string, date: string, start: string): Read => ({ kind: "do", jobs: [{ content: { kind: "save", names: [], plan: [{ kind: "event", title, date, result: { kind: "event", date, start } }] } as never, own: true }] });
const task = (title: string, due?: string): Read => ({ kind: "do", jobs: [{ content: { kind: "save", names: [], plan: [{ kind: "task", title, ...(due ? { date: due } : {}), result: { kind: "task", ...(due ? { date: due } : {}) } }] } as never, own: true }] });
const note = (title: string): Read => ({ kind: "do", jobs: [{ content: { kind: "save", names: [], plan: [{ kind: "note", title, result: { kind: "note" } }] } as never, own: true }] });
const text = (body: string): Read => ({ kind: "do", jobs: [{ content: { kind: "draft_message", to: "Kim Lee", body } as never, own: true }] });
const part = (said: string, read: Read): Part => ({ text: said, read });

describe("what he said about when, and what must not be", () => {
  it.each([
    ["the hour he said", part("dinner Friday at 7", event("Dinner", "2027-01-01", "18:00"))],
    ["the day he said", part("dinner on Friday at 7", event("Dinner", "2027-01-02", "19:00"))],
    ["a not", part("text Kim practice is at the barn not the rec center", text("Practice is at the barn rec center."))],
    ["a note he never asked for", part("Hector told me he'd have the counts to me by Saturday", note("Hector Told Me"))],
  ])("%s is missing", (_what, p) => { expect(unmet(p)).not.toBeNull(); });
  it.each([
    ["dinner", part("dinner Friday at 7", event("Dinner", "2027-01-01", "19:00"))],
    ["moved off a day", part("move it from Friday to Saturday at 7", event("Dinner", "2027-01-02", "19:00"))],
    ["a not that says never mind", part("no rush, get milk", task("Get Milk"))],
    ["a not that went", part("text Kim it's not at the rec center", text("It's not at the rec center."))],
    ["a note he asked for", part("write down that Hector has the counts", note("Hector Has the Counts"))],
  ])("%s is all there", (_what, p) => { expect(unmet(p)).toBeNull(); });
});

describe("what he asked about was not found", () => {
  const says = (t: string): Read => ({ kind: "answer", text: t });
  it.each(["No Decision Saved About Myrtle Beach", "This Month · Nothing Recorded on Lesson", "I Can’t Find Tires on Your Calendar"])("%s", (t) => { expect(notFound(part("what about it", says(t)))).toBe(true); });
  it.each(["No Practice Tomorrow · Next Is Monday", "Gas in January · $40.00", "Nothing Scheduled"])("%s is an answer", (t) => { expect(notFound(part("what about it", says(t)))).toBe(false); });
  it("an order to remind him is no question", () => { expect(notFound(part("remind me the day before that's due", says("1 Due Today")))).toBe(true); });
});

describe("cut in the wrong place", () => {
  it("does none of it where a piece is only an hour, or a thing's name runs on into his list", () => {
    expect(short("dinner Friday, 7", [part("dinner Friday", event("Dinner", "2027-01-01", "18:00")), part("7", task("7"))]).half).toBe(true);
    expect(short("add ice, tape and sign Theo up to my list", [part("add ice", task("Ice")), part("sign Theo up to my list", task("Sign Theo Up to My List"))]).half).toBe(true);
  });
  it("leaves a good reading alone", () => {
    const s = short("dinner Friday at 7 and get milk", [part("dinner Friday at 7", event("Dinner", "2027-01-01", "19:00")), part("get milk", task("Get Milk"))]);
    expect([s.half, s.some.size, s.lost.length]).toEqual([false, 0, 0]);
  });
});

// HE DID IT (2 January 2027). "Called the plumber at 4 Friday" was on his calendar for the Friday to come, called Called the Plumber, with the AI on and with it off.
describe("what he did is no name of an event", () => {
  const as = (name: string) => doubtName(name, "event", { own: OWN, verb: false });
  it.each(["Called the Plumber", "Met Kim", "Took the Van In", "Saw Marco", "Coached", "Left the Keys with Kim", "Dropped the Kids Off", "Paid the Ump", "Picked Up Jerseys", "Made Dinner", "Worked Out", "Got Tape", "Talked to Jesse", "Just Sent the Roster"])("%s", (n) => { expect(as(n)).toBe("half"); });
  it.each(["Left Field Practice", "Sold Out Show", "Made in Italy Dinner", "Met Gala", "Saw Mill Lunch", "Fixed Gear Ride", "Built to Last Workshop", "Finished Basement Walkthrough", "Signed Copies Pickup", "Paid Time Off Review", "Put the Kids to Bed"])("%s is one", (n) => { expect(as(n)).toBeNull(); });
});

// WHERE HE WILL BE, AND TIME WITH NOTHING IN IT (2 January 2027).
describe("what he will be doing is not a thing to tick off", () => {
  const as = (name: string, verb = false) => doubtName(name, "task", { own: OWN, verb });
  it.each(["Working from Home", "Flying to Boston", "Staying with My Brother", "Set Aside an Hour for Kim", "Carve Out an Hour for Lunch", "Do the Report First"])("asks about %s", (n) => { expect(as(n)).not.toBeNull(); });
  it.each(["Bring the Bats", "Ring the Office", "Training with Kim", "Painting the Fence", "Cleaning the Garage", "Packing for Tampa", "Set the Table"])("leaves alone %s", (n) => { expect(as(n, /^(?:Bring|Ring|Set)/.test(n))).toBeNull(); });
});
