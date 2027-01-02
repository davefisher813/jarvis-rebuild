import { ruleRows, makeSlug, VISIBILITY_ROW, WHO_ROW } from "../src/booking/linkPayload";
import { json, who, sel, ins, patch, del, orgOf } from "./_track3";
import type { BookingSettings } from "../src/booking/settings";
import { readPolicy, type GuestPolicy } from "../src/booking/guestPolicy";
import { readStoredPolicy, savePolicy } from "./_bookMove";

// YOUR TIMES, MADE REAL (Track 3, 2026-09-19).
//
//   GET  /api/booking-link    the caller's link, or null
//   PUT  /api/booking-link    write Your Times into Track 3, return the slug
//   DELETE /api/booking-link  stop taking bookings and drop the link
//
// THE BRIDGE THIS IS, and why booking does not wait for Clerk, is written
// once in api/_track3.ts, which this shares with api/bookings.ts.
//
// Everything here is idempotent. Pressing Save twice writes the same link,
// not a second one, because a person who taps a button twice should not end
// up with two addresses and no way to tell which one they gave out.
export const config = { runtime: "edge" };

interface LinkShape { id: string; slug: string; visibility: string; bookable_type_id: string | null }
const t3 = (c: { t3: string; key: string }) => ({ url: c.t3, key: c.key });

export default async function handler(req: Request): Promise<Response> {
  const w = await who(req);
  if (!w.ok) return w.res;
  const c = w.ctx;

  try {
    const links = await sel<LinkShape>(c, `booking_links?owner_id=eq.${c.owner}&select=id,slug,visibility,bookable_type_id&limit=1`);
    const link = links[0] ?? null;

    if (req.method === "GET") {
      if (!link) return json({ link: null });
      const rules = await sel<{ weekday: number }>(c, `availability_rules?owner_id=eq.${c.owner}&select=weekday`);
      // WHAT A GUEST MAY CHANGE (fine:81) rides with the link. Null when this database has nowhere to keep it: the page then offers
      // nothing it could not keep. A read that failed for any other reason is also null, and never the default dressed up as stored.
      const policy = link.bookable_type_id ? await readStoredPolicy(t3(c), link.bookable_type_id).catch(() => null) : null;
      return json({ link: { slug: link.slug, visibility: link.visibility, days: rules.length, policy } });
    }

    if (req.method === "DELETE") {
      // Taking the link down is two facts: no hours, and no address. The
      // bookings already made are left exactly where they are, because
      // cancelling somebody's meeting is a different decision from closing
      // your calendar and must never be a side effect of it.
      await del(c, `availability_rules?owner_id=eq.${c.owner}`);
      if (link) await del(c, `booking_links?id=eq.${link.id}`);
      return json({ link: null });
    }

    if (req.method === "PUT") {
      const body = (await req.json().catch(() => null)) as
        { settings?: BookingSettings; timezone?: string; name?: string } | null;
      const s = body?.settings;
      if (!s || typeof s.durationMin !== "number") return json({ error: "No settings" }, 400);
      const timezone = (body?.timezone || "UTC").slice(0, 60);
      const label = (body?.name || "Meeting").trim().slice(0, 80) || "Meeting";
      const org = await orgOf(c);

      // The type carries the duration, so changing the slot length on the
      // settings screen changes what the public page offers rather than
      // leaving a second type behind.
      // The gaps ride the same row (fine:80). A phone on an older build sends neither, and what it does not name is left alone.
      const gap = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(240, Math.max(0, Math.round(v))) : undefined);
      const before = gap(s.bufferBeforeMin);
      const after = gap(s.bufferAfterMin);
      const service = {
        name: label, duration_min: s.durationMin,
        ...(before === undefined ? {} : { buffer_before_min: before }), ...(after === undefined ? {} : { buffer_after_min: after }),
      };
      let typeId = link?.bookable_type_id ?? null;
      if (typeId) {
        await patch(c, `bookable_types?id=eq.${typeId}`, service);
      } else {
        const made = await ins<{ id: string }>(c, "bookable_types", {
          org_id: org, owner_id: c.owner, ...service,
        });
        typeId = made[0]!.id;
      }

      // The hours are replaced wholesale, never merged: the screen shows one
      // set of days, so the table has to mean exactly what the screen shows.
      await del(c, `availability_rules?owner_id=eq.${c.owner}`);
      const rules = ruleRows(s, c.owner, timezone);
      if (rules.length > 0) await ins(c, "availability_rules", rules);

      // Own keys only (2026-10-05): "constructor" or "toString" on a plain
      // object is an inherited function, which ?? does not replace, and the
      // insert then fails on a missing column instead of landing on the open row.
      const visibility = Object.hasOwn(VISIBILITY_ROW, s.visibility) ? VISIBILITY_ROW[s.visibility]! : "link_only";
      const mode = Object.hasOwn(WHO_ROW, s.who) ? WHO_ROW[s.who]! : "open_link";
      let slug = link?.slug ?? "";
      if (link) {
        await patch(c, `booking_links?id=eq.${link.id}`, { visibility, bookable_type_id: typeId });
      } else {
        // The address is made once and then kept, because a link that
        // changes every time it is saved is a link nobody can give out.
        const made = await ins<{ id: string; slug: string }>(c, "booking_links", {
          org_id: org, owner_id: c.owner, bookable_type_id: typeId, slug: makeSlug(), visibility,
        });
        slug = made[0]!.slug;
        await ins(c, "booking_permissions", { booking_link_id: made[0]!.id, mode });
      }
      if (link) await patch(c, `booking_permissions?booking_link_id=eq.${link.id}`, { mode });

      // THE GUEST'S POLICY (fine:81). A phone on an older build names neither field, and what it does not name is left alone. Where
      // the database cannot keep it (no track3 0008) nothing is written and the answer says so with null.
      let policy: GuestPolicy | null = null;
      if (Object.hasOwn(s, "changeNoticeHours") || Object.hasOwn(s, "maxMoves")) {
        const wanted = readPolicy(s.changeNoticeHours, s.maxMoves);
        policy = (await savePolicy(t3(c), typeId, wanted)) ? wanted : null;
      } else {
        policy = await readStoredPolicy(t3(c), typeId).catch(() => null);
      }

      return json({ link: { slug, visibility, days: rules.length, policy } });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch {
    return json({ error: "Could not save your times" }, 502);
  }
}
