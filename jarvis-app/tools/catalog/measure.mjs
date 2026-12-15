// What a render MEASURED, read off the real DOM and the real stylesheets in the browser, so the book's statuses are generated, never kept by hand:
//   faces        every control on the page (button, role=button, field) and the face it wears (its first class)
//   unregistered the controls whose face the kit has not registered (src/kit/faces.ts): the second gate, on the DOM
//   tokens       every kit name (custom property) the rules that draw this page read
//   handTyped    the literal design values in those rules (a colour, a size, a weight, a space or a radius typed by hand): the kit's debt
//                on this surface, listed so it can only be seen to shrink
export async function measurePage(page, registered) {
  return page.evaluate(({ registered }) => {
    const visible = (e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const controls = [...document.querySelectorAll("button, [role=button], input:not([type=hidden]):not([type=file]), textarea, select")]
      .filter((e) => visible(e) && !e.closest(".cat-refused"));
    const faceOf = (e) => (e.classList[0] ?? "(bare " + e.tagName.toLowerCase() + ")");
    const faceCount = {};
    const unregistered = [];
    for (const e of controls) {
      const f = faceOf(e);
      faceCount[f] = (faceCount[f] ?? 0) + 1;
      if (!registered.includes(f)) unregistered.push({ face: f, text: (e.getAttribute("aria-label") || e.textContent || e.getAttribute("placeholder") || "").trim().slice(0, 40) });
    }
    // The rules that draw this page: every style rule whose selector matches a visible element here.
    const els = [...document.querySelectorAll("body *")].filter(visible);
    const rules = [];
    const walk = (list) => {
      for (const r of list) {
        if (r.cssRules && !(r instanceof CSSStyleRule)) { if (!(r instanceof CSSMediaRule) || matchMedia(r.conditionText).matches) walk(r.cssRules); continue; }
        if (r instanceof CSSStyleRule) rules.push(r);
      }
    };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch { /* cross-origin */ } }
    const theme = document.documentElement.dataset.theme;
    const tokens = new Set();
    const handTyped = new Set();
    const DESIGN = /^(color|background|background-color|border-color|border(-top|-right|-bottom|-left)?(-color)?|outline-color|fill|stroke|box-shadow|font-size|font-weight|letter-spacing|line-height|padding(-top|-right|-bottom|-left|-inline|-block)?|margin(-top|-right|-bottom|-left|-inline|-block)?|gap|row-gap|column-gap|border-radius|border-(top|bottom)-(left|right)-radius)$/;
    const LITERAL_COLOUR = /#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?)\(\s*[0-9.]/;
    const LITERAL_LEN = /(^|[\s(,])-?(?!0(px|rem|em)?\b)[0-9.]+(px|rem|em|pt)\b/;
    for (const r of rules) {
      let hit = false;
      // A theme block's rule applies only in its theme.
      const t = /\[data-theme="?(dark|light)"?\]/.exec(r.selectorText);
      if (t && t[1] !== theme) continue;
      try { hit = els.some((e) => e.matches(r.selectorText)); } catch { hit = false; }
      if (!hit) continue;
      for (let i = 0; i < r.style.length; i++) {
        const prop = r.style[i];
        const val = r.style.getPropertyValue(prop);
        for (const m of val.matchAll(/var\(\s*(--[\w-]+)/g)) tokens.add(m[1]);
        if (prop.startsWith("--") || !DESIGN.test(prop)) continue;
        if (/^(font-weight)$/.test(prop) && /^\d{3}$/.test(val.trim())) handTyped.add(`${r.selectorText.slice(0, 80)} { ${prop}: ${val.trim()} }`);
        else if (LITERAL_COLOUR.test(val) || (LITERAL_LEN.test(val) && !/^border(-top|-right|-bottom|-left)?$/.test(prop))) handTyped.add(`${r.selectorText.slice(0, 80)} { ${prop}: ${val.trim().slice(0, 60)} }`);
      }
    }
    return { faces: faceCount, unregistered, tokens: [...tokens].sort(), handTyped: [...handTyped].sort() };
  }, { registered });
}
