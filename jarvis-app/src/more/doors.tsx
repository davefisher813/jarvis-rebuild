import { createContext, useContext } from "react";

/** The shell's own doors a settings page can ask for (a sheet of Needs You, the sidebar's arranging state, the AI Hub, signing out). The shell
 *  provides them once, so a settings page opened from its subject's page (more/SettingsGuest) reaches them like one opened from Settings. */
export interface SettingsDoors {
  onSignOut?: (() => void) | undefined;
  onArrange?: (() => void) | undefined;
  onArrangeSidebar?: (() => void) | undefined;
  onPermissions?: (() => void) | undefined;
  onAssistants?: (() => void) | undefined;
  /** Your Subscription, from a line that is not in Settings (Needs You, when the allowance is spent). */
  onSubscription?: (() => void) | undefined;
}
export const SettingsDoorsContext = createContext<SettingsDoors>({});
export const useSettingsDoors = (): SettingsDoors => useContext(SettingsDoorsContext);
