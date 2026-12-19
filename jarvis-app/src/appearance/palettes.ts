// HAiGEN palettes. Source: Dave's final picks export (edition "quiet-5", 2026-12-18, code BCABACCACABC), appearance.themes.
// Twelve roles per palette and mode, in this order. Champagne is the default. The four palettes apply to every page in both modes.
// Nothing here is derived: every hex below is copied from the export. Anything derived lives in tools/paletteCss.ts and says so.
export const PALETTE_IDS = ["champagne", "sage", "carbon", "glacier"] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];
export const DEFAULT_PALETTE: PaletteId = "champagne";
export const PALETTE_LABELS: Record<PaletteId, string> = { champagne: "Champagne", sage: "Sage", carbon: "Carbon", glacier: "Glacier" };

export const ROLES = ["Canvas", "Card", "Ink", "Secondary", "Border", "Action", "On action", "Quiet button", "Training", "Foundation", "Personal", "Signal"] as const;
export type Role = (typeof ROLES)[number];
export type PaletteMode = Record<Role, string>;

const row = (v: readonly string[]): PaletteMode =>
  Object.fromEntries(ROLES.map((r, i) => [r, "#" + v[i]])) as PaletteMode;

export const PALETTES: Record<PaletteId, { light: PaletteMode; dark: PaletteMode }> = {
  champagne: {
    light: row(["F7F4EE", "FFFDF9", "211F1A", "635F57", "DDD8CC", "201F1B", "FFFDF9", "EFEAE0", "347D72", "506B9D", "AD6075", "805D20"]),
    dark: row(["100F0E", "1E1C19", "F6F1E7", "C4BEB1", "3A362F", "F0E0C0", "241F16", "312E28", "70CBB9", "9FBCEE", "E2A0AF", "DDB976"]),
  },
  sage: {
    light: row(["F8F7F3", "FEFDFA", "232520", "646861", "DEDFD9", "697960", "FFFFFF", "EFEFE9", "496D52", "485F8B", "875D38", "697960"]),
    dark: row(["111310", "191C18", "EFEFE8", "C3C5BC", "343A32", "A6B29B", "121A10", "252922", "A6C9A7", "ABBFEE", "E6B88C", "A6B29B"]),
  },
  carbon: {
    light: row(["FFFFFF", "F7F7F7", "101010", "565656", "DDDDDD", "101010", "FFFFFF", "EAEAEA", "008679", "C27B20", "8262B2", "101010"]),
    dark: row(["070707", "171717", "FFFFFF", "BDBDBD", "333333", "FFFFFF", "101010", "2A2A2A", "54D6C3", "EFB65D", "C4A6FF", "FFFFFF"]),
  },
  glacier: {
    light: row(["F6FAFF", "DDEEFF", "0C2033", "405A70", "C0D7E9", "112C46", "FFFFFF", "F6FAFF", "087E76", "A9612B", "8250A0", "155786"]),
    dark: row(["0C0F13", "192C40", "F4FAFF", "B7CADC", "31475E", "BAE3FF", "092840", "2D4359", "60D2C5", "F0B47C", "D7A7FA", "BAE3FF"]),
  },
};
