import { describe, it, expect } from "vitest";
import { mapGoogleEvent, mapGmailMessage } from "./map";

describe("google mappers", () => {
  // The travel pass (27 December 2026): a timed event is the moment Google gives, read on the phone's own clock. With the phone where
  // the Google calendar is, that is the same day and time Google wrote; this once kept Google's digits wherever the phone was.
  it("maps a timed event to the phone's own wall-clock date/time", () => {
    const g = { id: "g1", summary: "Standup", location: "Room 4",
      start: { dateTime: "2026-06-01T09:30:00-07:00" }, end: { dateTime: "2026-06-01T10:00:00-07:00" } };
    const was = process.env.TZ;
    try {
      process.env.TZ = "America/Los_Angeles";
      expect(mapGoogleEvent(g)).toEqual({ title: "Standup", date: "2026-06-01", start: "09:30", end: "10:00", location: "Room 4", gcalId: "g1" });
      process.env.TZ = "America/New_York";
      expect(mapGoogleEvent(g)).toEqual({ title: "Standup", date: "2026-06-01", start: "12:30", end: "13:00", location: "Room 4", gcalId: "g1" });
    } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  });
  it("maps an all-day event to 00:00", () => {
    const m = mapGoogleEvent({ id: "g2", summary: "Holiday", start: { date: "2026-07-04" } })!;
    expect(m.date).toBe("2026-07-04");
    expect(m.start).toBe("00:00");
  });
  it("returns null without an id or a start", () => {
    expect(mapGoogleEvent({ id: "", start: { dateTime: "2026-06-01T09:30:00Z" } })).toBeNull();
    expect(mapGoogleEvent({ id: "g3" })).toBeNull();
  });
  it("falls back to (no title)", () => {
    expect(mapGoogleEvent({ id: "g4", start: { date: "2026-06-01" } })!.title).toBe("(no title)");
  });
  it("maps a gmail message and cleans the From name", () => {
    const r = mapGmailMessage({ id: "m1", snippet: "hi there",
      payload: { headers: [{ name: "From", value: "Sam Lee <sam@x.com>" }, { name: "Subject", value: "Lunch?" }] } });
    expect(r).toEqual({ id: "m1", from: "Sam Lee", subject: "Lunch?", snippet: "hi there" });
  });
  it("uses fallbacks for missing gmail headers", () => {
    const r = mapGmailMessage({ id: "m2" });
    expect(r.subject).toBe("(no subject)");
    expect(r.from).toBe("(unknown)");
  });
});

import { mapInboxMessage, mapGmailFull, buildReply, buildReplyAll, encodeEmail, replySubject } from "./map";

