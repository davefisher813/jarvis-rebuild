// A DRAFT THAT SURVIVES THE APP (the Logging Standard, rule 8, 2026-10-17:
// "No entry is ever lost. Drafts persist per keystroke; a killed app, a dead
// battery, or airplane mode loses nothing."). One tiny store, keyed per
// composer, written on every change and cleared by the save that spent it.
//
// Local only, and advisory: losing one costs a line of typing, never a
// record. Every key is versioned (laws.test.ts: stored shapes are versioned),
// and every read and write is wrapped, because a private window or blocked
// site data must leave the composer working, only without the net.

export interface DraftStore {
  read: () => string;
  write: (text: string) => void;
  clear: () => void;
}

function storage(): Storage | null {
  try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; }
}

// A DRAFT BELONGS TO THE ACCOUNT THAT TYPED IT (10/10 item 29, Astra: "Keep account data isolated in drafts, caches, files, search and
// logs."). Every draft here sat under one key for the whole phone and outlived a sign-out, so the next person to sign in opened New
// Task, or the capture box, onto the last person's words. The signed-in account is named once (the provider does it as it mounts) and
// every key is kept under it. With nobody signed in, the plain key is used, as before.
//
// A draft written before this, under the plain key, is taken up by the account signed in when it is next read: on his own phone that
// is the person who typed it, and rule 8 above ("No entry is ever lost") holds across the change. Signing out removes any plain-key
// draft still lying there, so it cannot be taken up by whoever signs in next. A draft already under an account's key stays on the
// phone for that account and is never read for another.
let owner: string | null = null;
const plainKeys = new Set<string>();

/** Names the signed-in account for every draft store. Null when nobody is signed in. */
export function setDraftOwner(id: string | null): void { owner = id || null; }

/** Sign-out: the drafts no account owns go, so the next person in does not inherit them. */
export function clearUnownedDrafts(): void {
  const s = storage();
  if (!s) return;
  for (const key of plainKeys) { try { s.removeItem(key); } catch { /* nothing to clear */ } }
  // Keys built at call time (a draft per project, per session) are found by their family.
  try {
    for (let i = s.length - 1; i >= 0; i--) {
      const k = s.key(i);
      if (k && !k.includes("::") && [...plainKeys].some((p) => k.startsWith(p.replace(/\.v\d+.*$/, "")))) s.removeItem(k);
    }
  } catch { /* nothing to clear */ }
}

const SEP = "::";
function keyNow(key: string, s: Storage): string {
  if (!owner) return key;
  const mine = `${key}${SEP}${owner}`;
  try {
    const old = s.getItem(key);
    if (old !== null) { if (s.getItem(mine) === null) s.setItem(mine, old); s.removeItem(key); }
  } catch { /* the plain key stays where it is and is cleared at sign-out */ }
  return mine;
}

/** The store behind one composer. `key` must carry its `.vN` suffix. */
export function draftStore(key: string): DraftStore {
  plainKeys.add(key);
  return {
    read: () => { try { const s = storage(); return s ? s.getItem(keyNow(key, s)) ?? "" : ""; } catch { return ""; } },
    write: (text) => {
      try {
        const s = storage();
        if (!s) return;
        const k = keyNow(key, s);
        if (text) s.setItem(k, text); else s.removeItem(k);
      } catch { /* private mode: the draft lives in the field alone */ }
    },
    clear: () => { try { const s = storage(); if (s) s.removeItem(keyNow(key, s)); } catch { /* nothing to clear */ } },
  };
}
