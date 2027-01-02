// THE TOP BAR IS SHARP, AND THE BUILD HOLDS IT THERE (Dave, 23 December 2026: "I want this fixed forever."). Two halves, both refused here:
//   1  nothing in the app may blur, frost, fade, mask or scale the bar, what is in it, or the page it sits on;
//      (a sheet's backdrop lies over the bar, so it only dims: 25 December 2026);
//   2  on an iPhone the bar starts below the band iOS itself blurs (measured on his phone: the clock, then about 45 points).
// Run by tools/catalog-gate.mjs, so `npm run build` fails; laws/topBarSharp.test.ts plants each way back in and measures the real page.
export const BAND = 45;
export const BAR_COMPONENTS = ["src/shell/TopBar.tsx", "src/shell/FrontSwitch.tsx", "src/shared/PageHeader.tsx"];

const PART = /\.(shell-(bar|back|brand|btn|count|title|ends)|pagebar(-row|-acts|-title)?|nav-bar|nav-title|front-switch|front-count|return-pill|back-pill)(?![\w-])/;
const GROUND = /^(:root|html|body|#root|\*|\.app-shell)(\[[^\]]*\]|\.[\w-]+|:(root|before|after|:before|:after))*$/;
const HARM = [
  [/(^|;)\s*(-webkit-)?(backdrop-)?filter\s*:(?!\s*none)/, "a filter"],
  [/(^|;)\s*(-webkit-)?mask(-image)?\s*:(?!\s*none)/, "a mask"],
  [/(^|;)\s*opacity\s*:(?!\s*1(\.0+)?\s*(;|!|$))/, "a fade", true],
  [/(^|;)\s*(transform|scale|zoom)\s*:(?!\s*(none|1\s*(;|$)))/, "a scale or a move"],
  [/(^|;)\s*(mix-blend-mode|will-change)\s*:(?!\s*(normal|auto))/, "a layer of its own"],
  [/(^|;)\s*text-shadow\s*:(?!\s*none)/, "a soft edge on its words"],
];
const plain = (css) => css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
/** Split only outside functional selectors and attributes. A + inside :has() leaves the target unchanged. */
const split = (sel, separators = ",") => { const o = [""]; let d = 0; for (const c of sel) { if ("([".includes(c)) d++; if (")]".includes(c)) d--; if (separators.includes(c) && !d) o.push(""); else o[o.length - 1] += c; } return o.map((s) => s.trim()); };
/** The part of a selector that is drawn on: after ".shell-bar ~" it is no longer the bar. */
const target = (sel) => split(sel, "~+").at(-1);

/** sheets: [{ name, css }], html: index.html, code: [{ name, code }] for the components that draw the bar. */
export function refuseBar({ sheets, html, code }) {
  const bad = [], say = (name, at, what) => bad.push({ pick: "bar", name, at, what });
  const all = sheets.map((s) => ({ name: s.name, css: plain(s.css) }));
  for (const { name, css } of all) {
    for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      const line = () => css.slice(0, m.index + m[1].length - m[1].trimStart().length).split("\n").length;
      for (const sel of split(m[1])) {
        const t = target(sel), last = t.split(/\s*>\s*|\s+/).pop() ?? "";
        const bar = PART.test(t), ground = GROUND.test(last) && !/::?(before|after)/.test(last);
        if (/\.sheet-scrim(\[[^\]]*\]|[.:][\w-]+)*$/.test(t) && /(^|;)\s*(-webkit-)?(backdrop-)?filter\s*:(?!\s*none)/.test(m[2])) say(name, line(), `a blur over the page and its top bar when a sheet opens: ${sel}`);
        if (!bar && !ground) continue;
        // A press may dim a control. It may never add frost, even while the finger is down.
        for (const [re, what, allowPress] of HARM) if (re.test(m[2]) && !(allowPress && /:active/.test(t))) say(name, line(), `${what} on the top bar: ${sel}`);
        if (/\.(shell-bar|pagebar|nav-bar)(?![\w-])[^ >]*$/.test(t) && !/::/.test(t)) {
          for (const [, bg] of m[2].matchAll(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/g)) {
            if (!/^var\(--(bg|hg-canvas|bar-solid)\)$/.test(bg.trim())) say(name, line(), `a top bar that is not the solid page colour: ${bg}`);
          }
        }
      }
    }
    // The raw inset is the clock only, so a page that starts there starts inside the blur.
    css.split("\n").forEach((l, i) => { if (/env\(\s*safe-area-inset-top/.test(l) && !/--app-h\s*:|--top-clear\s*:|var\(--safe-top,\s*env\(/.test(l)) say(name, i + 1, "the raw top inset, which starts under the clock and inside the blur; read --top-clear"); });
  }
  const css = all.map((s) => s.css).join("\n");
  const band = [...css.matchAll(/--top-clear\s*:\s*([^;}]+)/g)].map((m) => m[1].trim());
  const want = band.filter((v) => /^calc\(env\(safe-area-inset-top, 0px\) \+ \d+px\)$/.test(v) && Number(/\+ (\d+)px/.exec(v)[1]) >= BAND);
  if (!/html\.ios-top\s*\{\s*--top-clear\s*:/.test(css) || want.length !== 1 || band.some((v) => v !== want[0] && v !== "env(safe-area-inset-top, 0px)")) say("styles", 0, `the band iOS blurs is not kept clear: html.ios-top must give --top-clear the inset plus at least ${BAND}px`);
  if (!/:root\s*\{[^}]*--safe-top\s*:\s*var\(--top-clear\)/.test(css)) say("styles", 0, "--safe-top no longer includes the band iOS blurs");
  if (!/\.shell-bar\s*\{[^}]*padding\s*:\s*var\(--safe-top\)/.test(css)) say("styles", 0, "the top bar no longer starts below --safe-top");
  if (!/if \(ios\) document\.documentElement\.classList\.add\("ios-top"\)/.test(html.slice(0, html.indexOf("</head>")))) say("index.html", 0, "html.ios-top is not set before the first paint");
  if (/status-bar-style"\s+content="black-translucent"/.test(html)) say("index.html", 0, "the translucent status bar, which lets iOS blur the page");
  for (const f of code) if (/\b(blur|(?:webkit)?backdropFilter|filter|opacity|maskImage)\b\s*[:(]/i.test(f.code)) say(f.name, 0, "a blur, filter or fade written into the bar's own component");
  return bad;
}
