import { describe, it, expect, beforeEach } from "vitest";
import { exactUrl, placeOf, targetOf, PING_WORDS } from "./pingTarget";
import { OWED_MS, clearOwedThing, oweThing, owedThing, takeThing } from "./pingOwed";

const ID = "11111111-1111-4111-8111-111111111111";

describe("the address an alert opens", () => {
  it("carries the id of what the ping is about, for each of the four kinds, in that kind's own place", () => {
    expect(exactUrl("/?open=room", "message", ID)).toBe(`/?open=room&what=message&id=${ID}`);
    expect(exactUrl("/?open=hub", "question", ID)).toBe(`/?open=hub&what=question&id=${ID}`);
    expect(exactUrl("/?open=hub", "request", ID)).toBe(`/?open=hub&what=request&id=${ID}`);
    expect(exactUrl("/?open=hub", "trouble", ID.toUpperCase())).toBe(`/?open=hub&what=trouble&id=${ID}`);
  });
  it("the morning report's alert names its report, in the Hub's place, and the phone reads it back (0114)", () => {
    expect(exactUrl("/?open=hub", "digest", ID)).toBe(`/?open=hub&what=digest&id=${ID}`);
    expect(targetOf(`/?open=hub&what=digest&id=${ID}`)).toEqual({ place: "hub", thing: { kind: "digest", id: ID } });
    expect(targetOf(`/?open=room&what=digest&id=${ID}`)).toEqual({ place: "room", thing: null });
  });
  it("is the server's own address, untouched, for anything that does not fit", () => {
    expect(exactUrl("/", "test", ID)).toBe("/");
    expect(exactUrl("/?open=room", "message", undefined)).toBe("/?open=room");
    expect(exactUrl("/?open=room", "message", "not-an-id")).toBe("/?open=room");
    expect(exactUrl("/?open=room", "message", `${ID}&open=hub`)).toBe("/?open=room");
    expect(exactUrl("/?open=hub", "message", ID)).toBe("/?open=hub");
    expect(exactUrl("/?open=room", "question", ID)).toBe("/?open=room");
    expect(exactUrl("/?open=room", "constructor", ID)).toBe("/?open=room");
    expect(exactUrl(`/?open=room&what=message&id=${ID}`, "message", ID)).toBe(`/?open=room&what=message&id=${ID}`);
  });
  it("holds an id and a kind and never a word", () => {
    const url = exactUrl("/?open=room", "message", ID);
    expect(url.replace(ID, "")).toBe("/?open=room&what=message&id=");
  });
});

describe("what an address says", () => {
  it("the place, and the thing when it names one that belongs there", () => {
    expect(targetOf(`/?open=room&what=message&id=${ID}`)).toEqual({ place: "room", thing: { kind: "message", id: ID } });
    expect(targetOf(`https://app.example/?open=hub&what=question&id=${ID}`)).toEqual({ place: "hub", thing: { kind: "question", id: ID } });
    expect(targetOf(`/?open=hub&what=request&id=${ID}`)).toEqual({ place: "hub", thing: { kind: "request", id: ID } });
    expect(targetOf(`/?open=hub&what=trouble&id=${ID}`)).toEqual({ place: "hub", thing: { kind: "trouble", id: ID } });
  });
  it("only the place when the rest is missing, wrong, or belongs somewhere else", () => {
    expect(targetOf("/?open=room")).toEqual({ place: "room", thing: null });
    expect(targetOf("/?open=room&what=message&id=nope")).toEqual({ place: "room", thing: null });
    expect(targetOf(`/?open=room&what=question&id=${ID}`)).toEqual({ place: "room", thing: null });
    expect(targetOf(`/?open=hub&what=message&id=${ID}`)).toEqual({ place: "hub", thing: null });
    expect(targetOf(`/?open=hub&what=settings&id=${ID}`)).toEqual({ place: "hub", thing: null });
  });
  it("nothing at all for an address that is not a ping's", () => {
    expect(targetOf("/")).toBeNull();
    expect(targetOf(`/?what=message&id=${ID}`)).toBeNull();
    expect(targetOf("/?open=settings")).toBeNull();
    expect(targetOf("javascript:alert(1)")).toBeNull();
    expect(placeOf("/?open=hub&x=1")).toBe("hub");
  });
  it("an address built for a kind reads back as that kind", () => {
    for (const [url, kind] of [["/?open=room", "message"], ["/?open=hub", "question"], ["/?open=hub", "request"], ["/?open=hub", "trouble"]] as const) {
      expect(targetOf(exactUrl(url, kind, ID))?.thing).toEqual({ kind, id: ID });
    }
  });
});

describe("what a tap still owes the screen", () => {
  beforeEach(() => clearOwedThing());
  it("is held until the page that can show it takes it, and only that one is let go", () => {
    oweThing({ kind: "message", id: ID }, 1000);
    const first = owedThing(1000)!;
    expect(first).toMatchObject({ kind: "message", id: ID });
    expect(owedThing(2000)).toBe(first);
    oweThing({ kind: "question", id: ID }, 3000);
    takeThing(first);
    expect(owedThing(3000)).toMatchObject({ kind: "question" });
    takeThing(owedThing(3000)!);
    expect(owedThing(3000)).toBeNull();
  });
  it("is let go by itself after two minutes, so a page opened later never jumps", () => {
    oweThing({ kind: "trouble", id: ID }, 0);
    expect(owedThing(OWED_MS - 1)).not.toBeNull();
    expect(owedThing(OWED_MS)).toBeNull();
  });
});

describe("what is said when the thing is not there", () => {
  it("has a line for every kind, and none of them runs two sentences together", () => {
    for (const set of [PING_WORDS.gone, PING_WORDS.unread]) for (const line of Object.values(set)) {
      expect(line).toMatch(/^[A-Z]/);
      expect(line).not.toMatch(/\. [A-Z]/);
      expect(line).not.toContain("\u2014");
    }
  });
});
