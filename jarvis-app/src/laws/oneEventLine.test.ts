// LAW: AN EVENT IS DRAWN ONE WAY (events B, 24 December 2026). Schedule's line, the area's mark at the left and its name above the title, is the
// line on Full Day, tomorrow and an area's Coming Up too. It had been a dot under the title on three of the four. Dave: "You decide"; Duet chose.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("one event line", () => {
  it("every list that draws an event uses the shared mark and label, ahead of the title", () => {
    for (const f of ["schedule/screens/DayRow.tsx", "schedule/screens/ProposedRow.tsx", "schedule/screens/LockedRow.tsx", "today/TodayPage.tsx", "brain/CategoryDetail.tsx"])
      expect(read(f), f).toMatch(/<div className="sched-body">\s*(\{\/\*[\s\S]*?\*\/\}\s*)?(\{plain && )?<AreaAbove/);
    expect(read("core/CorePage.tsx")).toMatch(/<EdgeMark category=\{area\} \/>[\s\S]*<EdgeLabel category=\{area\} \/>/);
  });
  it("no dot is drawn under an event's title on those pages", () => {
    for (const f of ["today/TodayPage.tsx", "brain/CategoryDetail.tsx"]) expect(read(f), f).not.toMatch(/className="sched-cat"><span[^\n]*cat-dot/);
  });
});
