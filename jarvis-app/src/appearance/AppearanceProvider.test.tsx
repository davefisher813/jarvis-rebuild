// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppearanceProvider, useAppearance } from "./AppearanceProvider";
import AppearancePage from "../settings/AppearancePage";
import ToastHost from "../shared/ToastHost";
import { resetToasts } from "../shared/toast";

// fine:0, fine:5, fine:9 and fine:10 (Dave, 22 December 2026: where a pick and the current app disagree, the pick wins).
let light = false;
let turned: (() => void)[] = [];
const root = document.documentElement;
const stored = () => JSON.parse(localStorage.getItem("jarvis.appearance") ?? "null") as Record<string, unknown>;
let api: ReturnType<typeof useAppearance>;
function Probe() { api = useAppearance(); return null; }
const open = () => render(<AppearanceProvider><Probe /><AppearancePage onBack={() => {}} /><ToastHost /></AppearanceProvider>);
const pick = (label: string, option: string) => { fireEvent.click(screen.getByLabelText(label)); fireEvent.click(screen.getByRole("menuitemradio", { name: option })); };

beforeEach(() => {
  localStorage.clear(); light = false; turned = [];
  vi.stubGlobal("matchMedia", (q: string) => ({ get matches() { return q.includes("light") && light; }, addEventListener: (_: string, f: () => void) => { turned.push(f); }, removeEventListener: () => {} }));
});
afterEach(() => { resetToasts(); vi.unstubAllGlobals(); });

describe("the theme follows the device (fine:0)", () => {
  it("with nothing chosen it is the device's, and turns when the device turns", () => {
    light = true;
    open();
    expect(root.dataset.theme).toBe("light");
    light = false;
    act(() => turned.forEach((f) => f()));
    expect(root.dataset.theme).toBe("dark");
  });
  it("a theme he already had is kept, and a pick stops the following", () => {
    light = true;
    localStorage.setItem("jarvis.appearance", JSON.stringify({ theme: "dark" }));
    open();
    expect(root.dataset.theme).toBe("dark");
    pick("Theme", "Follow Device");
    expect(root.dataset.theme).toBe("light");
    pick("Theme", "Dark");
    expect(root.dataset.theme).toBe("dark");
    expect(stored()).toMatchObject({ theme: "dark", follow: false });
  });
  it("the first paint reads the same record and the same device, before the app loads", () => {
    const script = /<script>\s*\/\/ THE PALETTE[\s\S]*?<\/script>/.exec(readFileSync(join(__dirname, "../../index.html"), "utf8"))![0].replace(/<\/?script>/g, "");
    const paint = () => { root.removeAttribute("data-theme"); (0, eval)(script); return root.dataset.theme; };
    light = true;
    expect(paint()).toBe("light");
    localStorage.setItem("jarvis.appearance", JSON.stringify({ theme: "dark" }));
    expect(paint()).toBe("dark");
    localStorage.setItem("jarvis.appearance", JSON.stringify({ theme: "dark", follow: true, density: "compact" }));
    expect(paint()).toBe("light");
    expect(root.dataset.density).toBe("compact");
  });
});

it("density is Comfortable until he picks Compact, and Compact is Appendix H.2's numbers (fine:5)", () => {
  open();
  expect(root.dataset.density).toBe("comfortable");
  pick("Density", "Compact");
  expect(root.dataset.density).toBe("compact");
  expect(readFileSync(join(__dirname, "../styles/jarvis-design-system.css"), "utf8")).toContain(':root[data-density="compact"] { --row-h: 52px; --section-gap: 16px; --action-h: 48px; }');
});

it("a device that keeps its own look ignores the account's copy (fine:9)", () => {
  open();
  act(() => api.applyAppearance({ theme: "dark", palette: "sage" }));
  expect(root.dataset.palette).toBe("sage");
  fireEvent.click(screen.getByRole("switch", { name: "Keep This Look on This Device" }));
  act(() => api.applyAppearance({ theme: "light", palette: "glacier" }));
  expect(root.dataset.palette).toBe("sage");
  pick("Palette", "Carbon");
  expect(root.dataset.palette).toBe("carbon");
});

it("Reset names what changes, waits for the tap, and Undo puts every choice back (fine:10)", () => {
  localStorage.setItem("jarvis.appearance", JSON.stringify({ theme: "light", palette: "sage", textSize: "larger", accents: "riviera" }));
  open();
  fireEvent.click(screen.getByText("Reset Appearance"));
  expect(screen.getByText("Light to Follow Device")).toBeInTheDocument();
  expect(screen.getByText("Sage to Champagne")).toBeInTheDocument();
  expect(root.dataset.palette).toBe("sage");
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  expect(root.dataset).toMatchObject({ palette: "champagne", theme: "dark", textsize: "default", accents: "signature" });
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(root.dataset).toMatchObject({ palette: "sage", theme: "light", textsize: "larger", accents: "riviera" });
});
