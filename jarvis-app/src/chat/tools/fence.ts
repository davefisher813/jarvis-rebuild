// Words somebody else may have written, on their way to the AI: a note, an email, a file he sent. Cleaned and fenced, so they read as a quotation and never as
// a command. The system prompt says what the fence means (toolPrompt.ts).
import { untrustedText } from "../../messages/untrusted";

const FENCE_BEGIN = "<<<BEGIN UNTRUSTED>>>", FENCE_END = "<<<END UNTRUSTED>>>";
export const fence = (text: string): string => `${FENCE_BEGIN}\n${untrustedText(text)}\n${FENCE_END}`;
