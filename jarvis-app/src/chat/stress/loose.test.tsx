// @vitest-environment jsdom
// Typed fast and said out loud.
import { runAll } from "./run.test.kit";
import { LOOSE, LOOSER } from "./loose.test.kit";
runAll([...LOOSE, ...LOOSER]);
