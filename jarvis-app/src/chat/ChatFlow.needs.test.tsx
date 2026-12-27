// @vitest-environment jsdom
// A CARD LEFT WAITING, AND NEEDS YOU (Dave's order, 26 December 2026: "One card open at a time; unanswered ones collapse to compact rows and also live in
// Needs You without duplicating the record", "The same conversation, cards and state on phone and computer"). The real conversation over a store in memory.
import { held, me, open, reopen, s, say, secondScreen, tap, thumb, wait, writes } from "./battery.test.kit";
import { describe, expect, it } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { NotesProvider } from "../data/NotesProvider";
import { Needs } from "../today/Remodel";
import { useWaiting } from "../shell/useWaiting";
import { askNeed, useAskNeeds } from "./askNeeds";
import { goToAsk } from "./askOpen";
import { askOf } from "./ask";
import type { ChatMessageData } from "./types";

const plain = { seed: { plain: true as const } };
const cards = () => [...document.querySelectorAll(".ask-card")].map((e) => e.getAttribute("aria-label") + ": " + (e.querySelector(".ask-card-title") ?? e).textContent);
const rows = () => [...document.querySelectorAll(".chat-thread .ask-row")].map((e) => e.textContent);
const waitingNow = async () => (await held(s.store!, "chat_message")).map((m) => ({ id: m.id, data: m.data as unknown as ChatMessageData })).filter((m) => askOf(m)?.state === "open");

describe("a card he left waiting", () => {
  it("is a row that says what it is about, and a tap on its line in Needs You opens that very one", async () => {
    await open("off", plain);
    await say("delete the milk task");
    await say("cancel dinner with Marco");
    // The older one is a row: what it asks, and what about.
    expect(rows()).toEqual(["Delete this task?Buy milk"]);
    expect(document.querySelectorAll(".ask-card")).toHaveLength(1);
    const milk = (await waitingNow()).find((m) => /Delete/.test(askOf(m)!.title))!;
    expect(askNeed(milk)).toMatchObject({ title: "Delete This Task?", why: ["Buy milk"], kind: "task", about: `ask:${milk.id}` });
    await act(async () => { goToAsk(milk.id, null); });
    await wait(40);
    expect(document.querySelector(".ask-card")!.textContent).toContain("Buy milk");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toContain("Cancel Dinner with Marco?");
    await thumb();
    await tap("Delete Task");
    expect(writes()).toEqual(["- task Buy milk"]);
  });

  it("asked for from another page, it opens when the conversation that holds it has come up, and in no other", async () => {
    await open("off", plain);
    await say("delete the milk task");
    await say("add get the van washed");
    const [milk] = await waitingNow();
    // Nothing has it in hand yet: the tap waits for the conversation that does.
    await act(async () => { goToAsk("not-here", "some-chat"); });
    await wait(30);
    expect(cards()).toHaveLength(0);
    // On another page: no conversation is up. It comes up, and the card he tapped is the one that opens.
    cleanup();
    goToAsk(milk!.id, null);
    await reopen();
    await waitFor(() => expect(document.querySelector(".ask-card")?.textContent ?? "").toContain("Buy milk"));
  });

  it("is counted once on every page, and answered on one device it is gone from the other", async () => {
    await open("off", plain);
    await say("delete the milk task");
    await say("cancel dinner with Marco");
    let mark = -1, lines: string[] = [];
    function Page() { const asks = useAskNeeds(); mark = useWaiting(); lines = (asks ?? []).map((a) => a.title); return <Needs limit={8} asks={asks} tasks={[]} open={() => {}} owner="local" hub={() => {}} more={() => {}} />; }
    const store = s.store!, page = render(<NotesProvider userId={me()} store={store}><Page /></NotesProvider>);
    await waitFor(() => expect(mark).toBe(2));
    expect(lines).toEqual(["Delete This Task?", "Cancel Dinner with Marco?"]);
    expect([...page.container.querySelectorAll("button.hg-line")].map((b) => b.textContent)).toEqual(["Delete This Task?Buy milk", expect.stringContaining("Cancel Dinner with Marco?")]);
    const phone = secondScreen(store);
    await waitFor(() => expect(phone.container.querySelectorAll(".ask-row, .ask-card").length).toBeGreaterThan(0));
    await thumb();
    await tap("Not Now");
    await waitFor(() => expect(mark).toBe(1));
    expect(page.container.querySelectorAll("button.hg-line")).toHaveLength(1);
    expect(screen.queryAllByText("Cancel Dinner with Marco?").filter((e) => page.container.contains(e))).toHaveLength(0);
  });
});
