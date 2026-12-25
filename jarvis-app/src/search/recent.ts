// WHAT HE LOOKED FOR LATELY (the standard audit's 49; Google Maps). The last few searches that led somewhere, one tap from being run again.
// They are his words, so the record names whose they are: another account on this phone reads none of it, and signing out clears it
// (settings/clearLocalData.ts names the key).
const KEY = "jarvis.recent-searches";
const RECENT_SHOWN = 4;

export function recentSearches(owner: string): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "null") as { owner?: unknown; words?: unknown } | null;
    return kept?.owner === owner && Array.isArray(kept.words) ? kept.words.filter((w): w is string => typeof w === "string").slice(0, RECENT_SHOWN) : [];
  } catch { return []; }
}

export function keepSearch(owner: string, words: string): void {
  const said = words.trim();
  if (said.length < 2) return;
  const rest = recentSearches(owner).filter((w) => w.toLowerCase() !== said.toLowerCase());
  try { localStorage.setItem(KEY, JSON.stringify({ owner, words: [said, ...rest].slice(0, RECENT_SHOWN) })); } catch { /* it is only a shortcut */ }
}

export function clearSearches(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing kept */ }
}
