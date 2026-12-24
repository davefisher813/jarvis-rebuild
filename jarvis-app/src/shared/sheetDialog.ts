// A SHEET IS A DIALOG, AND SAYS SO (10/10 item 22, Astra: "VoiceOver and keyboard ... no focus trap"). Eighty-six places open a sheet
// (`.sheet-scrim` with its card inside) and twenty-two of them told a screen reader what it was. To the rest VoiceOver read the sheet as
// more of the page, and went on reading the page under it. One place does it for all of them, the ones not written yet included: a
// sheet's card with no role of its own is given the dialog's, marked modal, and named by its own title. A sheet that already says what
// it is is left exactly as written.
const TITLE = ".sheet-bar-title, .opt-title, .sheet-title, h2, h1";

/** The card of one scrim, named. Pure over the DOM it is handed; returns whether it changed anything. */
export function nameSheet(scrim: Element): boolean {
  const card = scrim.querySelector(":scope > .card, :scope > [class*='sheet']") ?? scrim.firstElementChild;
  if (!card || scrim.querySelector("[role='dialog'], [role='alertdialog']") || card.getAttribute("role")) return false;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-modal", "true");
  const title = card.querySelector(TITLE)?.textContent?.replace(/\s+/g, " ").trim();
  if (title && !card.getAttribute("aria-label") && !card.getAttribute("aria-labelledby")) card.setAttribute("aria-label", title);
  return true;
}

/** Watch for sheets from now on. Returns the way to stop. Sheets are portalled to the body, so that is where it looks. */
export function watchSheets(doc: Document = document): () => void {
  const scan = (root: ParentNode) => { root.querySelectorAll(".sheet-scrim").forEach(nameSheet); };
  scan(doc);
  const seen = new MutationObserver((changes) => {
    for (const c of changes) c.addedNodes.forEach((n) => {
      if (!(n instanceof Element)) return;
      if (n.matches(".sheet-scrim")) nameSheet(n); else scan(n);
    });
  });
  seen.observe(doc.body, { childList: true, subtree: true });
  return () => seen.disconnect();
}
