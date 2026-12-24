// @vitest-environment jsdom
// 10/10 ITEM 25 (Astra): "Prepare a donor thank-you. Verify amount and source, clarify identity if needed, omit private notes and
// require approval before sending."
import { describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom";
import { amountsIn, unbackedAmounts, unbackedLine } from "./draftFacts";
import { draftSystemPrompt } from "./messageDraft";
import MessageDraftSheet from "./MessageDraftSheet";
import type { AIService } from "../ai/AIService";
import type { Person, PersonData } from "./types";

describe("the amounts a text states", () => {
  it("reads the ways an amount is written", () => {
    expect(amountsIn("Thank you for the $500 gift").map((a) => a.cents)).toEqual([50000]);
    expect(amountsIn("$1,250.50 and 40 dollars").map((a) => a.cents)).toEqual([125050, 4000]);
    expect(amountsIn("a 5k pledge of $5k").map((a) => a.cents)).toEqual([500000]);
    expect(amountsIn("See you at 5, bring 2 friends, room 500")).toEqual([]);
  });
  it("an amount he asked for, or one in this person's own records, is backed; any other is named once", () => {
    expect(unbackedAmounts("Thank you for the $500.", ["thank Sam for the $500 donation"])).toEqual([]);
    expect(unbackedAmounts("Thank you for the $500.00.", ["Send receipt for 500 dollars"])).toEqual([]);
    expect(unbackedAmounts("Thank you for the $500. That $500 matters.", ["thank Sam for the donation"])).toEqual(["$500"]);
    expect(unbackedLine("Thank you for the $500.", ["thank Sam for the donation"])).toBe("$500 Is Not in Your Records · Check It Before Sending");
    expect(unbackedLine("Thank you for $500 and $250.", [])).toBe("$500 and $250 Are Not in Your Records · Check Them Before Sending");
    expect(unbackedLine("Thank you for your gift.", [])).toBeNull();
  });
});

const sam = (id: string, extra: Partial<PersonData> = {}): Person => ({ id, data: { name: "Sam Lee", phone: "555-0100", notes: "PRIVATE: going through a divorce, do not mention", ...extra } as PersonData });
const aiSaying = (reply: string) => {
  const complete = vi.fn(async () => reply);
  return { ai: { available: true, complete, textFor: complete } as unknown as AIService, complete };
};

describe("a donor thank-you, drafted", () => {
  it("the model is told to state no amount it was not given, and his private notes about the person are not in what it is sent", () => {
    const p = draftSystemPrompt(sam("a").data, "warm", "thank Sam for the donation");
    expect(p).toMatch(/State an amount of money, a date or a figure only if it is in what the message needs to say/);
    expect(p).not.toMatch(/divorce|PRIVATE/);
  });

  it("an amount the model made up is said under the draft, and one he gave is not; sending is his own tap in Messages", async () => {
    const { ai } = aiSaying("Sam, thank you for the generous $500 gift. It means a lot.");
    const { unmount } = render(<MessageDraftSheet person={sam("a")} ai={ai} about="thank Sam for the donation" onClose={() => {}} />);
    await waitFor(() => expect((document.querySelector("textarea") as HTMLTextAreaElement).value).toMatch(/\$500/));
    expect(screen.getByRole("alert")).toHaveTextContent("$500 Is Not in Your Records · Check It Before Sending");
    // The draft is left as it is, and nothing is sent from here: the one action is a link to his own Messages app.
    const send = screen.getByText("Open in Messages") as HTMLAnchorElement;
    expect(send.tagName).toBe("A");
    expect(send.getAttribute("href")).toMatch(/^sms:/);
    // He takes the number out: the line goes.
    fireEvent.change(document.querySelector("textarea")!, { target: { value: "Sam, thank you for the generous gift. It means a lot." } });
    expect(screen.queryByRole("alert")).toBeNull();
    unmount();

    const backed = aiSaying("Sam, thank you for the $500. It means a lot.");
    render(<MessageDraftSheet person={sam("a")} ai={backed.ai} about="thank Sam for the donation" known={["Send Sam Lee a receipt for $500"]} onClose={() => {}} />);
    await waitFor(() => expect((document.querySelector("textarea") as HTMLTextAreaElement).value).toMatch(/\$500/));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
