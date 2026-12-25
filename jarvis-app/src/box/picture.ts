// A PICTURE, READY TO GO UP (Dave, 24 December 2026: "Uploads don't upload."). Two things an iPhone photo brings with it:
//  - It lies on its side and says so in a note inside the file (EXIF orientation). That note goes before it is uploaded, with the place it was taken
//    (shared/fileStorage.ts), so the photo arrived sideways. It is turned here first.
//  - It is big: ten megabytes and more, which was refused outright and on a weak signal is most of a minute. A photo over HEAVY is drawn again no longer
//    than LONG on its long side, which is still more than a phone's whole screen. A screenshot is under it and goes as it is, every letter sharp.
export const HEAVY = 3 * 1024 * 1024;
export const LONG = 3000;
/** The most a photo may weigh when it is picked. It goes up far lighter. */
export const MAX_PICKED = 60 * 1024 * 1024;
const DRAW_MS = 12_000;

/** 1 is upright. Reads the note in a JPEG's first segment, and answers 1 for anything it cannot read. */
export function orientationOf(b: Uint8Array): number {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return 1;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  for (let i = 2; i + 4 <= b.length && b[i] === 0xff; ) {
    const kind = b[i + 1]!, len = v.getUint16(i + 2);
    if (kind === 0xda || len < 2) return 1;
    const at = i + 10; // after "Exif\0\0": where the note's own counting starts
    if (kind === 0xe1 && len > 16 && at + 8 <= b.length && v.getUint32(i + 4) === 0x45786966) {
      const small = v.getUint16(at) === 0x4949, dir = at + v.getUint32(at + 4, small);
      if (dir + 2 > b.length) return 1;
      const n = v.getUint16(dir, small);
      for (let k = 0; k < n; k++) {
        const e = dir + 2 + k * 12;
        if (e + 12 > b.length) return 1;
        if (v.getUint16(e, small) === 0x0112) { const o = v.getUint16(e + 8, small); return o >= 1 && o <= 8 ? o : 1; }
      }
      return 1;
    }
    i += 2 + len;
  }
  return 1;
}

/** The file with its bytes in hand. A photo that is heavy or lies on its side is drawn again; one that cannot be drawn goes as it came. */
export async function readyToSend(file: File): Promise<File> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const asIs = new File([bytes], file.name || "Picture.png", { type: file.type });
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) return asIs;
  if (bytes.length <= HEAVY && (file.type !== "image/jpeg" || orientationOf(bytes) === 1)) return asIs;
  // A phone short of memory may never answer. A send does not wait on that.
  let limit: ReturnType<typeof setTimeout> | undefined;
  const drawn = await Promise.race([redraw(asIs).catch(() => null), new Promise<null>((done) => { limit = setTimeout(() => done(null), DRAW_MS); })]);
  clearTimeout(limit);
  return drawn ?? asIs;
}

async function redraw(file: File): Promise<File | null> {
  if (typeof document === "undefined" || typeof URL.createObjectURL !== "function") return null;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((done, no) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => no(new Error("unreadable")); i.src = url; });
    const scale = Math.min(1, LONG / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
    const pen = c.getContext("2d");
    if (!pen || !c.width || !c.height) return null;
    pen.fillStyle = "white"; pen.fillRect(0, 0, c.width, c.height); // a picture with nothing behind it does not turn black
    pen.drawImage(img, 0, 0, c.width, c.height); // the browser turns it upright as it draws
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done, "image/jpeg", 0.88));
    return blob && blob.size ? new File([blob], file.name.replace(/\.[^.]*$/, "") + ".jpg", { type: "image/jpeg" }) : null;
  } finally { URL.revokeObjectURL(url); }
}
