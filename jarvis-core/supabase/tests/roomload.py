"""The load itself. Run by roomload.sh."""
import hashlib, os, statistics, sys, threading, time
import psycopg2

A = "00000000-0000-0000-0000-00000000000a"
fail = 0

def conn():
    c = psycopg2.connect(dbname=os.environ["DB"]); c.autocommit = True; return c

def one(c, sql, args=()):
    with c.cursor() as k:
        k.execute(sql, args); return k.fetchone()[0]

def run(c, sql, args=()):
    with c.cursor() as k: k.execute(sql, args)

def check(name, want, got):
    global fail
    if want == got: print("ok  ", name)
    else: print(f"FAIL {name}: expected [{want}] got [{got}]"); fail = 1

def spread(name, ms, missing):
    s = sorted(ms); at = lambda p: s[min(len(s) - 1, int(len(s) * p))]
    print(f"     {name}: n {len(s)}, median {statistics.median(s):.0f} ms, p95 {at(.95):.0f}, p99 {at(.99):.0f}, worst {s[-1]:.0f}, missing {missing}")
    return at(.99)

admin = conn()
run(admin, "update auth.users set raw_app_meta_data = raw_app_meta_data || '{\"ai_allowed\":true}' where id = %s", (A,))
def agent(name):
    i = one(admin, "insert into agent_connection (owner_id, provider_key, display_name) values (%s,'manual',%s) returning id", (A, name))
    with admin.cursor() as k:
        k.execute("begin; select set_config('request.jwt.claims', %s, true); set local role authenticated; select connection_key_set(%s, %s); commit",
                  ('{"sub":"%s","role":"authenticated"}' % A, i, hashlib.sha256(name.encode()).hexdigest()))
    return i
sender, *others = [agent(n) for n in ["Sender", "Dot", "Duet", "Alfred"]]
seats = [(others[0], ""), (others[1], ""), (others[2], ""), (sender, "P1"), (sender, "P2")]

POST = "select continuity_room_post_seat(%s, %s, '', %s, null, null, 'information', null, null)"
DELIVER = "select continuity_room_deliver(%s, %s, %s, %s, null, true)"
ACK = "select continuity_room_ack(%s, %s, %s, %s::uuid[])"

class Seat(threading.Thread):
    """One runtime: hold, parse, acknowledge, hold again. 3 s slices, as the live gateway asks."""
    def __init__(self, cid, seat):
        super().__init__(daemon=True); self.cid, self.seat = cid, seat
        self.got, self.acked, self.handed, self.on, self.c = {}, {}, 0, True, conn()
    def run(self):
        while self.on:
            d = one(self.c, DELIVER, (A, self.cid, self.seat, 3000))
            t = time.monotonic(); ids = [m["id"] for m in d.get("messages", [])]
            self.handed += len(ids)
            for i in ids: self.got.setdefault(i, t)
            if ids:
                one(self.c, ACK, (A, self.cid, self.seat, ids)); t = time.monotonic()
                for i in ids: self.acked.setdefault(i, t)

def drain(rs, ids, secs):
    end = time.monotonic() + secs
    while time.monotonic() < end and any(i not in r.acked for r in rs for i in ids): time.sleep(.05)

print("-- a conversation: 200 posts, one every 40 ms, five seats holding (two share the sender's own connection)")
for cid, s in seats: one(admin, DELIVER.replace("true", "false"), (A, cid, s, 0))
rs = [Seat(*s) for s in seats]
for r in rs: r.start()
time.sleep(.5)
p, sent = conn(), {}
for n in range(200):
    t = time.monotonic(); sent[one(p, POST, (A, sender, f"talk {n}"))["id"]] = t; time.sleep(.04)
drain(rs, sent, 15)
missing = sum(i not in r.acked for r in rs for i in sent)
p99 = spread("post called to message parsed by the receiver", [(r.got[i] - t) * 1000 for r in rs for i, t in sent.items() if i in r.got], missing)
spread("post called to acknowledgment saved", [(r.acked[i] - t) * 1000 for r in rs for i, t in sent.items() if i in r.acked], missing)
check("every message reached every seat", 0, missing)
check("p99 is under a second", True, p99 < 1000)

print("-- test 5: 500 at once from eight senders, then 100 with one identical timestamp")
burst, lock = {}, threading.Lock()
def blast(k):
    c = conn()
    for n in range(k, 500, 8):
        t = time.monotonic(); i = one(c, POST, (A, sender, f"burst {n}"))["id"]
        with lock: burst[i] = t
