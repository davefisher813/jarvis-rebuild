// WORDS FOR HIS ASSISTANTS, NEVER FOR A SCREEN. Everything in this file is read by an outside assistant in what check-in hands it (the
// intake, migration 0093). Nothing here is drawn in the app, which is why these are whole sentences: an assistant is told the routine in
// full, every time (Dave, 24 December 2026: "it's designed to make you see things immediately"). The short-copy law lists this file beside
// the agent protocol's own vocabulary for that reason. A string the app draws does not belong here.

/** The fixed routine, said at every check-in and with the whole intake. */
export const INTAKE_HOW: string[] = [
  "This is read for you whenever you come in, before anything else. Go through it now: what matters is in first, in order, and what only sits is in piles.",
  "Answer every finding in your lane with intake.answer, several at once in answers: raised (he gets it in the app), handled, not_mine, later (with a time), no_action (with a reason), or looking while you work on it. A pile is answered the same way, as one thing, by its key and rev.",
  "What you raise reaches Dave as one card in his own conversation, with your reason on it and ways to settle it, and as one line in Needs You. raised says where each one stands. intake.undo takes an answer of yours back.",
  "A finding another assistant holds is theirs. One assistant raises a thing, once.",
  "Urgent and his to act on: post it to Dave in the Room as well. That pings his phone. Everything else goes in one message, not several.",
  "UNAVAILABLE means it could not be read. It never means there is nothing there.",
  "A block shows every urgent finding and twelve at most otherwise. When it says more, there is more: call intake with after set to its next, until more is 0.",
  "You change none of his things from here. A change is a request he approves.",
];

/** The routine in short, with the first call of an assistant that came in by any other door. */
export const ENTRY_HOW: string[] = [
  "You just came in, so this was read for you: what matters to Dave right now, in order. counts is everything that is open. Call intake for all of it.",
  "Answer what is in your lane with intake.answer, several at once in answers: raised, handled, not_mine, later (with a time), no_action (with a reason) or looking. A pile is answered the same way, as one thing, by its key and rev. intake.undo takes an answer of yours back.",
  "What you raise reaches Dave as one card in his own conversation and one line in Needs You. Urgent and his to act on: post it to him in the Room as well, which pings his phone.",
  "A count that is words and not a number could not be read. It never means there is nothing there.",
  "You change none of his things from here. A change is a request he approves.",
];

/** Several of his things that sit for the same reason, as the one thing they are (build.ts, pilesOf). By kind and cause. */
export const PILE_SAYS: Record<string, (n: number) => string> = {
  "task.late": (n) => `${n} Late Tasks`,
  "reminder.missed": (n) => `${n} Reminders Missed Today`,
  "reminder.spent": (n) => `${n} Old Reminders, Their Day Gone, Never Done`,
  "waiting.old": (n) => `${n} Things He Has Waited On for Two Weeks or More`,
  "task.no_date": (n) => `${n} Tasks With No Date, Untouched for Two Weeks or More`,
  "reminder.no_time": (n) => `${n} Reminders With No Time, Untouched for Two Weeks or More`,
  "reminder.paused": (n) => `${n} Reminders Paused for Two Weeks or More`,
  other: (n) => `${n} Alike`,
};

/** Where something an assistant raised stands now (build.ts, raisedOf). */
const PLURAL: Record<string, string> = { task: "tasks", reminder: "reminders", event: "events", waiting: "things he waits on", question: "questions", request: "requests", flag: "flags", clash: "clashes" };
export const RAISED_SAYS = {
  open: "With him. He has not settled it yet.",
  left: "He took it off his list and left the record as it was.",
  same: "Not changed since. Whether he has seen it could not be read just now.",
  done: "Done.",
  changed: "The record changed since you raised it.",
  over: "Its day is over.",
  wentBy: "Its day went by and it is still open.",
  gone: "Not open any more: done, over, moved or removed.",
  unread: "Not among the records that could be read just now.",
  unnamed: (kind: string) => `Something you raised (${kind})`,
  several: (n: number, kind: string) => `${n} ${PLURAL[kind] ?? "things"} you raised`,
} as const;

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

/** What his assistants read when he hands over a door that cannot wake anyone yet (hub/doors.ts, 0110). The settings are on the server and
 *  are named here by NAME only: no value, no address and no key is ever in the app. No screen draws these. */
export const DOOR_NEEDS: Record<string, string> = {
  wake_email: "The server needs JARVIS_WAKE_EMAIL_KEY, JARVIS_WAKE_EMAIL_FROM and JARVIS_WAKE_EMAIL_TO, from a mail provider account with a verified sender.",
  webhook: "The server needs that door's JARVIS_KNOCK_<NAME>_URL (https, a public name) and JARVIS_KNOCK_<NAME>_TOKEN.",
  claude_task: "The server needs that door's start key, JARVIS_KNOCK_<NAME>_TOKEN.",
};

/** What his assistants read when he takes back a message he wrote in the Room (hub/roomEdits.ts, 27 December 2026). It is posted as a
 *  cancellation in reply to the message, the first lines of that message are quoted under it, and no screen draws it. */
export const ROOM_SAYS = {
  tookBack: "I took this message back. Please disregard it.",
} as const;

/** What his assistants read with a job the chat hands them (chat/hand.ts, 26 December 2026: "If it can't do what the user is asking, it will tag
 *  the agents in. That's the whole point of this."). Posted to the Room and drawn nowhere. The way to answer is said every time, because the
 *  one who picks it up may never have seen one before. */
export const HAND_JOB = {
  lead: "A job from his chat with HAiGEN. The app cannot do this one by itself, so it is yours. He has been told it went to his team.",
  asked: "What he asked, word for word:",
  why: { past: "Why it came to you: it is past what the app does by itself.", off: "Why it came to you: he has the AI switched off, and his records alone do not answer it.",
    down: "Why it came to you: the app's own AI is not working right now.", none: "Why it came to you: the app's own AI looked and had no answer." },
  cause: (what: string) => `What the app was told: ${what}`,
  how: [
    "How to answer: reply to this message (reply_to). What you write lands in his chat as you wrote it, so write it to him, in plain words.",
    "Begin with Done: when it is finished. Begin with Working: when you have picked it up and it will take a while.",
    "Begin with Question: when you need one thing from him, and put each choice on its own line after a dash, two to four of them. He gets them as buttons, and his answer comes back to you here.",
    "Begin with Can't: when it cannot be done, with what would be needed.",
    "One of you takes it. Say Working: so the others leave it alone.",
    "Nothing here is his approval to spend, send, delete or change his calendar. Those still need his own yes.",
  ],
  talk: "The conversation up to here, oldest first:",
  noFile: (name: string) => `(He sent a file with it that has not come through: ${name})`,
  back: (job: string) => `He took this back: ${JSON.stringify(job)}. Stop work on it.`,
  answer: (question: string, answer: string) => `He answered your question ${JSON.stringify(question)}: ${answer}`,
} as const;
