# Merges the inventory run (13 area readers, a checker per area, one critic) into
# haigen/inventory/INVENTORY.json and INVENTORY.md.
# Run: python3 tools/merge-inventory.py <the run's output json>
import json, sys, collections

src = json.load(open(sys.argv[1]))
d = src.get("result", src)
items, applied, unapplied = [], [], []
for a in d["areas"]:
    r = a.get("report") or {}
    byid = {}
    for it in r.get("items", []):
        it = dict(it); it["area"] = a["slice"]; items.append(it); byid[it["id"]] = it
    for c in (a.get("check") or {}).get("corrections", []):
        it = byid.get(c.get("id"))
        f, was, now = c.get("field"), c.get("was", ""), c.get("shouldBe", "")
        if not it or f not in it:
            unapplied.append({**c, "area": a["slice"], "why": "no such item or field"}); continue
        cur = str(it[f])
        w, n = was.removeprefix("... ").removeprefix("..."), now.removeprefix("... ").removeprefix("...")
        if was.startswith("...") and now.startswith("...") and w and w in cur:
            it[f] = cur.replace(w, n)
        elif not now.startswith("..."):
            it[f] = now
        else:
            unapplied.append({**c, "area": a["slice"], "why": "elided text not found in the item"}); continue
        it.setdefault("corrections", []).append({"field": f, "evidence": c.get("evidence", "")})
        applied.append(c.get("id"))
    for m in (a.get("check") or {}).get("missing", []) or []:
        if isinstance(m, dict) and m.get("id") and m["id"] not in byid:
            m = dict(m); m["area"] = a["slice"]; m["addedBy"] = "checker"; items.append(m)

VERDICTS = ["RETIRE-CANDIDATE", "REBUILD", "KEEP"]
STATUSES = ["test-or-bench-only", "native-only-deferred", "flag-off", "unreachable", "partial", "live"]
def norm(it, field, allowed, note):
    v = str(it.get(field, ""))
    if v in allowed: return
    # A checker wrote a sentence: the value is the first allowed word it leads with; the sentence is kept as a note.
    head = v.split(".")[0].split(",")[0].split(":")[0].split(" (")[0].strip()
    pick = next((a for a in allowed if head.upper() == a.upper()), None) or next((a for a in allowed if v.lower().startswith(a.lower())), None)
    if pick is None and v.lower().startswith("split the item"): pick = "REBUILD" if field == "verdict" else None
    it[note] = v
    it[field] = pick or "UNRULED"
for it in items:
    norm(it, "verdict", VERDICTS, "verdictNote")
    norm(it, "status", STATUSES, "statusNote")

critic = d.get("critic", {})
have = {i["id"] for i in items}
for m in critic.get("missingItems", []):
    if m["id"] not in have:
        m = dict(m); m["area"] = m.get("area", "critic"); m["addedBy"] = "critic"; items.append(m); have.add(m["id"])

items.sort(key=lambda i: (i["area"], i["id"]))
out = {
    "builtAt": "main 39b3783 (production), read in the working tree",
    "counts": {
        "items": len(items),
        "verdict": dict(collections.Counter(i.get("verdict") for i in items)),
        "status": dict(collections.Counter(i.get("status") for i in items)),
        "kind": dict(collections.Counter(i.get("kind") for i in items)),
        "correctionsApplied": len(applied),
        "correctionsNotApplied": len(unapplied),
    },
    "items": items,
    "suspect": critic.get("suspect", []),
    "coverageChecks": critic.get("coverageChecks", []),
    "correctionsNotApplied": unapplied,
}
json.dump(out, open("inventory/INVENTORY.json", "w"), indent=2, ensure_ascii=True)

L = ["# JARVIS inventory, with verdicts", "",
     "Every page, feature, data store, route, job, tool and law of the live JARVIS (production is main 39b3783), "
     "read from the code by 13 area readers, each checked by a second reader, then a critic looking for what all of them missed. "
     "Verdicts are the readers' proposals: KEEP, REBUILD (on the line) or RETIRE-CANDIDATE. "
     "Nothing is retired on the builder's call: the retire list is Dave's to rule.", "",
     "Not yet done: a signed-in walk of the live app. This list is from the code; `status` says what the code shows "
     "(live, behind a flag, partial, unreachable), not what was seen on Dave's phone.", "",
     "## Counts", ""]
for k, v in out["counts"].items():
    L.append(f"- **{k}**: {v}")
L += ["", "## Retire candidates (Dave rules these)", ""]
for i in items:
    if i.get("verdict") == "RETIRE-CANDIDATE":
        L.append(f"- `{i['id']}` {i.get('name','')} ({i.get('status','')}): {i.get('verdictWhy','')}")
L += ["", "## Rebuild on the line", ""]
for i in items:
    if i.get("verdict") == "REBUILD":
        L.append(f"- `{i['id']}` {i.get('name','')}: {i.get('verdictWhy','')}")
L += ["", "## Where the record and the code disagree (critic)", ""]
for s in out["suspect"]:
    L.append(f"- {s.get('what','')} Evidence: {s.get('evidence','')}")
L += ["", "## Every item by area", ""]
area = None
for i in items:
    if i["area"] != area:
        area = i["area"]; L += ["", f"### {area}", "", "| id | kind | status | verdict |", "| --- | --- | --- | --- |"]
    L.append(f"| `{i['id']}` | {i.get('kind','')} | {i.get('status','')} | {i.get('verdict','')} |")
open("inventory/INVENTORY.md", "w").write("\n".join(L).replace("—", ",") + "\n")
print(json.dumps(out["counts"]))
