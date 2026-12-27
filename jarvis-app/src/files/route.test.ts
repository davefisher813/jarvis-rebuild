import { describe, it, expect } from "vitest";
import { routeFile, saidWhere, parseRouteAnswer, isPdf, DESTINATION_LABEL } from "./route";

// UP-PLAT-08 (2026-09-06), A23. Chat deferred file routing from the day it
// shipped (chat/types.ts's own note), so a photo of a receipt had to be
// carried to the Money page by hand. The deterministic half decides most of
// them for nothing; the vision call is the fallback, not the mechanism.

describe("what the person says decides it", () => {
  it("a receipt is a receipt", () => {
    expect(routeFile({ name: "IMG_4021.jpg", mime: "image/jpeg", text: "here's the receipt from lunch" })?.to).toBe("money");
  });

  it("a season schedule is a schedule", () => {
    expect(routeFile({ name: "IMG_4021.jpg", mime: "image/jpeg", text: "the season schedule" })?.to).toBe("schedule");
  });

  it("a workout is a workout", () => {
    expect(routeFile({ name: "IMG_4021.jpg", mime: "image/jpeg", text: "this week's training program" })?.to).toBe("gym");
  });

  it("their words beat the filename, because only they know what it is for", () => {
    const r = routeFile({ name: "receipt-scan.jpg", mime: "image/jpeg", text: "our fall schedule" });
    expect(r?.to).toBe("schedule");
  });
});

describe("the filename is the second-best signal", () => {
  it("names it when nothing was typed", () => {
    expect(routeFile({ name: "Whole-Foods-receipt.pdf", mime: "application/pdf" })?.to).toBe("money");
    expect(routeFile({ name: "fall-schedule.pdf", mime: "application/pdf" })?.to).toBe("schedule");
    expect(routeFile({ name: "upper-body-workout.png", mime: "image/png" })?.to).toBe("gym");
  });

  it("a PDF with dates in its name reads as a schedule", () => {
    expect(routeFile({ name: "Elite-Squad-Fall-2026.pdf", mime: "application/pdf" })?.to).toBe("schedule");
    expect(routeFile({ name: "Sept-14.pdf", mime: "application/pdf" })?.to).toBe("schedule");
  });

  it("a PDF with nothing to go on stays undecided, rather than guessing", () => {
    expect(routeFile({ name: "document.pdf", mime: "application/pdf" })).toBeNull();
  });

  it("a bare photo stays undecided: that is what the vision call is for", () => {
    expect(routeFile({ name: "IMG_4021.jpg", mime: "image/jpeg" })).toBeNull();
    expect(routeFile({ name: "IMG_4021.jpg", mime: "image/jpeg", text: "look at this" })).toBeNull();
  });

  it("every decision carries the reason the receipt bubble shows", () => {
    const r = routeFile({ name: "x.jpg", mime: "image/jpeg", text: "receipt" })!;
    expect(r.why).toBe("You called it a receipt");
  });
});

describe("the fallback's answer", () => {
  it("reads the one word, in any dressing", () => {
    expect(parseRouteAnswer("money")).toBe("money");
    expect(parseRouteAnswer("Schedule.")).toBe("schedule");
    expect(parseRouteAnswer(" GYM \n")).toBe("gym");
    expect(parseRouteAnswer("note")).toBe("note");
  });

  it("anything else is not an answer, and the caller falls back to a note", () => {
    expect(parseRouteAnswer("I think this might be a receipt?")).toBeNull();
    expect(parseRouteAnswer("")).toBeNull();
    expect(parseRouteAnswer("{}")).toBeNull();
  });
});

describe("the small facts", () => {
  it("knows a PDF by mime or by name", () => {
    expect(isPdf("application/pdf", "x")).toBe(true);
    expect(isPdf("", "season.PDF")).toBe(true);
    expect(isPdf("image/jpeg", "x.jpg")).toBe(false);
  });

  it("names each destination the way the app names it", () => {
    // Title Case: these name places in the app.
    expect(Object.values(DESTINATION_LABEL)).toEqual(["Money", "Schedule", "Gym", "Notes"]);
  });
});

// WITH THE AI ON, HIS WORDS ARE READ WITH WHAT HE SENT (26 December 2026: "pictures and files included in what it reads before answering"). A line is taken here only
// when it says where the file itself goes; everything else is the AI's to read with the file in front of it.
describe("where his own line says the file goes", () => {
  const to = (t: string) => { const w = saidWhere(t); return w && [w.to, w.note ?? "", w.more ?? ""].join("|"); };
  it("a note, one he names, and what else he asked for", () => {
    for (const [line, want] of [
      ["save this", "note||"], ["keep this for later", "note||"], ["Save this in a note", "note||"], ["put this in my camp note", "note|camp|"], ["save this to my camp ideas note", "note|camp ideas|"],
      ["add this to a note called Uniforms", "note|Uniforms|"], ["save this to my camp note and remind me Friday to call them", "note|camp|remind me Friday to call them"], ["file this in my notes", "note||"], ["attach this picture to the field note", "note|field|"],
    ] as const) expect(to(line), line).toBe(want);
  });
  it("his receipts", () => {
    for (const line of ["receipt", "here's the receipt from lunch", "this is the invoice for the uniforms", "electric bill", "the refund slip"]) expect(to(line)?.split("|")[0], line).toBe("money");
    // A man named Bill is not a bill.
    expect(to("Bill sent me this")).toBeNull();
  });
  it("a schedule or a workout, when that is all he says", () => {
    for (const line of ["season schedule", "here's the spring schedule", "the team calendar", "our itinerary"]) expect(to(line), line).toBe("schedule||");
    for (const line of ["this week's workout", "my new program"]) expect(to(line), line).toBe("gym||");
  });
  it("what to do with what it SAYS is not a place for the file: that is read", () => {
    for (const line of [
      "put these on my calendar", "add all of these games to my calendar", "what time is the second game on this schedule?", "does this schedule conflict with practice?", "which of these workouts is hardest", "what does this say?", "is this more than last month?",
      "remind me about the first game on this schedule", "text Marco the times on this", "", "Look at this", "the season schedule but skip the away games please",
    ]) expect(to(line), line).toBeNull();
  });
});
