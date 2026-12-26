import type { LineIcon } from "../shared/lineIcons";
import { KindGlyph } from "../shared/anatomy";
import { accents, readAccent, signatures, swatches } from "../appearance/accents";
import { useEffect, useState } from "react";
import { readSystemTextScale } from "../appearance/textZoom";
import { originalAppearance, useAppearance, type Appearance, type Density, type TextSize, type Theme } from "../appearance/AppearanceProvider";
import { PALETTE_IDS, PALETTE_LABELS, type PaletteId } from "../appearance/palettes";
import { useSettings } from "../data/NotesProvider";
import { SETTING_APPEARANCE } from "../data/SettingsService";
import LargeTitleNav from "../shared/LargeTitleNav";
import { amountsHidden, setAmountsHidden } from "../money/amountView";
import { AlsoHere, Head, Card, Menu, Foot, Row, Switch } from "./kit";
import ChangeSheet, { type ChangeLine } from "../shared/ChangeSheet";
import { showToast } from "../shared/toast";
import { readTvGuideScroll, writeTvGuideScroll } from "../today/tvGuideOption";
import { CalendarDays } from "../shared/icons";

// UP-PLAT-09 (2026-09-06): Title Case, because these name a setting.
const SIZE_OPTIONS = [
  { value: "default", label: "Default" },
  { value: "larger", label: "Larger" },
  { value: "largest", label: "Largest" },
];

const THEME_OPTIONS = [{ value: "device", label: "Follow Device" }, { value: "dark", label: "Dark" }, { value: "light", label: "Light" }];
const DENSITY_OPTIONS = [{ value: "comfortable", label: "Comfortable" }, { value: "compact", label: "Compact" }];
const word = (options: { value: string; label: string }[], v: string) => options.find((o) => o.value === v)?.label ?? v;
const accentWord = (a: Appearance) => { const id = readAccent(a.accents); return id === "signature" ? signatures[a.palette] : id[0]!.toUpperCase() + id.slice(1); };

/** Every choice the reset would move, as "what it is now, to what it will be" (fine:10 "Preview reset and confirm"). */
export function resetLines(now: Appearance, first: Appearance): ChangeLine[] {
  const row = (key: string, icon: LineIcon, label: string, was: string, will: string): ChangeLine[] =>
    was === will ? [] : [{ key, icon, label, meta: `${was} to ${will}` }];
  return [
    ...row("theme", "morning", "Theme", word(THEME_OPTIONS, now.follow ? "device" : now.theme), word(THEME_OPTIONS, "device")),
    ...row("palette", "palette", "Palette", PALETTE_LABELS[now.palette], PALETTE_LABELS[first.palette]),
    ...(readAccent(now.accents) === "signature" ? [] : row("accents", "water", "Secondary Colors", accentWord(now), accentWord(first))),
    ...row("size", "text", "Text Size", word(SIZE_OPTIONS, now.textSize), word(SIZE_OPTIONS, first.textSize)),
    ...row("density", "layers", "Density", word(DENSITY_OPTIONS, now.density ?? "comfortable"), word(DENSITY_OPTIONS, "comfortable")),
  ];
}

