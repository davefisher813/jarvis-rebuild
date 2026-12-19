import LargeTitleNav from "../shared/LargeTitleNav";
import BackupPage from "./BackupPage";
import AdvancedPage from "./AdvancedPage";
import { Card, Row } from "./kit";

// ONE SYSTEM PAGE (remodel stage 7, Alfred's audit item 26: "Backup and Advanced fold into one system page."). Backup's sections
// first (your data, account sync), then Advanced's (this device, the switches, the danger rows), then About at the foot. The two
// pages' own code draws their sections, embedded, so nothing they do changed.
export default function SystemPage({ onBack, onLearningLab, onAbout }: { onBack: () => void; onLearningLab: () => void; onAbout: () => void }) {
  return (
    <div className="screen ruled">
      <LargeTitleNav title="System" back="Settings" onBack={onBack} />
      <BackupPage onBack={onBack} embedded />
      <AdvancedPage onBack={onBack} onLearningLab={onLearningLab} embedded />
      <div className="set-gap"><Card>
        <Row label="About" onClick={onAbout} chev />
      </Card></div>
      <div className="screen-foot" />
    </div>
  );
}
