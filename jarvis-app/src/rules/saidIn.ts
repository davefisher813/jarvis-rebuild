// WHICH CONVERSATION A THING WAS SAID IN (M1: "Also suggest after the same explicit preference appears in 2 different conversations within
// 30 days. Maximum 1 unsolicited suggestion per day."; Dave, 28 December 2026: build it). Until now "different conversations" was read as
// two sightings half an hour apart, because a sighting carried no conversation. It carries one from here on:
//
//   - a separate chat is itself, by its id, on whatever day;
//   - the main conversation is one conversation PER DAY, and its day turns at five in the morning, not midnight, exactly as the
//     conversation itself turns (chat/ChatFlow.tsx `dayStart`): what he says at 1 AM belongs to the evening before.
//
// A correction made outside any chat (the capture box over a page, the day's plan, a draft he edited before it left) is said in the main
// conversation of that day: the app is one conversation, and those are its other doors.
//
// Pure. The mark is a short string kept beside the sighting; it holds no word of his.

/** The hour the main conversation's day turns (chat/ChatFlow.tsx `dayStart`, paste/when.ts `sameNight`). */
export const DAY_TURNS_AT = 5;
const pad = (n: number): string => String(n).padStart(2, "0");

/** The main conversation's own day for a moment: the calendar day, or the one before it until five in the morning. */
export function conversationDay(now: number): string {
  const d = new Date(now - DAY_TURNS_AT * 3_600_000);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The mark of the conversation a thing was said in. `thread`: the separate chat he is in; null or absent, the main conversation. */
export function saidIn(now: number, thread?: string | null): string {
  return thread ? `chat:${thread}` : `main:${conversationDay(now)}`;
}
