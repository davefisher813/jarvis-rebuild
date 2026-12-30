import { Suspense } from "react";
import SkeletonScreen from "../shared/SkeletonScreen";
import { lazyWithRecovery } from "../shell/chunkRecovery";
import type { MoreRoute } from "./routes";

const MoreFlow = lazyWithRecovery(() => import("./MoreFlow"));

// A PAGE THAT LEFT SETTINGS, OPENED FROM ITS OWN SUBJECT (Dave's W18 ruling, adopted 26 December 2026: Settings is a closed list of five, and
// "Never in Settings: per-AI freedom rows, notification or check-in rhythm controls, appearance or theme pickers, any 'advanced' section").
// Nothing was deleted: AI Control and its three neighbours open from the AI Hub, When It Interrupts You from Needs You, Booking from Schedule,
// Training Settings from Training (settings/homes.ts is the list). The page is the same page, drawn by the same flow, so the pages one tap inside
// it still work; only its way back changed, to the page he came from. The host stays mounted behind it, so he lands where he was.
export default function SettingsGuest({ route, back, onLeave, kind }: {
  route: MoreRoute; /** The host's name, on the back. */ back: string; onLeave: () => void;
  /** The Trash, opened from one list (E1, 28 December 2026): it stands on that list's kind of thing, with the rest one tap away. */
  kind?: string;
}) {
  return <Suspense fallback={<SkeletonScreen />}><MoreFlow guest={{ route, back, onLeave, ...(kind ? { kind } : {}) }} /></Suspense>;
}
