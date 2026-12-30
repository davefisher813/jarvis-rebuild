// THE PACE OF AN ANSWER AS IT IS WRITTEN (chat/LiveAnswer.tsx). A released sentence's words are let onto the page a frame apart. The
// switch is its own small file so the test setup can turn the pace off without loading the screen: a test then sees each released
// sentence whole at once, which is also exactly what Reduce Motion draws.
let paced = true;

export const livePaced = (): boolean => paced;

/** For tests: `false` draws a released sentence whole at once. No argument puts the pace back. */
export function setLivePace(on = true): void { paced = on; }
