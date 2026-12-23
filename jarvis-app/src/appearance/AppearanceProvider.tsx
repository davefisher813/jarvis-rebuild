import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { readSystemTextScale, clampScale } from "./textZoom";
import { DEFAULT_PALETTE, PALETTES, PALETTE_IDS, type PaletteId } from "./palettes";

// Appearance is one axis today: theme (dark/light), written to the document
// root as data-theme, which the locked CSS overrides design tokens through.
// Every token-pure screen restyles automatically.
//
// SHELL-F-25 (2026-09-05): it used to be three axes. `skin` and `mode` were
// scaffolding for features that have not been built: each carried exactly one
// value ("default" / "standard"), no screen offered either, no [data-skin] or
// [data-mode] block exists in any sheet, and setSkin / setMode /
// APPEARANCE_OPTIONS / toggleTheme had no callers at all. Scaffolding that
// does nothing still has to be read and kept correct by everyone after you,
// and it says a feature exists when it does not.
//
// The design is not lost, it is just written down instead of half-built.
// Adding a second axis is: widen Appearance with the field, write it to the
// root as its own data-attribute in the effect below, and add the matching
// [data-skin="x"] token block to the CSS. Nothing else changes, which was the
// point of the multi-axis shape and is still true from here.

export type Theme = "dark" | "light";

// UP-PLAT-09 (2026-09-06): the second axis, and the one this file's own note
// above said would be easy to add. Three named steps rather than a slider,
// because a slider invites a size nothing was designed at; these three are
// the sizes every screen was checked at.
export type TextSize = "default" | "larger" | "largest";

export const TEXT_SCALE: Record<TextSize, number> = {
  default: 1,
  larger: 1.15,
  largest: 1.3,
};

// QUIET-5 (Dave 2026-12-18, final picks): the third axis. Four palettes, each with a light and a dark, written to the root as
// data-palette; styles/palettes.css (generated, tools/gen-palettes.mjs) restyles every neutral token. Champagne is the default.
export type { PaletteId };

import { readAccent, type Accent } from "./accents";
// DENSITY (fine:5, ruled G4: Comfortable and Compact). Compact is Appendix H.2: rows 52, section gap 16, action height 48. Type, icons,
// margins and the 48 point tap floor do not move. styles/jarvis-design-system.css reads it off data-density.
export type Density = "comfortable" | "compact";
export interface Appearance {
  accents?: Accent;
  /** The theme on screen, always a real one: when `follow` is on it is whatever the device says right now. */
  theme: Theme;
  /** fine:0 "Follow device + manual overrides". Beside `theme` and never a third value of it, so an older build that meets this record
   *  still reads a theme it knows. Absent on a record written before this existed, which is a theme he chose: it stays chosen. */
  follow?: boolean;
  textSize: TextSize;
  palette: PaletteId;
  density?: Density;
}

/** What the device is set to. Dark where nothing can say. */
export function deviceTheme(): Theme {
  try { return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; } catch { return "dark"; }
}

const DEFAULT_APPEARANCE: Appearance = {
  theme: "dark",
  follow: true,
  textSize: "default",
  palette: DEFAULT_PALETTE,
  density: "comfortable",
};
/** The look a new account starts with, resolved for this device. Reset Appearance goes back to it. */
export const originalAppearance = (): Appearance => ({ ...DEFAULT_APPEARANCE, theme: deviceTheme() });

const readDensity = (raw: unknown): Density => (raw === "compact" ? "compact" : "comfortable");

export function readPalette(raw: unknown): PaletteId {
  return PALETTE_IDS.includes(raw as PaletteId) ? (raw as PaletteId) : DEFAULT_APPEARANCE.palette;
}

function readSize(raw: unknown): TextSize {
  return raw === "larger" || raw === "largest" || raw === "default" ? raw : DEFAULT_APPEARANCE.textSize;
}

// UP-PLAT-10 (2026-09-06): still written, and still read first. This is the
// MIRROR now, not the only copy: data/SettingsService.ts holds the account's
// version under the "appearance" key and AppShell reconciles the two at boot.
// The mirror is what makes the first paint synchronous and what makes an
// offline or signed-out launch behave exactly as it always has, so it stays.
const STORAGE_KEY = "jarvis.appearance";

// ONE DEVICE CAN KEEP ITS OWN LOOK (fine:9 "Account with device overrides"). On, this device's choices stay on it and the account's copy is
// not applied here; off, it goes back to the account's. The flag is the device's, so it never syncs.
const DEVICE_KEY = "jarvis.appearance.device.v1";
function readOnlyHere(): boolean { try { return localStorage.getItem(DEVICE_KEY) === "1"; } catch { return false; } }

