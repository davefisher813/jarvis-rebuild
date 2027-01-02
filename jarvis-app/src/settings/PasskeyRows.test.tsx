// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import "@testing-library/jest-dom";
import PasskeyRows from "./PasskeyRows";
import ToastHost from "../shared/ToastHost";
import { shortDateFromMs } from "../shared/dateFormat";
import type { Passkeys, Passkey, PasskeyList } from "../auth/passkeys";

// PASSKEYS ON THE YOU PAGE (fine:49). Drawn only on the sign-in server's own yes; every date here is built from the clock and every
// name is made up.

const DAY = 86_400_000;
const key = (over: Partial<Passkey> = {}): Passkey => ({ id: "pk-1", name: "iPhone", made: new Date(Date.now() - 3 * DAY).toISOString(), ...over });
function api(first: PasskeyList, over: Partial<Passkeys> = {}) {
  let now = first;
  const a = {
    can: vi.fn(() => true),
    usedHere: vi.fn(() => false),
    offered: vi.fn(async () => "on" as const),
    signIn: vi.fn(async () => ({ ok: true as const })),
    list: vi.fn(async () => now),
    add: vi.fn(async () => { const k = key({ id: "pk-new", name: "Mac", made: new Date().toISOString() }); if (now.state === "on") now = { state: "on", keys: [k, ...now.keys] }; return { ok: true as const, passkey: k }; }),
    remove: vi.fn(async (id: string) => { if (now.state === "on") now = { state: "on", keys: now.keys.filter((k) => k.id !== id) }; return true; }),
    ...over,
  };
  return a as unknown as Passkeys & typeof a;
}
const draw = (a: Passkeys) => render(<><PasskeyRows api={a} /><ToastHost /></>);
afterEach(() => { cleanup(); });

describe("PasskeyRows", () => {
  it("draws nothing where the server has passkeys switched off: not a line, not a promise", async () => {
    const a = api({ state: "off" });
    const { container } = draw(a);
    await waitFor(() => expect(a.list).toHaveBeenCalled());
    expect(container.querySelector(".set-row")).toBeNull();
    expect(screen.queryByText(/Passkey/)).toBeNull();
  });

  it("switched on with none yet: Add a Passkey, and the line that email still works", async () => {
    draw(api({ state: "on", keys: [] }));
    expect(await screen.findByText("Add a Passkey")).toBeInTheDocument();
    expect(screen.getByText("Sign In With This Phone's Own Lock")).toBeInTheDocument();
    expect(screen.getByText("A passkey signs you in without a password, and email still works.")).toBeInTheDocument();
  });

  it("each passkey is a line: the device it was made on, when it was added and when it last signed in", async () => {
    const used = Date.now() - DAY, made = Date.now() - 3 * DAY;
    draw(api({ state: "on", keys: [key({ used: new Date(used).toISOString() }), key({ id: "pk-2", name: "Mac" })] }));
    expect(await screen.findByText("iPhone")).toBeInTheDocument();
    expect(screen.getByText(`Added ${shortDateFromMs(made)} \u00b7 Last Used ${shortDateFromMs(used)}`)).toBeInTheDocument();
    expect(screen.getByText(`Added ${shortDateFromMs(made)} \u00b7 Not Used Yet`)).toBeInTheDocument();
  });

  it("Add a Passkey makes one, says so, and the new one is on the list", async () => {
    const a = api({ state: "on", keys: [] });
    draw(a);
    fireEvent.click(await screen.findByText("Add a Passkey"));
    expect(await screen.findByText("Passkey Added \u00b7 This Phone Can Sign You In")).toBeInTheDocument();
    expect(await screen.findByText("Mac")).toBeInTheDocument();
    expect(a.add).toHaveBeenCalledTimes(1);
  });

  it("a cancelled add says what happened where he tapped, and nothing is listed", async () => {
    const a = api({ state: "on", keys: [] }, { add: vi.fn(async () => ({ ok: false as const, why: "cancelled" as const })) });
    draw(a);
    fireEvent.click(await screen.findByText("Add a Passkey"));
    expect(await screen.findByRole("alert")).toHaveTextContent("No Passkey Was Added \u00b7 Try Again When You're Ready");
    expect(screen.getByText("Add a Passkey")).toBeInTheDocument();
  });

  it("a tap on a passkey asks once before it is removed, Cancel first, and Cancel removes nothing", async () => {
    const a = api({ state: "on", keys: [key()] });
    draw(a);
    fireEvent.click(await screen.findByText("iPhone"));
    const sheet = await screen.findByRole("dialog");
    expect(sheet).toHaveTextContent("Remove Passkey");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(a.remove).not.toHaveBeenCalled();
    expect(screen.getByText("iPhone")).toBeInTheDocument();
  });

  it("Remove Passkey takes that one off, closes the sheet before it says so, and says the way back", async () => {
    const a = api({ state: "on", keys: [key(), key({ id: "pk-2", name: "Mac" })] });
    draw(a);
    fireEvent.click(await screen.findByText("iPhone"));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Passkey" }));
    expect(await screen.findByText("Passkey Removed \u00b7 Add a Passkey Makes a New One")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(a.remove).toHaveBeenCalledWith("pk-1");
    await waitFor(() => expect(screen.queryByText("iPhone")).toBeNull());
    expect(screen.getByText("Mac")).toBeInTheDocument();
  });

  it("a remove the server refused says so with Try Again, and the passkey stays listed", async () => {
    const a = api({ state: "on", keys: [key()] }, { remove: vi.fn(async () => false) });
    draw(a);
    fireEvent.click(await screen.findByText("iPhone"));
    fireEvent.click(await screen.findByRole("button", { name: "Remove Passkey" }));
    expect(await screen.findByText("Couldn't Remove That Passkey")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeInTheDocument();
    expect(screen.getByText("iPhone")).toBeInTheDocument();
  });

  it("a phone that cannot hold one still lists and removes, and offers no Add", async () => {
    const a = api({ state: "on", keys: [key()] }, { can: vi.fn(() => false) });
    draw(a);
    expect(await screen.findByText("iPhone")).toBeInTheDocument();
    expect(screen.queryByText("Add a Passkey")).toBeNull();
  });

  it("a phone that cannot hold one, with none on the account, draws nothing", async () => {
    const a = api({ state: "on", keys: [] }, { can: vi.fn(() => false) });
    const { container } = draw(a);
    await waitFor(() => expect(a.list).toHaveBeenCalled());
    expect(container.querySelector(".set-row")).toBeNull();
  });

  it("a list that could not be read is a problem line with its fix, never an empty list", async () => {
    let n = 0;
    const a = api({ state: "on", keys: [key()] }, { list: vi.fn(async () => (n++ === 0 ? { state: "unread" as const } : { state: "on" as const, keys: [key()] })) });
    draw(a);
    expect(await screen.findByText("Passkeys Could Not Be Read")).toBeInTheDocument();
    const line = screen.getByText("Passkeys Could Not Be Read").closest(".set-row") as HTMLElement;
    expect(line).toHaveTextContent("Try Again");
    fireEvent.click(line);
    expect(await screen.findByText("iPhone")).toBeInTheDocument();
  });
});
