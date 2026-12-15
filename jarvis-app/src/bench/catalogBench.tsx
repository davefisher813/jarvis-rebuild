import { createRoot } from "react-dom/client";
import { NotesProvider } from "../data/NotesProvider";
import { SURFACES, isNamedState } from "../catalog/catalogSpec";
import { RENDERERS, type Renderer } from "./catalogRenderers";
import "../styles/jarvis-design-system.css";
import "../styles/uniformity.css";
import "../styles/components.css";
import "../styles/editor.css";
import "../styles/ruled.css";
import "../styles/hub.css";
import "../styles/glass-light.css";
import "../styles/glass-dark.css";
import "../kit/kit.css";

// THE CATALOG BENCH (dev only; driven by tools/catalog/render.mjs in a real browser). It renders ONE surface in ONE state, named by the address:
//   /catalog.html?surface=client.session&state=first-set&theme=dark
// A surface or a state the book (src/catalog/catalogSpec.ts) does not name is refused on the page, before anything draws: the third gate.
// Live surfaces are the real components through the real stores, seeded by ./catalogSeed; preview surfaces are the real new components in
// src/doors. Nothing here carries a design value of its own; the bench draws no chrome at all.

const q = new URLSearchParams(location.search);
const surfaceId = q.get("surface") ?? "";
const stateId = q.get("state") ?? "";
const theme = q.get("theme") === "light" ? "light" : "dark";
document.documentElement.dataset.theme = theme;

function Refused({ why }: { why: string }) {
  return <div className="cat-refused" data-catalog-refused={why} />;
}

function Bench() {
  const surface = SURFACES.find((s) => s.id === surfaceId);
  if (!surface) return <Refused why={`no surface "${surfaceId}" in the book`} />;
  if (!isNamedState(surface.id, stateId)) return <Refused why={`"${stateId}" is not a state the book names for ${surface.id}`} />;
  // The page has a surface id as a string; the bench has already refused one the book does not name.
  const render = (RENDERERS as Partial<Record<string, Renderer>>)[surface.id];
  if (!render) return <Refused why={`no renderer for ${surface.id}`} />;
  return (
    <div className="cat-stage" data-catalog-surface={surface.id} data-catalog-state={stateId}>
      {render(stateId)}
    </div>
  );
}

localStorage.clear();
createRoot(document.getElementById("root")!).render(
  <NotesProvider userId={`catalog-${surfaceId}-${stateId}`}>
    <Bench />
  </NotesProvider>,
);
