// WHEN HE SAYS THE APP IS BROKEN, HIS TEAM GETS IT (Dave, 23 December 2026, typed into this chat: "When I say there's a problem ALL of you need to
// brainstorm in here and come up with a solution."). He had been told "nothing I can do about the chat performance itself from here" and offered two
// task cards. Read in code, before the model: a line about this app being broken goes to the Room as he said it, and the chat says so. A problem
// in his life ("the bank app is broken", "my car won't start") is his, stays here, and is read as it always was.

const SURFACE = "(?:chat|haigen|jarvis|app|side ?bar|talk bar|top bar|text ?box|key ?board|home screen|screen|page|menu|buttons?|briefing|the room|notifications?|workout (?:page|pages|screen|log|logging|logger)|logging(?: system)?|voice|mic|microphone|search|schedule|settings|answers?|messages?|bubbles?|text)";
const PLAINLY = "(?:chat|haigen|jarvis|app|side ?bar|talk bar|top bar|text ?box|home screen|briefing|the room|workout (?:page|pages|screen|log|logging|logger)|logging(?: system)?)";
const FAULT = /\b(?:glitch\w*|bug(?:s|gy|ged)?|crash\w*|froze(?:n)?|freez\w*|lag(?:s|gy|ging)?|blur\w*|jump(?:y|ing)|flicker\w*|ghost\w*|doubl(?:es|ing)|overlap\w*|disappear\w*|kick(?:s|ed) me out|(?:is|are|it'?s|does|do|did|has|have|was)(?:n'?t| not) (?:work|load|open|send|sav|show|scroll|respond|listen|let)\w*|won'?t (?:work|load|open|send|save|show|scroll|respond|let)\w*|not working|stopped working)\b/i;
const OPINION = /\b(?:broke(?:n)?|stuck|unusable|messed up|fucked(?: up)?|sucks?|terrible|horrible|awful|worst|wrong)\b/i;
// Only trouble software has. "It's just froze" names nothing and still means this.
const SOFTWARE = /^(?:ok(?:ay)?,? |ugh,? |man,? )?(?:it|it'?s|this|this is|this thing(?: is|'?s)?|everything(?: is|'?s)?|you|you'?re)\b.{0,30}\b(?:glitch\w*|buggy|froze(?:n)?|freezing|lagg(?:y|ing)|blurry|crash(?:ed|es|ing))\b/i;
const COMMAND = /^(?:please )?(?:remind|add|create|make|schedule|book|note|call|email|text|move|buy|log|order|complete|delete|find|show|tell (?!my agents|the agents|the team|my team|everyone)|cancel|pay)\b/i;
// Somebody else's: another app by name, or a thing in his house.
const ELSEWHERE = /\b(?:laptop|macbook|computer|tv|car|truck|website|web site|printer|door|phone'?s|her|his|their|client'?s|customer'?s|marco'?s)\b/i;
const OTHER_APP = /\b(?!(?:this|the|your|our|whole|entire|haigen|jarvis|damn|fucking|stupid|same)\b)([a-z]+) app\b/i;
const TEAM = /^(?:tell|ask|let|get) (?:my |the |all (?:my |the )?)?(?:agents?|team|assistants)\b|\b(?:brainstorm|figure (?:it|this) out)\b.*\b(?:all of you|you all|you guys|the team|agents|in here|together)\b|\b(?:all of you|you all|you guys|the team|agents)\b.*\b(?:brainstorm|figure (?:it|this) out)\b/i;

/** True when the line reports trouble with this app, or hands something to his agents. */
export function readProblem(raw: string): boolean {
  const t = raw.trim().replace(/[’]/g, "'").replace(/\s+/g, " ");
  if (t.length < 6 || t.length > 1500) return false;
  if (TEAM.test(t)) return true;
  if (COMMAND.test(t)) return false;
  if (SOFTWARE.test(t)) return true;
  if (/^fix (?:this (?:blur|glitch|bug|lag|screen|page|key ?board)|(?:this|the) (?:chat|app|side ?bar|top bar))\b/i.test(t)) return true;
  if (ELSEWHERE.test(t)) return false;
  const other = OTHER_APP.exec(t);
  if (other) return false;
  // The surface has to be this app's: "this chat", "the sidebar", or the app by name.
  const on = (surface: string) => new RegExp(`\\b(?:(?:this|the|your|every|whole|entire|these|here'?s?)\\s+(?:\\w+\\s+)?${surface}|haigen|jarvis|workout logging(?: system)?|chat)\\b`, "i").test(t);
  if (!on(SURFACE)) return false;
  if (FAULT.test(t)) return true;
  // "The schedule is terrible this week" and "the text from Marco was awful" are about his life. A bare opinion counts only on what is plainly the app.
  if (!on(PLAINLY) && !/\byour (?:answers?|messages?)\b/i.test(t)) return false;
  if (OPINION.test(t)) return true;
  return /\b(?:problem|issue|something(?:'s| is)? wrong)\b.{0,20}\b(?:with|in)\b/i.test(t);
}