interface AppearanceContextValue {
  appearance: Appearance;
  setTheme: (t: Theme) => void;
  setTextSize: (t: TextSize) => void;
  setPalette: (p: PaletteId) => void;
  // UP-PLAT-10 (2026-09-06): the whole object at once, for the one caller
  // that has the account's copy in hand and must not apply it in two steps
  // (two renders, two writes to the root, a visible flicker between them).
  // The ACCOUNT's copy, so a device that keeps its own look ignores it (fine:9).
  applyAppearance: (a: Partial<Appearance>) => void;
  /** A choice made on this device, whichever way the override is set. */
  changeAppearance: (a: Partial<Appearance>) => void;
  onlyHere: boolean;
  setOnlyHere: (on: boolean) => void;
}

/** One patch onto what is on screen. A theme named without `follow` is a theme somebody chose, so it stops the following. */
function patched(a: Appearance, patch: Partial<Appearance>): Appearance {
  const follow = patch.follow ?? (patch.theme ? false : a.follow ?? false);
  return {
    ...a,
    ...("accents" in patch ? { accents: readAccent(patch.accents) } : {}),
    follow,
    theme: follow ? deviceTheme() : patch.theme ?? a.theme,
    textSize: patch.textSize ?? a.textSize,
    palette: patch.palette === undefined ? a.palette : readPalette(patch.palette),
    density: patch.density === undefined ? readDensity(a.density) : readDensity(patch.density),
  };
}

const AppearanceContext = createContext<AppearanceContextValue | null>(null);

function readInitial(): Appearance {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Appearance>;
      // A stored theme with no `follow` beside it is one he already had before the device could be followed: kept.
      const follow = parsed.follow === true || (parsed.theme !== "light" && parsed.theme !== "dark");
      return {
        theme: follow ? deviceTheme() : parsed.theme as Theme,
        follow,
        textSize: readSize(parsed.textSize),
        palette: readPalette(parsed.palette),
        density: readDensity(parsed.density),
        ...(parsed.accents ? { accents: readAccent(parsed.accents) } : {}),
      };
    }
  } catch {
    // ignore malformed / unavailable storage
  }
  return originalAppearance();
}

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(readInitial);
  const [onlyHere, setHere] = useState(readOnlyHere);
  const hereRef = useRef(onlyHere);

  // Following means now, not only at launch: the phone turns dark at sunset and the app turns with it.
  useEffect(() => {
    if (!appearance.follow || typeof window.matchMedia !== "function") return;
    const q = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => setAppearance((a) => (a.follow ? { ...a, theme: deviceTheme() } : a));
    q.addEventListener?.("change", on);
    return () => q.removeEventListener?.("change", on);
  }, [appearance.follow]);

  // UP-PLAT-09: the phone's own Larger Text setting, read once at boot. Null
  // until the native seam is live (appearance/textZoom.ts says exactly why),
  // and a manual choice always wins over it: someone who set Largest here
  // meant it here.
  const [systemScale, setSystemScale] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    void readSystemTextScale().then((n) => { if (on && n !== null) setSystemScale(clampScale(n)); });
    return () => { on = false; };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = appearance.theme;
    root.dataset.palette = appearance.palette;
    root.dataset.density = readDensity(appearance.density);
    root.dataset.accents = readAccent(appearance.accents);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTES[appearance.palette][appearance.theme].Canvas);
    // Both, on purpose: the custom property is what every font-size in the
    // stylesheets multiplies by (styles/jarvis-design-system.css), and the
    // data attribute is what a future [data-textsize] block would target,
    // the same shape the theme axis already uses.
    root.dataset.textsize = appearance.textSize;
    const scale = appearance.textSize === "default" && systemScale !== null
      ? systemScale
      : TEXT_SCALE[appearance.textSize];
    root.style.setProperty("--type-scale", String(clampScale(scale)));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {
      // ignore persistence failure
    }
  }, [appearance, systemScale]);

  const value: AppearanceContextValue = {
    appearance,
    setTheme: (theme) => setAppearance((a) => patched(a, { theme })),
    setTextSize: (textSize) => setAppearance((a) => patched(a, { textSize })),
    setPalette: (palette) => setAppearance((a) => patched(a, { palette })),
    applyAppearance: (patch) => { if (!hereRef.current) setAppearance((a) => patched(a, patch)); },
    changeAppearance: (patch) => setAppearance((a) => patched(a, patch)),
    onlyHere,
    setOnlyHere: (on) => {
      hereRef.current = on;
      setHere(on);
      try { if (on) localStorage.setItem(DEVICE_KEY, "1"); else localStorage.removeItem(DEVICE_KEY); } catch { /* this visit only */ }
    },
  };

  return (
    <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>
  );
}

export function useAppearance(): AppearanceContextValue {
  const v = useContext(AppearanceContext);
  if (!v) throw new Error("useAppearance must be used inside AppearanceProvider");
  return v;
}
