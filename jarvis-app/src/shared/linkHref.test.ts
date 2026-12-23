import { expect, it } from "vitest";
import { linkHref } from "./DocEditor";

it("an address opens the web, a mailbox or a phone, and nothing else is a link", () => {
  expect(linkHref("example.com/a")).toBe("https://example.com/a");
  expect(linkHref(" http://example.com ")).toBe("http://example.com");
  expect(linkHref("coach@example.com")).toBe("mailto:coach@example.com");
  expect(linkHref("tel:5551234")).toBe("tel:5551234");
  expect(linkHref("localhost:3000")).toBe("https://localhost:3000");
  for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "two words"]) expect(linkHref(bad)).toBeNull();
});
