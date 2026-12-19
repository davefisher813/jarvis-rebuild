// Writes src/styles/palettes.css from src/appearance/palettes.ts. Run: npm run gen:palettes (Node 22, strip-types).
import { writeFileSync } from "node:fs";
import { buildPaletteCss } from "./paletteCss.ts";
writeFileSync(new URL("../src/styles/palettes.css", import.meta.url), buildPaletteCss());
console.log("wrote src/styles/palettes.css");
