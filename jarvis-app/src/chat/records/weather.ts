// THE WEATHER, ASKED (Dave, 26 December 2026). The app reads a forecast for the coarse place he gave it, for today and tomorrow (weather/weather.ts).
// Asked in the conversation it is answered from that, saying how old it is. A day past it, or another town, is out in the world and goes to his
// agents. With no place given yet, giving one is the tap: his phone asks him, and nothing is asked of it before he taps.
import type { Read } from "../oneThing";
import type { HourlyWeather } from "../../weather/weather";
import { addDays, fmtTime } from "../../schedule/calendar";
import { dayLabel, readSpan } from "../askSpan";
import { readWhen } from "../../paste/when";
import { answered } from "./question";
import type { World } from "./world";

const ASKS = /\b(?:weather|forecast|temperature|how (?:hot|cold|warm|windy|cool)|(?:going to|gonna|will it|is it|supposed to|does it look like|chance of) (?:be )?(?:rain|raining|snow|snowing|storm|hot|cold|warm|windy|freezing|nice out)|(?:need|bring|take|wear) (?:an? |my )?(?:umbrella|jacket|coat|raincoat)|jacket weather)\b/;
/** Somewhere that is not where he is: "in Boston", "at the shore". */
const ELSEWHERE = /\b(?:in|at|for|over in|down in|up in)\s+(?!the (?:morning|afternoon|evening)|my\b|today|tomorrow|tonight|noon|\d)(?:the )?[a-z]+/;
export const PLACE_JOB = "@place";

const at = (h: HourlyWeather, day: string, from: number, to: number) => h.time.flatMap((t, i) => (t.startsWith(day) && Number(t.slice(11, 13)) >= from && Number(t.slice(11, 13)) <= to ? [i] : []));
const hourOf = (iso: string) => { const t = fmtTime(iso.slice(11, 13) + ":00"); return `${t.time.replace(":00", "")} ${t.ap}`; };

export async function theWeather(w: World): Promise<Read | null> {
  const { q, raw } = w.ask, today = w.desk.today;
  if (!w.weather || !ASKS.test(q) || /\b(?:remind|note|if it (?:rains|snows))\b/.test(q)) return null;
  const s = readSpan(q, today), day = s?.from ?? today, clock = readWhen(q, today).time, elsewhere = ELSEWHERE.test(q.replace(clock?.text ?? /$^/, " ").replace(/\b(?:next|this) \w+/g, " "));
  if (elsewhere || (s && s.from !== s.to) || day < today || day > addDays(today, 1)) return null;
  const snap = await w.weather();
  if (snap === "no place") return { kind: "choose", title: "Where Are You?", lines: ["HAiGEN has no place to read the weather for", "Kept to about a neighborhood, on this phone"], options: [{ key: "place", label: "Use Where I Am", job: PLACE_JOB + raw }, { key: "team", label: "Hand It to the Team", job: raw }], quiet: true };
  if (!snap) return null;
  const h = snap.hourly, label = dayLabel(day, today), part = s?.part, hours = clock ? at(h, day, Number(clock.hhmm.slice(0, 2)), Number(clock.hhmm.slice(0, 2))) : at(h, day, part ? Number(part.from.slice(0, 2)) : day === today ? Number(w.desk.now.slice(0, 2)) : 7, part ? Math.max(0, Number(part.to.slice(0, 2)) - 1) : 22);
  if (!hours.length) return null;
  const temps = hours.map((i) => h.tempF[i]!).filter(Number.isFinite), rain = hours.reduce((m, i) => ((h.precipProb[i] ?? 0) > (h.precipProb[m] ?? 0) ? i : m), hours[0]!), wind = Math.max(...hours.map((i) => h.windMph[i] ?? 0));
  if (!temps.length) return null;
  const lo = Math.round(Math.min(...temps)), hi = Math.round(Math.max(...temps)), chance = Math.round(h.precipProb[rain] ?? 0), wet = lo <= 32 ? "Rain or Snow" : "Rain", mins = Math.max(0, Math.round((w.desk.at.getTime() - snap.fetchedAt) / 60_000));
  const yes = /^(?:is|will|do|does|should|am|are|would)\b/.test(q) && /\b(?:rain|snow|storm|umbrella)/.test(q) ? (chance >= 40 ? "Yes · " : "Not Likely · ") : "";
  return answered([
    `${yes}${label}${clock ? ` at ${hourOf(h.time[hours[0]!]!)}` : part?.label ? ` ${part.label}` : ""} · ${lo === hi ? `${hi}°` : `${lo}° to ${hi}°`}`,
    chance >= 10 ? `${wet} ${chance}%${hours.length > 1 ? `, Most Likely Around ${hourOf(h.time[rain]!)}` : ""}` : `No ${wet} Expected`,
    wind >= 15 ? `Wind up to ${Math.round(wind)} Mph` : null,
    `From Open-Meteo, for Where You Are · ${mins < 15 ? "Checked Just Now" : mins < 90 ? `Checked ${mins} Min Ago` : `Checked ${Math.round(mins / 60)} Hr Ago`}`,
  ]);
}
