import { describe, expect, it } from "vitest";
import { deadEnd } from "./deadEnds";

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
  it.each(["I can't find a dentist on your calendar.", "I can't tell from your records, no sleep is logged.", "You have three things due. Want me to move one?", "Practice is at 5 PM.", "I can't see anything due that day.", "I'm not sure which Josh you mean."])("leaves an honest answer alone: %s", (t) => {
    expect(deadEnd(t, asked)).toBeNull();
  });
});
