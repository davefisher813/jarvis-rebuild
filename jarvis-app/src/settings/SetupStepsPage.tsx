import { useState } from "react";
import OnboardingFlow from "../onboarding/OnboardingFlow";
import LargeTitleNav from "../shared/LargeTitleNav";
import type { LineIcon } from "../shared/lineIcons";
import { haptics } from "../shared/haptics";
import type { MoreRoute } from "../more/routes";
import { Card, Head, Row, Wrap } from "./kit";

// EVERY SETUP STEP BY NAME (M094 "Name > One question > Home"; Dave, 22 December 2026: where a pick and the current app disagree, the pick
// wins). The first run asks two; nothing it stopped asking is gone. A step with a page of its own opens that page, the rest open the
// intake's own step alone, which saves that one answer and comes back here.
const STEPS: { label: string; meta: string; icon: LineIcon; step?: string; page?: MoreRoute }[] = [
  { label: "Your Name and Use", meta: "What HAiGEN Calls You", icon: "account", page: "profile" },
  { label: "Life Areas", meta: "What HAiGEN Tracks", icon: "tag", page: "categories" },
  { label: "Important People", meta: "Who HAiGEN Keeps Close", icon: "everyone", step: "people" },
  { label: "Your Top Focus", meta: "Becomes a Task", icon: "goal", step: "priority" },
  { label: "When You Work", meta: "What Your Days Are Planned Around", icon: "clock", step: "workstyle" },
  { label: "How You Work", meta: "Five Quick Questions", icon: "question", step: "seeds" },
  { label: "What HAiGEN Does on Its Own", meta: "Everything or Draft Only", icon: "ai", step: "aichoice" },
  { label: "Gmail and Calendar", meta: "Connect Google", icon: "link", step: "connect" },
  { label: "Morning Brief Time", meta: "When It Arrives", icon: "morning", step: "time" },
];

export default function SetupStepsPage({ onBack, onOpen }: { onBack: () => void; onOpen: (page: MoreRoute) => void }) {
  const [step, setStep] = useState<string | null>(null);
  if (step) {
    return <OnboardingFlow key={step} only={step} onCancel={() => setStep(null)}
      onFinish={() => { setStep(null); haptics.confirm(); }} />;
  }
  return (
    <Wrap>
      <LargeTitleNav title="Setup Questions" lead="Answer any of these whenever you like." back="Account" onBack={onBack} />
      <Head label="Questions" count={STEPS.length} />
      <Card>
        {STEPS.map((s) => <Row key={s.label} icon={s.icon} label={s.label} meta={s.meta} chev onClick={() => (s.page ? onOpen(s.page) : setStep(s.step!))} />)}
      </Card>
    </Wrap>
  );
}
