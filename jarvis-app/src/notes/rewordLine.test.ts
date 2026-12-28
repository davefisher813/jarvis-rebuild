// ONE LINE OF A NOTE, SAID ANOTHER WAY WHERE IT STANDS (28 December 2026: "in my note on the kids it says Sadie's thirteen, she just turned fourteen, so
// change that"). The rest of the note is not touched, what is bold in it stays bold, and it can be put back exactly as it was.
import { describe, expect, it } from "vitest";
import { blocksToDoc, linesIn, putLine, rewordLine, type Doc } from "./docModel";

const p = (...content: object[]) => ({ type: "paragraph", ...(content.length ? { content } : {}) });
const t = (text: string, ...marks: string[]) => ({ type: "text", text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const item = (text: string, checked?: boolean) => (checked === undefined ? { type: "listItem", content: [p(t(text))] } : { type: "taskItem", attrs: { checked, taskId: null }, content: [p(t(text))] });
const doc = (...content: object[]) => ({ type: "doc", content }) as Doc;
const there = (d: Doc | null) => linesIn({ doc: d! });

describe("a line of a note, reworded", () => {
  it("changes the words that differ and nothing else, in a paragraph, a heading or a list", () => {
    const d = doc(p(t("Owen Whitlow, 12, lefty.")), p(t("Sadie Lund, 13, softball.")));
    expect(there(rewordLine(d, "Sadie Lund, 13, softball.", "Sadie Lund, 14, softball."))).toEqual(["Owen Whitlow, 12, lefty.", "Sadie Lund, 14, softball."]);
    const l = doc({ type: "taskList", content: [item("Cleats", true), item("Tape")] });
    expect(rewordLine(l, "Cleats", "New Cleats")!.content![0]!.content![0]).toEqual({ ...item("New Cleats", true) });
    expect(there(rewordLine(doc({ type: "bulletList", content: [item("Milk"), item("Eggs")] }), "Milk", "Oat Milk"))).toEqual(["Oat Milk", "Eggs"]);
  });
  it("keeps what is bold, or a link, in the rest of the line", () => {
    const d = doc(p(t("Door code is "), t("4471", "bold"), t(", hit pound "), t("after", "italic"), t(".")));
    expect(rewordLine(d, "Door code is 4471, hit pound after.", "Door code is 9902, hit pound after.")!.content![0]).toEqual(p(t("Door code is "), t("9902", "bold"), t(", hit pound "), t("after", "italic"), t(".")));
  });
  it("works on one side of a break, whether the break is a node or a character", () => {
    const nodes = doc(p(t("One"), { type: "hardBreak" }, t("Two"), { type: "hardBreak" }, t("Three")));
    expect(there(rewordLine(nodes, "Two", "Two and a Half"))).toEqual(["One", "Two and a Half", "Three"]);
    expect(rewordLine(nodes, "Two", "")!.content![0]).toEqual(p(t("One"), { type: "hardBreak" }, t("Three")));
    const typed = blocksToDoc([{ id: "b", type: "text", text: "Nora wears a medium.\nEli is a size 5 shoe." }]);
    expect(there(rewordLine(typed, "Eli is a size 5 shoe.", "Eli is a size 6 shoe."))).toEqual(["Nora wears a medium.", "Eli is a size 6 shoe."]);
  });
  it("takes a line out, and the list with its last one", () => {
    expect(there(rewordLine(doc(p(t("Keep")), { type: "bulletList", content: [item("Gone")] }), "Gone", ""))).toEqual(["Keep"]);
    expect(rewordLine(doc({ type: "bulletList", content: [item("Gone")] }), "Gone", "")).toEqual(doc(p()));
  });
  it("says so when no line reads that way", () => expect(rewordLine(doc(p(t("Here"))), "Not here", "x")).toBeNull());
  it("goes back exactly as it was, wherever the line stood", () => {
    const notes = [
      doc(p(t("One")), p(t("Two")), p(t("Three"))),
      doc(p(t("One"), { type: "hardBreak" }, t("Two"), { type: "hardBreak" }, t("Three"))),
      doc({ type: "taskList", content: [item("One", false), item("Two", false), item("Three", false)] }),
      doc({ type: "bulletList", content: [item("One"), item("Two"), item("Three")] }),
      blocksToDoc([{ id: "b", type: "text", text: "One\nTwo\nThree" }]),
    ];
    for (const d of notes) for (const [line, before] of [["Two", "One"], ["Three", "Two"]] as const) {
      expect(putLine(rewordLine(d, line, "")!, line, before)).toEqual(d);
      expect(rewordLine(rewordLine(d, line, "Something Else")!, "Something Else", line)).toEqual(d);
    }
    for (const d of notes.slice(0, 1)) expect(putLine(rewordLine(d, "One", "")!, "One")).toEqual(d);
  });
});
