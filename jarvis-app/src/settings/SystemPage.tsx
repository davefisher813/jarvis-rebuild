import LargeTitleNav from "../shared/LargeTitleNav";
import BackupPage from "./BackupPage";
import AdvancedPage from "./AdvancedPage";
import { Card, Row } from "./kit";

// ONE SYSTEM PAGE (remodel stage 7, Alfred's audit item 26: "Backup and Advanced fold into one system page."). Three named
// sections, in this order: Backup (your data, account sync), Advanced (this device, the switches, the danger rows), About.
// Alfred's live check (2026-12-19) found the page drawn as one long run with neither word on it; each folded page now sits
// under its own name. The two pages' own code draws their sections, embedded, so nothing they do changed.
export default function SystemPage({ onBack, onLearningLab, onAbout, onDesignPicks, onTrash }: { onTrash?: () => void; onBack: () => void; onLearningLab: () => void; onAbout: () => void; onDesignPicks: () => void }) {
  return (
    <div className="screen ruled">
      <LargeTitleNav title="System" lead="Your backup, the advanced tools, and what you are running." back="Settings" onBack={onBack} />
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
