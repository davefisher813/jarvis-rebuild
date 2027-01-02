import { openSlots, parseRange, busyFromOverrides, type Busy, type Override, type Rule } from "../src/booking/slots";
import { cancelUrl } from "../src/booking/publicRoute";
import { sendBookingReceipt, sendBookingMoved } from "./_receipt";
import { standingOf, moveBooking, cancelBooking } from "./_bookMove";
import { faceOf } from "../src/booking/guestPolicy";

// PUBLIC BOOKING (Track 3, 2026-09-19).
//
//   GET    /api/book?slug=<slug>          the open slots on a link, for a
//                                         stranger with no account.
//   GET    /api/book?cancel=<id>          the one booking that id names.
//   POST   /api/book {slug, startMs, name, email, timezone}
//                                         takes one of them.
//   DELETE /api/book {cancel: <id>}       gives one back.
//   GET    /api/book?cancel=<id>&times=1  the same booking, and the times it could move to (fine:81).
//   PATCH  /api/book {move: <id>, startMs, timezone}
//                                         moves it to one of them. The same booking, by id: see api/_bookMove.ts.
//
// THE CANCEL ID IS THE AUTHORIZATION, and it is enough. A booking id is a
// random v4 uuid, 122 bits nobody walks, disclosed to exactly two people: the
// visitor, in their own receipt and in the answer to their own booking, and the
// host, who owns it. That makes the link in the email a capability held by the
// one person entitled to use it, with no new column and no migration.
//
// What it must therefore never do is hand back anything the link does not
// already imply. Somebody holding a forwarded email learns the meeting that
// email already describes, and nothing else: no address, no other booking, and
// no way to ask about one. That is why the shape below carries the type name
// and the times and stops there.
//
// NO AUTH, on purpose: the whole point of a booking link is that the person
// holding it does not have an account here. That makes this the most exposed
// surface in the app, so it is written the way an exposed surface has to be.
//
//   - It runs against the Track 3 project through its OWN env vars, and this
//     file names no live-project credential anywhere. That is a discipline
//     about what the public endpoint does, not a wall: every function in a
//     deployment can read every variable. The confirmation needs the host's
//     mail grant, which lives in the live project, and that one exception is
//     quarantined in api/_receipt.ts, where its whole surface is one function
//     that reads one row and sends one message.
//   - It fails CLOSED. With the env unset it answers 503 and writes nothing,
//     rather than falling back to some other project.
//   - It never trusts the client's arithmetic. The client sends a start; the
//     server recomputes the grid and refuses a start that is not on it.
//     The slot list is a convenience, not an authorization.
//   - The database is the arbiter of the race. Two strangers can take the
//     same slot in the same second; the exclusion constraint on `bookings`
//     rejects the second, and this turns that rejection into "someone just
//     took it" rather than a 500.
//   - A link that is not public answers 404, not 403: whether a private slug
//     exists is itself worth not saying.
export const config = { runtime: "edge" };

const MAX_DAYS = 30;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

interface Ctx { url: string; key: string }
function ctx(): Ctx | null {
  const url = process.env.TRACK3_SUPABASE_URL || "";
  const key = process.env.TRACK3_SUPABASE_SERVICE_ROLE_KEY || "";
  return url && key ? { url, key } : null;
}
function headers(c: Ctx): Record<string, string> {
  return { apikey: c.key, Authorization: `Bearer ${c.key}`, "content-type": "application/json" };
}
async function rows<T>(c: Ctx, path: string): Promise<T[]> {
  const r = await fetch(`${c.url}/rest/v1/${path}`, { headers: headers(c) });
  if (!r.ok) throw new Error(`select ${path}: ${r.status}`);
  return (await r.json()) as T[];
}

// Best-effort per-IP damper on an endpoint that cannot ask who you are. Per
// isolate, so it is a damper and not a wall; the ceiling is well above what
// a person booking a meeting does and well below what a script does.
const PER_MIN = 30;
const hits = new Map<string, { n: number; t: number }>();
function allowed(ip: string): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > 60_000) {
    if (hits.size > 5000) hits.clear();
    hits.set(ip, { n: 1, t: now });
    return true;
  }
  h.n += 1;
  return h.n <= PER_MIN;
}

interface LinkRow {
  id: string; org_id: string; owner_id: string; visibility: string;
  bookable_type_id: string | null;
  bookable_types: {
    id: string; name: string; duration_min: number;
    buffer_before_min: number; buffer_after_min: number;
    min_notice_hours: number; max_per_day: number | null;
  } | null;
}

/** The link, its type, the owner's rules and what is already booked: one
 *  shape both the GET and the POST decide from, so they cannot disagree
 *  about what is open. */
