import { Capacitor } from "@capacitor/core";

// NEVER PROMISE A RING THIS DEVICE CANNOT MAKE (the standard audit, 23 December 2026). An alert at a time he picked is a phone alert, and only
// the iPhone app can make one: on the web the seam is a deliberate no-op (shared/notifications.ts). The form that asks for the time says so.
export const WEB_ALERT_NOTE = "Rings in the iPhone App Only";
export default function WebAlertNote({ when = true }: { when?: boolean }) {
  return when && !Capacitor.isNativePlatform() ? <div className="input-hint xs-note">{WEB_ALERT_NOTE}</div> : null;
}
