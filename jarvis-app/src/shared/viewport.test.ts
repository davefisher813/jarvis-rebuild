// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { trackVisualViewport, isIosStandalone, markStandalone, bandNow, scrolls, keepKeys, keptKeys } from "./viewport";

// The keyboard, as iOS reports it: the visual viewport shrinks and slides down
// the page, and nothing about window.innerHeight or the layout changes.
function fakeViewport(height: number, offsetTop: number) {
  const vv = new EventTarget() as EventTarget & { height: number; offsetTop: number };
  Object.defineProperties(vv, {
    height: { get: () => height, configurable: true },
    offsetTop: { get: () => offsetTop, configurable: true },
  });
  return {
    vv,
    move(h: number, top: number) {
      height = h;
      offsetTop = top;
      vv.dispatchEvent(new Event("resize"));
    },
  };
}

const install = (vv: EventTarget | undefined) =>
  Object.defineProperty(window, "visualViewport", { configurable: true, get: () => vv });

const read = () => ({
  h: document.documentElement.style.getPropertyValue("--vv-h"),
  top: document.documentElement.style.getPropertyValue("--vv-top"),
});

// A KEYBOARD IMPLIES A FOCUSED FIELD (2026-09-21). These tests used to move
// the visual viewport with nothing focused at all, which is a state iOS never
// produces: the keys come up BECAUSE something took focus. The band now
// trusts that -- with no field focused it reports the layout viewport, so a
// stale keyboard-up measurement cannot outlive the keyboard (see viewport.ts).
// So the tests that mean "the keyboard is up" now say so.
const focusAField = () => {
  const input = document.createElement("input");
  input.id = "kb";
  document.body.appendChild(input);
  input.focus();
  return input;
};

// jsdom's own innerHeight is 768, so a fixture that says the visual viewport
// is 844 tall with no keyboard was describing a device that cannot exist. It
// never mattered while the band read vv.height alone; it matters now that an
// unfocused band reports the LAYOUT viewport, so the two agree here and the
// tests that want them to differ say so themselves.
beforeEach(() => {
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
});

// innerHeight is redefined by the tests that measure --vv-bot, and the
// unfocused band reads it, so it is put back or one test's 768 becomes the
// next one's answer.
afterEach(() => {
  document.documentElement.removeAttribute("style");
  document.body.innerHTML = "";
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
});

describe("the sheet's visible band", () => {
  it("an old keyboard frame cannot repaint over a new viewport after cleanup", async () => {
    const old = fakeViewport(844, 0);
    install(old.vv);
    const stop = trackVisualViewport();
    focusAField();
    old.move(508, 310);
    stop();
    const fresh = fakeViewport(844, 0);
    install(fresh.vv);
    const release = trackVisualViewport();
    try {
      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(read()).toEqual({ h: "844px", top: "0px" });
      expect(document.documentElement.classList.contains("kb-up")).toBe(false);
    } finally { release(); }
  });
  it("states the band as soon as it starts, before any keyboard", () => {
    const k = fakeViewport(844, 0);
    install(k.vv);
    const stop = trackVisualViewport();
    expect(read()).toEqual({ h: "844px", top: "0px" });
    stop();
  });

  it("follows the keyboard: 508 tall, 310 down the page", () => {
    focusAField();
    const k = fakeViewport(844, 0);
    install(k.vv);
    const stop = trackVisualViewport();
    k.move(508, 310);
    // The write is queued to a frame; jsdom's rAF is a timer, so wait one.
    return new Promise<void>((done) => {
      setTimeout(() => {
        expect(read()).toEqual({ h: "508px", top: "310px" });
        stop();
        done();
      }, 40);
    });
  });

  it("stops listening when it is stopped", () => {
    const k = fakeViewport(844, 0);
    install(k.vv);
    trackVisualViewport()();
    k.move(508, 310);
    return new Promise<void>((done) => {
      setTimeout(() => {
        expect(read()).toEqual({ h: "844px", top: "0px" });
        done();
      }, 40);
    });
  });

  // The half that keeps every other browser on the layout it ships with: no
  // visualViewport means no properties, and the CSS falls back to 100dvh / 0.
  it("writes nothing at all where there is no visual viewport", () => {
    install(undefined);
    const stop = trackVisualViewport();
    expect(read()).toEqual({ h: "", top: "" });
    expect(document.documentElement.style.getPropertyValue("--vv-bot")).toBe("");
    stop();
  });

  // --vv-bot: the band read from the other end, which is what a bar anchored
  // to the bottom needs. Dave 2026-09-16: the Log button sat under the keys
  // the moment he typed a weight into a set.
  it("says how much of the layout the keyboard has taken", () => {
    focusAField();
    const k = fakeViewport(844, 0);
    install(k.vv);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    const stop = trackVisualViewport();
    expect(document.documentElement.style.getPropertyValue("--vv-bot")).toBe("0px");
    k.move(508, 0);
    return new Promise<void>((done) => {
      setTimeout(() => {
        expect(document.documentElement.style.getPropertyValue("--vv-bot")).toBe("336px");
        stop();
        done();
      }, 40);
    });
  });

  // A band that has been scrolled PAST the layout floor (iOS does this: the
  // 508-tall band sits 310 down an 844 page, 818 of 844 used) must not report
  // a negative inset, which in CSS would push the bar off the bottom.
  it("never reports a negative inset", () => {
    focusAField();
    const k = fakeViewport(508, 310);
    install(k.vv);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
    const stop = trackVisualViewport();
    expect(document.documentElement.style.getPropertyValue("--vv-bot")).toBe("0px");
    stop();
  });
});

