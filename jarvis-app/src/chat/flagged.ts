// THE SERVER'S SIDE OF A FLAGGED CARD (raised.ts, useIdeas.ts): what his assistants have in front of him, what of theirs is still open, and the word that one is
// settled. Every one of these can fail, and a failed one is null: nothing is said and nothing is taken away on the strength of it.
import { intakeDigest, isHeld, settleRaised, type RaisedFinding, type RaisedRef } from "../intake/ownerSide";
import type { OpenWork } from "../intake/standing";
import { continuityOverview, roomState, type RpcClient } from "../hub/hubClient";

export interface Flagged {
  read(): Promise<readonly RaisedFinding[] | null>;
  work(): Promise<OpenWork>;
  settle(rows: readonly RaisedRef[]): void;
}
export function flaggedBy(client: RpcClient): Flagged {
  return {
    // What he just cleared in Needs You is his to take back for a moment, and is not put to him again meanwhile.
    read: async () => { const r = await intakeDigest(client).catch(() => null); return r?.ok ? r.value.raised.filter((f) => !isHeld(f)) : null; },
    work: async () => {
      const [o, r] = await Promise.all([continuityOverview(client).catch(() => null), roomState(client).catch(() => null)]), ids = (l: readonly { id: string }[] | undefined) => (l ? new Set(l.map((x) => x.id)) : null);
      return { question: o?.ok ? ids(o.value.questions) : null, request: o?.ok ? ids(o.value.requests) : null, flag: r?.ok ? ids(r.value.flags) : null };
    },
    settle: (rows) => { if (rows.length) void settleRaised(client, rows).catch(() => {}); },
  };
}
