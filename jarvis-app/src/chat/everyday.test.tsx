// @vitest-environment jsdom
// AN ORDINARY WEEK, SAID THE WAY PEOPLE SAY IT (Dave, 26 December 2026: "Think about it all now give it all the ability to do everything now. I don't
// want this to be a case by case thing it should be an overall functionality and ability of the app"). everyday.transcript.txt is a file to be read:
// what he says, what is written, and what he reads back, for some hundreds of short conversations. Each is held here on the same fixed night as the
// battery. With the AI off nothing but the app's own code can have done it. The same words with the AI on or out of reach are held by the lines the
// file marks with a star, and by battery.test.tsx.
//
// To see what the app says now, and to add lines: EVERYDAY_OUT=<path> npx vitest run src/chat/everyday.test.tsx writes the file again as it would be
// today. Read every line that changed before it replaces this one. A wrong line written down here is a wrong line kept.
import { drawn, fresh, NEVER, open, say, tap, thumb, WAYS, words, writes, asked, type Way } from "./battery.test.kit";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const FILE = join(process.cwd(), "src/chat/everyday.transcript.txt"), OUT = process.env.EVERYDAY_OUT, IN = process.env.EVERYDAY_IN;
interface Turn { said: string; writes: string[]; reads: string[] }
interface Talk { title: string; star: boolean; turns: Turn[] }
function readTalks(text: string): Talk[] {
  const talks: Talk[] = [];
  let title = "", now: Talk | null = null;
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) { title = line.slice(3).trim(); now = null; }
    else if (!line.trim()) now = null;
    else if (/^\*?> /.test(line)) { if (!now) talks.push(now = { title, star: line.startsWith("*"), turns: [] }); now.turns.push({ said: line.replace(/^\*?> /, ""), writes: [], reads: [] }); }
    else if (/^ {2}[+~-] /.test(line)) now?.turns.at(-1)!.writes.push(line.slice(2));
    else if (line.startsWith("  “")) now?.turns.at(-1)!.reads.push(line.slice(2));
  }
  return talks;
}
const talks = readTalks(readFileSync(IN ?? FILE, "utf8")), again = new Map<Talk, Turn[]>();

/** One conversation, turn by turn. "{Undo}" is a tap on the last button whose name begins that way. */
async function hold(t: Talk, way: Way): Promise<Turn[]> {
  await open(way, { seed: { plain: true } });
  const out: Turn[] = [];
  for (const turn of t.turns) {
    fresh();
    const pick = /^\{(.+)\}$/.exec(turn.said), before = drawn().length;
    if (pick) { await thumb(); await tap(new RegExp(`^${pick[1]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)); } else await say(turn.said);
    const seen = drawn().slice(pick ? -1 : before).map(words).filter(Boolean);
    out.push({ said: turn.said, writes: writes(), reads: seen.map((x) => `“${x}”`) });
  }
  return out;
}

afterAll(() => {
  if (!OUT) return;
  let title = "", text = "";
  for (const t of talks) {
    if (t.title !== title) { title = t.title; text += `${text ? "\n" : ""}## ${title}\n`; }
    text += `\n${(again.get(t) ?? t.turns).map((x, i) => `${!i && t.star ? "*" : ""}> ${x.said}\n${[...x.writes, ...x.reads].map((l) => `  ${l}\n`).join("")}`).join("")}`;
  }
  writeFileSync(OUT, text);
});

for (const title of [...new Set(talks.map((t) => t.title))]) describe(title, () => {
  for (const t of talks.filter((x) => x.title === title)) for (const way of (t.star && !OUT ? WAYS : ["off"]) as Way[]) it(`${t.turns.map((x) => x.said).join(" >> ")}, the AI ${way}`, async () => {
    const got = await hold(t, way);
    if (OUT) { again.set(t, got); return; }
    expect(got).toEqual(t.turns);
    for (const x of got) expect(x.reads.join(" ")).not.toMatch(NEVER);
    expect(asked()).toBe(0);
  });
});
