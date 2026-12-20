// HAiGEN system 20261220.1. Each column has the same meaning across the four themes.
import type { PaletteId } from "./palettes";

export const accents = ["signature", "botanical", "riviera", "orchard"] as const;
export type Accent = (typeof accents)[number];
export function readAccent(value: unknown): Accent {
  return accents.find(a => a === value) ?? "signature";
}
export const signatures: Record<PaletteId, string> = {
  champagne: "Champagne Reserve", sage: "Sage Grove", carbon: "Carbon Prism", glacier: "Glacier Fjord",
};
export const accentRoles = ["training","intelligence","attention","creative","finance","achievement","critical"] as const;
type Mode = "light" | "dark";
const signature = {
  champagne: ["096953 3854A0 9F421D 755094 05677B 895A0B B02744","74D8AF A9BDFF FFB390 CEB0FA 7CD6E9 F3CB76 FF91A4"],
  sage: ["295C42 3D5681 95441D 79486B 0B6061 775613 A02F46","A3D6A3 A2C5F2 FFAD82 E9AADB 7CDACB EACA84 FF91A0"],
  carbon: ["006458 304DC2 A73711 7138AD 005E83 805500 B01647","4EE8C3 96B7FF FF9469 CF92FF 54DAFF F9CA66 FF7797"],
  glacier: ["005957 203F96 913717 573D93 005078 704900 99133D","56E4D8 9CBFFF FFA781 C6ACFF 6DDCFF FFD079 FF92AD"],
};
const botanical = {
  champagne: ["568574 647FA5 B87359 8978A5 377D80 A87720 B0404B","87C5A7 9EBDED EBA78A BDA6DF 75C9C7 EAC87B FF9399"],
  sage: ["427959 4F7294 AD6045 846598 237777 966819 AB4047","93D4A4 99BFDF F7AC87 C6A5D8 76CBC4 EBC673 FF9997"],
  carbon: ["277755 3C64C2 C45A36 7649BB 007F89 97620A BD344B","66DB9C 90B2FF FF956F C1A0FF 56D7DC F7C45D FF869F"],
  glacier: ["208270 3668A8 BB614C 735EAE 127899 986316 B43B61","70D7BB 86BEFF FAA88F BAA6FF 6ED6EE F2C366 FF95B1"],
};
const shared = {
  riviera: ["00937D 3867CD DF6940 9B53B1 00799C B78417 C53454","51DCC2 86ABFF FFA478 DF96F5 5FD3F1 F2C55F FF849F"],
  orchard: ["7F8A38 6157AE BB6330 B34B79 29746B A37B31 B13837","BBC978 B1AAFF FCA377 F198BE 73C4B6 EACA85 FF9187"],
};
export function swatches(id: PaletteId, mode: Mode, family: Accent) {
  const index = mode === "light" ? 0 : 1;
  const base = botanical[id][index]!.split(" ");
  if (family === "signature") return signature[id][index]!.split(" ").map(s => "#" + s);
  if (family === "botanical") return base.map(s => "#" + s);
  const t = { champagne: .08, sage: .14, carbon: 0, glacier: .1 }[id];
  return shared[family][index]!.split(" ").map((s,i) => "#" + [0,2,4].map(j => {
    const channel = (hex: string) => parseInt(hex.slice(j,j+2),16);
    return Math.round(channel(s)*(1-t)+channel(base[i]!)*t).toString(16).padStart(2,"0");
  }).join("").toUpperCase());
}
