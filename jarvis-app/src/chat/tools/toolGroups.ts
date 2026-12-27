import type { ToolName } from "./registry";

// THE SWITCHES HE HAS OVER THE CHAT'S TOOLS, one to a kind of work and not one to a tool (26 December 2026). The menu went from nine tools to
// thirty-two so the conversation can do everything he can say; what he decides about is still "my tasks", "my calendar", "my mail". A switch turns
// off every tool in its group, on this phone's browser, and a tool in no group cannot exist (toolGroups.test.ts).
export interface ToolGroup { key: string; label: string; reads: boolean; tools: readonly ToolName[] }

export const TOOL_GROUPS: readonly ToolGroup[] = [
  { key: "records", label: "Look Things Up in Your Records", reads: true, tools: ["search_items", "read_document", "check_records", "recall_facts"] },
  { key: "schedule", label: "Read Your Schedule", reads: true, tools: ["get_schedule"] },
  { key: "email", label: "Search Your Email", reads: true, tools: ["search_email"] },
  { key: "said", label: "Look Back Through What Was Said and Done", reads: true, tools: ["search_conversation", "read_conversation", "get_activity"] },
  { key: "talk", label: "Ask You, Undo, and Hand a Job to Your Agents", reads: true, tools: ["offer_choices", "undo_change", "hand_off"] },
  { key: "tasks", label: "Tasks and Reminders", reads: false, tools: ["create_task", "update_task", "create_reminder"] },
  { key: "events", label: "Events and Protected Time", reads: false, tools: ["create_event", "update_event", "keep_free"] },
  { key: "notes", label: "Notes, Facts and Decisions", reads: false, tools: ["create_note", "add_to_note", "remember", "capture_decision"] },
  { key: "money", label: "Spending, Bills and Balances", reads: false, tools: ["log_expense", "add_bill", "set_money"] },
  { key: "people", label: "Contacts, Waiting and Message Drafts", reads: false, tools: ["save_contact", "track_waiting", "draft_message"] },
  { key: "projects", label: "Projects, Goals and Other Records", reads: false, tools: ["start_project", "update_record"] },
  { key: "body", label: "Numbers About Your Body", reads: false, tools: ["log_health"] },
  { key: "deletes", label: "Deletes and Cancels", reads: false, tools: ["delete_items"] },
];

/** A record from when there was one switch to a tool. What he had turned off then takes the rest of its group with it: a new tool never opens a
 *  door he had closed. All nine off is everything off. */
const FIRST_NINE: readonly ToolName[] = ["search_items", "read_document", "get_schedule", "search_email", "recall_facts", "get_activity", "create_task", "update_task", "capture_decision"];
export function fromTheFirstNine(blocked: readonly ToolName[]): ToolName[] {
  const all = FIRST_NINE.every((k) => blocked.includes(k));
  return TOOL_GROUPS.filter((g) => all || g.tools.some((k) => blocked.includes(k))).flatMap((g) => [...g.tools]);
}