describe("gmail read + send mappers", () => {
  it("flags unread and parses the timestamp", () => {
    const r = mapInboxMessage({ id: "m1", snippet: "hi", labelIds: ["INBOX", "UNREAD"], internalDate: "1700000000000",
      payload: { headers: [{ name: "From", value: "Sam <s@x.com>" }, { name: "Subject", value: "Hello" }] } });
    expect(r.unread).toBe(true);
    expect(r.from).toBe("Sam");
    expect(r.dateMs).toBe(1700000000000);
  });
  it("decodes a plain-text body and the sender address", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t", payload: { mimeType: "text/plain",
      body: { data: btoa("Hey there") }, headers: [{ name: "From", value: "A <a@x.com>" }, { name: "Subject", value: "S" }] } });
    expect(full.body).toBe("Hey there");
    expect(full.fromEmail).toBe("a@x.com");
  });
  it("builds a threaded reply and encodes valid RFC822", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [{ name: "From", value: "A <a@x.com>" }, { name: "Subject", value: "Plan" }, { name: "Message-ID", value: "<abc>" }] } });
    const r = buildReply(full, "ok");
    expect(r.to).toBe("a@x.com");
    expect(r.subject).toBe("Re: Plan");
    expect(r.threadId).toBe("t9");
    const raw = encodeEmail({ to: r.to, subject: r.subject, body: "ok", inReplyTo: r.inReplyTo });
    const decoded = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    expect(decoded).toContain("To: a@x.com");
    expect(decoded).toContain("Subject: Re: Plan");
    expect(decoded).toContain("In-Reply-To: <abc>");
  });

  // EMAIL-F-15 (2026-09-05): "Reply ignores the Reply-To header; Reply All
  // honours it." Mail from a shared desk or a ticketing address names where
  // the answer goes; this sent it back to the From address, where nobody
  // reads. Every reply path in the app (Reply, the quick chips, the Sweep's
  // Send & Next, the heads-down auto-reply) comes through buildReply.
  it("answers the Reply-To address when the sender named one", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "Northlake Desk <noreply-desk@x.com>" },
        { name: "Reply-To", value: "support@x.com" },
        { name: "Subject", value: "Ticket 41" }, { name: "Message-ID", value: "<abc>" },
      ] } });
    expect(buildReply(full, "ok").to).toBe("support@x.com");
  });

  it("still answers the From address when there is no Reply-To", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [{ name: "From", value: "A <a@x.com>" }, { name: "Subject", value: "S" }] } });
    expect(buildReply(full, "ok").to).toBe("a@x.com");
  });

  it("parses Cc and Reply-To off a message", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "A <a@x.com>" }, { name: "To", value: "Dave <d@x.com>, Bob <bob@x.com>" },
        { name: "Cc", value: "Cara <cara@x.com>" }, { name: "Reply-To", value: "support@x.com" },
        { name: "Subject", value: "S" },
      ] } });
    expect(full.cc).toBe("Cara <cara@x.com>");
    expect(full.replyTo).toBe("support@x.com");
  });

  it("leaves cc and replyTo empty when the headers are absent", () => {
    const full = mapGmailFull({ id: "m1", threadId: "t", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [{ name: "From", value: "A <a@x.com>" }] } });
    expect(full.cc).toBe("");
    expect(full.replyTo).toBe("");
  });
});

// S2-4 (2026-09-04): "Reply drops everyone except the last sender." A plain
// Reply is still correct for a one-on-one thread; Reply All is the one that
// has to actually keep everyone who was on it.
describe("buildReplyAll", () => {
  it("replies to the sender and ccs everyone else on the thread, minus the user", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "Ridgeley <ridgeley@x.com>" },
        { name: "To", value: "Dave <dave@x.com>, Bob <bob@x.com>" },
        { name: "Cc", value: "Cara <cara@x.com>" },
        { name: "Subject", value: "Waiver" }, { name: "Message-ID", value: "<abc>" },
      ] } });
    const r = buildReplyAll(m, "dave@x.com", "ok");
    expect(r.to).toBe("ridgeley@x.com");
    expect(r.cc).toBe("bob@x.com, cara@x.com");
  });

  it("prefers Reply-To over From when the sender named one", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "List Bot <bot@list.com>" }, { name: "Reply-To", value: "person@x.com" },
        { name: "To", value: "Dave <dave@x.com>" }, { name: "Subject", value: "S" }, { name: "Message-ID", value: "<x>" },
      ] } });
    expect(buildReplyAll(m, "dave@x.com", "ok").to).toBe("person@x.com");
  });

  // EMAIL-F-15: with Reply-To pointing somewhere else, the writer is on
  // neither the To nor the Cc line. Keeping them in the Cc is what stops
  // Reply All from dropping the person who wrote, and it is what gives the
  // Reply All button something to differ by (MessagesFlow reads this cc).
  it("keeps the original sender on the thread when Reply-To redirects", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "List Bot <bot@list.com>" }, { name: "Reply-To", value: "person@x.com" },
        { name: "To", value: "Dave <dave@x.com>" }, { name: "Subject", value: "S" }, { name: "Message-ID", value: "<x>" },
      ] } });
    const r = buildReplyAll(m, "dave@x.com", "ok");
    expect(r.to).toBe("person@x.com");
    expect(r.cc).toBe("bot@list.com");
  });

  it("never ccs the user their own address, case-insensitively", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "Ridgeley <ridgeley@x.com>" },
        { name: "To", value: "Dave@X.com, Ridgeley <ridgeley@x.com>" },
        { name: "Subject", value: "S" }, { name: "Message-ID", value: "<x>" },
      ] } });
    expect(buildReplyAll(m, "dave@x.com", "ok").cc).toBe("");
  });

  it("splits a display name's own comma correctly (\"Doe, Jane\" <jane@x.com>)", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "Ridgeley <ridgeley@x.com>" },
        { name: "To", value: '"Doe, Jane" <jane@x.com>, Dave <dave@x.com>' },
        { name: "Subject", value: "S" }, { name: "Message-ID", value: "<x>" },
      ] } });
    expect(buildReplyAll(m, "dave@x.com", "ok").cc).toBe("jane@x.com");
  });

  it("with no one else on the thread, cc is simply empty -- Reply All degrades to Reply", () => {
    const m = mapGmailFull({ id: "m1", threadId: "t9", payload: { mimeType: "text/plain", body: { data: btoa("hi") },
      headers: [
        { name: "From", value: "Ridgeley <ridgeley@x.com>" }, { name: "To", value: "Dave <dave@x.com>" },
        { name: "Subject", value: "S" }, { name: "Message-ID", value: "<x>" },
      ] } });
    expect(buildReplyAll(m, "dave@x.com", "ok").cc).toBe("");
  });
});

