// Independent oracle from Dave's BCABACCACABC export. Never derive these pins from the app.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTES, PALETTE_IDS } from "../src/appearance/palettes";

export const approved = {
  champagne: { light: "F7F4EE FFFDF9 211F1A 635F57 DDD8CC 201F1B FFFDF9 EFEAE0 347D72 506B9D AD6075 805D20", dark: "100F0E 1E1C19 F6F1E7 C4BEB1 3A362F F0E0C0 241F16 312E28 70CBB9 9FBCEE E2A0AF DDB976" },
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
