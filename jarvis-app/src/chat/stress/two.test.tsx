// @vitest-environment jsdom
// Two things in one breath, and talk around the one that matters.
import { runAll } from "./run.test.kit";
import { AGAIN, TWO } from "./two.test.kit";
runAll([...TWO, ...AGAIN]);