describe("encodeEmail with Cc", () => {
  it("adds a Cc header, between To and Subject, only when one is given", () => {
    const raw = encodeEmail({ to: "a@x.com", cc: "b@x.com, c@x.com", subject: "S", body: "hi" });
    const decoded = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    expect(decoded).toContain("Cc: b@x.com, c@x.com");
    expect(decoded.indexOf("To:")).toBeLessThan(decoded.indexOf("Cc:"));
    expect(decoded.indexOf("Cc:")).toBeLessThan(decoded.indexOf("Subject:"));
  });

  it("omits Cc entirely when there is none, blank, or whitespace-only", () => {
    for (const cc of [undefined, "", "   "]) {
      const raw = encodeEmail({ to: "a@x.com", cc, subject: "S", body: "hi" });
      const decoded = atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
      expect(decoded).not.toContain("Cc:");
    }
  });
});

// S2-8 (2026-09-04): "You Have That File cannot attach it." A real
// attachment part, base64-encoded, riding inside multipart/mixed -- alone,
// and nested correctly alongside the pixel's multipart/alternative pair.
describe("encodeEmail with an attachment", () => {
  const decode = (raw: string) => atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
  const b64Decode = (b64: string) => Buffer.from(b64.replace(/\r?\n/g, ""), "base64").toString("utf8");

  it("wraps a plain-body send in multipart/mixed with a base64 attachment part", () => {
    const raw = encodeEmail({
      to: "a@x.com", subject: "Waiver", body: "Here's the waiver.",
      attachment: { filename: "Ridgeline Waiver 2026.txt", mimeType: "text/plain", content: "Ridgeline Waiver 2026\n\nSign by Friday.\n" },
    });
    const decoded = decode(raw);
    expect(decoded).toContain("Content-Type: multipart/mixed");
    expect(decoded).not.toContain("multipart/alternative"); // no pixel: no reason for one
    expect(decoded).toContain('Content-Disposition: attachment; filename="Ridgeline Waiver 2026.txt"');
    expect(decoded).toContain("Content-Transfer-Encoding: base64");
    // The words a person reads sit in an ordinary text/plain part, untouched.
    expect(decoded).toContain("Content-Type: text/plain; charset=UTF-8\r\n\r\nHere's the waiver.");
    // The attachment's own content round-trips exactly through the base64.
    const b64Body = decoded.split("Content-Transfer-Encoding: base64\r\n\r\n")[1]!.split("\r\n--")[0]!;
    expect(b64Decode(b64Body)).toBe("Ridgeline Waiver 2026\n\nSign by Friday.\n");
  });

  it("nests the pixel's multipart/alternative pair inside the mixed shell when both ride together", () => {
    const raw = encodeEmail({
      to: "a@x.com", subject: "S", body: "line one\nline two", pixelUrl: "https://x.app/open?t=1",
      attachment: { filename: "Notes.txt", mimeType: "text/plain", content: "the note" },
    });
    const decoded = decode(raw);
    expect(decoded).toContain("Content-Type: multipart/mixed");
    expect(decoded).toContain("Content-Type: multipart/alternative");
    expect(decoded).toContain("line one\nline two"); // plain part, verbatim
    expect(decoded).toContain("line one<br>line two"); // html twin
    expect(decoded).toContain('src="https://x.app/open?t=1" width="1" height="1"');
    expect(decoded).toContain('Content-Disposition: attachment; filename="Notes.txt"');
  });

  it("wraps attachment content at 76 characters, the RFC 2045 line length", () => {
    const raw = encodeEmail({
      to: "a@x.com", subject: "S", body: "hi",
      attachment: { filename: "long.txt", mimeType: "text/plain", content: "x".repeat(200) },
    });
    const decoded = decode(raw);
    const b64Lines = decoded.split("Content-Transfer-Encoding: base64\r\n\r\n")[1]!.split("\r\n--")[0]!.split("\r\n");
    for (const line of b64Lines) expect(line.length).toBeLessThanOrEqual(76);
    expect(b64Decode(b64Lines.join("\r\n"))).toBe("x".repeat(200));
  });

  it("keeps the plain send exactly as before when there is no attachment and no pixel", () => {
    const raw = encodeEmail({ to: "a@x.com", subject: "S", body: "hi" });
    const decoded = decode(raw);
    expect(decoded).not.toContain("multipart");
    expect(decoded).toContain("Content-Type: text/plain; charset=UTF-8\r\n\r\nhi");
  });
});

