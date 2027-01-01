// @vitest-environment jsdom
// A date put right, every way it is said, and what must never move one (putRight.ts).
import { runAll } from "./run.test.kit";
import { AFTER, AROUND, HELD_AFTER, HELD_FIFTH, HELD_FOURTH, HELD_LAST, HELD_REST, LAST_LOT, NAMED, NEVER_MOVES, ON_THURSDAY, OTHERS, REACH, REREAD, AWAY } from "./dates.test.kit";
runAll([...AFTER, ...REACH, ...NAMED, ...OTHERS, ...AROUND, ...HELD_AFTER, ...HELD_REST, ...HELD_LAST, ...HELD_FOURTH, ...HELD_FIFTH, ...NEVER_MOVES, ...ON_THURSDAY, ...LAST_LOT, ...REREAD, ...AWAY]);
