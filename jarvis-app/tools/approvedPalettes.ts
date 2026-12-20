// Champagne Reserve approved by Dave, December 20, 2026. Other base themes retain quiet-5.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTES, PALETTE_IDS } from "../src/appearance/palettes";

export const approved = {
  champagne: { light: "F8F5EE FFFEFA 251F1A 655D53 DDD5C6 29231F FFFAF0 F0EADF 096953 3854A0 943C61 805616", dark: "141210 211E1A FBF5E9 CAC1B3 423B32 F2DBB0 282117 302B25 74D8AF A9BDFF F2A0BA E7C17F" },
  sage: { light: "F8F7F3 FEFDFA 232520 646861 DEDFD9 697960 FFFFFF EFEFE9 496D52 485F8B 875D38 697960", dark: "111310 191C18 EFEFE8 C3C5BC 343A32 A6B29B 121A10 252922 A6C9A7 ABBFEE E6B88C A6B29B" },
  carbon: { light: "FFFFFF F7F7F7 101010 565656 DDDDDD 101010 FFFFFF EAEAEA 008679 C27B20 8262B2 101010", dark: "070707 171717 FFFFFF BDBDBD 333333 FFFFFF 101010 2A2A2A 54D6C3 EFB65D C4A6FF FFFFFF" },
  glacier: { light: "F6FAFF DDEEFF 0C2033 405A70 C0D7E9 112C46 FFFFFF F6FAFF 087E76 A9612B 8250A0 155786", dark: "0C0F13 192C40 F4FAFF B7CADC 31475E BAE3FF 092840 2D4359 60D2C5 F0B47C D7A7FA BAE3FF" },
 } as const;
export const roles = ["Canvas", "Card", "Ink", "Secondary", "Border", "Action", "On action", "Quiet button", "Training", "Foundation", "Personal", "Signal"] as const;
const css = readFileSync(join(__dirname, "../src/styles/palettes.css"), "utf8");
export const variants = PALETTE_IDS.flatMap(id => (["light","dark"] as const).map(mode => {
  const selector = `html[data-theme="${mode}"][data-palette="${id}"]`;
  const body = css.split(selector + " {")[1]?.split("}")[0];
  if (!body) throw new Error("Missing " + selector);
  const declarations = Object.fromEntries([...body.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map(m => [m[1]!, m[2]!.trim()]));
  return { id, mode, name: id + " " + mode, m: PALETTES[id][mode], declarations };
}));
