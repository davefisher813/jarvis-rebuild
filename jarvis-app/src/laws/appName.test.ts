import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// THE APP ON HIS HOME SCREEN IS HAiGEN (Dave, 23 December 2026, over a red J named JARVIS: "This should be the haigen lol"). What a phone saves when the
// icon is added: the name, the mark, the launch picture. The mark has a file name the old one never had, so no cache can hand the red J back.
const at = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const size = (f: string) => { const b = readFileSync(join(process.cwd(), f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

describe("the name and mark a phone saves", () => {
  const html = at("index.html"), manifest = JSON.parse(at("public/manifest.webmanifest")) as { name: string; short_name: string; icons: { src: string; sizes: string }[]; shortcuts: { icons?: { src: string }[] }[] };
  it("is named HAiGEN everywhere a phone reads a name", () => {
    expect(html).toMatch(/<title>HAiGEN<\/title>/);
    expect(html).toMatch(/apple-mobile-web-app-title" content="HAiGEN"/);
    expect(html).toMatch(/<div class="wm">HAiGEN<\/div>/);
    expect([manifest.name, manifest.short_name]).toEqual(["HAiGEN", "HAiGEN"]);
    expect(at("ios/App/App/Info.plist")).toMatch(/<key>CFBundleDisplayName<\/key>\s*<string>HAiGEN<\/string>/);
    expect(at("public/manifest.webmanifest")).not.toMatch(/jarvis/i);
  });
  it("wears the H under its own file name, at the size it says", () => {
    expect(html).toMatch(/rel="apple-touch-icon" sizes="180x180" href="\/haigen-icon-180\.png"/);
    const all = [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons ?? [])].map((i) => i.src);
    for (const src of all) { expect(src).toMatch(/^\/haigen-icon-\d+\.png$/); expect(existsSync(join(process.cwd(), "public", src)), src).toBe(true); }
    for (const n of [180, 192, 512]) expect(size(`public/haigen-icon-${n}.png`)).toEqual([n, n]);
    expect(at("public/sw.js")).not.toMatch(/"\/icon-/);
  });
});