async function grid(c: Ctx, slug: string, nowMs: number, except?: string) {
  const links = await rows<LinkRow>(
    c,
    `booking_links?slug=eq.${encodeURIComponent(slug)}&select=id,org_id,owner_id,visibility,bookable_type_id,bookable_types(id,name,duration_min,buffer_before_min,buffer_after_min,min_notice_hours,max_per_day)`,
  );
  const link = links[0];
  // A named-contacts link cannot be honoured without knowing who is asking,
  // and this endpoint never knows. It reads as absent rather than refused.
  if (!link || link.visibility === "named_contacts" || !link.bookable_types) return null;

  const type = link.bookable_types;
  const [ruleRows, overRows, busyRows] = await Promise.all([
    rows<{ weekday: number; start_time: string; end_time: string; timezone: string }>(
      c, `availability_rules?owner_id=eq.${link.owner_id}&select=weekday,start_time,end_time,timezone`),
    rows<{ the_date: string; is_blocked: boolean; override_start: string | null; override_end: string | null }>(
      c, `availability_overrides?owner_id=eq.${link.owner_id}&select=the_date,is_blocked,override_start,override_end`),
    rows<{ id: string; time_range: string }>(
      c, `bookings?owner_id=eq.${link.owner_id}&status=eq.confirmed&select=id,time_range`),
  ]);

  const rules: Rule[] = ruleRows.map((r) => ({
    weekday: r.weekday, startTime: r.start_time.slice(0, 5), endTime: r.end_time.slice(0, 5), timezone: r.timezone,
  }));
  const overrides: Override[] = overRows.map((o) => ({
    date: o.the_date,
    blocked: o.is_blocked,
    ...(o.override_start ? { startTime: o.override_start.slice(0, 5) } : {}),
    ...(o.override_end ? { endTime: o.override_end.slice(0, 5) } : {}),
  }));
  // A BOOKING BEING MOVED DOES NOT STAND IN ITS OWN WAY (fine:81). The guest's own hour is not counted as taken, nor against the day's
  // limit, when the grid is drawn for moving that one booking: the row that holds it is the row that moves.
  const busy: Busy[] = busyRows
    .filter((b) => b.id !== except)
    .map((b) => parseRange(b.time_range))
    .filter((b) => Number.isFinite(b.startMs) && Number.isFinite(b.endMs));

  const zone = rules[0]?.timezone ?? "UTC";
  // HIS OWN HOURS. A blocked override that names a window is an hour he has
  // already spoken for, not a day off, so it blocks a slot without taking the
  // day out and without counting toward how many bookings he will take that
  // day. See busyFromOverrides and the committed list in slots.ts.
  const committed = busyFromOverrides(overrides, zone);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(nowMs));

  return {
    link, type, zone,
    slots: openSlots({
      rules, overrides, busy, committed, fromDate: today, days: MAX_DAYS,
      durationMin: type.duration_min,
      bufferBeforeMin: type.buffer_before_min,
      bufferAfterMin: type.buffer_after_min,
      minNoticeHours: type.min_notice_hours,
      maxPerDay: type.max_per_day,
      nowMs,
    }),
  };
}

interface OwnBooking {
  id: string; status: string; time_range: string; owner_id: string;
  requester_name: string | null; requester_email: string | null;
  booking_links: { slug: string } | null;
  bookable_types: { name: string } | null;
}

/** The booking a cancel id names, or null. Never filtered by status: a visitor
 *  who opens their link twice has to be told it is already cancelled rather
 *  than shown "no such booking", which reads as the link being broken. */
async function ownBooking(c: Ctx, id: string): Promise<OwnBooking | null> {
  if (!UUID_RE.test(id)) return null;
  const found = await rows<OwnBooking>(
    c,
    `bookings?id=eq.${encodeURIComponent(id)}` +
    `&select=id,status,time_range,owner_id,requester_name,requester_email,booking_links(slug),bookable_types(name)&limit=1`,
  );
  return found[0] ?? null;
}

/** What the visitor is allowed to see about their own booking. The times and
 *  the name of the meeting, which their email already told them, and whether it
 *  still stands. Nothing else. */
function visitorFace(b: OwnBooking): Record<string, unknown> {
  const { startMs, endMs } = parseRange(b.time_range);
  return {
    name: b.bookable_types?.name || "Meeting",
    status: b.status,
    startMs: Number.isFinite(startMs) ? startMs : null,
    endMs: Number.isFinite(endMs) ? endMs : null,
  };
}

