import { describe, expect, it } from "vitest";
import { zoneOptions } from "./zonePick";

describe("the zones an event can be given by hand (fine:37)", () => {
  it("leads with his own clock, then places by name, each once", () => {
    const o = zoneOptions("");
    expect(o[0]).toEqual({ value: "", label: "Same as Yours" });
    expect(o.find((x) => x.value === "America/Los_Angeles")?.label).toBe("Los Angeles");
    const values = o.map((x) => x.value);
    expect(new Set(values).size).toBe(values.length);
    const names = o.slice(1).map((x) => x.label);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });

  it("an event's own zone is on the list, and a zone no phone knows is not", () => {
    expect(zoneOptions("Asia/Kathmandu").some((x) => x.value === "Asia/Kathmandu")).toBe(true);
    expect(zoneOptions("Mars/Olympus").some((x) => x.value === "Mars/Olympus")).toBe(false);
  });
});
