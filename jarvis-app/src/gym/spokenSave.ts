// HOW A SPOKEN SET IS KEPT: ONE SWITCH (24 December 2026).
//
// Dave left the choice to the team ("Run it by the other agents in haigen. You all can figure it out"), and the Room settled on
// asking first: what comes back from the microphone is words with no word on how sure they are, so nothing here can tell a
// plausible wrong set from a right one. That is also M084 as he signed it, and the rule at the top of speech/wire.ts.
//
//   "asks"   the set is read back, on screen and out loud, and waits. "Save it" or a tap on Save It keeps it. Silence never does.
//   "saves"  a set with nothing odd about it is kept at once and read back, with Undo until the next one. Odd sets still ask.
//
// Both paths are built and tested. Turning on "saves" also means changing speech/wire.ts and its tests, on purpose.
export type SpokenSave = "asks" | "saves";
export const SPOKEN_SAVE: SpokenSave = "asks";
