// DAVE'S SIGNED ORDERS (the catalog system, his order of 22 December 2026: "his signed picks recorded as orders, the kit built from those
// orders, and the gate checking pages against the kit"). Each one is his own direct ruling, signed by his tap in Design Picks, and copied
// here from the live record exactly: its id, his words, the moment he signed and what he was looking at. The kit's look is READ from this
// list (core/CorePage.tsx LOOK_NOW), so the parts cannot draw anything he did not sign. A new signature in the app is a new ruling with a
// new id: Design Picks then says Signed, Not Built Yet, until its order is copied here and the kit, the pages and the gate move with it.
// Read by the gate (tools/catalog-gate.mjs), so this file holds plain data and imports nothing.

export interface Order { scope: string; part: "head" | "sect" | "line"; option: "A" | "B" | "C"; words: string; rulingId: string; signedAt: string; source: string }
export const ORDERS: Order[] = [
  { scope: "design.d3", part: "head", option: "A", words: "A, Large Name and a Sentence: A page opens with its name large and one sentence about what matters there",
    rulingId: "37053aa7-0dab-42ea-8c5d-b87575c6ea6c", signedAt: "2026-12-22T06:40:09.763578+00:00", source: "design-picks:d3:A@d072656 on schedule, picture d3-a" },
  { scope: "design.d4", part: "sect", option: "A", words: "A, Large Words: A section is named in large plain words",
    rulingId: "99761d55-9ded-4b39-be31-18c6021be093", signedAt: "2026-12-22T06:40:29.639201+00:00", source: "design-picks:d4:A@d072656 on schedule, picture d4-a" },
  { scope: "design.d5", part: "line", option: "B", words: "B, Line With a Small Icon: An item is a plain line with a small icon for what kind of thing it is",
    rulingId: "f8801e5b-fb07-4563-a615-3cdcbd0739ac", signedAt: "2026-12-22T06:42:30.775973+00:00", source: "design-picks:d5:B@d072656 on settings, picture d5-b" },
];

/** The option an order chose, for one part of the kit. No order, no look: the app does not guess. */
export function ordered(part: Order["part"]): Order["option"] {
  const o = ORDERS.find((x) => x.part === part);
  if (!o) throw new Error("No signed order for " + part);
  return o.option;
}
