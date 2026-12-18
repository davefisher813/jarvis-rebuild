import { expect, it } from "vitest";
import { asksHandled, handled, inboxTitle } from "./handled";
import type { ChatMessage } from "./ChatService";

it("only handles explicit inbox and receipt requests", () => {
  expect(inboxTitle("HAiGEN, please put a task into my inbox: call Henry")).toBe("call Henry");
  expect(inboxTitle("Jarvis, please put a task into my inbox: call Henry")).toBe("call Henry");
  expect(inboxTitle("Add a task to my inbox.")).toBe("");
  for (const text of ["Don't add a task to my inbox", "Add a task tomorrow", "He said add a task to my inbox"]) {
    expect(inboxTitle(text)).toBeNull();
  }
  expect(asksHandled("What have you handled today?")).toBe(true);
  expect(asksHandled("What did you handle last week?")).toBe(false);
});

it("limits results to five recent recorded outcomes and respects the local day", () => {
  const now = new Date(2026, 11, 18, 0, 10);
  const rows: ChatMessage[] = Array.from({ length: 7 }, (_, i) => ({
    id: String(i), data: { role: "jarvis", text: "result " + i, ts: new Date(+now - (6-i)*600000).toISOString(),
      provenance: { kind: "action", operation: { id: String(i), state: "saved", tool: "create_task" } } },
  }));
  rows.push({ id: "8", data: { ...rows[6]!.data, role: "user", text: "false" } },
    { id: "9", data: { ...rows[6]!.data, text: "unverified", provenance: { kind: "action" } } });
  expect(handled(rows, false, now).text.match(/result \d/g)).toEqual(["result 6","result 5","result 4","result 3","result 2"]);
  const today = handled(rows, true, now).text;
  expect(today.match(/result \d/g)).toEqual(["result 6","result 5"]);
  expect(today).not.toMatch(/false|unverified/);
});
