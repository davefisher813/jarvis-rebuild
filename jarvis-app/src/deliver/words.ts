// HOW MANY THINGS NEED HIM, IN WORDS. One sentence, said the same on Needs You's opening line and in the handover (chat/HandoverLine.tsx):
// two places that count the same list never word it two ways.
export const COUNT = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
export const needsSays = (n: number): string => (n === 1 ? "One thing needs you." : (COUNT[n] ?? "More than twelve") + " things need you.");
