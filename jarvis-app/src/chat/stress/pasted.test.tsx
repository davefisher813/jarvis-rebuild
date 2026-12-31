// @vitest-environment jsdom
// The two lists he pasted on 29 December 2026.
import { runAll } from "./run.test.kit";
import { PASTED } from "./pasted.test.kit";
runAll([...PASTED]);
