// walls.share-stated: wherever a page offers to share (a control that starts with Share), it says above that control, in words, what the
// coach sees and what the coach never sees, each with at least one line under it. The pages measured are found by what they draw, so a
// new share screen is held to it too; a book with no share screen leaves this check nothing to measure, and the gate counts that as
// unenforced.
import { snapshots, words, page, node } from "./_lib.mjs";

const SHARE = /^Share\b/;
const SEES = /\bSees\b/;
const NEVER = /\bNever Sees\b/;

function measure(s) {
  const out = [];
  for (const c of s.nodes.filter((n) => n.control && SHARE.test(words(n)))) {
    const y = c.box[1];
    const above = s.nodes.filter((n) => !n.control && n.box[1] + n.box[3] <= y);
    const never = above.find((n) => NEVER.test(n.text));
    const sees = above.find((n) => SEES.test(n.text) && !NEVER.test(n.text));
    const under = (head, stop) => head && above.some((n) => n !== head && n.box[1] > head.box[1] && (!stop || n.box[1] < stop.box[1]));
    if (!sees) out.push(`${s.key}: "${words(c)}" with nothing above it saying what the coach sees`);
    else if (!under(sees, never && never.box[1] > sees.box[1] ? never : null)) out.push(`${s.key}: what the coach sees is a heading with nothing under it`);
    if (!never) out.push(`${s.key}: "${words(c)}" with nothing above it saying what the coach never sees`);
    else if (!under(never, null)) out.push(`${s.key}: what the coach never sees is a heading with nothing under it`);
  }
  return out;
}

const at = (text, y, extra = {}) => node(text, { box: [16, y, 300, 20], ...extra });
const share = (y) => at("Share with Coach", y, { tag: "button", cls: "btn", control: true, full: "Share with Coach" });
export default {
  id: "dom.share-before",
  what: "Every captured page that offers a Share control, by the positions the browser drew its words at.",
  measure,
  targets: () => snapshots().filter((s) => s.nodes.some((n) => n.control && SHARE.test(words(n)))).map((s) => ({ id: s.key, input: s })),
  faults: [
    page([at("Name", 100), share(200)]),
    page([at("Coach Sees", 100), at("Your Workouts", 130), share(200), at("Coach Never Sees", 300), at("Your Calendar", 330)]),
  ],
  cleans: [page([at("Coach Sees", 100), at("Your Workouts", 130), at("Coach Never Sees", 200), at("Your Calendar", 230), share(300)])],
};