// Dave, 2026-09-21, on a live Push Day: "The log another set and next
// exercise buttons are in the middle of the screen." They were. The Log bar
// sits at the foot of the VISIBLE band, and the band was still the one iOS
// reported while the keyboard was up -- minutes after it had gone, because
// there is no event for "the keyboard you measured is gone now".
describe("a band cannot outlive the keyboard that made it", () => {
  it("reports the whole viewport when nothing is focused, whatever the viewport remembers", () => {
    const k = fakeViewport(508, 310);   // the stale keyboard-up measurement
    install(k.vv);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    const stop = trackVisualViewport();
    expect(read(), "nothing is focused, so there is no keyboard").toEqual({ h: "844px", top: "0px" });
    expect(document.documentElement.style.getPropertyValue("--vv-bot")).toBe("0px");
    stop();
  });

  it("goes back to the whole viewport the moment the field is blurred", () => {
    const input = focusAField();
    const k = fakeViewport(508, 0);
    install(k.vv);
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 });
    const stop = trackVisualViewport();
    expect(read().h, "focused: the keys really are up").toBe("508px");
    input.blur();
    return new Promise<void>((done) => {
      setTimeout(() => {
        expect(read().h, "blurred: the bar comes back to the floor").toBe("844px");
        stop();
        done();
      }, 60);
    });
  });

  it("watches the moments the visual viewport does not speak for", () => {
    const k = fakeViewport(844, 0);
    install(k.vv);
    const seen: string[] = [];
    const realDoc = document.addEventListener.bind(document);
    const realWin = window.addEventListener.bind(window);
    document.addEventListener = ((t: string, ...rest: unknown[]) => { seen.push("doc:" + t); return realDoc(t, ...(rest as [EventListener])); }) as typeof document.addEventListener;
    window.addEventListener = ((t: string, ...rest: unknown[]) => { seen.push("win:" + t); return realWin(t, ...(rest as [EventListener])); }) as typeof window.addEventListener;
    const stop = trackVisualViewport();
    document.addEventListener = realDoc as typeof document.addEventListener;
    window.addEventListener = realWin as typeof window.addEventListener;
    // The blur that dismisses the keys, and the resumes that fire no resize
    // at all -- the same shape of gap main.tsx documents for the build check.
    expect(seen).toContain("doc:focusout");
    expect(seen).toContain("doc:visibilitychange");
    expect(seen).toContain("win:pageshow");
    stop();
  });
});

