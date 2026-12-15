// kit.faces-on-screen: every control on every page the camera captured wears one of the kit's own faces (src/kit/faces.ts FACES). Read
// from the page record: the classes the browser held on the control, its first class being its face.
import { snapshotTargets, page, node } from "./_lib.mjs";
import { FACES } from "../../src/kit/faces.ts";

const KIT = new Set(FACES.map((f) => f.id));
const faceOf = (n) => (n.cls || "").trim().split(/\s+/)[0] || `(bare ${n.tag})`;

export default {
  id: "dom.kit-faces",
  what: "Every control on every captured page (docs/catalog/snapshots), by the first class the browser held on it, against the kit's faces.",
  measure: (s) => s.nodes.filter((n) => n.control && !KIT.has(faceOf(n))).map((n) => `${s.key}: control "${(n.label || n.full || n.text || "").slice(0, 40)}" wears ${faceOf(n)}, not a kit face`),
  targets: snapshotTargets,
  faults: [page([node("Go", { tag: "button", cls: "glow-btn", control: true, full: "Go" })])],
  cleans: [page([node("Go", { tag: "button", cls: "btn btn-primary", control: true, full: "Go" })])],
};
