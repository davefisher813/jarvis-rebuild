import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { posix } from "node:path";

// ---------------------------------------------------------------------------
// BACK GOES BACK (Dave 2026-09-21: "I need you to FULLY audit back buttons on
// every single page and the logic. There are a bunch that take you to other
// pages and not the previous page. It should always be the previous page").
//
// WHAT THE AUDIT FOUND, and it is not what it looked like. Ninety-one back
// controls. Sixty-five are a bare chevron that pops the flow's own state, and
// those are correct by construction: within a flow, the step you came from IS
// the previous page. Of the twenty-six that NAME a destination, every single
// one is mounted by exactly one parent, and that parent is what the label
// says. No label lies about its own parent.
//
// The failure is one level up. The shell can drop you into a flow from
// another tab, and the flow cannot tell:
//
//   Today -> Start Now  jumps into the Tasks flow's start screen, whose back
//                       said "All Tasks" and went there.
//   Email -> Connections jumps into the More tab's connections page, whose
//                       back said "Settings" and went there.
//
// Both labels were true about the component tree and false about the journey.
// shell/navOrigin.tsx carries the origin WITH the jump so only the page that
// jump opened can read it; an unrelated back (Settings -> Advanced -> back)
// never sees it and never changes.
//
// These laws hold the two halves: every cross-tab jump records where it came
// from, and a page reachable by one of those jumps offers the way back.
// ---------------------------------------------------------------------------

const { join } = posix;
const SRC = join(process.cwd().replace(/\\/g, "/"), "src");
const read = (f: string) => readFileSync(join(SRC, f), "utf8");
const SHELL = read("shell/AppShell.tsx");
const GOHOME = SHELL.slice(SHELL.indexOf("const goHome ="), SHELL.indexOf("const goHome =") + 300);
const BOOT = SHELL.slice(SHELL.indexOf("if (firstBoot.current) {"), SHELL.indexOf("if (firstBoot.current) {") + 120);

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e) && !/\.test\./.test(e)) out.push(p);
  }
  return out;
}

// THE SIDEBAR IS A ROOT (Dave, 2026-12-22: "The app opens on one huge chat screen. That screen is the app. Everything else ... lives in the pop-out sidebar and opens from there. ... The small talk bar at the bottom of the old pages is not his design and it goes."). A line in it is a new root move, as the tab bar's tap was: the origin is cleared and the way back is
// the conversation, so its doors are exempt here and held by "a line in the sidebar is a root move" below.
const SIDE = SHELL.slice(SHELL.indexOf("const newChat ="), SHELL.indexOf("return (", SHELL.indexOf("const newChat =")));

