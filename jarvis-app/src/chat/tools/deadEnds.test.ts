import { describe, expect, it } from "vitest";
import { asksForWords, deadEnd } from "./deadEnds";

const nothing = { made: false, question: false }, asked = { made: false, question: true };
describe("an answer that ends nowhere is caught", () => {
  it("catches the very answer he was given on 26 December", () => {
    expect(deadEnd("I don't have a way to add events directly, only tasks. I can save these as tasks if you want reminders for those times. Want me to do that?", nothing)).toBe("cannot");
  });
  it.each(["I can't book flights.", "I’m not able to call the dentist for you.", "I don't have access to live scores.", "Booking is outside what I do.", "That's not something I can do.", "I'm unable to send texts."])("catches %s", (t) => {
    expect(deadEnd(t, asked)).toBe("cannot");
  });
  it.each(["Got it. Want me to add that to your calendar?", "I can save that as a task if you'd like.", "Sounds good. Would you like me to set a reminder?"])("catches the offer in %s", (t) => {
    expect(deadEnd(t, nothing)).toBe("offer");
    expect(deadEnd(t, { made: true, question: false })).toBeNull();
  });
  it("a thing he asked to have written, with an offer after it, is the thing; the same offer in its place is not", () => {
    const plan = "Warm up for ten minutes with dynamic stretches and long toss. Then thirty minutes of infield, four groups, two rotations each.\n\nFinish with fifteen minutes of base running and a team talk. Want me to save this as a note?";
    const written = { ...nothing, words: asksForWords("Write me a practice plan for Tuesday") };
    expect(deadEnd(plan, written)).toBeNull();
    expect(deadEnd("Sure! I can put that in a note if you'd like.", written)).toBe("offer");
    expect(deadEnd("I've saved it to your notes. " + plan, written)).toBe("claimed");
    // A statement of his day is the instruction, however much is said around the offer.
    expect(deadEnd(plan, { ...nothing, words: asksForWords("Tomorrow I have an elite squad workout from 10:30 to 12:30") })).toBe("offer");
    for (const t of ["give me three warm-ups", "explain the infield fly rule", "help me plan the parent meeting", "put together a lifting routine", "compare the two gyms"]) expect(asksForWords(t), t).toBe(true);
    for (const t of ["Write down that the gate code is 4412", "write that down", "give me a reminder at 5", "plan practice Tuesday at 5", "make a list called camp", "add a workout Friday at 6"]) expect(asksForWords(t), t).toBe(false);
  });
  it.each(["I can't find a dentist on your calendar.", "I can't tell from your records, no sleep is logged.", "You have three things due. Want me to move one?", "Practice is at 5 PM.", "I can't see anything due that day.", "I'm not sure which Josh you mean."])("leaves an honest answer alone: %s", (t) => {
    expect(deadEnd(t, asked)).toBeNull();
  });
});
