// A MESSAGE AS A PICTURE (Dave, 26 December 2026: "Share or export the message as text or a picture"). Drawn on the phone from the words
// alone, in the page's own colours and type: who said it, when, and the message. Nothing else of the conversation is in it.
export interface PictureLook { bg: string; ink: string; quiet: string; font: string }

export function lookOf(el: Element | null): PictureLook {
  const fallback: PictureLook = { bg: "#FFFFFF", ink: "#101010", quiet: "#6B6B6B", font: "Poppins, system-ui, sans-serif" };
  if (!el || typeof getComputedStyle === "undefined") return fallback;
  const page = getComputedStyle(document.documentElement), own = getComputedStyle(el);
  const v = (name: string, or: string) => page.getPropertyValue(name).trim() || or;
  return { bg: v("--bg", fallback.bg), ink: v("--tx-1", fallback.ink), quiet: v("--tx-3", fallback.quiet), font: own.fontFamily || fallback.font };
}

/** The words, broken to the width: a long word is cut rather than run off the picture. */
export function wrapLines(text: string, fits: (s: string) => boolean): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      const next = line ? line + " " + w : w;
      if (fits(next)) { line = next; continue; }
      if (line) out.push(line);
      while (!fits(w) && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && !fits(w.slice(0, n))) n--;
        out.push(w.slice(0, n));
        w = w.slice(n);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

export async function messagePicture(who: string, when: string, text: string, look: PictureLook): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const W = 1080, PAD = 72, SIZE = 40, LEAD = 58, HEAD = 30;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try { await document.fonts?.ready; } catch { /* the fallback face is used */ }
  ctx.font = `${SIZE}px ${look.font}`;
  const lines = wrapLines(text, (s) => ctx.measureText(s).width <= W - PAD * 2).slice(0, 400);
  canvas.width = W;
  canvas.height = PAD + HEAD + 36 + lines.length * LEAD + PAD;
  ctx.fillStyle = look.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = "top";
  ctx.fillStyle = look.quiet;
  ctx.font = `600 ${HEAD}px ${look.font}`;
  ctx.fillText(when ? `${who} · ${when}` : who, PAD, PAD);
  ctx.fillStyle = look.ink;
  ctx.font = `${SIZE}px ${look.font}`;
  lines.forEach((l, i) => ctx.fillText(l, PAD, PAD + HEAD + 36 + i * LEAD));
  return await new Promise((done) => canvas.toBlob((b) => done(b), "image/png"));
}
