// Which catalog rules govern which pages. This is the reconciliation itself:
// the catalog (rules) laid over the page list (pages). Two parts:
//
//   UNIVERSAL   rules that govern every page the app draws (the chassis, the
//               strings, the controls, colour, type, the palette, the finish).
//   BY_AREA     rules written for one part of the app, by its folder under
//               jarvis-app/src.
//
// Assigned from each section's own heading and its first lines, not from
// Dave's word. A row marked `confirm` is a reading the seat is not sure of;
// it is on the needs list for Alfred, and it stays marked until he rules.

export const UNIVERSAL: readonly string[] = [
  // the chassis and the strings
  "J", "A", "B", "C", "D", "E", "F", "G", "H", "H2", "H3", "I", "K", "M", "O", "T", "X", "Y",
  // light and dark
  "L2", "L3", "L4", "L5", "L6", "§AQ", "§AR", "§AT@1036", "§AY", "§AU", "§AV",
  // uniformity, grey, capsule, colour key, finish
  "§AJ", "§AK", "§AL", "§AM", "§AW", "§AX", "§AZ", "§AT@1061",
  // the rulebook's ten row rules
  "R1", "R2", "R3", "R4", "R5", "R6", "R7", "R8", "R9", "R10",
];

export interface AreaRule {
  rules: string[];
  /** The seat's reading of a heading it is not sure of. Alfred rules. */
  confirm?: string;
}

export const BY_AREA: Record<string, AreaRule> = {
  today: { rules: ["BP3", "§BA", "R11", "S", "U", "L"] },
  schedule: { rules: ["P", "U"] },
  routine: { rules: ["P"], confirm: "protected blocks read as part of The Schedule (P)" },
  email: { rules: ["S", "V", "W", "§AC", "§AI"] },
  messages: { rules: ["V", "W", "§AI"], confirm: "messages/ is the Email tab's older home (the tab key is still 'messages')" },
  notes: { rules: ["N", "§AF"] },
  health: { rules: ["§AB", "§AD", "§AE"] },
  gym: { rules: ["AN", "§AS"], confirm: "AN (one logging flow) read as the workout logger's; it may be every capture surface" },
  money: { rules: ["AO"] },
  review: { rules: ["AO"] },
  insights: { rules: ["AO"] },
  life: { rules: ["L", "BP2", "BP4", "BP5", "BP6"] },
  bigger: { rules: ["BP2", "BP4", "BP5", "BP6"] },
  projects: { rules: ["BP5", "BP6"] },
  tasks: { rules: ["§AH", "BP6"] },
  upnext: { rules: ["§AH"] },
  notifications: { rules: ["Q", "R", "§AG"] },
  chat: { rules: ["§AA"], confirm: "§AA (The Astra pass) read as the chat's; its heading does not name a screen" },
  brain: { rules: ["BP1"], confirm: "BP1 (The Honesty Pass) read as the Brain's; its heading names only Dave's pick numbers" },
  shell: { rules: ["L", "Z"], confirm: "Z (The Stream) read as the shell's home stream" },
};
