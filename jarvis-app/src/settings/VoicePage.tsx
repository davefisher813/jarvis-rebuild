import { useEffect, useState } from "react";
import LargeTitleNav from "../shared/LargeTitleNav";
import { useOptionalSession } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";
import { micSupported } from "../speech/mic";
import { hearMicReady, micAllowed, readMicReady, writeMicReady } from "../speech/micReady";
import { canSpeak } from "../messages/readAloud";
import { Head, Card, Row, Switch, Foot } from "./kit";

// VOICE AND SPEAKING (the fifth of Settings' five, Dave's W18 ruling, adopted 26 December 2026). What is his about talking to HAiGEN and being
// read to, and nothing else.
//
// KEEP THE MIC READY stood on AI Control's Voice head until this page. It is each person's own switch, on this phone and this account only, OFF
// until they turn it on and never turned on for anyone (his standing ruling on power, quoted in speech/micReady.ts). The line under it says what
// it costs, because a switch turned on without that is not a choice. The two lines above it are facts the phone reports: this page asks the
// phone nothing new, so opening it never raises the phone's own microphone question.
export default function VoicePage({ onBack }: { onBack: () => void }) {
  const owner = useOptionalSession()?.user?.id ?? null;
  const [voiceHere] = useState(() => backendConfigured && micSupported());
  const [reads] = useState(() => canSpeak());
  const [micReady, setMicReady] = useState(() => readMicReady(owner));
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => { setMicReady(readMicReady(owner)); return hearMicReady(() => setMicReady(readMicReady(owner))); }, [owner]);
  useEffect(() => { let on = true; void micAllowed().then((a) => { if (on) setAllowed(a); }); return () => { on = false; }; }, []);
  return (
    <div className="screen ruled">
      <LargeTitleNav title="Voice and Speaking" lead="How you talk to HAiGEN, and how it reads to you." back="Settings" onBack={onBack} />
      <Card>
        <Row icon="mic" label="Talking to HAiGEN" value={!voiceHere ? "Not on This Phone" : allowed ? "Microphone Allowed" : "Asks at Your First Tap"} />
        <Row icon="sound" label="Reading Answers Aloud" value={reads ? "From Any Answer" : "Not on This Phone"} />
      </Card>
      {owner && voiceHere && (
        <>
          <Head label="Your First Word" />
          <Card>
            <Switch icon="mic" label="Keep the Mic Ready" meta="Catches Your First Word" on={micReady} onToggle={() => writeMicReady(owner, !micReady)} />
          </Card>
          <Foot>The mic stays open while the chat is up, so music may sound thinner, and nothing is kept until you tap</Foot>
        </>
      )}
      <div className="screen-foot" />
    </div>
  );
}
