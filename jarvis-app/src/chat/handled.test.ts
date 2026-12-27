import { expect, it } from "vitest";
import { asksHandled, inboxTitle } from "./handled";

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