describe("a cross-tab jump remembers where it came from", () => {
  // The shell is the only thing that can change tabs, so this is the whole
  // surface: every setActive that is not the tab bar, the boot default or the
  // return itself has to go through `jump`.
  it("every navigation that changes tab goes through jump", () => {
    const body = SHELL.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    // jumpToEntity's whole body is inside one jump(), so its branches are
    // covered by the wrapper rather than line by line.
    const JUMPED = body.slice(body.indexOf("const jumpToEntity ="), body.indexOf("const [notesChrome"));
    // A NOTIFICATION IS A JUMP THE OS MADE, from outside the app: there is no
    // previous page in here to return to, and the switcher is its back. Both
    // halves are exempt -- the tap handler and openFromBanner, which is the
    // one function it calls that lands somewhere.
    const TAPPED = body.slice(body.indexOf("const openFromBanner ="), body.lastIndexOf("onNotificationTap") + 1200);
    const loose: string[] = [];
    for (const line of body.split("\n")) {
      if (!/setActive\(/.test(line)) continue;
      // The tab bar itself, the boot/migration default, and navBack's own
      // restore are roots, not jumps. goLife is a helper, and its CALLERS
      // are what decide whether a jump is happening.
      // (A page that came from More goes back to More: that is a root move like the tab bar, not a jump:
      // Notifications' own back link, 2026-10-05.)
      // Remodel stage 7 (Alfred's audit item 26, "the tab bar goes"): the tab bar's root move is now Home (goHome), and the boot
      // opens on the stack; both are roots, not jumps.
      if (/setActive\(o\.key\)|const goLife =/.test(line)) continue;
      if (GOHOME.includes(line) || BOOT.includes(line)) continue;
      if (SIDE.includes(line.trim())) continue;
      if (JUMPED.includes(line) || TAPPED.includes(line)) continue;
      if (!/jump\(/.test(line)) loose.push(line.trim().slice(0, 90));
    }
    expect(loose, "these change tab without recording an origin").toEqual([]);
  });

  // Remodel stage 7, Alfred's audit item 26: "Edit Tabs goes (the tab bar goes)". The tab tap's job (a new root, the origin
  // cleared, every pending intent dropped) is Home's now.
  it("Home is a new root and clears the origin", () => {
    expect(SHELL).not.toMatch(/<TabBar/);
    expect(GOHOME).toMatch(/setOrigin\(null\)/);
    expect(GOHOME).toMatch(/clearAllRef\.current\(\)/);
  });

  it("a line in the sidebar is a root move: every door clears the origin", () => {
    // 25 December 2026: a page that lives inside another place (Contacts in Brain) names that place, so its own back can say Conversation
    // instead of a page he was not on. The origin it carries is the conversation and nowhere else: still a root move.
    expect(SIDE).toMatch(/const open = \(run: \(\) => void, hub\?: string\) => \{ clearAllRef\.current\(\); setOrigin\(hub \? \{ key: "chat", label: "Conversation", hub \} : null\);/);
    for (const line of SIDE.split("\n").filter((l) => /setActive\(/.test(l) && !/^\s*\/\//.test(l))) expect(line, "through open(), or it clears the origin itself").toMatch(/open\(|setOrigin\(null\)|jump\(/);
  });

  // Going back must leave the tab you return to as a tab, not as a tab with
  // the sheet the jump opened still on top of it.
  it("going back closes whatever the jump opened", () => {
    const fn = SHELL.slice(SHELL.indexOf("const navBack ="), SHELL.indexOf("const navBack =") + 400);
    expect(fn).toMatch(/clearAllRef\.current\(\)/);
    expect(fn).toMatch(/setOrigin\(null\)/);
  });
});

describe("a back says where it leads", () => {
  it("a page opened from the menu never names the place it lives inside", () => {
    const pill = read("shared/BackPill.tsx");
    expect(pill).toMatch(/nav\.origin\.hub === label/);
    expect(pill, "the page's own back still runs, then the shell goes there").toMatch(/onClick\(\); nav\.back\(\);/);
    for (const door of ["brain", "area", "training", "reminders"]) expect(SIDE.split("\n").find((l) => l.trim().startsWith(door + ":")), door).toMatch(/, "(Brain|Full Day)"\)/);
  });

  // Since 26 December 2026 Settings is a closed list of five, and a page that left it is opened by its key from more than one place (the
  // sidebar's search, its subject's page as a guest, a page it stands inside). So a page that can be reached two ways is TOLD its back by the
  // flow, and only a page with one way in says it itself.
  it("each Settings page names the page its back opens", () => {
    const NAMES: Record<string, string> = { hub: "Settings", account: "You", learned: "What It Remembers", system: "System", about: "About" };
    const flow = read("more/MoreFlow.tsx");
    const seen: string[] = [];
    for (const m of flow.matchAll(/<(\w+Page)\b[^\n]*?onBack=\{(home|b\.run|\(\) => setRoute\("(\w+)"\))\}/g)) {
      const tag = flow.slice(m.index!, flow.indexOf("/>", m.index!));
      let src: string;
      try { src = read("settings/" + m[1] + ".tsx"); } catch { try { src = read("picks/" + m[1] + ".tsx"); } catch { continue; } }
      // The three legal pages are drawn by one screen, which holds their back.
      if (/<LegalScreen\b/.test(src)) src = read("settings/LegalScreen.tsx");
      const own = /back="([^"]+)"/.exec(src)?.[1] ?? /back(?:: \w+)? = "([^"]+)"/.exec(src)?.[1];
      seen.push(m[1]!);
      // Out to Settings, or to the host for a guest: the flow says which, unless Settings is the page's only way in.
      if (m[2] === "home") expect(/back=\{top\}/.test(tag) || own === "Settings", m[1]).toBe(true);
      // One tap inside another page, by whichever page opened it.
      else if (m[2] === "b.run") expect(tag, m[1]).toMatch(/back=\{b\.label\}/);
      else expect(own, m[1]).toBe(NAMES[m[3]!]);
    }
    expect(seen.length).toBeGreaterThan(20);
    // A back told by the flow is the guest's host or Settings, and never a third word.
    expect(flow).toMatch(/const top = guest\?\.back \?\? "Settings";/);
  });
});

// ---------------------------------------------------------------------------
// AND THE MODALS (Dave 2026-09-22: "make sure all modals and screens no
// matter where they are get addressed").
//
// The modal audit came back clean on the thing it was looking for: all sixty
// sheet render sites have BOTH a scrim tap and a Cancel, so no sheet in the
// app is a dead end. The gap was what happens AFTER one closes. A Cancel
// means "close this sheet" and leave you on the page behind it, which is
// right and must not change -- but when a cross-tab jump opened the sheet,
// the page behind it is a tab you never chose.
// ---------------------------------------------------------------------------
describe("no modal is a dead end", () => {
  it("every sheet can be dismissed by tapping its scrim", () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/className="sheet-scrim[^"]*"([^>]*)>/g)) {
        if (!/onClick/.test(m[1] ?? "")) bad.push(f.slice(SRC.length + 1));
      }
    }
    // The scrim is the exit that cannot be pushed below the fold, which is
    // how the Add-from-Your-Lifts sheet froze the app in September.
    expect([...new Set(bad)], "a sheet whose only exit can scroll away").toEqual([]);
  });
});

describe("closing a modal never strands you", () => {
  it("the shell draws one way home while a jump is live", () => {
    const pill = read("shell/ReturnPill.tsx");
    expect(pill, "it reads the origin").toMatch(/useNavOrigin\(\)/);
    // Remodel stage 7: with the tab bar gone, the same pill says Home where nothing jumped you. Alfred's live check (2026-12-19):
    // "Every page gets the bottom back pill." A claim no longer stands it down; the pill says Home while the page's own top
    // control offers the way back to the origin.
    // Dave, 2026-12-22: "The app opens on one huge chat screen. That screen is the app. Everything else ... lives in the pop-out sidebar and opens from there. ... The small talk bar at the bottom of the old pages is not his design and it goes."
    expect(pill, "a claim turns it into the way back to the conversation").toMatch(/if \(nav\.claimed\) return home \? <BackPill className="return-pill" label="Conversation"/);
    expect(pill, "the origin first").toMatch(/if \(nav\.origin\) return <BackPill/);
    expect(SHELL, "the shell mounts it once, outside every flow").toMatch(/back: <ReturnPill home=\{goHome\} \/>/);
  });

  // TWO BACKS OFFERING THE SAME WAY IS THE DRIFT THIS WHOLE PASS IS ABOUT. A page
  // whose own control already offers the way back to the origin claims it, and the
  // pill says Home for as long as that page is mounted (Alfred, 2026-12-19: every page gets the bottom pill).
  it("a page that offers its own way back claims the origin", () => {
    const helper = read("shell/navOrigin.tsx");
    expect(helper).toMatch(/return claim\(\);/);
    expect(SHELL, "and the claim is stable, or the effect claims in a loop")
      .toMatch(/const claim = useCallback\(/);
  });
});

// ONE BACK CONTROL (Dave 2026-10-18: "We don't need both of these. The labeled
// one should take place of the regular one everywhere"). The bare red chevron is
// gone; every back is the labeled pill, and its label is the screen it returns
// to, never a generic "Back".
describe("there is one back control and it names its destination", () => {
  it("nothing draws a back button except BackPill", () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      if (f.endsWith("/shared/BackPill.tsx")) continue;
      const src = readFileSync(f, "utf8");
      if (/<button[^>]*className="nav-back/.test(src)) bad.push(f.slice(SRC.length + 1));
    }
    expect(bad, "a hand-drawn back button").toEqual([]);
  });

  it("every BackPill has a label that is not Back", () => {
    const bad: string[] = [];
    for (const f of walk(SRC)) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/<BackPill\b([^>]*?)(?:\/>|>)/g)) {
        const attrs = m[1] ?? "";
        const lit = /label="([^"]*)"/.exec(attrs);
        if (!/label=/.test(attrs)) bad.push(f.slice(SRC.length + 1) + ": no label");
        else if (lit && (lit[1]!.trim() === "" || lit[1] === "Back")) bad.push(f.slice(SRC.length + 1) + ": label is " + JSON.stringify(lit[1]));
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("the page a jump opens offers the way back", () => {
  // The two the audit proved. Each says its own name when you reached it the
  // ordinary way and the origin's when a jump brought you.
  it("Start Now and Connections both defer to the origin", () => {
    for (const [f, own] of [
      ["tasks/screens/StartScreen.tsx", '"All Tasks"'],
      ["connections/ConnectionsPage.tsx", '"Settings"'],
    ] as const) {
      const src = read(f);
      expect(src, f + " must read the origin").toMatch(/useLeaveVia\(/);
      expect(src, f + " keeps its own label as the fallback").toContain(own);
      expect(src, f + " must render the resolved label").toMatch(/\{leave\.label\}/);
    }
  });

  // THE SIDE EFFECT SURVIVES. StartScreen's own back writes the stop point;
  // a version that swapped the handler out for the origin would drop it.
  it("a page's own close still runs before the shell returns", () => {
    const helper = read("shell/navOrigin.tsx");
    const fn = helper.slice(helper.indexOf("export function useLeaveVia"));
    // Alfred's live check (2026-12-19): a jump from Home is not claimed, so the shell's Home pill is the way there and this
    // button keeps its own way; own() still runs first, every time.
    expect(fn, "own() is called unconditionally").toMatch(/onBack: \(\) => \{ own\(\); if \(live\) nav\.back\(\); \}/);
    expect(read("tasks/screens/StartScreen.tsx"), "and the stop point is what it writes")
      .toMatch(/useLeaveVia\("All Tasks", \(\) => onBack\(suggestStopPoint\(text\)\)\)/);
  });

  // The other twenty-four labelled backs are correct BECAUSE each has one
  // parent. If a second mount appears, the label starts lying the way these
  // two did, and this is the test that says so before he has to find it.
  it("no page names a destination while more than one parent mounts it", () => {
    const files = walk(SRC);
    const text = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
    const OPT_IN = /useLeaveVia\(/;
    const bad: string[] = [];
    for (const [f, src] of text) {
      const labels = [...src.matchAll(/back="([A-Za-z][A-Za-z ]*)"/g)].map((m) => m[1]!).filter((l) => l !== "Back");
      if (labels.length === 0 || OPT_IN.test(src)) continue;
      const name = f.slice(f.lastIndexOf("/") + 1).replace(/\.tsx?$/, "");
      const mounts = new Set<string>();
      for (const [g, gs] of text) {
        if (g === f) continue;
        if (new RegExp("<" + name + "[\\s/>]").test(gs)) mounts.add(g);
      }
      if (mounts.size > 1) bad.push(`${name} says "${labels.join("/")}" but ${mounts.size} parents mount it`);
    }
    expect(bad, "a named back with two parents cannot be right for both").toEqual([]);
  });
});
