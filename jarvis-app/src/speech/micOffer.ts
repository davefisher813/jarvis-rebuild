// THE SWITCH, OFFERED ONCE WHERE IT IS NEEDED (speech, 26 December 2026). Keep the Mic Ready is off until a person turns it on, and nobody finds a
// switch they do not know they need. So the one time the app can tell that the start of a word was just missed (a recording that began on a
// microphone only just opened, with a voice already there), it says so in the app's own notice, with the switch as its action. Once per account on
// this phone, whatever they do with it. Their tap turns it on; the next notice says what that means, and its Undo turns it off again.
import { showToast } from "../shared/toast";
import { readMicReady, writeMicReady } from "./micReady";

const KEY = "haigen.mic.offer.v1:";

export function offerMicReady(owner: string | null | undefined): void {
  if (!owner || readMicReady(owner)) return;
  try {
    if (localStorage.getItem(KEY + owner)) return;
    localStorage.setItem(KEY + owner, "1");
  } catch { return; } // a phone that keeps nothing would be asked every time: it is not asked
  showToast({
    message: "Keep the Mic Ready to Catch Your First Word",
    actionLabel: "Turn On",
    onAction: () => {
      writeMicReady(owner, true);
      showToast({ message: "Mic Stays Open While Chat Is Up", actionLabel: "Undo", onAction: () => writeMicReady(owner, false) });
    },
  });
}