// HTML IS NEVER TEXT (2026-09-02, the TikTok mail that rendered as markup).
describe("extractBody and extractHtml on HTML mail", () => {
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  it("a single-part text/html message reads as words, and keeps its markup for the reader", async () => {
    const { extractBody, extractHtml } = await import("./map");
    const html = "<html><head><meta charset=\"utf-8\"></head><body><p>Hola <b>Dave</b></p><img src=\"https://x/y.png\"></body></html>";
    const payload = { mimeType: "text/html", body: { data: b64(html) } } as never;
    expect(extractBody(payload)).toBe("Hola Dave");
    expect(extractHtml(payload)).toBe(html);
  });
  it("a plain part that is really markup is stripped too", async () => {
    const { extractBody, extractHtml } = await import("./map");
    const html = "<!DOCTYPE html><html><body><div>Suele pasar</div></body></html>";
    const payload = { mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { data: b64(html) } }] } as never;
    expect(extractBody(payload)).toBe("Suele pasar");
    expect(extractHtml(payload)).toBe(html);
  });
  it("the stylesheet and the head are never words; block ends become lines", async () => {
    const { extractBody } = await import("./map");
    // The shape of the TikTok mail that rendered as CSS on 2026-09-02.
    const html = "<!DOCTYPE html><html><head><title>TikTok</title><style>@import 'x'; body, html { margin: 0 auto !important; } @media (max-width: 600px) { .pc { display: none; } }</style></head>"
      + "<body><!-- pre --><table><tr><td><h1>Watch reposted videos from your TikTok community</h1></td></tr><tr><td><a href=\"https://t\">Go to TikTok</a></td></tr></table>"
      + "<script>track()</script><p>anessajuleisy &middot; Reposted</p><p>Hi babyyyy&nbsp;JAJAJSJS suele pasar</p></body></html>";
    const payload = { mimeType: "text/html", body: { data: b64(html) } } as never;
    const body = extractBody(payload);
    expect(body).not.toMatch(/@import|margin|display|track\(|TikTok<|pre/);
    expect(body.split("\n")[0]).toBe("Watch reposted videos from your TikTok community");
    expect(body).toContain("Go to TikTok\n");
    expect(body).toContain("anessajuleisy \u00b7 Reposted\nHi babyyyy JAJAJSJS suele pasar");
  });
  it("real plain text stays plain and has no html", async () => {
    const { extractBody, extractHtml } = await import("./map");
    const payload = { mimeType: "text/plain", body: { data: b64("Just words. <3") } } as never;
    expect(extractBody(payload)).toBe("Just words. <3");
    expect(extractHtml(payload)).toBeNull();
  });
});

