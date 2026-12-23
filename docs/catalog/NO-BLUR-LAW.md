# No blurred top bar, in any of Dave's apps

Dave, 23 December 2026: "I want this fixed forever." And, widening it: "And I never ever ever want to see this blurry shit at the top of another one of my fucking apps."

This is the law for every app of his, not only HAiGEN. An app without the check does not ship a header.

## The rule

1. Nothing in the app blurs, frosts, fades, masks or scales the top bar, what is in it, or the page it sits on. The bar is the solid page colour.
2. On an iPhone nothing is drawn in the band iOS blurs by itself. iOS paints that blur over the page, so no style of ours turns it off reliably. Measured on his phone: it starts under the clock and ends about 45 points lower.
3. The build fails if either half is broken.

## Putting it in another app

1. `index.html`, in the head, before the first paint: if the device is an iPhone or iPad, add the class `ios-top` to `<html>`. Status bar style `default`, never `black-translucent`.
2. Styles: `:root { --top-clear: env(safe-area-inset-top, 0px); }` and `html.ios-top { --top-clear: calc(env(safe-area-inset-top, 0px) + 46px); }`. The bar, sheets, sidebars and full-screen pages all start at `--top-clear`, never at the raw inset.
3. Copy `jarvis-app/tools/bar-gate.mjs`, change the class names in `PART` and `GROUND` to that app's bar, and run it first in its build command.
4. Copy the planted cases and the 430-wide measurement from `jarvis-app/src/laws/topBarSharp.test.ts`.

## What it costs, and what it does not prove

A strip of plain page colour, 46 points tall, sits between the clock and the bar on an iPhone. Closing it brings the blur back.
The check proves where the bar is and that nothing of ours softens it. No browser off an iPhone draws iOS's own blur, so his phone is the last word.
