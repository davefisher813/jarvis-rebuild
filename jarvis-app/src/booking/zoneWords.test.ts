import { describe, expect, it } from "vitest";
import { zoneSays } from "./zoneWords";

describe("a time zone in a person's words", () => {
  it("says the clock's plain name, never the database's", () => {
    expect(zoneSays("America/New_York")).toBe("Eastern Time");
    expect(zoneSays("America/Los_Angeles")).toBe("Pacific Time");
    expect(zoneSays("Pacific/Auckland")).toBe("New Zealand Time");
    for (const z of ["America/New_York", "Europe/London", "Asia/Kolkata", "America/Argentina/Buenos_Aires"]) expect(zoneSays(z)).not.toMatch(/[/_]/);
  });
  it("says the place where the phone has no name for it, and never an offset", () => {
    expect(zoneSays("Nowhere/Made_Up")).toBe("Made Up Time");
    expect(zoneSays("UTC")).toBe("UTC");
  });
  it("says nothing for nothing, so the caller's own words stand", () => {
    expect(zoneSays("")).toBe("");
  });
});