// UP-CORE-10 (2026-09-05): the mapper read five fields and dropped the three
// an exec actually needs: the video link, the agenda, and who is coming.
describe("mapGoogleEvent: the meeting itself", () => {
  it("takes the Meet link, the description, and the human attendees", () => {
    const m = mapGoogleEvent({
      id: "g9", summary: "Board sync", start: { dateTime: "2026-07-04T09:00:00" },
      hangoutLink: "https://meet.google.com/abc-defg-hij",
      description: "Q3 numbers &amp; the hiring plan",
      attendees: [
        { email: "Marco@Example.com", displayName: "Marco Diaz" },
        { email: "me@example.com", self: true },
        { email: "room-4@resource.calendar.google.com", resource: true },
        { email: "nadia@example.com" },
      ],
    })!;
    expect(m.url).toBe("https://meet.google.com/abc-defg-hij");
    // Entity-decoded like every other header this file reads, never rewritten.
    expect(m.notes).toBe("Q3 numbers & the hiring plan");
    // The machines and the user themselves are not people to prepare for.
    expect(m.attendees).toEqual([
      { email: "marco@example.com", name: "Marco Diaz" },
      { email: "nadia@example.com" },
    ]);
  });

  it("falls back to a video entry point, and never to a phone number", () => {
    const zoom = mapGoogleEvent({
      id: "g10", summary: "Client call", start: { dateTime: "2026-07-04T09:00:00" },
      conferenceData: { entryPoints: [
        { entryPointType: "phone", uri: "tel:+15551234567" },
        { entryPointType: "video", uri: "https://zoom.us/j/123" },
      ] },
    })!;
    expect(zoom.url).toBe("https://zoom.us/j/123");
    const phoneOnly = mapGoogleEvent({
      id: "g11", summary: "Dial in", start: { dateTime: "2026-07-04T09:00:00" },
      conferenceData: { entryPoints: [{ entryPointType: "phone", uri: "tel:+15551234567" }] },
    })!;
    expect(phoneOnly.url).toBeUndefined();
  });

  it("says nothing about a meeting that has none of it", () => {
    const m = mapGoogleEvent({ id: "g12", summary: "Focus", start: { dateTime: "2026-07-04T09:00:00" } })!;
    expect(m.url).toBeUndefined();
    expect(m.notes).toBeUndefined();
    expect(m.attendees).toBeUndefined();
  });
});

// THE WRITING SYSTEM (wave 3c): a body from the shared editor goes out as
// multipart/alternative, the plain words first and the HTML second.
describe("encodeEmail with an HTML body", () => {
  it("an HTML body rides beside the words, and without one the message stays plain", () => {
    const decode = (raw: string) => atob(raw.replace(/-/g, "+").replace(/_/g, "/"));
    const plain = decode(encodeEmail({ to: "a@x.com", subject: "Hi", body: "Hello there" }));
    expect(plain).toContain("Content-Type: text/plain; charset=UTF-8");
    expect(plain).not.toContain("multipart/alternative");
    const rich = decode(encodeEmail({ to: "a@x.com", subject: "Hi", body: "Hello there", html: "<p>Hello <strong>there</strong></p>" }));
    expect(rich).toContain("multipart/alternative");
    expect(rich).toContain("Hello there");
    expect(rich).toContain("<strong>there</strong>");
    expect(rich.indexOf("text/plain")).toBeLessThan(rich.indexOf("text/html"));
  });
});

describe("replySubject (Dave 2026-10-15, item 3)", () => {
  it("puts on exactly one Re:, whatever the subject already carried", () => {
    expect(replySubject("Tuesday plan")).toBe("Re: Tuesday plan");
    expect(replySubject("Re: Tuesday plan")).toBe("Re: Tuesday plan");
    expect(replySubject("RE: Re: re:Tuesday plan")).toBe("Re: Tuesday plan");
  });
  it("drops a gateway's warning tag, wherever it sat among the Res, and keeps a list's own tag", () => {
    expect(replySubject("[EXTERNAL] Kinzler Meeting")).toBe("Re: Kinzler Meeting");
    expect(replySubject("[EXTERNAL] Re: Kinzler Meeting")).toBe("Re: Kinzler Meeting");
    expect(replySubject("RE: [EXTERNAL] Re: Kinzler Meeting")).toBe("Re: Kinzler Meeting");
    expect(replySubject("[CAUTION: External Email] Agenda")).toBe("Re: Agenda");
    expect(replySubject("[Project X] Kickoff")).toBe("Re: [Project X] Kickoff");
  });
  it("a missing or placeholder subject is a bare Re:", () => {
    expect(replySubject("")).toBe("Re:");
    expect(replySubject("(no subject)")).toBe("Re:");
    expect(replySubject("[EXTERNAL]")).toBe("Re:");
  });
});
