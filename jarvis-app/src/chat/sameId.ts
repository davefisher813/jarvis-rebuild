// THE SAME THING ALWAYS GETS THE SAME ID (26 December 2026). What a line of his makes is made under ids that come from that line: its own id
// and a number. The app may close after a task is saved and before the conversation says so, two devices may pick the line up at once, a
// connection may drop with the answer on its way. Whoever does it again asks for the same ids, the database says they are there already,
// and that is taken as done. Nothing he said is ever made twice, and nothing is dropped for fear of it.
export async function idsFrom(seed: string, count: number): Promise<string[]> {
  return Promise.all(Array.from({ length: count }, async (_, i) => {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${seed}#${i}`))).slice(0, 16);
    // A version 8 UUID: the shape the table asks for, with bytes of our own making.
    h[6] = (h[6]! & 0x0f) | 0x80;
    h[8] = (h[8]! & 0x3f) | 0x80;
    const x = Array.from(h, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
  }));
}