// THE HOME-SCREEN MARK (tab bar rebuild, 2026-10-13). Only a home-screen
// launch is marked; a browser tab, on any device, never is.
describe("markStandalone", () => {
  const nav = navigator as Navigator & { standalone?: boolean };
  afterEach(() => {
    delete nav.standalone;
    document.documentElement.classList.remove("ios-standalone");
  });
  it("marks a home-screen launch on iOS", () => {
    Object.defineProperty(nav, "standalone", { configurable: true, value: true });
    expect(isIosStandalone()).toBe(true);
    markStandalone();
    expect(document.documentElement).toHaveProperty("className", expect.stringContaining("ios-standalone"));
  });
  // The band iOS blurs is kept clear on every iPhone and iPad, installed or in a tab (Dave, 23 December 2026).
  it("marks an iPhone for the clear band at the top, and nothing else", () => {
    markStandalone();
    expect(document.documentElement.classList.contains("ios-top")).toBe(false);
    const ua = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X)");
    markStandalone();
    expect(document.documentElement.classList.contains("ios-top")).toBe(true);
    ua.mockRestore();
    markStandalone();
    expect(document.documentElement.classList.contains("ios-top")).toBe(false);
  });
  it("leaves a browser tab alone, and clears a stale mark", () => {
    document.documentElement.classList.add("ios-standalone");
    expect(isIosStandalone()).toBe(false);
    markStandalone();
    expect(document.documentElement.classList.contains("ios-standalone")).toBe(false);
  });
});

// THE BOX DOES NOT SLIDE WHEN THE KEYS COME AND GO (Dave's recording, 23 December 2026).
describe("the band, decided", () => {
  const s = { page: 844, seen: 844, top: 0, typing: true, guess: null, held: null };
  it.each([
    ["nothing focused", { ...s, typing: false, seen: 500 }, { h: 844, top: 0, bot: 0, up: false }],
    ["focused, no keys", s, { h: 844, top: 0, bot: 0, up: false }],
    ["the keys measured", { ...s, seen: 508, top: 310 }, { h: 508, top: 310, bot: 26, up: true }],
    ["remembered keys, before any reading", { ...s, guess: 336 }, { h: 508, top: 0, bot: 336, up: true }],
    ["a true reading beats the guess", { ...s, guess: 336, seen: 480 }, { h: 480, top: 0, bot: 364, up: true }],
    ["the keys are still leaving", { ...s, typing: false, seen: 508, held: 508 }, null],
    ["the keys have gone", { ...s, typing: false, seen: 700, held: 508 }, { h: 844, top: 0, bot: 0, up: false }],
  ])("%s", (_n, state, want) => expect(bandNow(state)).toEqual(want));
});

describe("the remembered keyboard", () => {
  beforeEach(() => localStorage.clear());
  it("is kept per width and way up, and refuses nonsense", () => {
    keepKeys(390, 844, 336);
    expect([keptKeys(390, 844), keptKeys(844, 390), keptKeys(430, 932)]).toEqual([336, null, null]);
    keepKeys(844, 390, 380); // taller than any keyboard could be, that way up
    expect(keptKeys(844, 390)).toBeNull();
    keepKeys(390, 844, null);
    expect(keptKeys(390, 844)).toBeNull();
    localStorage.setItem("haigen.kb.v1", "{oops");
    expect(keptKeys(390, 844)).toBeNull();
  });
});

