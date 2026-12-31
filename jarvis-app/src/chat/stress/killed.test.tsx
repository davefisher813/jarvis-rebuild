// @vitest-environment jsdom
// The app closed at every point of a save, and opened again (asks.ts, resume; turnMark.ts).
import { runAll } from "./run.test.kit";
import { KILLED } from "./killed.test.kit";
runAll(KILLED);
