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
  champagne: ["444444 000000 555555 666666 333333 B88A00 B02744","C4C4C4 FFFFFF E0E0E0 AAAAAA DADADA F3CB76 FF91A4"],
  sage: ["295C42 3D5681 95441D 79486B 354B75 775613 A02F46","A3D6A3 A2C5F2 FFAD82 E9AADB ABC1F5 EACA84 FF91A0"],
  carbon: ["216633 304DC2 A73711 7138AD 304674 805500 B01647","8CDE83 96B7FF FF9469 CF92FF ADC3FF F9CA66 FF7797"],
  glacier: ["305338 203F96 913717 573D93 334C82 704900 99133D","A8E096 9CBFFF FFA781 C6ACFF BECFFF FFD079 FF92AD"],
};
const botanical = {
  champagne: ["51844F 647FA5 B87359 8978A5 3F588D A87720 B0404B","89C781 9EBDED EBA78A BDA6DF A1B0E9 EAC87B FF9399"],
  sage: ["427959 4F7294 AD6045 846598 514C9B 966819 AB4047","93D4A4 99BFDF F7AC87 C6A5D8 BEB0F5 EBC673 FF9997"],
  carbon: ["397531 3C64C2 C45A36 7649BB 5264A5 97620A BD344B","80DB79 90B2FF FF956F C1A0FF BBC4FF F7C45D FF869F"],
  glacier: ["49844E 3668A8 BB614C 735EAE 365897 986316 B43B61","89D586 86BEFF FAA88F BAA6FF A9BFFF F2C366 FF95B1"],
};
const shared = {
  riviera: ["487E3A 3867CD DF6940 9B53B1 4F529E B78417 C53454","93DE80 86ABFF FFA478 DF96F5 ABB3FF F2C55F FF849F"],
  orchard: ["7F8A38 6157AE BB6330 B34B79 344E90 A37B31 B13837","BBC978 B1AAFF FCA377 F198BE A6BBF2 EACA85 FF9187"],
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
