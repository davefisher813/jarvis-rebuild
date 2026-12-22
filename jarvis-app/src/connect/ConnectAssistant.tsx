import { kindMark } from "../shared/anatomy";
import { useEffect, useState } from "react";
import { CoreLine, CorePage, CoreSection } from "../core/CorePage";
import { supabase } from "../auth/supabaseClient";
import { addManualAssistant, agentHub, connectWithKey, type HubAgent, type RpcClient } from "../hub/hubClient";
import { agentKeyHash, makeAgentKey } from "../hub/agentKey";
import { platformOf } from "./connectRoute";

// THE CONSENT PAGE OF THE CONNECTOR DOOR (substrate/gateway/oauth.ts). Claude or ChatGPT sends Dave here once, from its own
// connector settings. He picks which of his assistants it will be; his device makes that assistant a new key exactly as the Hub's
// Connect With a Key does (only the hash goes to the database), and the key is handed to HAiGEN's sign-in once, sealed into a
// five-minute code only the asking platform can open. He never sees, copies or pastes it. Drawn with the stack's own parts.

type Asked = { client_id: string; redirect_uri: string; state: string; code_challenge: string; code_challenge_method: string };

function askedOf(search: string): Asked {
  const q = new URLSearchParams(search);
  return {
    client_id: q.get("client_id") ?? "", redirect_uri: q.get("redirect_uri") ?? "", state: q.get("state") ?? "",
    code_challenge: q.get("code_challenge") ?? "", code_challenge_method: q.get("code_challenge_method") ?? "S256",
  };
}

async function post(path: string, body: unknown): Promise<{ ok: boolean; data: Record<string, unknown> }> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { ok: r.ok, data: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return { ok: false, data: {} };
  }
}

export default function ConnectAssistant({ client: given, search, go }: {
  /** The session's client; a test passes a fake. */
  client?: RpcClient | null;
  search?: string;
  /** Where the browser goes when it is done; a test passes a spy. */
  go?: (href: string) => void;
}) {
  const client = given === undefined ? supabase : given;
  const asked = askedOf(search ?? (typeof window === "undefined" ? "" : window.location.search));
  const leave = go ?? ((href: string) => window.location.replace(href));
  const [platform, setPlatform] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [agents, setAgents] = useState<HubAgent[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    void post("/oauth/describe", { client_id: asked.client_id, redirect_uri: asked.redirect_uri }).then(({ ok, data }) => {
      if (!on) return;
      if (!ok) { setBad(typeof data.error_description === "string" ? data.error_description : "This connection request isn't valid."); return; }
      setPlatform(platformOf(String(data.redirect_host ?? ""), typeof data.client_name === "string" ? data.client_name : null));
    });
    if (client) {
      void agentHub(client).then((r) => {
        if (!on) return;
        if (!r.ok) { setProblem("Couldn't Reach HAiGEN · Try Again"); setAgents([]); return; }
        setAgents(r.value.agents.filter((a) => a.status !== "revoked"));
      });
    } else {
      setAgents([]);
    }
    return () => { on = false; };
  }, [client]); // The request is read once, from the address.

  const allow = async () => {
    if (!client || !picked || busy) return;
    setBusy(true); setProblem(null);
    let id = picked;
    if (id === "new") {
      const made = await addManualAssistant(client, platform ?? "Assistant");
      if (!made.ok) { setBusy(false); setProblem("Couldn't Add the Assistant · Try Again"); return; }
      id = made.value.connection_id;
    }
    const key = makeAgentKey();
    const set = await connectWithKey(client, id, await agentKeyHash(key));
    if (!set.ok) { setBusy(false); setProblem("Couldn't Make Its Key · Try Again"); return; }
    const { ok, data } = await post("/oauth/code", { ...asked, key });
    if (!ok || typeof data.redirect !== "string") { setBusy(false); setProblem("Couldn't Finish Connecting · Try Again"); return; }
    leave(data.redirect);
  };

  const notNow = async () => {
    if (busy) return;
    setBusy(true);
    const { ok, data } = await post("/oauth/code", { ...asked, deny: true });
    if (ok && typeof data.redirect === "string") { leave(data.redirect); return; }
    setBusy(false);
  };

  if (bad) {
    return <CorePage kicker="Connect" title="Can't Connect" lead={bad} />;
  }
  const who = platform ?? "This App";
  return (
    <CorePage kicker="Connect" title={`Connect ${who}`}
      lead={`Pick the assistant ${who} will be · It gets a new key, and its old one stops working`}>
      <CoreSection title="Which Assistant">
        {agents === null && <CoreLine mark={null} title="Loading" />}
        {agents?.map((a) => (
          <CoreLine key={a.connection_id} mark={kindMark("assistant")} title={a.display_name} facts={[picked === a.connection_id ? "Picked" : null]}
            onOpen={() => setPicked(a.connection_id)} label={`Pick ${a.display_name}`} />
        ))}
        {agents !== null && (
          <CoreLine mark={kindMark("assistant")} title={`A New Assistant, ${who}`} facts={[picked === "new" ? "Picked" : null]} onOpen={() => setPicked("new")} label="Pick a new assistant" />
        )}
        {problem && <CoreLine mark={null} title={problem} tone="late" />}
      </CoreSection>
      <div className="pad-x connect-acts">
        <button type="button" className="btn btn-primary btn-block" disabled={!picked || busy || !platform} onClick={() => void allow()}>
          {busy ? "Connecting" : "Allow"}
        </button>
        <button type="button" className="btn btn-block" disabled={busy} onClick={() => void notNow()}>Not Now</button>
      </div>
    </CorePage>
  );
}