ts = [threading.Thread(target=blast, args=(k,)) for k in range(8)]
t0 = time.monotonic(); [t.start() for t in ts]; [t.join() for t in ts]
print(f"     500 saved in {(time.monotonic() - t0) * 1000:.0f} ms")
with admin.cursor() as k:
    t = time.monotonic(); k.execute("begin")
    same = []
    # The post's own clock gives each message its own instant, so these are copies of a real one saved under one shared instant.
    k.execute("""insert into agent_room_message select (jsonb_populate_record(m, jsonb_build_object('id', gen_random_uuid(), 'body', 'same ' || n,
                 'created_at', now()))).* from agent_room_message m, generate_series(1, 100) n where m.id = %s returning id""", (next(iter(burst)),))
    same = [r[0] for r in k.fetchall()]
    k.execute("commit")
for i in same: burst[i] = t
drain(rs, burst, 30)
missing = sum(i not in r.acked for r in rs for i in burst)
spread("post called to message parsed, under the burst", [(r.got[i] - t) * 1000 for r in rs for i, t in burst.items() if i in r.got], missing)
check("no id missing at any seat", 0, missing)
check("the hundred really share one timestamp", 1, one(admin, "select count(distinct created_at)::int from agent_room_message where id = any(%s::uuid[])", (same,)))
check("nothing was handed over twice", 0, sum(r.handed - len(r.got) for r in rs))
for r in rs: r.on = False
for r in rs: r.join(5)

print("-- test 4: two sessions on one seat race for the same action, 50 times; exactly one is told to go")
w = one(admin, "insert into work_item (owner_id, title, goal) values (%s,'race','race') returning id", (A,))
go = []
gen = one(admin, "select continuity_claim_v2(%s,%s,%s,0,'',false)", (A, others[0], w))["generation"]
for n in range(50):
    out, bar = [], threading.Barrier(2)
    def race():
        c = conn(); bar.wait()
        out.append(one(c, "select continuity_effect_begin(%s,%s,%s,%s,%s,'email.send','x',true)", (A, others[0], w, gen, f"race-{n}")))
        c.close()
    t2 = [threading.Thread(target=race) for _ in range(2)]; [x.start() for x in t2]; [x.join() for x in t2]
    go.append(sum(1 for o in out if o.get("go") is True))
check("one go per action, never two, never none", [1] * 50, go)

print("-- test 13 and starvation: 12 held waits, the app reading beside them")
run(admin, "drop role if exists pool_role"); run(admin, "create role pool_role login superuser")
def plain(secs):
    c, ms, end = conn(), [], time.monotonic() + secs
    while time.monotonic() < end:
        t = time.monotonic()
        one(c, "select count(*) from item")
        one(c, "select count(*) from agent_room_message where owner_id = %s", (A,))
        ms.append((time.monotonic() - t) * 1000); time.sleep(.01)
    return ms
alone = plain(4)
hold = [Seat(others[0], f"W{n}") for n in range(12)]
for h in hold: h.start()
time.sleep(.5); beside = plain(6)
a99 = spread("an ordinary read, nobody waiting", alone, 0); b99 = spread("the same read beside 12 held waits", beside, 0)
check("held waits do not starve the app (p99 stays under 100 ms)", True, b99 < 100)
for h in hold: h.on = False
for h in hold: h.join(5)
run(admin, "alter role pool_role nosuperuser connection limit 5"); run(admin, "grant execute on all functions in schema public to pool_role")
saved, refused = [], 0
def tight(n):
    global refused
    try:
        c = psycopg2.connect(dbname=os.environ["DB"], user="pool_role"); c.autocommit = True
        i = one(c, POST, (A, sender, f"tight {n}")); time.sleep(.15); c.close()
        with lock: saved.append(i.get("id"))
    except psycopg2.OperationalError:
        with lock: refused += 1
ts = [threading.Thread(target=tight, args=(n,)) for n in range(40)]; [t.start() for t in ts]; [t.join() for t in ts]
kept = one(admin, "select count(*)::int from agent_room_message where body like 'tight %%'", ())
print(f"     40 posts at a pool of 5: {len(saved)} answered saved, {refused} refused out loud")
check("the pool really was full", True, refused > 0)
check("every post answered saved is saved, every other one was refused to its sender", (40, len(saved)), (len(saved) + refused, kept))
run(admin, "drop owned by pool_role"); run(admin, "drop role pool_role")
print("FAILURES" if fail else "ALL OK"); sys.exit(fail)
