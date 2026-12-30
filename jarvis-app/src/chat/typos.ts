// WHAT HIS THUMB MEANT (27 December 2026). "call dentidt", "get rid of that last taks", "cancle my fri stuff", "keep my tasks dont erase thme": one letter
// out of place, and what he said was saved as a new thing to do under that spelling, or looked for in his records and not found. A slip is put right only
// where it can be one word: a word the app reads by, one step from what he typed.
//
// How far a word may be off goes by which word it is. The app's own long words may have any one letter wrong, and the longest two ("calender", "dentidt").
// An everyday word may only have two letters the wrong way round, or one left out of a long one ("emial", "somethng"), because a changed letter makes
// another real word far too often ("waiting", "wanting", "writing"). Both were run against 275,000 English words and 5,000 names: the ones that are
// something in themselves are below, and are left as he typed them. A capital in the middle of a line is a name, and never comes here. Pure.

const list = (s: string): string[] => s.trim().split(/\s+/);
/** The app's own words. */
const OWN = list("tomorrow yesterday calendar appointment schedule important reminder reminders practice priority groceries january february september october november december tuesday wednesday thursday saturday weekend decision remember electric dentist subscription remind");
/** Everyday ones a reader goes by. */
const EVERYDAY = list(`friday monday sunday tonight message messages response cheaper flight flights baseball baseballs dollars checking savings account balance anything something nothing everything everyone someone anybody somebody should another
  meeting workout lesson lessons session training pitching hitting running calling texting sending getting putting buying working waiting talking looking thinking planning paying reschedule reservation birthday breakfast afternoon morning evening
  doctor insurance registration tournament uniform uniforms equipment forget forgot cancel finish finished change changed delete deleted remove overdue project payment payments invoice receipt receipts expense expenses spending restaurant question
  answer answered contact conversation minutes together actually probably definitely supposed because before instead already between available confirm address location password basketball football softball soccer strength catcher pitcher coaches
  players parents program season behind different hundred thousand clear about could would where which there their these those every first third again right night might month months today never order think thing things early later after start check
  bring bills task tasks list lists text call note time week next last need make done move email emails coach doing going what when from that this them they with have here then than just know milk game money food bank much take back give show tell
  find help both mark must left each also said been were will your some more over only very meant wrong lunch dinner trash stuff leave until while upcoming`).filter((w) => !OWN.includes(w));
/** One step from one of those, and something in themselves. */
const REAL = new Set(list(`three form taking fight fights parent importance importantly importing important minute minuets scheduled schedules scheduler practices practiced practise practised decisions suppose noting saving savins dollar alter chang appointments anointment
  weekends weekday weekdays forge forgo remembers remembered renders diner subscriptions calendars calendared bene caches dentists dentistry rewind remand remint rebind refind refiners refunders remainder remainders reminded rejoinders reindeers rescinders grocers grocer
  panning planing player payers derision impotent electrics electrical projet recept moths muts juts lats thins anther yesterdays tomorrows octobers priorities thees prents tuesdays wednesdays thursdays saturdays deciding imported`));

/** How many slips `a` is from `b`: a letter left out, put in, changed, or swapped with the next. */
function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_x, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
  }
  return d[a.length]![b.length]!;
}

/** Every way an everyday word comes out with two letters swapped, or one left out. Two words for one slip is no answer. */
let near: Map<string, string | null> | null = null;
function nearly(): Map<string, string | null> {
  if (near) return near;
  const out = new Map<string, string | null>(), add = (typed: string, word: string) => { if (typed !== word) out.set(typed, out.has(typed) && out.get(typed) !== word ? null : word); };
  for (const w of [...EVERYDAY, "remind"]) {
    for (let i = 0; i < w.length - 1; i++) add(w.slice(0, i) + w[i + 1]! + w[i]! + w.slice(i + 2), w);
    if (w.length > 5) for (let i = 1; i < w.length; i++) add(w.slice(0, i) + w.slice(i + 1), w);
  }
  return (near = out);
}
const KNOWN = new Set([...OWN, ...EVERYDAY]);

/** The word he meant, or null: it is one already, or it could be anything. */
export function meantWord(typed: string): string | null {
  const t = typed.toLowerCase();
  if (t.length < 4 || KNOWN.has(t) || REAL.has(t)) return null;
  const everyday = nearly().get(t);
  if (everyday !== undefined) return everyday;
  if (t.length < 6 || OWN.some((k) => t.startsWith(k))) return null;
  const own = OWN.filter((k) => k[0] === t[0] && Math.abs(k.length - t.length) < 3 && slips(t, k) <= (k.length > 8 ? 2 : 1));
  return own.length === 1 ? own[0]! : null;
}
