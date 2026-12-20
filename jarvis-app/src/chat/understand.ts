// Conversation catalog, Dec 20. A whole turn can have zero, one or several
// effects. A shortcut can consume a single, unambiguous turn only.
export function understand(text: string) {
  const multiple = /[;\n]|\b(?:and|then|also|plus|afterwards|followed by)\b|[&]|[.!?,]\s+(?=(?:please |can you )?(?:add|move|send|call|text|remind|mark|complete|delete|cancel|log|tell|pay|email|book|schedule|put|save|record)\b)/i.test(text.replace(/^(?:haigen|jarvis),\s*/i, ""));
  const uncertain = /^(?:(?:ok(?:ay)?|yes|yeah|actually|wait|instead|finish|maybe|if|unless)\b|["“])|\b(?:don['’]t|do not|except|unless|instead of)\b/i.test(text);
  return { handoff: multiple || uncertain };
}

export function exactTask(query: string, target: string) {
  const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  return normalize(query) === normalize(target);
}
