// "OPEN MY CALENDAR" (Dave, 26 December 2026: "give it all the ability to do everything now"). Every page and every setting the sidebar holds, by the
// words he reaches for. Told to open one, it opens. Asked where something is or how to change it, the answer carries the door and he taps it.
//
// The sidebar (shell/Sidebar.tsx) is the one map of the app and this names its lines, so doors.test.ts holds the two in step. Reading is pure; the
// shell opens (AppShell), because only the shell can.
import type { SideDoors } from "../shell/Sidebar";
import type { MoreRoute } from "../more/routes";

export interface Door { key: string; /** The line's own words. */ label: string; /** What he calls it. */ words: string; open: (d: SideDoors, health: string | undefined) => void }

// WHERE IT IS, IN WORDS A FIRST-TIME USER KNOWS (Dave, 28 December 2026: "Everything should be EASY for users"). "That Is on Notes" answered with the app's own
// name for a page he had never seen. Each sentence says what of his is there; the button under it still names the page, because that is what he will tap.
const SAYS: Record<string, string> = {
  needs: "What Needs You Is on Its Own Page", schedule: "Your Calendar Is on Its Own Page", reminders: "Your Reminders Are on Their Own Page", today: "Your Day Is on Its Own Page",
  tasks: "All Your Tasks Are on One Page", waiting: "What You Are Waiting on Is With All Your Tasks", goals: "Your Goals Are on Their Own Page", projects: "Your Projects Are on Their Own Page",
  life: "The Areas of Your Life Are on Their Own Page", notes: "Your Notes Are on Their Own Page", contacts: "Your Contacts Are on Their Own Page", decisions: "Your Decisions Are on Their Own Page",
  messages: "Your Email Is on Its Own Page", money: "Your Money Is on Its Own Page", training: "Your Training Is on Its Own Page", room: "Your Assistants Talk on a Page of Their Own",
  aihub: "Your Assistants Are on Their Own Page", "set-trash": "What You Delete Is Kept for 30 Days on Its Own Page", "set-account": "Your Name, Your Password and Sign Out Are on One Page",
  settings: "Your Settings Are on Their Own Page", "set-appearance": "How It Looks Is Changed on a Page of Its Own", "set-notifsettings": "When It May Interrupt You Is Set on a Page of Its Own",
};
/** One plain sentence for where a page is. `changes`: he asked how to change something there. */
export const doorSays = (d: Door, changes = false): string => SAYS[d.key] ?? (changes || d.key.startsWith("set-") ? "You Change That on a Page of Its Own" : "That Has a Page of Its Own");

