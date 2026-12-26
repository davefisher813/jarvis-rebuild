// @vitest-environment jsdom
// Dave, 26 December 2026: "Just don't give me problems without solutions all day." Where no tap of his mends a problem, it carries
// Hand It to the Team, which sends it to his agents with the problem attached. "A problem never just sits there."
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import ToastHost from "./ToastHost";
import { HAND_OFF, HANDED, NOT_HANDED, canHandOff, handOff, handOffAction, handOffBody, setHandOffDoor, wasHanded } from "./handOff";
import { hideToast, showToast } from "./toast";

afterEach(() => { for (let i = 0; i < 8; i++) hideToast(); setHandOffDoor(null); cleanup(); vi.restoreAllMocks(); });

describe("the door", () => {
  it("posts the problem in the app's own words, where it was shown and the build, and says it went", async () => {
    const door = vi.fn(async (_body: string, _key: string) => true);
    setHandOffDoor(door, "9672662");
    render(<ToastHost />);
    await act(async () => { expect(await handOff("Can't Read Mail · Gmail Refused the Last Check", "Needs You")).toBe(true); });
    const [body, key] = door.mock.calls[0]!;
    expect(body).toContain("Problem: Can't Read Mail · Gmail Refused the Last Check");
    expect(body).toContain("Shown on: Needs You");
    expect(body).toContain("Build: 9672662");
    expect(body).toContain("Nothing here is his approval of a change.");
    expect(key).toMatch(/^handoff-\d{4}-\d{2}-\d{2}-[0-9a-f]+$/);
    expect(screen.getByText(HANDED)).toBeTruthy();
    expect(wasHanded("Can't Read Mail · Gmail Refused the Last Check")).toBe(true);
  });
  it("the same problem handed twice in a day goes under one key, so it is one message", async () => {
    const door = vi.fn(async (_body: string, _key: string) => true);
    setHandOffDoor(door);
    await handOff("Sync Failed · a@b.test", "Email");
    await handOff("Sync  failed · a@b.test", "Email");
    await handOff("Something Else", "Email");
    expect(door.mock.calls[0]![1]).toBe(door.mock.calls[1]![1]);
    expect(door.mock.calls[2]![1]).not.toBe(door.mock.calls[0]![1]);
  });
  it("a hand-off that did not land says so and can be tried again; it is never reported as sent", async () => {
    const door = vi.fn(async () => false).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    setHandOffDoor(door as never);
    render(<ToastHost />);
    await act(async () => { expect(await handOff("Sync Failed", "Email")).toBe(false); });
    expect(wasHanded("Sync Failed")).toBe(false);
    expect(screen.getByText(`${NOT_HANDED} · Try Again`)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Try Again" })); await Promise.resolve(); await Promise.resolve(); });
    expect(door).toHaveBeenCalledTimes(2);
    expect(wasHanded("Sync Failed")).toBe(true);
  });
  it("a door that throws is a hand-off that did not land", async () => {
    setHandOffDoor(async () => { throw new Error("network"); });
    expect(await handOff("Sync Failed", "Email")).toBe(false);
  });
  it("signed out there is no team: nothing offers it", () => {
    expect(canHandOff()).toBe(false);
    setHandOffDoor(async () => true);
    expect(canHandOff()).toBe(true);
  });
  it("the action a line carries is those words and that door", async () => {
    const door = vi.fn(async (_b: string, _k: string) => true);
    setHandOffDoor(door);
    const a = handOffAction("Can't Read Mail", "Needs You");
    expect(a.label).toBe(HAND_OFF);
    await a.run();
    expect(door.mock.calls[0]![0]).toBe(handOffBody("Can't Read Mail", "Needs You"));
  });
});

describe("a failure toast never just sits there", () => {
  it("a failure with no fix of its own carries Hand It to the Team, and the tap sends its words", async () => {
    const door = vi.fn(async (_b: string, _k: string) => true);
    setHandOffDoor(door, "b1");
    render(<ToastHost />);
    act(() => showToast({ error: true, message: "Couldn't Read That · Try a Clearer Photo" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: HAND_OFF })); await Promise.resolve(); await Promise.resolve(); });
    expect(door).toHaveBeenCalledTimes(1);
    expect(door.mock.calls[0]![0]).toContain("Problem: Couldn't Read That · Try a Clearer Photo");
  });
  it("a failure that already carries its fix keeps that one button and gets no second", () => {
    setHandOffDoor(async () => true);
    render(<ToastHost />);
    act(() => showToast({ error: true, message: "Couldn't Save the Task", actionLabel: "Retry", onAction: () => {} }));
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: HAND_OFF })).toBeNull();
  });
  it("a receipt is not a problem: no button", () => {
    setHandOffDoor(async () => true);
    render(<ToastHost />);
    act(() => showToast({ message: "Task Added" }));
    expect(screen.queryByRole("button", { name: HAND_OFF })).toBeNull();
  });
  it("offline, or with no team, it is not offered: that would be a second failure", () => {
    render(<ToastHost />);
    act(() => showToast({ error: true, message: "Couldn't Load · Check Your Connection" }));
    expect(screen.queryByRole("button", { name: HAND_OFF })).toBeNull();
    act(() => { hideToast(); });
    setHandOffDoor(async () => true);
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => showToast({ error: true, message: "Couldn't Load · Check Your Connection Now" }));
    expect(screen.queryByRole("button", { name: HAND_OFF })).toBeNull();
  });
});
