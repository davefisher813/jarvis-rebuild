import { afterEach, expect, it, vi } from "vitest";
import handler from "./book";
import { sendBookingReceipt, sendBookingCancellation } from "./_receipt";
vi.mock("./_receipt", () => ({ sendBookingReceipt: vi.fn(async () => true), sendBookingCancellation: vi.fn(async () => false) }));
const id = "11111111-1111-4111-8111-111111111111";
const prior = Date.parse("2027-03-08T12:00:00Z");
const booking = { id, owner_id: "owner", status: "confirmed", requester_name: "Guest", requester_email: "guest@example.invalid",
  booking_links: { slug: "visit" }, booking_link_id: "link", bookable_type_id: "kind", bookable_types: { name: "Visit" },
  time_range: '["2027-03-08T12:00:00Z","2027-03-08T12:30:00Z")' };

function fixture(changed = true) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-03-01T00:00:00Z"));
  vi.stubEnv("TRACK3_SUPABASE_URL", "https://example.invalid");
  vi.stubEnv("TRACK3_SUPABASE_SERVICE_ROLE_KEY", "fixture");
  const writes: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (init.method === "PATCH") { writes.push(url); return Response.json(changed ? [{ id }] : []); }
    if (url.includes("/bookings?id=")) return Response.json([booking]);
    if (url.includes("/booking_links?")) return Response.json([{ id: "link", owner_id: "owner", visibility: "public",
      bookable_types: { id: "kind", duration_min: 30, buffer_before_min: 0, buffer_after_min: 0, min_notice_hours: 0, max_per_day: null } }]);
    if (url.includes("/availability_rules?")) return Response.json([{ weekday: 1, start_time: "09:00", end_time: "11:00", timezone: "UTC" }]);
    return Response.json([]);
  });
  return writes;
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.useRealTimers(); vi.clearAllMocks(); });
const request = (method: string, startMs?: number, seen = prior) => handler(new Request("https://example.invalid/api/book", {
  method, headers: { "If-Match": '"' + seen + '"' }, body: JSON.stringify({ cancel: id, startMs, email: "ignored@example.invalid" }),
}));

it("checks the grid twice, updates only the current range and uses the stored address", async () => {
  const writes = fixture();
  const result = await handler(new Request("https://example.invalid/api/book?cancel=" + id + "&times=1"));
  const data = await result.json();
  expect(JSON.stringify(data)).not.toContain("guest@");
  const selected = data.slots[0].startMs;
  expect((await request("PATCH", selected + 1)).status).toBe(409);
  expect((await request("PATCH", selected, prior + 1)).status).toBe(409);
  expect((await request("PATCH", selected)).status).toBe(200);
  expect(writes).toHaveLength(1);
  expect(writes[0]).toContain("time_range=eq.");
  expect(sendBookingReceipt).toHaveBeenCalledWith(expect.objectContaining({ bookingId: id, guestEmail: booking.requester_email, startMs: selected }));
});
it("never sends a receipt after a lost race", async () => {
  fixture(false);
  expect((await request("DELETE")).status).toBe(409);
  expect(sendBookingCancellation).not.toHaveBeenCalled();
});
it("reports cancellation separately from delivery", async () => {
  fixture();
  expect(await (await request("DELETE")).json()).toMatchObject({ cancelled: true, told: false });
  expect(sendBookingCancellation).toHaveBeenCalledOnce();
});
