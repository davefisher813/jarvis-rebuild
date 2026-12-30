// Keep the stored Champagne ID. Its default is black, white and gold. Other palettes retain their own bases.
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
    light: row(["FFFFFF", "FCFCFC", "000000", "555555", "DADADA", "000000", "FFFFFF", "ECECEC", "444444", "000000", "707070", "B88A00"]),
    dark: row(["000000", "171717", "FFFFFF", "C4C4C4", "383838", "FFFFFF", "000000", "292929", "C4C4C4", "FFFFFF", "999999", "F3CB76"]),
  },
  sage: {
    light: row(["F8F7F3", "FEFDFA", "232520", "646861", "DEDFD9", "697960", "FFFFFF", "EFEFE9", "496D52", "485F8B", "875D38", "697960"]),
    dark: row(["111310", "191C18", "EFEFE8", "C3C5BC", "343A32", "A6B29B", "121A10", "252922", "A6C9A7", "ABBFEE", "E6B88C", "A6B29B"]),
  },
  carbon: {
    light: row(["FFFFFF", "F7F7F7", "101010", "565656", "DDDDDD", "101010", "FFFFFF", "EAEAEA", "326133", "C27B20", "8262B2", "101010"]),
    dark: row(["070707", "171717", "FFFFFF", "BDBDBD", "333333", "FFFFFF", "101010", "2A2A2A", "97D987", "EFB65D", "C4A6FF", "FFFFFF"]),
  },
  glacier: {
    light: row(["F6FAFF", "DDEEFF", "0C2033", "405A70", "C0D7E9", "112C46", "FFFFFF", "F6FAFF", "375CB0", "A9612B", "8250A0", "155786"]),
    dark: row(["0C0F13", "192C40", "F4FAFF", "B7CADC", "31475E", "BAE3FF", "092840", "2D4359", "AFC0FF", "F0B47C", "D7A7FA", "BAE3FF"]),
  },
};
