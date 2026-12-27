// ONE FILE, AS A REVIEW PAGE HANDS IT TO THE AI. The pages that read a whole schedule or a whole program took pictures and nothing else, so a season sent as a PDF
// from the chat opened a page that said "Couldn't Open That Image" (found 26 December 2026, on the way to "pictures and files included in what it reads"). A
// picture goes the way it always did, with a small copy to show him; a PDF goes whole, to the model that reads one; a file of words goes as its words.
import { buildVisionMessage, type AIMessage } from "../ai/AIService";
import { show } from "../chat/pictures";
import { encodeImageForVision } from "../shared/imageEncode";
import { isPdf } from "./route";

export interface WholeFile { message: AIMessage; /** Only the chat's model takes a document (api/ai.ts). */ tier?: "chat"; /** A picture, to stand beside what was read off it. */ thumb?: string; /** A file of words: what it says, for a reader that needs no AI. */ words?: string }
/** What a pasted list is read up to on those same pages. */
const WORDS_MOST = 12_000;

/** Throws when it cannot be opened, or does not fit in one request. */
export async function readWhole(prompt: string, file: File): Promise<WholeFile> {
  const named = { name: file.name, mime: file.type, file };
  if (isPdf(file.type, file.name)) {
    const s = await show([named], null);
    if (s.missing.length) throw new Error("unreadable document");
    return { message: { role: "user", content: [...s.blocks, { type: "text", text: prompt }] }, tier: "chat" };
  }
  if (/^text\/|json|csv/.test(file.type) || /\.(?:txt|csv|tsv|md|ics|json)$/i.test(file.name)) {
    const words = (await file.text()).trim().slice(0, WORDS_MOST);
    if (!words) throw new Error("nothing in it");
    return { message: { role: "user", content: `${prompt}\n\nCONTENT:\n${words}` }, words };
  }
  const img = await encodeImageForVision(file);
  return { message: buildVisionMessage(prompt, img.data, img.mediaType), thumb: `data:${img.mediaType};base64,${img.data}` };
}
