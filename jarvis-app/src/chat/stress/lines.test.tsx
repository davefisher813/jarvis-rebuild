// @vitest-environment jsdom
// Lists, several things in one line, follow-ups, corrections, and two people of one name (Duet's stress test, 29 December 2026).
import { runAll } from "./run.test.kit";
import { A, D, E } from "./lines.test.kit";
runAll([...A, ...D, ...E]);