export default function AppearancePage({ onBack, also, back = "Settings" }: { onBack: () => void; back?: string; also?: { label: string; icon: LineIcon; onOpen: () => void }[] }) {
  const { appearance, applyAppearance, changeAppearance, onlyHere, setOnlyHere } = useAppearance();
  const settings = useSettings();

  // UP-PLAT-10 (2026-09-06): both choices follow the ACCOUNT now, through
  // data/SettingsService.ts over scalar_setting. The provider still applies
  // them to this session immediately and still mirrors them into
  // localStorage, so nothing waits on the network and an offline change is
  // kept; the account write is what makes the next phone already right.
  //
  // No failure toast on purpose, and this is the one place in the app where
  // that is correct: the write cannot fail in a way the person needs to act
  // on. Offline it stays in the mirror and goes up on the next pull or set,
  // and Settings, Backup is the one screen that says what is still waiting
  // (UP-PLAT-05).
  const change = (patch: Partial<Appearance>) => {
    changeAppearance(patch);
    if (!onlyHere) void settings?.set(SETTING_APPEARANCE, { ...appearance, ...patch });
  };
  // fine:9 "Account with device overrides". Turned off, this device goes back to the account's look; an account that has none takes this one.
  const flipOnlyHere = async () => {
    const next = !onlyHere;
    setOnlyHere(next);
    if (next || !settings) return;
    const account = await settings.pull<Partial<Appearance>>(SETTING_APPEARANCE);
    if (account) applyAppearance(account); else void settings.set(SETTING_APPEARANCE, appearance);
  };
  const [resetting, setResetting] = useState(false);
  const changes = resetLines(appearance, originalAppearance());
  const reset = () => {
    const was = appearance;
    setResetting(false);
    change({ ...originalAppearance(), accents: "signature" });
    showToast({ message: "Appearance Reset", actionLabel: "Undo", onAction: () => { changeAppearance({ ...was, accents: readAccent(was.accents) }); if (!onlyHere) void settings?.set(SETTING_APPEARANCE, was); } });
  };

  // THE FOOTER KEEPS ONLY PROMISES THE CODE KEEPS (2026-10-04, audit; the seam stays honest for the text-zoom work
  // that lands later). The phone's own Larger Text answers through appearance/textZoom.ts readSystemTextScale, which
  // is null until the native plugin is wired. The moment it answers a number, Default follows the phone (the
  // AppearanceProvider already applies it) and the footer says so; until then it says only what the menu does.
  const [phoneScale, setPhoneScale] = useState<number | null>(null);
  // THE TV GUIDE SCROLL (Dave 2026-12-17, "I want the option to have a tv guide scroll"). Per device; today/tvGuideOption.ts says why.
  const [noAmounts, setNoAmounts] = useState(amountsHidden);
  const [tvScroll, setTvScroll] = useState(readTvGuideScroll);
  useEffect(() => {
    let on = true;
    void readSystemTextScale().then((n) => { if (on) setPhoneScale(n); });
    return () => { on = false; };
  }, []);

  return (
    <div className="screen ruled">
      <LargeTitleNav title="Appearance" lead="The colors, the text size, and what moves." back={back} onBack={onBack} />
      {/* ONE HEAD, ONE CARD (Dave 2026-10-05, "say it once"): Theme and Text Size were two heads over two rows that said
          the same two words again. */}
      <Head label="Display" />
      <Card>
        <Menu icon="morning" label="Theme" value={appearance.follow ? "device" : appearance.theme} options={THEME_OPTIONS}
          onPick={(v) => change(v === "device" ? { follow: true } : { theme: v as Theme, follow: false })} />
        {/* NO LINE THAT CONTRADICTS THE VALUE (2026-10-05, the round 2 review: "Larger Text Everywhere" under a value of "Default"). The
            row has nothing true to add until the phone's own size is wired, and the Preview below already shows what the choice does. */}
        {/* THE PALETTE (Dave 2026-12-18, final picks): Champagne is the default; Sage, Carbon and Glacier are the alternates. Each has a light
            and a dark, so Theme above still decides which. */}
        <Menu icon="palette" label="Palette" value={appearance.palette} options={PALETTE_IDS.map((id) => ({ value: id, label: PALETTE_LABELS[id] }))}
          onPick={(v) => change({ palette: v as PaletteId })} />
        <Menu icon="water" label="Secondary Colors" value={readAccent(appearance.accents)}
          options={accents.map(id => ({ value: id, label: id === "signature" ? signatures[appearance.palette] : id[0]!.toUpperCase() + id.slice(1) }))}
          onPick={(value) => change({ accents: readAccent(value) })} />
        <div className="palette-strip" aria-hidden="true">
          {swatches(appearance.palette, appearance.theme, readAccent(appearance.accents)).map((color,i) => <span key={i} style={{"--sample": color} as React.CSSProperties} />)}
        </div>
        <Menu icon="text" label="Text Size" meta={phoneScale !== null ? "Default Follows Your Phone" : undefined} value={appearance.textSize} options={SIZE_OPTIONS}
          onPick={(v) => change({ textSize: v as TextSize })} />
        <Menu icon="layers" label="Density" value={appearance.density ?? "comfortable"} options={DENSITY_OPTIONS}
          onPick={(v) => change({ density: v as Density })} />
        <Switch icon="device" label="Keep This Look on This Device" meta="Other Devices Keep Their Own" on={onlyHere} onToggle={() => void flipOnlyHere()} />
      </Card>
      <Head label="Today" />
      <Card>
        <Switch label="TV Guide Scroll" icon="tv" on={tvScroll} onToggle={() => { const next = !tvScroll; setTvScroll(next); writeTvGuideScroll(next); }} />
      </Card>
      {/* THE CHOICE, SHOWN (2026-10-05, Dave "he opens the app and finds nothing": two rows on a blank page said nothing about
          what either did). The sample is a real row on the real tokens, so it is drawn at whatever the Text Size menu says and in
          whichever theme is on. It is not tappable; it is a ruler. */}
      <Head label="Money" />
      <Card>
        <Switch icon="money" label="Hide Money Amounts" meta="On This Device, Until You Turn It Off" on={noAmounts} onToggle={() => { setAmountsHidden(!noAmounts); setNoAmounts(!noAmounts); }} />
      </Card>
      <Head label="Preview" />
      {/* THE SAMPLE WEARS THE REAL ROWS (2026-10-05, the round 2 review: one bare row with no check and no glyph ended the page early).
          A task row on the task row's own anatomy (the ring, the title, its due word in the key's amber) and an event row with its
          sky glyph and its time, so size and theme can be judged on both kinds of row the app draws most. Not tappable: a ruler. */}
      <Card className="set-preview">
        <div className="task-row" aria-hidden="true">
          <div className="task-check-tap"><div className="task-check" /></div>
          <KindGlyph kind="task" />
          <div className="task-title">
            <span className="task-name">Pick Up the Dry Cleaning</span>
            <div className="facts"><span className="fact warn">Today</span><span className="fact date">4:30 PM</span></div>
          </div>
        </div>
        <div className="task-row" aria-hidden="true">
          <div className="task-check-tap"><CalendarDays className="ic cat-fg-sky" /></div>
          <div className="task-title">
            <span className="task-name">Team Standup</span>
            <div className="facts"><span className="fact date">10:00 AM</span></div>
          </div>
        </div>
      </Card>
      <Foot>A sample of how rows look at the size and in the theme you pick</Foot>
      <div className="set-gap"><Card>
        <Row icon="redo" label="Reset Appearance" meta={changes.length === 0 ? "Already the Original Look" : undefined} disabled={changes.length === 0} onClick={() => setResetting(true)} chev />
      </Card></div>
      <AlsoHere rows={also} />
      <div className="screen-foot" />
      {resetting && <ChangeSheet title="Reset Appearance" about="What Changes" lines={changes} verb="Reset" onCancel={() => setResetting(false)} onConfirm={reset} />}
    </div>
  );
}
