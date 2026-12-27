// "DO THE DISHES" IS A THING TO DO, AND "DO THE KIDS HAVE PRACTICE" ASKS (26 December 2026). They open on the same word, so every reader that tells
// a question from an order took the dishes for a question and went looking for them on the calendar. This is the one place that tells them apart.
const ASKED_OF = /^do\s+(?:i|you|we|they|it|that|this|those|these|me|us|he|she|people|any\w*|all|every\w*|most|both|your|not|n['\u2019]?t|something|nothing|what\w*|so|better|well|good|ok(?:ay)?)\b/i;
/** Somebody or something that does: "do the parents NEED forms". Not "do a run", where it is the thing itself. */
const THEY_DO = /^do\s+(?:\S+\s+){1,5}?(?<!\b(?:and|or|to|then|an?|the|my|our|some|for|of|more)\s)(?:have|need|want|know|get|start|end|open|close|like|play|meet|come|go|work|owe|cost|last|count|matter|expire|repeat|run|live|still|usually|ever|take|pay|use|eat|sell|carry|deliver|accept)\b/i;
export function doThis(line: string): boolean {
  const t = line.trim(), own = t.replace(/\s+(?:before|after|when|while|until|once|if|so|because|and)\s.*$/i, "");
  return /^do\s+\S/i.test(t) && !/\?\s*$/.test(t) && !ASKED_OF.test(t) && !THEY_DO.test(own);
}
