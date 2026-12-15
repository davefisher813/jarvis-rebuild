// THE CAMERA'S SECOND EXPOSURE: the finished page, as data. Taken by tools/catalog/render.mjs on the same page and at the same moment as
// the picture, so a check can re-measure the finished surface without opening the builder (Dave's order, 2026-12-14, guarantee 2: "a check
// re-measures from the finished surface itself and never reuses the builder's own numbers or code path").
//
// It records only what the browser drew, never what a component computed: every visible element that carries its own words or is a
// control, with its classes, role, words, the colours and type the browser resolved for it, and its box; and the page's resolved kit
// values (every custom property on the root), so a check can tell which colour on the page is which kit name without importing the kit.
export async function snapshotPage(page) {
  return page.evaluate(() => {
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0;
    };
    const isControl = (e) => e.matches("button, [role=button], input:not([type=hidden]):not([type=file]), textarea, select");
    const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\s+/g, " ").trim();
    const nodes = [];
    const index = new Map();
    for (const e of document.querySelectorAll("body *")) {
      if (e.closest(".cat-refused") || !visible(e)) continue;
      const text = ownText(e);
      const control = isControl(e);
      if (!text && !control) continue;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      let up = e.parentElement, parent = -1;
      while (up && parent < 0) { parent = index.get(up) ?? -1; up = up.parentElement; }
      index.set(e, nodes.length);
      nodes.push({
        tag: e.tagName.toLowerCase(), cls: typeof e.className === "string" ? e.className : e.getAttribute("class") ?? "",
        role: e.getAttribute("role") ?? undefined, label: e.getAttribute("aria-label") ?? undefined, control: control || undefined,
        text: text.slice(0, 160), full: control ? (e.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 160) : undefined,
        color: cs.color, bg: cs.backgroundColor, fs: cs.fontSize, fw: cs.fontWeight, tt: cs.textTransform === "none" ? undefined : cs.textTransform,
        box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], parent: parent < 0 ? undefined : parent,
      });
    }
    const root = {};
    const rcs = getComputedStyle(document.documentElement);
    for (let i = 0; i < rcs.length; i++) {
      const p = rcs[i];
      if (p.startsWith("--")) root[p] = rcs.getPropertyValue(p).trim();
    }
    return { theme: document.documentElement.dataset.theme, width: innerWidth, root, nodes };
  });
}
