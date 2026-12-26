import LargeTitleNav from "../shared/LargeTitleNav";
import BackupPage from "./BackupPage";
import AdvancedPage from "./AdvancedPage";
import { Card, Row } from "./kit";

// ONE SYSTEM PAGE (remodel stage 7, Alfred's audit item 26: "Backup and Advanced fold into one system page."). Three named
// sections, in this order: Backup (your data, account sync), Advanced (this device, the switches, the danger rows), About.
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
      {(onAppearance || onArrangeSidebar) && <>
        <div className="core-micro sys-group" role="heading" aria-level={2}>The App</div>
        <Card>
          {onAppearance && <Row icon="palette" label="Appearance" meta="Colors, Text Size and Motion" onClick={onAppearance} chev />}
          {onArrangeSidebar && <Row icon="layout" label="Arrange the Sidebar" onClick={onArrangeSidebar} chev />}
        </Card>
      </>}
      <div className="core-micro sys-group" role="heading" aria-level={2}>Backup</div>
      <BackupPage onBack={onBack} embedded />
      {onTrash && <div className="set-gap"><Card>
        <Row icon="trash" label="Trash" onClick={onTrash} chev />
      </Card></div>}
      <div className="core-micro sys-group" role="heading" aria-level={2}>Advanced</div>
      <AdvancedPage onBack={onBack} onLearningLab={onLearningLab} embedded />
      <div className="sh2 sh2-quiet"><span className="t">Design</span></div>
      <div className="set-gap"><Card>
        <Row icon="palette" label="Design Picks" onClick={onDesignPicks} chev />
      </Card></div>
      <div className="sh2 sh2-quiet"><span className="t">About</span></div>
      <div className="set-gap"><Card>
        <Row icon="info" label="About HAiGEN" onClick={onAbout} chev />
      </Card></div>
      <div className="screen-foot" />
    </div>
  );
}
