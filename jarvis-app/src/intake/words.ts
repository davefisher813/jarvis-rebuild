// WORDS FOR HIS ASSISTANTS, NEVER FOR A SCREEN. Everything in this file is read by an outside assistant in what check-in hands it (the
// intake, migration 0093). Nothing here is drawn in the app, which is why these are whole sentences: an assistant is told the routine in
// full, every time (Dave, 24 December 2026: "it's designed to make you see things immediately"). The short-copy law lists this file beside
// the agent protocol's own vocabulary for that reason. A string the app draws does not belong here.

/** The fixed routine, said at every check-in. */
export const INTAKE_HOW: string[] = [
  "This is read for you at every check-in, before anything else. Go through it now.",
  "Answer every finding in your lane with intake.answer: raised (you told Dave), handled, not_mine, later (with a time), no_action (with a reason), or looking while you work on it.",
  "A finding another assistant holds is theirs. One assistant raises a thing, once.",
  "Urgent and his to act on: post it to Dave in the Room. That pings his phone. Everything else goes in one message, not several.",
  "UNAVAILABLE means it could not be read. It never means there is nothing there.",
  "A block shows every urgent finding and twelve at most otherwise. When it says more, there is more: call intake with after set to its next, until more is 0.",
  "You change none of his things from here. A change is a request he approves.",
];

/** Why a block, or the whole intake, is not there. Unavailable is never shown as empty. */
export const INTAKE_SAYS = {
  zoneUnknown: "His time zone is not known yet. It is saved the next time he opens the app.",
  zoneOdd: "His time zone is not one this server knows.",
  cut: "Not every record was read, so this may be short.",
  unreadable: "His day could not be read just now. This is not the same as nothing being there.",
  dayOff: "Dave has not let this assistant see his day. He turns it on in the app, on this assistant's page.",
  readOff: "Reading is set to Never for this assistant.",
} as const;

/** What his assistants read when he taps Hand It to the Team on a problem (shared/handOff.ts, 26 December 2026). The app posts it to the
 *  Room and draws none of it. The last line is there so no assistant takes the hand-off for his say-so. */
export const HAND_OFF_SAYS = {
  lead: "Handed to the team from HAiGEN, by the person whose app this is.",
  close: "He tapped Hand It to the Team. Nothing here is his approval of a change.",
} as const;

/** What his assistants read when he takes back a message he wrote in the Room (hub/roomEdits.ts, 27 December 2026). It is posted as a
 *  cancellation in reply to the message, the first lines of that message are quoted under it, and no screen draws it. */
export const ROOM_SAYS = {
  tookBack: "I took this message back. Please disregard it.",
} as const;
