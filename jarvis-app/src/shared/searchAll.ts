// SEARCH IN THIS PAGE, THEN EVERYTHING (M054, "Header > Search in area > Expand to all"). A page's own search field offers the wider one; the
// shell answers, because only it can bring the conversation up.
let answer: ((words: string) => void) | null = null;
export const answerSearchAll = (fn: (words: string) => void) => { answer = fn; return () => { if (answer === fn) answer = null; }; };
export const searchAll = (words: string) => { if (words.trim()) answer?.(words.trim()); };