const place = (key: string) => (d: SideDoors) => d.place(key), brain = (key: string) => (d: SideDoors) => d.brain(key), setting = (r: MoreRoute) => (d: SideDoors) => d.setting(r);
export const DOORS: readonly Door[] = [
  { key: "room", label: "The Room", words: "(?:the )?room|(?:my |the )?(?:agents?|team)(?: chat| room)?|group chat", open: brain("room") },
  { key: "aihub", label: "Assistants", words: "assistants|ai hub|hub", open: brain("aihub") },
  { key: "coach", label: "AI Coach Chat", words: "(?:ai )?coach(?: chat)?", open: (d) => d.coach() },
  { key: "training", label: "Training", words: "training|gym|workouts?|work ?out|program|exercises?", open: (d, health) => (health ? d.training(health) : d.place("life")) },
  { key: "needs", label: "Needs You", words: "needs you|(?:the )?briefing|what needs me", open: (d) => d.needs() },
  { key: "schedule", label: "Schedule", words: "schedule|calendar|agenda|planner", open: place("schedule") },
  { key: "reminders", label: "Reminders", words: "reminders?", open: (d) => d.reminders() },
  { key: "today", label: "Full Day and Tasks", words: "full day|today(?: page)?|my day", open: place("today") },
  // "Tasks" said on its own is the list of all of them (Dave, 28 December 2026: "And where is the full task list"); it opened the day.
  { key: "tasks", label: "All Tasks", words: "(?:all |every |full |whole )?(?:my )?(?:tasks?|to-?dos?)(?: list)?|(?:full |whole |all )?(?:task|to-?do) list|everything i (?:have|need) to do", open: (d) => d.list("tasks") },
  { key: "waiting", label: "Waiting On", words: "waiting(?: on)?(?: list)?", open: (d) => d.list("tasks", "waiting") },
  { key: "goals", label: "Goals", words: "goals?", open: (d) => d.list("goals") },
  { key: "projects", label: "Projects", words: "projects?", open: (d) => d.list("projects") },
  { key: "life", label: "All Areas", words: "(?:all )?areas|life(?: areas)?|your life", open: place("life") },
  { key: "notes", label: "Notes", words: "notes|notebook", open: place("notes") },
  { key: "contacts", label: "Contacts", words: "contacts|people|address book|phone ?book", open: brain("contacts") },
  { key: "decisions", label: "Decisions", words: "decisions(?: log)?", open: brain("decisions") },
  { key: "routine", label: "Your Routine", words: "routine", open: brain("routine") },
  { key: "philosophy", label: "Life Philosophy", words: "(?:life )?philosophy", open: brain("philosophy") },
  { key: "writing", label: "How You Write", words: "how (?:you|i) write|writing style", open: brain("writing") },
  { key: "values", label: "Values", words: "values", open: brain("values") },
  { key: "knows", label: "What HAiGEN Knows", words: "what (?:haigen|jarvis|you) knows?(?: about me)?|(?:the )?memory|memories", open: brain("knows") },
  { key: "month", label: "Insights", words: "insights|(?:monthly|weekly|month['’]?s|week['’]?s) (?:review|report)", open: brain("month") },
  { key: "brain", label: "Brain", words: "brain", open: place("brain") },
  { key: "messages", label: "Communications", words: "communications|e-?mails?|inbox|mail(?:box)?|messages", open: place("messages") },
  { key: "money", label: "Finances", words: "finances?|money|budget|bills|accounts|tracker|subscriptions", open: place("money") },
  // ---- his settings, each on the page of its own subject ----
  { key: "set-notifsettings", label: "When It Interrupts You", words: "notifications?|quiet hours|alerts|pings|do not disturb|when it interrupts (?:me|you)", open: setting("notifsettings") },
  { key: "set-appearance", label: "Appearance", words: "appearance|theme|dark mode|light mode|colou?rs?|text size|font size|(?:the )?look", open: setting("appearance") },
  { key: "set-voice", label: "Voice and Speaking", words: "voice(?: and speaking| settings)?|microphone|mic|dictation|speech", open: setting("voice") },
  { key: "set-connections", label: "Where Your Information Comes From", words: "connections?|gmail|google(?: account| calendar)?|connected accounts|linked accounts", open: setting("connections") },
  { key: "set-subscription", label: "Your Subscription", words: "(?:my |your )?subscription(?: plan)?|billing|allowance|spending limit|ai limit", open: setting("subscription") },
  { key: "set-yourdata", label: "Your Data", words: "(?:my |your )?data|export|my information|delete my account", open: setting("yourdata") },
  { key: "set-account", label: "You", words: "(?:my )?account|password|sign ?out|log ?out|my name", open: setting("account") },
  { key: "set-profile", label: "Profile", words: "profile|payday|paycheck settings", open: setting("profile") },
  { key: "set-aicontrol", label: "AI Control", words: "ai (?:control|level|settings)|(?:the )?ai", open: setting("aicontrol") },
  { key: "set-maydo", label: "What HAiGEN May Do", words: "(?:ai )?permissions|what (?:haigen|you|it) (?:may|can) do(?: page)?", open: setting("maydo") },
  { key: "set-sees", label: "What It Sees", words: "privacy(?: settings)?|what (?:it|haigen|you) sees?", open: setting("sees") },
  { key: "set-learned", label: "What It Remembers", words: "what (?:it|haigen|you) remembers?(?: about me)?|what (?:it|haigen|you)(?:['’]?ve|['’]?s| has| have)? learn(?:ed|t)", open: setting("learned") },
  { key: "set-brainsettings", label: "Brain Settings", words: "brain settings", open: setting("brainsettings") },
  { key: "set-feedbackstyle", label: "Feedback Style", words: "feedback(?: style| settings)?|haptics|sound effects", open: setting("feedbackstyle") },
  { key: "set-designpicks", label: "Design Picks", words: "design picks", open: setting("designpicks") },
  { key: "set-learninglab", label: "Learning Lab", words: "learning lab", open: setting("learninglab") },
  { key: "set-setupsteps", label: "Setup Questions", words: "set ?up(?: questions)?|onboarding", open: setting("setupsteps") },
  { key: "set-emailsignatures", label: "Email Signatures", words: "(?:e-?mail )?signatures?", open: setting("emailsignatures") },
  { key: "set-booking", label: "Booking", words: "booking(?: page| link)?", open: setting("booking") },
  { key: "set-training", label: "Training Settings", words: "training settings|workout settings|gym settings", open: setting("training") },
  { key: "set-trash", label: "Trash", words: "trash|recently deleted|deleted (?:things|items)|bin", open: setting("trash") },
  { key: "set-system", label: "System and Backup", words: "system|backups?|import|restore", open: setting("system") },
  { key: "set-tour", label: "Tour of HAiGEN", words: "(?:the )?tour|tutorial", open: setting("tour") },
  { key: "set-about", label: "About", words: "about(?: page)?|terms|support|version", open: setting("about") },
  { key: "settings", label: "Settings", words: "settings|preferences|options", open: setting("settings") },
];

