import { useRefreshing } from "../data/refreshing";

/** "Refreshing", over the list that stays up. It takes no room, so nothing under a finger moves when it comes or goes. */
export default function RefreshLine({ types }: { types: readonly string[] }) {
  return useRefreshing(types) ? <div className="refresh-line" role="status"><span>Refreshing</span></div> : null;
}
