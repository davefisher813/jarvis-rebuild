// @vitest-environment jsdom
// Typed fast and said out loud.
import { runAll } from "./run.test.kit";
import { ABOUT, LOOSE, LOOSER } from "./loose.test.kit";
runAll([...LOOSE, ...LOOSER, ...ABOUT]);