export default async function handler(req: Request): Promise<Response> {
  const c = ctx();
  if (!c) return json({ error: "Booking is not set up" }, 503);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!allowed(ip)) return json({ error: "Too many requests" }, 429);

  const u = new URL(req.url);
  const nowMs = Date.now();

  try {
    if (req.method === "GET") {
      const wants = u.searchParams.get("cancel");
      if (wants) {
        const b = await ownBooking(c, wants);
        if (!b) return json({ error: "No such booking" }, 404);
        // THE POLICY RIDES WITH THE BOOKING (fine:81, "Show policy then confirm"): what the guest may still do is said before they try.
        const face = visitorFace(b);
        const standing = await standingOf(c, b.id);
        const policy = faceOf(standing.policy, { status: b.status, startMs: face.startMs as number | null, moves: standing.moves }, nowMs);
        if (u.searchParams.get("times") !== "1" || !policy.canMove) return json({ booking: face, policy });
        const g = b.booking_links?.slug ? await grid(c, b.booking_links.slug, nowMs, b.id) : null;
        // A link taken down since: the booking stands, and there is nowhere to move it to. An empty grid says so.
        return json({
          booking: face, policy,
          timezone: g?.zone ?? "UTC",
          durationMin: g?.type.duration_min ?? null,
          slots: (g?.slots ?? []).filter((s) => s.startMs !== face.startMs).map((s) => ({ startMs: s.startMs, endMs: s.endMs, date: s.date })),
        });
      }
      const slug = u.searchParams.get("slug") || "";
      if (!slug) return json({ error: "No link" }, 400);
      const g = await grid(c, slug, nowMs);
      if (!g) return json({ error: "No such link" }, 404);
      return json({
        name: g.type.name,
        durationMin: g.type.duration_min,
        timezone: g.zone,
        slots: g.slots.map((s) => ({ startMs: s.startMs, endMs: s.endMs, date: s.date })),
      });
    }

    if (req.method === "POST") {
      const body = (await req.json().catch(() => null)) as
        { slug?: string; startMs?: number; name?: string; email?: string; timezone?: string } | null;
      const slug = (body?.slug || "").trim();
      const startMs = Number(body?.startMs);
      const name = (body?.name || "").trim().slice(0, 120);
      const email = (body?.email || "").trim().slice(0, 200);
      // The visitor's own clock, for the receipt. Untrusted and length-capped
      // here, then checked against the runtime before anything formats with it.
      const guestZone = (body?.timezone || "").trim().slice(0, 60);
      if (!slug || !Number.isFinite(startMs)) return json({ error: "Pick a time" }, 400);
      if (!name) return json({ error: "Add your name" }, 400);
      if (!EMAIL_RE.test(email)) return json({ error: "Add an email we can confirm to" }, 400);

      const g = await grid(c, slug, nowMs);
      if (!g) return json({ error: "No such link" }, 404);
      // THE CLIENT'S START IS A REQUEST, NOT A FACT. It has to be a start the
      // server itself just computed, or it is refused; otherwise the grid is
      // decoration and anyone can post any time at all.
      const slot = g.slots.find((s) => s.startMs === startMs);
      if (!slot) return json({ error: "That time is no longer open" }, 409);

      const range = `["${new Date(slot.startMs).toISOString()}","${new Date(slot.endMs).toISOString()}")`;
      const res = await fetch(`${c.url}/rest/v1/bookings`, {
        method: "POST",
        headers: { ...headers(c), Prefer: "return=representation" },
        body: JSON.stringify({
          org_id: g.link.org_id,
          owner_id: g.link.owner_id,
          booking_link_id: g.link.id,
          bookable_type_id: g.type.id,
          requester_name: name,
          requester_email: email,
          time_range: range,
          status: "confirmed",
        }),
      });
      if (res.status === 409) return json({ error: "Someone just took that time" }, 409);
      if (!res.ok) return json({ error: "Could not book that" }, 502);
      const made = (await res.json()) as { id: string }[];
      const id = made[0]?.id ?? null;

      // THE RECEIPT, AFTER THE FACT. The slot is taken; this is a courtesy on
      // top of work that has already succeeded, so it is allowed to fail and
      // the answer says whether it did. The page then tells the visitor what
      // actually happened rather than promising an email nobody sent.
      let confirmationSent = false;
      if (id) {
        // The address this deployment answers on, from the request itself
        // rather than from a variable somebody has to remember to set. Absent
        // behind a proxy that strips it, in which case the receipt still says
        // to reply, which has always been true.
        const origin = u.origin || "";
        confirmationSent = await sendBookingReceipt({
          ownerId: g.link.owner_id,
          bookingId: id,
          typeName: g.type.name,
          startMs: slot.startMs,
          endMs: slot.endMs,
          guestName: name,
          guestEmail: email,
          ...(guestZone ? { guestZone } : {}),
          hostZone: g.zone,
          ...(origin ? { cancelUrl: cancelUrl(origin, slug, id) } : {}),
        }).catch(() => false);
      }

      return json({ id, startMs: slot.startMs, endMs: slot.endMs, timezone: g.zone, name: g.type.name, confirmationSent });
    }

    if (req.method === "DELETE") {
      const body = (await req.json().catch(() => null)) as { cancel?: string } | null;
      const id = (body?.cancel || "").trim();
      if (!id) return json({ error: "Which booking" }, 400);
      const b = await ownBooking(c, id);
      if (!b) return json({ error: "No such booking" }, 404);
      // Already cancelled is a success, not an error: somebody who taps the
      // link in an old email should be told the meeting is off, which it is.
      if (b.status !== "confirmed") return json({ cancelled: true, already: true });

      // THE OWNER'S POLICY BOUNDS A CANCEL TOO (fine:81). With no notice set, which is every service until its owner sets one, this is
      // the same single change it has always been.
      const done = await cancelBooking(c, { bookingId: b.id, status: b.status, startMs: visitorFace(b).startMs as number | null, nowMs }, await standingOf(c, b.id));
      if (!done.ok) return json({ error: "Too late to cancel that here", code: done.code }, 409);
      // The hour is free the moment the row changes, because every grid here
      // counts confirmed bookings only. The host learns about it when the app
      // next brings bookings in, which is the same way a meeting cancelled in
      // Google leaves their schedule.
      return json({ cancelled: true, already: done.already });
    }

    if (req.method === "PATCH") {
      const body = (await req.json().catch(() => null)) as { move?: string; startMs?: number; timezone?: string } | null;
      const id = (body?.move || "").trim();
      const startMs = Number(body?.startMs);
      const guestZone = (body?.timezone || "").trim().slice(0, 60);
      if (!id || !Number.isFinite(startMs)) return json({ error: "Pick a time" }, 400);
      const b = await ownBooking(c, id);
      if (!b) return json({ error: "No such booking" }, 404);
      const was = visitorFace(b);
      const standing = await standingOf(c, b.id);
      const policy = faceOf(standing.policy, { status: b.status, startMs: was.startMs as number | null, moves: standing.moves }, nowMs);
      if (!policy.canMove) return json({ error: "That booking cannot be moved here", code: policy.moveWhy }, 409);
      const g = b.booking_links?.slug ? await grid(c, b.booking_links.slug, nowMs, b.id) : null;
      // THE CLIENT'S START IS A REQUEST, NOT A FACT, exactly as it is for a new booking: it has to be a start the server itself just
      // computed for this owner, with their gaps, their own hours and everyone else's bookings in it.
      const slot = g?.slots.find((s) => s.startMs === startMs);
      if (!g || !slot) return json({ error: "That time is no longer open", code: "NOT_OPEN" }, 409);

      const moved = await moveBooking(c, { bookingId: b.id, status: b.status, wasStartMs: was.startMs as number | null, startMs: slot.startMs, endMs: slot.endMs, nowMs }, standing);
      if (!moved.ok) return json({ error: moved.code === "TAKEN" ? "Someone just took that time" : "That booking cannot be moved here", code: moved.code }, moved.code === "NOT_FOUND" ? 404 : 409);

      // THE RECEIPT, AFTER THE FACT, as for a new booking: the move has happened, and the answer says whether the guest was told.
      let confirmationSent = false;
      if (!moved.same && b.requester_email) {
        const origin = u.origin || "";
        confirmationSent = await sendBookingMoved({
          ownerId: b.owner_id,
          bookingId: b.id,
          typeName: g.type.name,
          startMs: slot.startMs,
          endMs: slot.endMs,
          guestName: b.requester_name || "there",
          guestEmail: b.requester_email,
          ...(guestZone ? { guestZone } : {}),
          hostZone: g.zone,
          sequence: moved.moves,
          ...(Number.isFinite(was.startMs as number) ? { wasStartMs: was.startMs as number } : {}),
          ...(origin && b.booking_links?.slug ? { cancelUrl: cancelUrl(origin, b.booking_links.slug, b.id) } : {}),
        }).catch(() => false);
      }
      const left = standing.policy.maxMoves === null ? null : Math.max(0, standing.policy.maxMoves - moved.moves);
      return json({ moved: !moved.same, startMs: slot.startMs, endMs: slot.endMs, timezone: g.zone, name: g.type.name, confirmationSent, movesLeft: left });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch {
    // Never leak the shape of the database to an unauthenticated caller.
    return json({ error: "Could not load that link" }, 502);
  }
}