describe("a chat box and its keys", () => {
  const W = window.innerWidth;
  const shell = () => {
    document.body.innerHTML = '<div class="app-shell"><div class="shell-bar"></div><div class="app-scroll"><p>words</p></div><div id="chat-dock-host"><textarea class="chat-box"></textarea></div></div>';
    return document.querySelector<HTMLTextAreaElement>(".chat-box")!;
  };
  const up = () => document.documentElement.classList.contains("kb-up");
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  let stop = () => {};
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
  afterEach(() => { stop(); vi.useRealTimers(); });
  const go = () => { const k = fakeViewport(844, 0); install(k.vv); stop = trackVisualViewport(); return k; };

  it("measures the keys once, then takes their place at the very moment of the next focus", async () => {
    const box = shell(), k = go();
    box.focus();
    expect(up(), "nothing remembered yet").toBe(false);
    k.move(508, 0);
    await wait(400);
    expect(keptKeys(W, 844)).toBe(336);
    box.blur();
    k.move(844, 0);
    await wait(500);
    expect(up()).toBe(false);
    box.focus();
    expect([up(), read().h], "no frame has passed").toEqual([true, "508px"]);
    k.move(490, 0);
    await wait(40);
    expect(read().h, "the true reading").toBe("490px");
    await wait(600);
    expect([up(), keptKeys(W, 844)]).toEqual([true, 354]);
  });

  it("gives the room back when no keyboard comes, and does not guess again", async () => {
    keepKeys(W, 844, 336);
    const box = shell(); go();
    box.focus();
    expect(up()).toBe(true);
    await wait(450);
    expect(up()).toBe(true);
    await wait(100);
    expect([up(), read().h, keptKeys(W, 844)]).toEqual([false, "844px", null]);
  });

  it("guesses for the conversation's box only", () => {
    keepKeys(W, 844, 336);
    go();
    focusAField();
    expect(up()).toBe(false);
  });

  it("holds the band while the keys leave, lets go when they have, and never waits past 350 ms", async () => {
    const box = shell(), k = go();
    box.focus(); k.move(508, 0); await wait(40);
    box.blur(); await wait(100);
    expect([up(), read().h]).toEqual([true, "508px"]);
    k.move(844, 0); await wait(40);
    expect([up(), read().h]).toEqual([false, "844px"]);
    box.focus(); k.move(508, 0); await wait(40);
    box.blur(); await wait(400); // no word from iOS that they went
    expect([up(), read().h]).toEqual([false, "844px"]);
  });

  const drag = (on: Element, dx: number, dy: number, held = 0) => {
    const ev = (type: string, x: number, y: number, at: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(e, { touches: { value: [{ clientX: x, clientY: y }] }, timeStamp: { value: at } });
      on.dispatchEvent(e);
      return e.defaultPrevented;
    };
    ev("touchstart", 100, 100, 1000);
    return ev("touchmove", 100 + dx, 100 + dy, 1010 + held);
  };
  const size = (el: Element, o: Record<string, number>) => { for (const [n, v] of Object.entries(o)) Object.defineProperty(el, n, { configurable: true, writable: true, value: v }); };

  it("a drag on what cannot scroll moves nothing, and only while the keys are up", async () => {
    const box = shell(), k = go(), bar = document.querySelector(".shell-bar")!, p = document.querySelector("p")!, list = document.querySelector<HTMLElement>(".app-scroll")!;
    expect(drag(bar, 0, 30)).toBe(false);
    box.focus(); k.move(508, 0); await wait(40);
    expect([drag(bar, 0, 30), drag(box, 0, 30), drag(p, 0, 30)], "the list is shorter than the band").toEqual([true, true, true]);
    list.style.overflowY = "auto";
    size(list, { scrollHeight: 900, clientHeight: 400, scrollTop: 200 });
    // A list that scrolls is never stopped, whichever way the first twitch went: one stopped move ends the scroll for the whole drag on iOS.
    expect([drag(p, 0, 30), drag(p, 0, -30), drag(p, 30, 0), drag(p, 1, 0)]).toEqual([false, false, false, false]);
    size(list, { scrollTop: 500 });
    expect([drag(p, 0, -30), drag(p, 0, 30)], "at its end the list holds it itself").toEqual([false, false]);
    expect(drag(box, 0, 30, 600), "a held press is moving the cursor").toBe(false);
    document.querySelector(".app-shell")!.insertAdjacentHTML("beforeend", '<div class="sheet-scrim"><b>x</b></div>');
    expect(drag(document.querySelector("b")!, 0, 30)).toBe(false);
    document.querySelector("#chat-dock-host")!.setAttribute("hidden", "");
    expect(drag(bar, 0, 30), "another page is not fitted to the band").toBe(false);
    document.querySelector("#chat-dock-host")!.removeAttribute("hidden");
    box.blur(); k.move(844, 0); await wait(400);
    expect(drag(bar, 0, 30)).toBe(false);
  });

  it("a row that scrolls either way counts as something that scrolls", () => {
    shell();
    const root = document.querySelector(".app-shell")!, row = document.querySelector<HTMLElement>(".shell-bar")!;
    expect(scrolls(row, root)).toBe(false);
    row.style.overflowX = "auto";
    size(row, { scrollWidth: 600, clientWidth: 300, scrollLeft: 0 });
    expect(scrolls(row, root)).toBe(true);
  });
});
