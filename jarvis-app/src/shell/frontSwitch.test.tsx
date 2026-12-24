// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { forgetOutbox } from "../box/outbox";
import RoomScreen from "../hub/RoomScreen";
import FrontSwitch from "./FrontSwitch";
import { roomPostOnce } from "../hub/hubClient";

vi.mock("../hub/hubClient", async (orig) => ({ ...(await orig<typeof import("../hub/hubClient")>()), roomPostOnce: vi.fn(async () => ({ ok: true, value: {} })) }));
afterEach(() => { cleanup(); forgetOutbox(); localStorage.clear(); });
const agent = (id: string, name: string) => ({ connection_id: id, display_name: name, status: "active", rhythm: { every: "none" } }) as never;

it("both conversations are named on the main screen, one tap each way", () => {
  const pick = vi.fn();
  render(<FrontSwitch agents={false} onPick={pick} />);
  expect(screen.getByRole("tab", { name: "HAiGEN" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Your Agents" }));
  expect(pick).toHaveBeenCalledWith(true);
});

it("every connected agent is a tap above the box, and the words go to the one picked", async () => {
  render(<RoomScreen front={{ onConnect: vi.fn() }} client={{} as never} room={[]} agents={[agent("a1", "Dot"), agent("a2", "Duet")]} offline={false} onBack={vi.fn()} onChanged={vi.fn()} />);
  expect(screen.getByRole("button", { name: "Everyone" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Duet" }));
  fireEvent.change(screen.getByPlaceholderText("Message Duet"), { target: { value: "Morning" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(roomPostOnce).toHaveBeenCalledWith(expect.anything(), "Morning", "a2", expect.any(String)));
});

it("with no agent yet it says what this side is for and starts it in one tap", () => {
  const connect = vi.fn();
  render(<RoomScreen front={{ onConnect: connect }} client={{} as never} room={[]} agents={[]} offline={false} onBack={vi.fn()} onChanged={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "Connect an Agent" }));
  expect(connect).toHaveBeenCalled();
});
