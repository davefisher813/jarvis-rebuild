import LargeTitleNav from "../shared/LargeTitleNav";
import BackupPage from "./BackupPage";
import AdvancedPage from "./AdvancedPage";
import { Card, Row } from "./kit";

// ONE SYSTEM PAGE (remodel stage 7, Alfred's audit item 26: "Backup and Advanced fold into one system page."). Three named
// sections, in this order: The App (how it looks and what it is), Backup (your data, account sync), Advanced (this device, the
// switches, the danger rows).
// Alfred's live check (2026-12-19) found the page drawn as one long run with neither word on it; each folded page now sits
// under its own name. The two pages' own code draws their sections, embedded, so nothing they do changed.
//
// IT LEFT SETTINGS (Dave's W18 ruling, adopted 26 December 2026: "Never in Settings: ... appearance or theme pickers, any 'advanced' section").
// It is the app's own page now, found by its name in the sidebar's search, and it holds the two lines of the old App group that have no page of
// their own subject to stand on: Appearance and Arrange the Sidebar.
export default function SystemPage({ onBack, onLearningLab, onAbout, onDesignPicks, onTrash, onAppearance, onArrangeSidebar, back = "Settings" }: {
  onTrash?: () => void; onBack: () => void; onLearningLab: () => void; onAbout: () => void; onDesignPicks: () => void;
  onAppearance?: (() => void) | undefined; onArrangeSidebar?: (() => void) | undefined; back?: string;
}) {
  return (
    <div className="screen ruled">
      <LargeTitleNav title="System" lead="How the app looks, your backup, the advanced tools, and what you are running." back={back} onBack={onBack} />
      {/* ONE GROUP FOR HOW THE APP LOOKS AND WHAT IT IS (the hierarchy pass, 26 December 2026). Design Picks and About each stood under a
          head of their own, over one line; P1's sweep of that day named the page for it ("Nine heads, most over one row"). They are the
          same subject as Appearance, so they stand with it, and the page lost two heads. */}
      <div className="core-micro sys-group" role="heading" aria-level={2}>The App</div>
      <Card>
        {onAppearance && <Row icon="palette" label="Appearance" meta="Colors, Text Size and Motion" onClick={onAppearance} chev />}
        {onArrangeSidebar && <Row icon="layout" label="Arrange the Sidebar" onClick={onArrangeSidebar} chev />}
        <Row icon="ruler" label="Design Picks" onClick={onDesignPicks} chev />
        <Row icon="info" label="About HAiGEN" onClick={onAbout} chev />
      </Card>
      <div className="core-micro sys-group" role="heading" aria-level={2}>Backup</div>
      <BackupPage onBack={onBack} embedded />
      {onTrash && <div className="set-gap"><Card>
        <Row icon="trash" label="Trash" onClick={onTrash} chev />
      </Card></div>}
      <div className="core-micro sys-group" role="heading" aria-level={2}>Advanced</div>
      <AdvancedPage onBack={onBack} onLearningLab={onLearningLab} embedded />
      <div className="screen-foot" />
    </div>
  );
}
