// THE EXCEPTIONS REGISTRY (HAiGEN-DESIGN-SYSTEM.md, section 9, step 3; Dave signed D3 A, D4 A and D5 B in the app, 22 December 2026).
// Every screen or part that does not wear a signed pick is named here with its reason, and the gate (laws/signedLook.test.ts) refuses
// any other. SETTLED is Dave's own earlier word, kept exactly as it is. NOT_MOVED is plain debt: nobody ruled it, it waits, and Design
// Picks shows it to him under Pages Moved Over.

export interface Settled { part: string; pick: "d3" | "d4" | "d5"; rests: string }
export const SETTLED: Settled[] = [
  { part: "The TV guide and the day card it stands in", pick: "d5", rests: "Frozen, Dave, 27 September 2026" },
  { part: "A note row wears no mark", pick: "d5", rests: "Dave, 31 October 2026, Punch 12" },
  { part: "A notes section by area is headed by the area's capsule", pick: "d4", rests: "Dave, 31 October 2026, Punch 12" },
  { part: "A task row leads with its check, which is its mark", pick: "d5", rests: "Dave, 5 October 2026, row actions" },
  { part: "An email row leads with the sender's circle, a contact with their portrait", pick: "d5", rests: "Dave, 3 November 2026" },
  { part: "A Money Tracker category leads with its dot", pick: "d5", rests: "Dave, 31 October 2026, Punch 11" },
  { part: "The conversation and the day it opens on", pick: "d3", rests: "Dave, 20 December 2026, F1 A and F2 A" },
];

export interface NotMoved { name: string; short: string; why: string; files: string[] }
export const NOT_MOVED: NotMoved[] = [
  { name: "Full Day", short: "It Holds Your TV Guide", why: "It opens on its own greeting over the frozen TV guide, and nothing on it was touched tonight.",
    files: ["today/TodayPage.tsx"] },
  { name: "Writing Screens", short: "Your Words Come First", why: "A note, a page or a message being written: its own title or first field is the head, and the keyboard is up.",
    files: ["notes/screens/NoteEditor.tsx", "notes/pages/PageScreen.tsx", "messages/MessagesFlow.tsx", "messages/DemoMail.tsx"] },
  { name: "Screens in Use", short: "Timers and Live Workouts", why: "A workout, a focus timer or a sweep while it runs: the clock and the current thing are the head.",
    files: ["gym/SessionScreen.tsx", "gym/EmptyWorkoutScreen.tsx", "tasks/screens/StartScreen.tsx", "messages/DeckFlow.tsx"] },
  { name: "Pages Other People See", short: "Booking and Cancel Links", why: "The public booking and cancel pages are for a visitor, not for him.",
    files: ["booking/PublicBookingPage.tsx", "booking/PublicCancelPage.tsx"] },
  { name: "Error and Admin Screens", short: "Not Everyday Pages", why: "Loading, crash, celebration and admin screens.",
    files: ["shared/Payoff.tsx", "shared/SkeletonScreen.tsx", "monitoring/ErrorBoundary.tsx", "admin/AdminPanel.tsx"] },
  { name: "Some Older Lists", short: "No Small Icon Yet", why: "Lists drawn by hand before the line part (training days, recent workouts, Readiness) stand on the page as lines, without the icon.",
    files: [] },
];
/** Frames that only hold a page, which brings its own head. */
export const FRAMES = ["more/MoreFlow.tsx", "settings/kit.tsx", "health/HealthFlow.tsx"];
