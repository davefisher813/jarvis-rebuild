// 10/10 ITEM 16 (Astra): "Give conflicting personal and foundation rules. Override one for one client ... Retrieve the right rule."
import { describe, it, expect } from "vitest";
import { governing, inForce, isAbout, reach, reaches, startsLater, topicWords } from "./scope";
import type { DecisionRecord, DecisionRecordData } from "./types";

const rec = (id: string, d: Partial<DecisionRecordData>): DecisionRecord => ({ id, data: { decision: "x", createdAt: "2026-01-05T10:00:00Z", updatedAt: "2026-01-05T10:00:00Z", ...d } });
const area = (id: string, label: string) => ({ type: "org" as const, id, label });
const person = (id: string, label: string) => ({ type: "person" as const, id, label });
const P = rec("p", { decision: "Keep paper receipts for seven years", links: [area("a-personal", "Personal")] });
const F = rec("f", { decision: "Scan receipts and shred the paper", links: [area("a-found", "Foundation")] });
const K = rec("k", { decision: "Mail the original receipts back", links: [person("kim", "Kim Lee")], createdAt: "2026-02-01T10:00:00Z" });
const ALL = [P, F, K];
const TODAY = "2026-03-11";
const kim = { personId: "kim", areas: ["a-found"] };

describe("which decision governs", () => {
  it("asked about one client: the decision made for her, with her area's set aside and the other area's nowhere", () => {
    const g = governing(ALL, "receipts", kim, TODAY);
    expect(g.rule?.id).toBe("k");
    expect(g.over.map((r) => r.id)).toEqual(["f"]);
    expect([...g.tied, ...g.split]).toEqual([]);
  });
  it("asked about an area: that area's, never another's and never one made for a single person in it", () => {
    expect(governing(ALL, "receipts", { area: "a-found" }, TODAY).rule?.id).toBe("f");
    expect(governing(ALL, "receipts", { area: "a-personal" }, TODAY).rule?.id).toBe("p");
    expect(governing(ALL, "receipts", { area: "a-found" }, TODAY).over).toEqual([]);
  });
  it("another client in the same area gets the area's", () => {
    expect(governing(ALL, "receipts", { personId: "dana", areas: ["a-found"] }, TODAY).rule?.id).toBe("f");
  });
  it("a person in no area with no decision of their own: only one made for everywhere reaches them", () => {
    expect(governing(ALL, "receipts", { personId: "zed", areas: [] }, TODAY).rule).toBeNull();
    const E = rec("e", { decision: "Photograph every receipt" });
    expect(governing([...ALL, E], "receipts", { personId: "zed", areas: [] }, TODAY).rule?.id).toBe("e");
    expect(governing([...ALL, E], "receipts", kim, TODAY).over.map((r) => r.id)).toEqual(["f", "e"]);
  });
  it("no place named and they apply in different places: all are shown, narrowest first, none picked", () => {
    const g = governing(ALL, "receipts", null, TODAY);
    expect(g.rule).toBeNull();
    expect(g.split.map((r) => r.id)).toEqual(["k", "p", "f"].sort((a, b) => (a === "k" ? -1 : b === "k" ? 1 : 0)));
  });
  it("no place named and one place between them: the newest governs and the other is said as also in force", () => {
    const two = [rec("o", { decision: "Receipts go in the blue folder" }), rec("n", { decision: "Receipts go in the app", createdAt: "2026-02-10T10:00:00Z" })];
    const g = governing(two, "receipts", null, TODAY);
    expect(g.rule?.id).toBe("n");
    expect(g.tied.map((r) => r.id)).toEqual(["o"]);
  });
  it("revoked: it no longer governs, the next widest does, and it is named as revoked only when nothing is in force", () => {
    const gone = [P, F, rec("k", { ...K.data, revokedAt: "2026-03-10T09:00:00Z" })];
    const g = governing(gone, "receipts", kim, TODAY);
    expect(g.rule?.id).toBe("f");
    expect(g.over).toEqual([]);
    expect(g.revoked.map((r) => r.id)).toEqual(["k"]);
    const none = governing([rec("k", { ...K.data, revokedAt: "2026-03-10T09:00:00Z" })], "receipts", kim, TODAY);
    expect(none.rule).toBeNull();
    expect(none.revoked.map((r) => r.id)).toEqual(["k"]);
  });
  it("replaced: the old one is out and the new one governs", () => {
    const g = governing([rec("old", { decision: "Receipts by mail", supersededById: "new" }), rec("new", { decision: "Receipts by photo", supersedesId: "old" })], "receipts", null, TODAY);
    expect(g.rule?.id).toBe("new");
    expect(g.tied).toEqual([]);
  });
  it("a first day still ahead: not in force yet, and said as later", () => {
    const soon = rec("s", { decision: "Receipts go to the bookkeeper", effectiveOn: "2026-04-01" });
    expect(inForce(soon.data, TODAY)).toBe(false);
    expect(startsLater(soon.data, TODAY)).toBe(true);
    expect(inForce(soon.data, "2026-04-01")).toBe(true);
    const g = governing([soon], "receipts", null, TODAY);
    expect(g.rule).toBeNull();
    expect(g.later.map((r) => r.id)).toEqual(["s"]);
  });
});

describe("the pieces", () => {
  it("a topic is every word of it, plural or not, in the decision or its reason", () => {
    expect(topicWords("the Receipts for my taxes")).toEqual(["receipt", "taxe"]);
    expect(isAbout(P.data, "receipt")).toBe(true);
    expect(isAbout(P.data, "paper receipts")).toBe(true);
    expect(isAbout(P.data, "receipts mileage")).toBe(false);
    expect(isAbout(rec("w", { decision: "Use the blue folder", why: "receipts get lost" }).data, "receipts")).toBe(true);
    expect(isAbout(P.data, "the")).toBe(false);
  });
  it("reach: a person is narrower than a project, a project than an area, an area than everywhere", () => {
    expect([reach(K.data), reach(rec("j", { links: [{ type: "project", id: "x", label: "X" }] }).data), reach(F.data), reach(rec("e", {}).data)]).toEqual([3, 2, 1, 0]);
  });
  it("a decision for a project reaches no person or area question", () => {
    expect(reaches(rec("j", { links: [{ type: "project", id: "x", label: "X" }] }).data, kim)).toBe(false);
  });
  it("the old single link reads as a home", () => {
    expect(reaches(rec("l", { linkedType: "org", linkedId: "a-found", linkedLabel: "Foundation" }).data, { area: "a-found" })).toBe(true);
  });
});
