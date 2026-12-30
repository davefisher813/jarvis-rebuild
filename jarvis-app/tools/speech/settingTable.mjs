// A stand-in `scalar_setting` table that keeps what is written. The Trash's copies and his settings live there (data/trash.ts,
// data/SettingsService.ts), and the plain stand-in answers every write with yes and keeps nothing: a deleted task then left the phone's
// copy and was in no Trash at all. In memory, per browser context. Register it AFTER itemTable: the last route set is asked first.
export async function settingTable(context, kept = new Map()) {
  const now = () => new Date().toISOString();
  await context.route("https://standin.supabase.co/rest/v1/scalar_setting**", async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const headers = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": "0-0/*" };
    const send = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const one = (req.headers()["accept"] || "").includes("pgrst.object");
    const pick = () => {
      let out = [...kept.values()];
      for (const [k, v] of u.searchParams) {
        if (["select", "order", "offset", "limit", "on_conflict", "columns"].includes(k)) continue;
        if (v.startsWith("eq.")) out = out.filter((r) => String(r[k]) === v.slice(3));
        else if (v.startsWith("like.")) { const head = v.slice(5).replace(/[%*]+$/, ""); out = out.filter((r) => String(r[k]).startsWith(head)); }
        else if (v.startsWith("lt.")) out = out.filter((r) => String(r[k]) < v.slice(3));
        else if (v.startsWith("in.(")) { const set = v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")); out = out.filter((r) => set.includes(String(r[k]))); }
        else out = [];
      }
      return out;
    };
    if (m === "GET") { const out = pick(); return send(one ? out[0] ?? null : out); }
    if (m === "DELETE") { for (const r of pick()) kept.delete(r.owner_id + "|" + r.key); return send([]); }
    if (m === "POST" || m === "PATCH") {
      const body = JSON.parse(req.postData() || "{}");
      if (m === "PATCH") { for (const r of pick()) kept.set(r.owner_id + "|" + r.key, { ...r, ...body, updated_at: now() }); return send([]); }
      for (const r of Array.isArray(body) ? body : [body]) kept.set(r.owner_id + "|" + r.key, { ...r, updated_at: now() });
      return send(Array.isArray(body) ? body : [body], 201);
    }
    return send([]);
  });
  return kept;
}
