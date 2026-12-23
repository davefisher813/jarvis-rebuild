// THE OPEN DESIGN DECISIONS (Build Two, settled in the Room on 22 December 2026 and ruled by Alfred). Each card is a decision Dave has
// not made yet, with every option, our pick said in words with one reason and one tradeoff, and never picked for him. The first three are
// D3, D4 and D5, because they repaint every page; the next cards are drawn on his answers. docs/catalog/HAiGEN-DESIGN-SYSTEM.md, 8.
//
// The ORDER is what he signs: a direct ruling in the database, scope "design.d3" (hub/hubClient.ts publishRuling). This file holds the
// questions only. A recommendation here is not a ruling and nothing in the app reads it as one.

import { LOOK_NOW, type CoreLook } from "../core/CorePage";
import { ORDERS } from "../core/orders";
import type { Ruling } from "../hub/hubClient";

export type OptionKey = "A" | "B" | "C";
export interface PickOption { key: OptionKey; name: string; rule: string; tradeoff: string }
export interface Pick {
  id: string;
  part: keyof CoreLook;
  title: string;
  ask: string;
  options: PickOption[];
  ours: OptionKey;
  why: string;
  /** Screens in the app that draw this part, any version of it (designPicks.test.tsx counts them again and fails when this is far off). */
  usedOn: number;
}

export const PICKS: Pick[] = [
  {
    id: "d3", part: "head", title: "The Page Head", ask: "How Should Every Page Open?", usedOn: 112, ours: "A",
    why: "The Sentence Tells You What Matters Before You Read the List",
    options: [
      { key: "A", name: "Large Name and a Sentence", rule: "A page opens with its name large and one sentence about what matters there", tradeoff: "Takes the Most Room Before the List" },
      { key: "B", name: "Name in a Box", rule: "A page opens with its name in a tinted box and no sentence", tradeoff: "Says Nothing About the Page" },
      { key: "C", name: "Small Name at the Top", rule: "A page opens with its name small at the top and the list right under it", tradeoff: "Easier to Lose Track of Where You Are" },
    ],
  },
  {
    id: "d4", part: "sect", title: "The Section Head", ask: "How Should a Section Be Named?", usedOn: 86, ours: "A",
    why: "You Can Find a Section While Scrolling Fast",
    options: [
      { key: "A", name: "Large Words", rule: "A section is named in large plain words", tradeoff: "A Page With Many Sections Gets Longer" },
      { key: "B", name: "Small Capitals", rule: "A section is named in small grey capitals", tradeoff: "Easier to Scroll Past" },
    ],
  },
  {
    id: "d5", part: "line", title: "The Line", ask: "How Should One Item in a List Look?", usedOn: 68, ours: "A",
    why: "Your Words Come First and Nothing Competes With Them",
    options: [
      { key: "A", name: "Plain Line", rule: "An item is its words on the page with a thin rule under it", tradeoff: "No Picture to Spot It By" },
      { key: "B", name: "Line With a Small Icon", rule: "An item is a plain line with a small icon for what kind of thing it is", tradeoff: "The Same Icon Repeats Down a List of One Kind" },
      { key: "C", name: "Card With a Color Tile", rule: "Items sit in a card, each with a colored icon tile and an arrow", tradeoff: "The Most Boxes and Color on the Page" },
    ],
  },
];

export const scopeOf = (p: Pick) => "design." + p.id;

/** The live order for a decision, or none: his own direct ruling, never a relayed one and never a recommendation. */
export function orderFor(p: Pick, rulings: readonly Ruling[]): Ruling | null {
  return rulings.find((r) => r.scope === scopeOf(p) && r.source_kind === "direct" && r.status === "active") ?? null;
}

/** What a page looks like while he looks at one option: every other open part stays as the app draws it now, or as he signed it. */
export function lookWith(p: Pick, key: OptionKey | null, rulings: readonly Ruling[]): CoreLook {
  const look: Record<keyof CoreLook, string> = { ...LOOK_NOW };
  for (const q of PICKS) { const k = signedKey(q, rulings); if (k) look[q.part] = k; }
  if (key) look[p.part] = key;
  return look as unknown as CoreLook;
}

/** Which option an order took, read from the source it recorded; null when he signed his own words instead. */
export function signedKey(p: Pick, rulings: readonly Ruling[]): OptionKey | null {
  const m = /^design-picks:d\d+:([ABC])@/.exec(orderFor(p, rulings)?.source_ref ?? "");
  const key = m?.[1] as OptionKey | undefined;
  return key && p.options.some((o) => o.key === key) ? key : null;
}

/** Does the app draw what he signed? Yes when this very order is the one the kit is built from, or it took the option already worn. */
export function builtFrom(p: Pick, rulings: readonly Ruling[]): boolean {
  const o = orderFor(p, rulings), k = signedKey(p, rulings);
  return !!o && (ORDERS.some((x) => x.rulingId === o.id) || (k !== null && !/\n/.test(o.words) && k === LOOK_NOW[p.part]));
}

/** What will be recorded, exactly as he is shown it before he signs. His typed words come first and are never changed. */
export function orderWords(p: Pick, key: OptionKey | null, typed: string): string {
  const o = p.options.find((x) => x.key === key);
  return [typed.trim(), o ? `${o.key}, ${o.name}: ${o.rule}` : ""].filter(Boolean).join("\n");
}

/** The pages an option can be seen on. The mixed list is made of sample lines: it is the one place several kinds of thing sit together. */
export type SeenOn = "schedule" | "settings" | "mixed";

/** What he was looking at: the decision, the option (none when only his words were signed), the page, the exact build that drew it and the
 *  frozen picture of that option on sample data (docs/catalog/picks/d3-d5/img), so the record still shows it after the part changes. */
export const sourceRef = (p: Pick, key: OptionKey | null, page: SeenOn, build: string) =>
  `design-picks:${p.id}:${key ?? "own"}@${build} on ${page}${key ? `, picture ${p.id}-${key.toLowerCase()}` : ""}`;

/** Where he left off: the option he was looking at and the words he typed. Never an order, and always shown as not signed. */
export interface Draft { key: OptionKey | null; typed: string }
export const draftKey = (p: Pick) => `jarvis.designPick.${p.id}.v1`;
export function readDraft(p: Pick, raw: string): Draft {
  try {
    const d = JSON.parse(raw) as { key?: unknown; typed?: unknown };
    const key = p.options.find((o) => o.key === d.key)?.key ?? null;
    return { key, typed: typeof d.typed === "string" ? d.typed : "" };
  } catch { return { key: null, typed: "" }; }
}
export const writeDraft = (d: Draft): string => (d.key || d.typed ? JSON.stringify(d) : "");
