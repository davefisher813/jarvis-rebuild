// A QUESTION ROUTED TO DAVE (the agent layer, Phase 2, migration 0075). Astra: ask once, name the decision maker, give the exact
// alternatives and what each unblocks, the asker's recommendation, the cost of waiting, the deadline and the fallback. The sheet
// shows exactly that and takes one tap on an alternative and Answer. Opening it is the evidence it was seen; a deadline passing
// never answers it (it says so, in the key's warn colour).

import { KindGlyph } from "../shared/anatomy";
import { useState } from "react";
import { FormSheet, Group, Row, Note, TextRow, ErrorLine } from "../shared/FormSheet";
import { Check } from "../shared/icons";
import { titleCase } from "../shared/casing";
import HubFacts from "./HubFacts";
import { whenFacts } from "./format";
import type { WorkQuestion } from "./hubClient";

export const QUESTION_WORDS = {
  title: "Your Call",
  asked: (by: string) => titleCase(`Asked by ${by}`),
  pick: "Pick One",
  recommended: "Recommended",
  unblocks: (what: string) => titleCase(`Unblocks ${what}`),
  why: "Your Words",
  whyHint: "Optional: Why, or What Else to Know",
  waiting: (cost: string) => titleCase(`If it waits: ${cost}`),
  fallback: (f: string) => titleCase(`If no answer: ${f}`),
  overdue: "Past Its Deadline",
  answer: "Answer",
  answering: "Answering…",
} as const;

export default function QuestionSheet({ question: q, onAnswer, onCancel, busy = false, error }: {
  question: WorkQuestion; onAnswer: (key: string, words: string) => void; onCancel: () => void; busy?: boolean; error?: string | null;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [words, setWords] = useState("");
  return (
    <FormSheet title={QUESTION_WORDS.title} onCancel={onCancel} saveLabel={busy ? QUESTION_WORDS.answering : QUESTION_WORDS.answer}
      saveDisabled={!picked || busy} dirty={!!picked} onSave={() => { if (picked && !busy) onAnswer(picked, words); }}>
      <Group>
        <div className="row" data-question={q.id}>
          <KindGlyph kind="assistant" />
          <div className="row-grow">
            {/* The actual question is the payload: in full, never cut (Alfred 5). */}
            <div className="conn-name work-q">{titleCase(q.question)}</div>
            <HubFacts facts={[q.overdue ? { text: QUESTION_WORDS.overdue, tone: "warn" } : q.deadline ? whenFacts(q.deadline)[0] : null, { text: QUESTION_WORDS.asked(q.asked_by) }]} />
          </div>
        </div>
      </Group>
      <Group label={QUESTION_WORDS.pick}>
        {q.alternatives.map((a) => {
          const on = picked === a.key;
          const rec = q.recommendation === a.key;
          return (
            <Row key={a.key} onClick={() => setPicked(a.key)}>
              <div className="row-grow">
                <div className="conn-name work-q">{titleCase(a.label)}</div>
                <HubFacts facts={[rec && { text: QUESTION_WORDS.recommended, tone: "good" }, a.unblocks && { text: QUESTION_WORDS.unblocks(a.unblocks) }]} />
              </div>
              {on && <Check className="ic" aria-label="Picked" />}
            </Row>
          );
        })}
      </Group>
      <Group label={QUESTION_WORDS.why}>
        <TextRow value={words} onChange={setWords} placeholder={QUESTION_WORDS.whyHint} ariaLabel="Your words with the answer" rows={2} />
      </Group>
      {q.delay_cost && <Note>{QUESTION_WORDS.waiting(q.delay_cost)}</Note>}
      {q.fallback && <Note>{QUESTION_WORDS.fallback(q.fallback)}</Note>}
      {/* A recommendation that is free text, not one of the keys, is still said. */}
      {q.recommendation && !q.alternatives.some((a) => a.key === q.recommendation) && <Note>{`${QUESTION_WORDS.recommended}: ${titleCase(q.recommendation)}`}</Note>}
      {error && <ErrorLine text={error} />}
    </FormSheet>
  );
}
