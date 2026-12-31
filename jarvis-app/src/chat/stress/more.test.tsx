// @vitest-environment jsdom
// No signal, midnight and the clocks changing, a second device, double taps, and an AI that gets it wrong.
import { runAll } from "./run.test.kit";
import { G } from "./more.test.kit";
runAll([...G]);
