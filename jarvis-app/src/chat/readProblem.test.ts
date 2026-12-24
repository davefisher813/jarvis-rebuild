import { describe, expect, it } from "vitest";
import { readProblem } from "./readProblem";

// His own lines, as he typed them, and the ones that must never leave for the Room.
describe("he says the app is broken", () => {
  it.each([
    "This chat is EXTREMELY glitchy too", "When I say there's a problem ALL of you need to brainstorm in here and come up with a solution",
    "It's just froze not doing anything?", "Fix this blur.", "We have the worst workout logging system ever. I want a full redesign of the entire workout pages",
    "The sidebar won’t open", "there's a problem with the chat", "your answers are terrible", "HAiGEN keeps crashing", "the app is broken", "Tell my agents the briefing is wrong",
    "This fucking app is broken",
  ])("goes to the team: %s", (t) => expect(readProblem(t)).toBe(true));
  it.each([
    "There's a problem with my car", "The bank app is broken", "My laptop screen is broken", "Fix the broken gate", "Remind me the chat app is broken", "Call the plumber, the sink is broken",
    "What's on today?", "Milk", "Marco 5pm", "Worst day ever", "The schedule for Friday", "Text Josh the page is broken", "Fix the bug in Marco's website", "I broke my hand", "what's late?",
    "Tell Marco the app is broken", "brainstorm names for the new camp", "185 for 5",
    "The schedule is terrible this week", "The text from Marco was awful", "The search for a coach is stuck", "the menu at dinner was horrible", "Practice was the worst",
  ])("stays here: %s", (t) => expect(readProblem(t)).toBe(false));
});
