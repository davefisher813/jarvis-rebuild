// A stand-in `item` table that keeps what is written, so a save can be read back as the app does. In memory, per browser context, or one table for two
// screens of the same account when `rows` is handed in.
import crypto from "node:crypto";
export async function itemTable(context, USER, rows = new Map()) {
  const now = () => new Date().toISOString();
  await context.route("https://standin.supabase.co/rest/v1/**", async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    const headers = { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": "0-0/*" };
    const send = (body, status = 200) => route.fulfill({ status, contentType: "application/json", headers, body: JSON.stringify(body) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const one = (req.headers()["accept"] || "").includes("pgrst.object");
    if (u.pathname === "/rest/v1/rpc/item_apply_patch" || u.pathname === "/rest/v1/rpc/item_apply_patch_if_older") {
      const b = JSON.parse(req.postData() || "{}"), r = rows.get(b.p_id);
      if (!r) return send(u.pathname.endsWith("older") ? "missing" : false);
      const data = { ...r.data };
      for (const [k, v] of Object.entries(b.p_patch || {})) { if (v === null) delete data[k]; else data[k] = v; }
      rows.set(r.id, { ...r, data, updated_at: now() });
      return send(u.pathname.endsWith("older") ? "applied" : true);
    }
    if (u.pathname.startsWith("/rest/v1/rpc/")) return send(null);
    if (u.pathname !== "/rest/v1/item") return send(m === "GET" && one ? null : [], m === "POST" ? 201 : 200);
    const pick = () => {
      let out = [...rows.values()];
      for (const [k, v] of u.searchParams) {
        if (["select", "order", "offset", "limit", "on_conflict", "columns"].includes(k)) continue;
        const get = (r) => k.startsWith("data->>") ? r.data?.[k.slice(7)] : r[k];
        if (v.startsWith("eq.")) out = out.filter((r) => String(get(r)) === v.slice(3));
        else if (v.startsWith("in.(")) { const set = v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, "")); out = out.filter((r) => set.includes(String(get(r)))); }
        else if (v.startsWith("gt.") || v.startsWith("gte.")) { /* everything is newer than a stand-in's past */ }
        else out = [];
      }
      return out.sort((a, b) => a.id.localeCompare(b.id));
    };
    if (m === "POST") {
      const b = JSON.parse(req.postData() || "[]"), list = Array.isArray(b) ? b : [b];
      const made = list.map((r) => { const row = { id: r.id || crypto.randomUUID(), owner_id: USER.id, entity_type: r.entity_type, data: r.data ?? {}, updated_at: now(), created_at: r.created_at || now() }; rows.set(row.id, row); return row; });
      return send(one ? made[0] : made, 201);
    }
    if (m === "GET") {
      let out = pick();
      const off = Number(u.searchParams.get("offset") || 0), lim = u.searchParams.get("limit");
      out = out.slice(off, lim ? off + Number(lim) : undefined);
      if (one) return out.length === 1 ? send(out[0]) : send({ code: "PGRST116", message: "no rows", details: null, hint: null }, 406);
      return send(out);
    }
    if (m === "PATCH") { const b = JSON.parse(req.postData() || "{}"); const hit = pick(); for (const r of hit) rows.set(r.id, { ...r, ...b, updated_at: now() }); return send(one ? hit[0] ?? null : hit); }
    if (m === "DELETE") { const hit = pick(); for (const r of hit) rows.delete(r.id); return send(hit); }
    return send([]);
  });
  return rows;
}
