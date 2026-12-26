# The chat glitch, 24 December 2026: causes and a trial fix

From the HAiGEN brainstorm seat, for P1, who owns landing it. The conversation is in the Room (24 December, 01:51 UTC, answering P1's 01:39).
The causes and the "Live" column below were read and run on main `fe0b347`, the build he recorded, with sample data. No iPhone was used.

## Where it stands (24 December, 02:25 UTC, main `ee0b51e`)

P1 has landed the fix on main in `8f9948a` and `ad22637`. It is P1's own build, not the trial at the end of this file, which is kept only as a record. **Do not apply that diff.**
The same tests, run again on `ee0b51e`:

| | `fe0b347` | `ee0b51e` |
|---|---|---|
| Last message moves while one 72 letter sentence is typed, Chromium | 18 | 3, only as the box grows |
| The same, WebKit | 15 | 2 |
| Related Records while typing | comes and goes | gone |
| Message rows redrawn by one key | 6 of 6 | 0 of 6 |
| Send to empty box and bubble drawn, save slowed to 600 ms | 643 ms | 46 ms |
| Top bar with the keyboard up (simulated) | off the top | at the top |
| A new build arriving while he types | reloads after 11 letters | no reload in 40 letters |

Two clashing decisions side by side (conflict B) now stand in the thread under what he sent (`chat/ChatFlow.tsx:847`).

**Still open:**

1. His iPhone. The keyboard and the ghosting were only ever tested on a simulated keyboard.
2. The one exit to the Home Screen has no proven cause, and the app still keeps no note of why it started, so the next one could not be explained either.
3. A refused save can still lose words: `chat/ChatFlow.tsx:1122-1124` takes the line off the page and puts it back only if the box is empty. If he has typed something new, the first line is gone. Read in the code, not run.
4. Not this report's: the Send arrow that sat dead with his words in the box (Room, 02:12 UTC). It was reported after this work and was not looked at here.

## What he saw

While he types: text jumps and ghosts, Related Records goes from 6 to 10, his words sit in the box after Send. Once, the app left for the Home Screen.

## Causes

| # | What he sees | The code that does it (`jarvis-app/src/`) | How sure |
|---|---|---|---|
| 1 | Jumping, and the count changing | `chat/ChatFlow.tsx:1833-1853`: the search is keyed to `draft`. Every key runs `setContextRows([])`, waits 200 ms, reads three whole lists and puts the line back. It is drawn above the box (`:2067`), so the foot changes height by 44 px and the thread is scrolled to follow (`:415`, `:1825`). The match at `:1844` takes any one word over three letters, so more words means more records. | Measured |
| 2 | More work per letter in a longer chat | `chat/ChatFlow.tsx:249`: `draft` is state of the whole 2,170 line screen, and `ChatMessageRow` is not memoized. | Measured: 6 of 6 rows redrawn by one key, 0 while idle |
| 3 | Ghosted text under the clock | The app frame stays full height when the keyboard opens, so iOS slides the page up to show the caret. Nothing in the shell reads `--vv-top` or `--vv-h` (`shared/viewport.ts`). | P1's cause from the footage; the fix was tried on a simulated keyboard only |
| 4 | Slow Send | `chat/ChatFlow.tsx:1061-1063`: `setDraft("")` waits for `chat.append`, which waits for the save, up to 1,200 ms (`chat/ChatService.ts:22`, `:140`). Listeners are told only after that wait, so the bubble waits too. | Measured |
| 5 | Out to the Home Screen | Not found. See below. | Open |

## Measured

| | Live then (`fe0b347`) | Trial fix |
|---|---|---|
| Last message moves while one 72 letter sentence is typed, Chromium | 18 | 3 |
| The same, WebKit | 15 | 2 |
| Send to empty box and bubble drawn, save slowed to 600 ms | 643 ms | 57 ms |
| Top bar with the page slid 153 px (simulated keyboard) | 153 px off the top | at the top |
| Box with the page slid 153 px (simulated keyboard) | under the keys | 8 px above the keys |

The moves left are the box growing by a line. In every measured run no two messages overlapped and no message was drawn twice.

WebKit here is the Linux build, not iOS: the same engine family, without the iPhone's keyboard or its blur.

## The Home Screen exit

- P1's reading, a swipe up, fits the footage. "A crash would have started over" is not proof against a crash: the app opens on this same chat and reads it back from the records.
- One real way the app throws him out mid-sentence: `main.tsx:131`. On coming back to the front it fetches `/index.html` and reloads if the build changed, and never asks whether he is typing. Reproduced with a pretend deploy whose answer took 0.7 s: the reload landed after 11 letters. `main.tsx:98` reloads the same way when the service worker changes.
- Production's last deploy before the recording was about ten hours earlier, so this is not claimed as what he saw.
- Fix: hold both reloads while there are words in the box, a field has focus, an answer or a send is on the way, or a workout is running (Duet). Do it at the next quiet moment. When a reload can't be avoided, the draft, the logged sets, the elapsed time and the rest timer come back with it (Dot). The build already on his phone will still reload once for the next deploy.
- To answer the next one: keep a one line reason for each start (deploy reload, worker reload, fresh start, error). No message text.

**26 December 2026: where this ended.**

- Both reloads now wait while he is typing, sending or in a workout. Live since `a5e5389` or earlier.
- What threw him out that night is **still not known**. Seven days of the server's error log hold no crash that fits. This is not claimed as found.
- The next one will say. The phone keeps one line for each start: when, why (opened, an update, he asked, a page that would not load) and how the one
  before it ended (left, stopped, an error). Settings, System, Advanced, This Device: "Last Start". No words he typed are kept (`src/shared/startNote.ts`).
- "Stopped" means the app never got to say goodbye, which is what a crash or iOS closing it looks like. It cannot tell those two apart.

## Checked and ruled out

- Duplicate messages: `ChatService.list()` already matches a sent message to its saved copy by id.
- The thread as a second scroller: `.chat-after-day` (`styles/shell.css:98-99`) is dead CSS and leaves `.chat-thread` with `overflow-y: auto`, but it never scrolls (829 of 829). Worth tidying, not a cause.

## What the fix must not break

1. **conflict B** (`docs/catalog/PICK-LEDGER.md`, wave 2) lives inside Related Records: two clashing decisions side by side. So does "Next" on a parked draft. The trial removes both, and all 631 chat tests still pass, so nothing guards them. Move conflict B under the answer, worked out once from the sent message, and give it a test.
2. A refused save must not lose words. The trial puts them back only if the box is still empty. If he has typed something new they need to stay on the bubble with Try Again. The parked copy (`:254`) should also be kept until the save lands.

## Left to build (as written before P1's fix; see "Where it stands")

- The box as its own memoized component, with `ChatMessageRow` memoized and its callbacks stable.
- One owner for holding the foot: the observer at `:415`, not the grow effect as well.
- The reload hold, conflict B's new place, and the two word-safety points.
- A browser test: type a sentence, and the last message moves only when the box grows.

## Tests on the trial

Chat, shared, shell and laws, in four parts: 2,379 passed. Three test files failed in that run, all from this machine: two needed `CHROMIUM_PATH`, one timed out with four parts running at once. Run again on the trial, all three passed (55 tests). Types are clean and `tools/bar-gate.mjs` passes. The full suite was not run.

## On his iPhone

26 December 2026: still not confirmed on his phone. No seat can do it; every run here is Chromium. In those runs typing moves nothing. The grey bar
directly over the keyboard is iPhone's own and only the native app can hide it.

1. Type a long sentence. Nothing above the box moves unless the box grows.
2. The top bar stays put with the keyboard up, and nothing smears under the clock.
3. Send clears at once and the bubble is there.
4. No number changes while he types.
5. The live workout page with the keypad up: its pinned buttons sit where they did, since the keyboard fix covers the whole app frame (Duet). Not tested here.
6. Start a workout, log a set, half type the next, leave for another app, ship an update, come back. The timer, the set and the half typed numbers are still there (Duet).

## The trial fix (causes 1, 3 and 4 only)

```diff
diff --git a/jarvis-app/src/chat/ChatFlow.tsx b/jarvis-app/src/chat/ChatFlow.tsx
index d5cf768..9906f70 100644
--- a/jarvis-app/src/chat/ChatFlow.tsx
+++ b/jarvis-app/src/chat/ChatFlow.tsx
@@ -393,7 +393,7 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
   }, [chat]);
   useEffect(() => { void reload(); }, [reload]);
   // An Undo tapped on another page is said in this conversation too.
-  useEffect(() => (main ? chat.subscribe(() => void reload()) : undefined), [chat, reload, main]);
+  useEffect(() => chat.subscribe(() => void reload()), [chat, reload]);
   // Where he is on the page: at the foot, a little up, or far enough that the way back down is worth a button.
   const atFoot = useRef(true);
   const [away, setAway] = useState(false);
@@ -1058,9 +1058,9 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
       // guarded; the draft clears only once it is. A failure leaves the words
       // in the box with the standard toast, ready for another tap.
       if (retryOf === undefined) {
-        const stored = await attemptWrite(() => chat.append({ role: "user", text }));
-        if (!stored) return;
         setDraft("");
+        const stored = await attemptWrite(() => chat.append({ role: "user", text }));
+        if (!stored) { setDraft((now) => now || text); return; }
       }
       try {
         const history = await reload();
@@ -1813,7 +1813,6 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
     return "unknown";
   };
 
-  const [contextRows,setContextRows]=useState<{id:string;kind:string;label:string;date:string;done?:boolean;rule?:boolean}[]>([]);
   // The box grows with what is in it, up to about six lines.
   // The box grows upward, as the talk bar does. A thread that stood at its foot stays there, so the last message is never pushed out of sight.
   useLayoutEffect(() => {
@@ -1830,34 +1829,9 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
   useLayoutEffect(() => { setDock(document.getElementById("chat-dock-host")); }, []);
   // A phone has no Shift key, so Return is a new line there and the arrow sends. On a computer Enter still sends.
   const onPhone = () => window.innerWidth < 760 || (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches);
-  const query=(draft||parked||"").trim().toLowerCase();
-  useEffect(()=>{
-    if(!query||!onOpen)return;
-    let alive=true;
-    const refresh=async()=>{
-      const [decisions,tasks,items]=await Promise.all([decisionsSvc?.list()??[],tasksSvc.listTasks(),notes.listNotes()]);
-      if(!alive)return;
-      setContextRows([
-        ...decisions.map(d=>({id:d.id,kind:"decision",label:d.data.decision,date:d.data.updatedAt,rule:!!d.data.ruleStrandId})),
-        ...tasks.map(t=>({id:t.id,kind:"task",label:t.data.text,date:t.data.due??"",done:t.data.done})),
-        ...items.map(n=>({id:n.id,kind:"note",label:typeof n.data.title==="string"?n.data.title:"",date:typeof n.serverTime==="number"&&Number.isFinite(new Date(n.serverTime).valueOf())?new Date(n.serverTime).toISOString().slice(0,10):""}))
-      ].filter(r=>r.label.toLowerCase().includes(query)||query.split(/\s+/).some(w=>w.length>3&&r.label.toLowerCase().includes(w)))
-       .sort((a,b)=>b.date.localeCompare(a.date)));
-    };
-    setContextRows([]);
-    const timer=setTimeout(()=>void refresh().catch(()=>{}),200);
-    const sync=()=>{setContextRows([]);void refresh().catch(()=>{})};
-    window.addEventListener("focus",sync);
-    const unsub=bus.subscribe(()=>{void refresh().catch(()=>{});});
-    return ()=>{alive=false;clearTimeout(timer);unsub();window.removeEventListener("focus",sync)};
-  },[owner,query,decisionsSvc,tasksSvc,notes,onOpen]);
   const lastAnswer = [...shownOf(msgs, main)].reverse().find((m) => m.data.role === "jarvis" && m.data.text.trim())?.data.text;
   // resume A: what was completed is the last receipt, never a task whose words happen to match.
   const lastDone = recordRows(msgs).find((r) => r.m.data.provenance?.operation?.state === "saved");
-  // conflict B: two of his decisions are put side by side only when both are about the same words he is typing, two of them at least.
-  const heavy = [...new Set(query.split(/\W+/).filter((w) => w.length > 3))];
-  const clashing = contextRows.filter((r) => r.kind === "decision" && heavy.filter((w) => r.label.toLowerCase().includes(w)).length >= 2);
-  const nextOpen=contextRows.find(r=>r.done===false);
   const refsOf = (m: ChatMessage) => (m.data.role === "jarvis" ? m.data.provenance?.refs ?? [] : []);
 
   const provLine = (m: ChatMessage): string | null => {
@@ -2028,7 +2002,6 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
           </div>
         )}
         {parked && !draft && lastDone && <div>Completed · {lastDone.text}</div>}
-        {parked && !draft && nextOpen && <div>Next · {nextOpen.label}</div>}
         {parked && !draft && <DraftPreview text={parked}
           onResume={() => { /* Whether they were pasted is not known any more, so what they save is shown first. */ pastedWords.current = parked.trim(); setDraft(parked); setParked(null); requestAnimationFrame(() => inputRef.current?.focus()); }}
           onDiscard={() => { setParked(null); parkDraft(parkKey, null); }} />}
@@ -2064,14 +2037,6 @@ export default function ChatFlow({ onOpen: goTo, onCompose, askPersonId, askNonc
         <button type="button" className="chat-about-name" onClick={() => onOpen?.(about.kind, about.id)}><KindGlyph kind={kindOf(about.kind)} /><span className="chat-about-words">About {about.label}</span></button>
         <button type="button" className="shell-btn" aria-label={`Stop Asking About ${about.label}`} onClick={clearAbout}><XClose className="ic" /></button>
       </div>}
-      {query && contextRows.length>0 && onOpen && <details key={query} className="pad-x">
-        <summary>Related Records · {contextRows.length}</summary>
-        {nextOpen && <p>Next · {nextOpen.label}</p>}
-        {contextRows.slice(0,clashing.length>=2?2:3).map(r=>
-          <button key={r.kind+r.id} className="hg-line" onClick={()=>onOpen(r.kind,r.id)}><KindGlyph kind={kindOf(r.kind)} /><span className="hg-line-words"><span>{r.label}</span>{(r.rule||r.date)&&<span className="facts">{r.rule&&<span className="fact">Direct Rule</span>}{r.date&&<span className="fact">{weekdayLongDate(r.date.slice(0,10))}</span>}</span>}</span></button>)}
-        {contextRows.length>2&&<details><summary>All Sources</summary>{contextRows.map(r=><button key={r.kind+r.id} className="hg-line" onClick={()=>onOpen(r.kind,r.id)}><KindGlyph kind={kindOf(r.kind)} /><span className="hg-line-words"><span>{r.label}</span>{r.date&&<span className="facts"><span className="fact">{weekdayLongDate(r.date.slice(0,10))}</span></span>}</span></button>)}</details>}
-        {clashing.length>=2&&<><p>Existing decisions stay in place until you change them.</p><button className="chip" onClick={()=>inputRef.current?.focus()}>Answer</button></>}
-      </details>}
       {!draft && !parked && shown.length === 0 && main && !busy && !approval && !review && !choice && !tools.proposals.length && (
         <div className="core-tools draft-examples">
           {[["What’s on today?"], ["What’s late?"], ["Find a note", "Find my notes about "]].map(([label, words = label!]) =>
diff --git a/jarvis-app/src/chat/ChatService.ts b/jarvis-app/src/chat/ChatService.ts
index 345a00b..fb8f021 100644
--- a/jarvis-app/src/chat/ChatService.ts
+++ b/jarvis-app/src/chat/ChatService.ts
@@ -135,6 +135,7 @@ export class ChatService {
     const saving = savingFor(this.store, this.ownerId), id = crypto.randomUUID();
     const said: Said = { data: full, saved: false };
     saving.set(id, said);
+    this.listeners.forEach(fn => fn());
     const write = this.store.create(this.ownerId, ENTITY_CHAT, full as unknown as ItemData, id).then((v) => { said.saved = true; return v; });
     write.catch(() => { saving.delete(id); this.listeners.forEach(fn => fn()); });
     await within(write, SAID_WAIT_MS, () => id);
diff --git a/jarvis-app/src/shared/viewport.ts b/jarvis-app/src/shared/viewport.ts
index 62603e4..9a53df3 100644
--- a/jarvis-app/src/shared/viewport.ts
+++ b/jarvis-app/src/shared/viewport.ts
@@ -80,6 +80,8 @@ export function trackVisualViewport(): () => void {
   };
   const write = () => {
     queued = false;
+    // KEYS UP: a field is focused, the page is not zoomed, and the band is shorter by more than a toolbar.
+    root.toggleAttribute("data-keys", typing() && (vv.scale ?? 1) < 1.02 && window.innerHeight - vv.height > 120);
     if (!typing()) {
       root.style.setProperty("--vv-h", window.innerHeight + "px");
       root.style.setProperty("--vv-top", "0px");
diff --git a/jarvis-app/src/styles/shell.css b/jarvis-app/src/styles/shell.css
index ff25786..23cbe42 100644
--- a/jarvis-app/src/styles/shell.css
+++ b/jarvis-app/src/styles/shell.css
@@ -186,3 +186,8 @@ html[data-accents] .core-hero.role-yellow { --role: var(--cat-yellow); }
 .quietHome #handled:has(> .secthead + .away-none:last-child) { display: none; }
 /* "Nothing changed" is said only when nothing at all stands under While You Were Away. */
 .away-none:not(.secthead + .away-none) { display: none; }
+
+/* KEYS UP: the conversation stands in what he can see (shared/viewport.ts), the bar at its top and the box on the keys. */
+html[data-keys] .app-shell.quiet-shell { top: var(--vv-top, 0px); height: var(--vv-h, var(--app-h)); }
+html[data-keys] .app-shell.quiet-shell > .shell-bar { top: var(--vv-top, 0px); }
+html[data-keys] .app-shell.quiet-shell .quietHome.inputbar { padding-bottom: var(--s-2); }
```

## The typing probe

Against a `DEMO=1` build served locally: `node type.cjs http://localhost:4173/ live`

```js
const { chromium } = require('playwright');
const URL = process.argv[2], TAG = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,200)));
  p.on('framenavigated', f => { if (f === p.mainFrame()) console.log('NAV', f.url()); });
  await p.goto(URL, { waitUntil: 'networkidle' });
  try { await p.click('text="Skip for now"', { timeout: 5000 }); } catch {}
  await p.waitForSelector('.chat-box', { timeout: 15000 });
  await p.waitForTimeout(2500);
  const box = p.locator('.chat-box');
  for (const q of ["What's on today?", "What's late?", "What's next?", "What should I do now?", "What's due today?"]) {
    await box.click(); await box.fill(q); await p.locator('.chat-send[aria-label="Send"]').click(); await p.waitForTimeout(1200);
  }
  await p.screenshot({ path: `probe/${TAG}-0-thread.png` });
  await p.evaluate(() => {
    const S = window.__S = [];
    const t0 = performance.now();
    const tick = () => {
      const page = document.querySelector('.app-scroll'), dock = document.querySelector('.chat-dock'), sum = document.querySelector('.chat-dock details > summary');
      const rows = [...document.querySelectorAll('.chat-row')]; const last = rows.at(-1);
      S.push({ t: Math.round(performance.now() - t0), top: Math.round(page.scrollTop), ch: page.clientHeight, sh: page.scrollHeight, dock: Math.round(dock.getBoundingClientRect().height), n: sum ? sum.textContent : '-', lastY: last ? Math.round(last.getBoundingClientRect().top) : null, len: document.querySelector('.chat-box').value.length });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.__LS = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__LS.push(+e.value.toFixed(4)))).observe({ type: 'layout-shift', buffered: false });
  });
  await box.click();
  const words = 'when does the team meeting with coach start and what plan about practice';
  for (const ch of words) { await p.keyboard.type(ch); await p.waitForTimeout(ch === ' ' ? 320 : 110); }
  await p.waitForTimeout(700);
  await p.screenshot({ path: `probe/${TAG}-1-typed.png` });
  const { S, LS } = await p.evaluate(() => ({ S: window.__S, LS: window.__LS }));
  // collapse to changes
  const ch = []; let prev = '';
  for (const s of S) { const k = [s.dock, s.n, s.lastY, s.ch].join('|'); if (k !== prev) { ch.push(s); prev = k; } }
  console.log('keystrokes', words.length, 'frames', S.length, 'visual states', ch.length, 'layout-shifts', LS.length, LS.reduce((a, b) => a + b, 0).toFixed(3));
  console.log('distinct counts in order:', ch.map(s => s.n).filter((x, i, a) => x !== a[i - 1]).join(' > '));
  let flips = 0; for (let i = 1; i < ch.length; i++) if (ch[i].lastY !== ch[i - 1].lastY) flips++;
  console.log('times the last message moved on screen:', flips);
  console.log(ch.slice(0, 30).map(s => JSON.stringify(s)).join('\n'));
  console.log('errors', errs);
  await b.close();
})();
```
