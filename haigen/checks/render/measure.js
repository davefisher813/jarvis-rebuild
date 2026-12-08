// Runs INSIDE the page (Playwright's page.evaluate). Plain JavaScript, no imports.
// Measures catalog H, the alignment grid, on whatever screen is open, from what a person can see:
//   H1  one text edge per card: every row in a card starts its words at one x
//   H3  one trailing edge per card: every row that draws something after its words (a value, a time, a chevron) ends it at one x
//   H6  a section head sits flush with the cards under it
//   margin  every top-level card sits at the screen margin (--screen-x), both sides
// "Visible" means the browser would paint it on top at that point: hidden swipe actions, clipped ticker rows and
// covered layers are not measured.
(function measureAlignment(opts) {
  const tol = (opts && opts.tolerance) || 2;
  const vw = window.innerWidth;
  const margin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--screen-x")) || 16;
  const out = { margin, findings: [], cards: 0, rows: 0 };
  const shown = (el) => {
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0) return false;
      if (n.getAttribute("aria-hidden") === "true" && n.tagName !== "svg") return false;
    }
    return true;
  };
  // The topmost element at a point must be this one or inside it: anything else is covering it.
  const onTop = (el, x, y) => {
    if (x < 0 || y < 0 || x >= vw || y >= window.innerHeight) return false;
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  };
  const describe = (el) => {
    const t = (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
    return `${el.tagName.toLowerCase()}.${String(el.className).trim().split(/\s+/).slice(0, 3).join(".")} "${t}"`;
  };
  // Visible text runs (and glyphs) inside an element, as rects.
  const runs = (root) => {
    const rects = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || !shown(n.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        if (!onTop(n.parentElement, r.left + Math.min(4, r.width / 2), r.top + r.height / 2)) continue;
        rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, el: n.parentElement, text: true });
      }
    }
    for (const g of root.querySelectorAll("svg, img")) {
      const r = g.getBoundingClientRect();
      if (r.width < 4 || !shown(g) || !onTop(g, r.left + r.width / 2, r.top + r.height / 2)) continue;
      rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom, el: g, text: false });
    }
    return rects;
  };
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
  };
  // A list is a card, or a schedule list drawn without one. A row is any element in it whose class says row (".row",
  // ".lib-row", ".sched-row", ...), at least 32 tall, and not inside another row of the same list.
  const LIST = ".card, .sched-list";
  const isRow = (el) => [...el.classList].some((c) => c === "row" || /-row$/.test(c));
  const rowsOf = (card) => [...card.querySelectorAll("*")].filter((r) => isRow(r) && r.closest(LIST) === card && shown(r) && inView(r)
    && r.getBoundingClientRect().height >= 32 && ![...card.querySelectorAll("*")].some((o) => o !== r && isRow(o) && o.contains(r)));
  const cards = [...document.querySelectorAll(LIST)].filter((c) => shown(c) && inView(c) && !c.parentElement.closest(".sched-list"));
  // The row's own columns: step down through single wrappers, then its laid-out children in order.
  const columns = (row) => {
    let n = row;
    for (;;) {
      const kids = [...n.children].filter((k) => shown(k) && getComputedStyle(k).position !== "absolute" && k.getBoundingClientRect().width > 0);
      if (kids.length === 1 && kids[0].children.length) { n = kids[0]; continue; }
      return kids;
    }
  };
  for (const card of cards) {
    const rows = rowsOf(card);
    if (!rows.length) continue;
    out.cards++;
    const starts = [], ends = [];
    for (const row of rows) {
      const rs = runs(row);
      const words = rs.filter((r) => r.text);
      if (!words.length) continue;
      out.rows++;
      // The text edge is where the row's FIRST line of words starts: the topmost line, leftmost run on it.
      // The row's body is its widest column (the one that grows: the name and its sub line). Anything before it is the
      // leading column (a tile, a time) and anything after it is the trailing column.
      const cols = columns(row);
      const widths = cols.map((c) => c.getBoundingClientRect().width);
      const body = widths.indexOf(Math.max(...widths));
      const inBody = words.filter((r) => cols[body] && cols[body].contains(r.el));
      if (!inBody.length) continue;
      const top = Math.min(...inBody.map((r) => r.top));
      const first = inBody.filter((r) => r.top < top + 4).sort((a, b) => a.left - b.left)[0];
      starts.push({ x: first.left, row, el: first.el });
      // The trailing column: whatever the row draws after the column that holds its words (a value, a time, a chevron).
      // A row with nothing after its words has no trailing column and is not measured for H3.
      const tail = rs.filter((r) => cols.slice(body + 1).some((c) => c.contains(r.el)));
      if (tail.length) {
        const last = tail.sort((a, b) => b.right - a.right)[0];
        ends.push({ x: last.right, row, el: last.el });
      }
    }
    const spread = (xs) => {
      const vals = xs.map((s) => Math.round(s.x));
      return { min: Math.min(...vals), max: Math.max(...vals), distinct: [...new Set(vals)] };
    };
    if (starts.length >= 2) {
      const s = spread(starts);
      if (s.max - s.min > tol) {
        const mode = s.distinct.map((v) => [v, starts.filter((x) => Math.abs(Math.round(x.x) - v) <= tol).length]).sort((a, b) => b[1] - a[1])[0][0];
        for (const x of starts) if (Math.abs(x.x - mode) > tol) {
          out.findings.push({ law: "H1", card: describe(card), row: describe(x.row), detail: `words start at ${Math.round(x.x)}, the card's text edge is ${mode}`, box: x.row.getBoundingClientRect().toJSON(), at: x.x, expect: mode });
        }
      }
    }
    if (ends.length >= 2) {
      const e = spread(ends);
      if (e.max - e.min > tol) {
        const mode = e.distinct.map((v) => [v, ends.filter((x) => Math.abs(Math.round(x.x) - v) <= tol).length]).sort((a, b) => b[1] - a[1])[0][0];
        for (const x of ends) if (Math.abs(x.x - mode) > tol) {
          out.findings.push({ law: "H3", card: describe(card), row: describe(x.row), detail: `the last thing ends at ${Math.round(x.x)}, the card's trailing edge is ${mode}`, box: x.row.getBoundingClientRect().toJSON(), at: x.x, expect: mode });
        }
      }
    }
  }
  // margin: a card that is not inside another card sits at --screen-x on both sides.
  for (const card of cards) {
    if (card.parentElement.closest(".card") || card.closest(".sheet, .sheet-scrim, [role=dialog]") && !opts.inSheet) continue;
    const r = card.getBoundingClientRect();
    if (Math.abs(r.left - margin) > tol || Math.abs(vw - r.right - margin) > tol) {
      out.findings.push({ law: "margin", card: describe(card), row: "", detail: `card spans ${Math.round(r.left)} to ${Math.round(r.right)}; the margin is ${margin} each side (${margin} to ${vw - margin})`, box: r.toJSON(), at: r.left, expect: margin });
    }
  }
  // H6: a section head's words start at the left edge of the card right under it.
  for (const head of document.querySelectorAll(".sh2")) {
    if (!shown(head) || !inView(head)) continue;
    const words = runs(head).filter((r) => r.text);
    if (!words.length) continue;
    let next = head.nextElementSibling;
    while (next && !next.matches(".card") && !next.querySelector(".card")) next = next.nextElementSibling;
    const card = next && (next.matches(".card") ? next : next.querySelector(".card"));
    if (!card) continue;
    // A head that leads with a chip (the area's capsule) starts where the capsule starts, not where its words do.
    const boxed = [...head.querySelectorAll("*")].filter((e) => {
      if (!shown(e)) return false;
      const cs = getComputedStyle(e);
      const bg = cs.backgroundColor.match(/[\d.]+/g);
      return (bg && (bg.length < 4 || Number(bg[3]) > 0)) || cs.backgroundImage !== "none" || cs.boxShadow !== "none"
        || (parseFloat(cs.borderLeftWidth) > 0 && cs.borderLeftStyle !== "none");
    }).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 4 && r.height > 4);
    const x = Math.min(...words.map((r) => r.left), ...boxed.map((r) => r.left));
    const cl = card.getBoundingClientRect().left;
    if (Math.abs(x - cl) > tol) {
      out.findings.push({ law: "H6", card: describe(card), row: describe(head), detail: `the head's words start at ${Math.round(x)}, the card under it at ${Math.round(cl)}`, box: head.getBoundingClientRect().toJSON(), at: x, expect: cl });
    }
  }
  return out;
})
