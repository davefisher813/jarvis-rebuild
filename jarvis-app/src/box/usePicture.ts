import { useEffect, useState } from "react";
import { fileOf, type BoxFile } from "./keep";

/** The picture itself, from this phone, while it is in the box or on its way. Null for anything else, and once the phone has let go of it. */
export function usePicture(f: Pick<BoxFile, "id" | "name" | "mime"> | null): string | null {
  const [src, setSrc] = useState<string | null>(null);
  const id = f && /^image\//.test(f.mime) ? f.id : null;
  useEffect(() => {
    if (!id || !f) return;
    let url: string | null = null, on = true;
    void fileOf({ ...f, bytes: 0 }).then((b) => { if (b && on && typeof URL.createObjectURL === "function") { url = URL.createObjectURL(b); setSrc(url); } });
    return () => { on = false; if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return src;
}