const by = (said: string): Door | undefined => {
  const t = said.toLowerCase().replace(/^(?:the|my|our|up|your|a|an)\s+/, "").replace(/\s+(?:page|screen|tab|section|app|area|menu)$/, "").trim();
  const whole = said.toLowerCase().trim();
  // Its own name, as the menu writes it, before anything he calls it ("Where Your Information Comes From").
  const hits = DOORS.filter((d) => d.key !== "set-account" && [t, whole].includes(d.label.toLowerCase())).concat(DOORS.filter((d) => new RegExp(`^(?:${d.words})$`).test(t) || new RegExp(`^(?:${d.words})$`).test(whole)));
  // "Notification settings" is that page. The word on its own ("settings") is the list of them.
  return hits[0] ?? (/\s(?:settings?|preferences|options)$/.test(t) ? by(t.replace(/\s(?:settings?|preferences|options)$/, "")) : undefined);
};

const GO = /^(?:(?:can|could|would) you\s+|please\s+)*(?:open|go to|go back to|take me (?:back )?to|bring (?:me to|up)|pull up|jump to|navigate to|switch to|head to|show me the way to|get me to)\s+(?:up\s+)?(.+?)(?:\s+(?:please|for me|now))?$/i;
const WHERE = /^(?:where(?:['’]s| is| are| do i find| can i find| do i (?:go|change|set|see|turn))|how (?:do|can|would) i (?:get to|find|change|set|edit|turn (?:on|off)|switch(?: to)?|enable|disable|adjust|update|see|connect|disconnect|open|use))\s+(?:to\s+|on\s+|off\s+)?(.+?)$/i;
const SWITCH = /^(?:(?:can|could|would) you\s+|please\s+)*(?:turn (?:on|off)|enable|disable|mute|unmute|change|switch(?: to)?|adjust)\s+(.+?)(?:\s+(?:on|off))?$/i;
const START = /^(?:(?:let['’]?s\s+|i want to\s+|i['’]?m (?:going to|gonna|ready to)\s+)?(?:start|begin|resume|continue)\s+(?:my|the|a|today['’]?s)\s+(?:workout|training|lift|session at the gym|gym session)|(?:start|begin) (?:training|lifting|working out)|let['’]?s (?:lift|train|work ?out))(?:\s+now)?$/i;

/** The page a line is about. `go`: he said to open it, so it opens. */
export function readDoor(line: string): { door: Door; go: boolean } | null {
  const t = line.trim().replace(/[?.!]+$/, "").replace(/\s+/g, " ");
  if (t.length > 80) return null;
  if (START.test(t)) return { door: DOORS.find((d) => d.key === "training")!, go: true };
  const go = GO.exec(t), hit = go && by(go[1]!);
  if (hit) return { door: hit, go: true };
  const w = WHERE.exec(t), there = w && by(w[1]!);
  if (there) return { door: there, go: false };
  // "Turn off notifications" is a switch on a page of its own. "Change my schedule" is about his day, so only the settings answer to this one.
  const s = SWITCH.exec(t), set = s && by(s[1]!);
  return set && (set.key.startsWith("set-") || set.key === "settings") ? { door: set, go: false } : null;
}
export const doorBy = (key: string): Door | undefined => DOORS.find((d) => d.key === key);

// "HOW DO I ADD A GOAL?" (Dave, 28 December 2026: "Everything should be EASY for users"). It was answered "No Goal or Project Called Add": the question was
// looked up as the name of a thing. A how-to is read as the SHAPE of a sentence, never as a list of them: how or where, then I, then what is to be done, then
// the kind of thing it is done to, and nothing after it. "How do I tell Marco I'm late" names no kind of thing and "where do I meet Sam tomorrow" is about his
// day, so neither is one. The answer is one sentence that says how in the conversation, where every one of these can be done by saying it, and the one door.
type HowAct = "add" | "delete" | "finish" | "change" | "back" | "see";
interface Thing { door: string; /** "in All Tasks". */ where: string; /** Words that add one, read in code with the AI on or off. */ add: string; /** Words that change one. None: it is changed on its page. */ change?: string }
const THINGS: readonly [words: string, Thing][] = [
  ["tasks?|to-?dos?|things? to do", { door: "tasks", where: "in All Tasks", add: "call the plumber Friday", change: "move it to Friday" }],
  ["reminders?", { door: "reminders", where: "in Reminders", add: "remind me to call mom at 8", change: "change the call mom reminder to 9am" }],
  ["events?|appointments?|meetings?", { door: "schedule", where: "on Your Schedule", add: "dinner with Sam Thursday at 7", change: "move dinner to 8" }],
  ["notes?", { door: "notes", where: "in Notes", add: "note: the gate code is 4417", change: "add milk to my grocery note" }],
  ["goals?", { door: "goals", where: "in Goals", add: "new goal: read twelve books", change: "rename it to …" }],
  ["projects?", { door: "projects", where: "in Projects", add: "new project: spring camp", change: "rename it to …" }],
  ["contacts?|people|person", { door: "contacts", where: "in Contacts", add: "add Sam Lee to my contacts", change: "Sam’s number is 555-0100" }],
  ["bills?", { door: "money", where: "in Finances", add: "electric bill 95 due Friday" }],
  ["expenses?|purchases?|spending", { door: "money", where: "in Finances", add: "spent 42 on gas" }],
];
const HOW_ACTS: readonly [HowAct, string][] = [
  ["back", "(?:get|bring|have)(?:\\s+back)?|restore|recover|undelete|un-delete|find"],
  ["add", "add|make|create|start|set\\s+up|write|log|enter|put\\s+in|schedule|book|save|record"],
  ["delete", "delete|remove|erase|trash|cancel|get\\s+rid\\s+of"],
  ["finish", "mark|check\\s+off|tick\\s+off|cross\\s+off|finish|complete|close|pay"],
  ["change", "change|edit|rename|move|update|fix|reschedule"],
  ["see", "see|find|view|look\\s+at|get\\s+to|open|read"],
];
const HOW_ASKS = "(?:how\\s+(?:do|can|would|could|should)\\s+(?:i|we|you)|how\\s+to|where\\s+(?:do|can|would|could)\\s+(?:i|we|you)(?:\\s+go\\s+to)?|what(?:['\u2019]s|\\s+is)\\s+the\\s+way\\s+to|is\\s+there\\s+(?:a|any)\\s+way\\s+to)";
const A_KIND = "(?:(?:an?|my|the|new|another|some|one\\s+of\\s+my|that|this)\\s+)*";
const HOW_TAIL = "(?:\\s+(?:as\\s+)?(?:done|complete|completed|finished|achieved|off|over))?(?:\\s+(?:to|on|in|from|off|into)\\s+(?:my|the|this|here)\\s*(?:list|calendar|schedule|app|phone|haigen|trash)?)?(?:\\s+(?:in\\s+)?here)?";
export interface HowTo { act: HowAct; door: Door; text: string }
/** A question about how something is done here, with the page it is done on. Null: it is not one, and nothing about it is guessed. */
export function readHowTo(line: string): HowTo | null {
  const t = line.trim().replace(/[?.!]+$/, "").replace(/\s+/g, " ");
  if (t.length > 80) return null;
  for (const [act, verbs] of HOW_ACTS) for (const [kinds, thing] of THINGS) {
    // What he deleted is in one place whatever kind it was: "how do I get a deleted note back".
    const m = new RegExp(`^${HOW_ASKS}\\s+(?:${verbs})\\s+${A_KIND}(deleted\\s+|finished\\s+|done\\s+)?(?:${kinds})(\\s+back)?${HOW_TAIL}$`, "i").exec(t);
    if (!m) continue;
    const gone = /deleted/i.test(m[1] ?? ""), back = act === "back" || !!m[2] || gone;
    if (act === "back" && !m[2] && !gone && !/back|restore|recover|undelete/i.test(t)) continue;
    const door = doorBy(back ? "set-trash" : thing.door);
    if (!door) return null;
    const goal = thing.door === "goals";
    const text = back ? "Type “bring back” and Its Name Here, or Find It in the Trash"
      : act === "add" ? `Type It Here, Like “${thing.add}”, or Add One ${thing.where}`
      : act === "delete" ? `Type “delete” and Its Name Here and It Asks First, or Open It ${thing.where}`
      : act === "finish" ? (goal ? "Type “mark … achieved” Here, or Open the Goal and Tap Mark Achieved" : thing.door === "money" ? `Type “paid” and Its Name Here, or Open It ${thing.where}` : `Type Its Name and “is done” Here, or Open It ${thing.where}`)
      : act === "change" ? (thing.change ? `Type the Change Here, Like “${thing.change}”, or Open It ${thing.where}` : `Open It ${thing.where} to Change It`)
      : doorSays(door);
    return { act: back ? "back" : act, door, text };
  }
  return null;
}
