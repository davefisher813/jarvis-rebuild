// THE DAYS EVERYBODY KNOWS BY NAME (records/days.ts asks how far off one is; askSpan.ts asks what there has been since one). In one place, so "how long till
// Thanksgiving" and "what have I spent since Thanksgiving" are the same Thursday. Pure.
const nth = (y: number, month: number, wd: number, n: number) => { const first = new Date(y, month, 1, 12); return new Date(y, month, 1 + ((wd - first.getDay() + 7) % 7) + (n - 1) * 7, 12); };
const HOLIDAY: [RegExp, (y: number) => Date, string][] = [
  [/\bchristmas eve\b/, (y) => new Date(y, 11, 24, 12), "Christmas Eve"], [/\b(?:christmas|xmas)\b/, (y) => new Date(y, 11, 25, 12), "Christmas"], [/\bnew year'?s? eve\b/, (y) => new Date(y, 11, 31, 12), "New Year’s Eve"],
  [/\b(?:the )?new year'?s?(?: day)?\b/, (y) => new Date(y, 0, 1, 12), "New Year’s Day"], [/\bvalentine'?s?(?: day)?\b/, (y) => new Date(y, 1, 14, 12), "Valentine’s Day"], [/\b(?:st\.? |saint )patrick'?s?(?: day)?\b/, (y) => new Date(y, 2, 17, 12), "Saint Patrick’s Day"],
  [/\bmother'?s day\b/, (y) => nth(y, 4, 0, 2), "Mother’s Day"], [/\bfather'?s day\b/, (y) => nth(y, 5, 0, 3), "Father’s Day"], [/\bjuneteenth\b/, (y) => new Date(y, 5, 19, 12), "Juneteenth"],
  [/\b(?:the )?(?:4th|fourth) of july\b|\bjuly (?:4th|4|fourth)\b|\bindependence day\b/, (y) => new Date(y, 6, 4, 12), "July 4th"], [/\bmemorial day\b/, (y) => { const d = nth(y, 4, 1, 5); return d.getMonth() === 4 ? d : nth(y, 4, 1, 4); }, "Memorial Day"],
  [/\blabor day\b/, (y) => nth(y, 8, 1, 1), "Labor Day"], [/\bhalloween\b/, (y) => new Date(y, 9, 31, 12), "Halloween"], [/\bveterans day\b/, (y) => new Date(y, 10, 11, 12), "Veterans Day"], [/\bthanksgiving\b/, (y) => nth(y, 10, 4, 4), "Thanksgiving"],
  [/\bsuper bowl\b(?: sunday)?/, (y) => nth(y, 1, 0, 2), "Super Bowl Sunday"],
];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** A holiday by its name, the next time it comes round. */
export function holiday(q: string, today: string): { day: string; name: string } | null {
  for (const [re, on, name] of HOLIDAY) if (re.test(q)) { const y = Number(today.slice(0, 4)), here = iso(on(y)); return { day: here >= today ? here : iso(on(y + 1)), name }; }
  return null;
}
/** Every name they go by, for a line that says "since" one of them. */
const NAMES = HOLIDAY.map(([re]) => re.source).join("|");
export const SINCE_A_HOLIDAY = new RegExp(`\\bsince\\s+(?:last\\s+)?(?:${NAMES})`);
/** The last time it came round, today counted: "since New Year's", "since Halloween". */
export function sinceHoliday(q: string, today: string): string | null {
  const m = SINCE_A_HOLIDAY.exec(q), hit = m && HOLIDAY.find(([re]) => re.test(m[0]));
  if (!hit) return null;
  const y = Number(today.slice(0, 4)), here = iso(hit[1](y));
  return here <= today ? here : iso(hit[1](y - 1));
}
