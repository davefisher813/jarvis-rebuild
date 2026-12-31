// KNOWN TO BE WRONG TODAY (31 December 2026): the lines of the stress bench that HAiGEN does not get right yet, by id and by how the AI stood. They run in every build and
// do not fail it. Fix one and take it out, and from then on it can never break again. Nothing is ever added here to make a build pass: a line that was right and is
// wrong now is a line that was broken. STRESS_STRICT=1 names the ones that are right now.
export const OPEN = new Set<string>([
  // Lists, several things in one line, follow-ups and corrections.
  "A01 unreachable", // seven plain lines: not saved
  "A02 off", "A02 unreachable", // seven lines with dashes: not saved
  "A03 off", "A03 unreachable", // seven lines with round bullets: not saved
  "A04 off", "A04 unreachable", // seven numbered lines: not saved
  "A05 off", "A05 unreachable", // seven lines numbered 1): not saved
  "A06 off", "A06 unreachable", // seven open checkboxes: not saved
  "A07 unreachable", // a To Do heading over seven lines: not saved
  "A08 off", "A08 unreachable", // a heading with a day over a list: not saved
  "A09 unreachable", // blank lines between the items: not saved
  "A10 unreachable", // typed 'add these to my tasks:' then pasted: not saved
  "A11 unreachable", // seven in one line with commas: not saved
  "A12 off", "A12 unreachable", // a list where one item is done already: not saved
  "A13 unreachable", // tasks and events together: not saved
  "A14 unreachable", // tasks with days due: not saved
  "A15 off", "A15 unreachable", // an item that is on the list already: wrong write
  "A16 off", "A16 unreachable", // the same item twice in the paste: wrong write
  "A17 off", "A17 unreachable", // twenty-five items: not saved
  "A18 off", "A18 unreachable", // a shopping list with amounts: not saved
  "A21 unreachable", // a pasted list, then a typed yes: not saved
  "A22 off", "A22 unreachable", // a pasted list, then 'add them all': wrong write
  "A23 off", "A23 unreachable", // the seven-item mixed list, no verbs on some: not saved
  "A24 off", "A24 unreachable", // a list with a detail under one item: not saved
  "A25 off", "A25 unreachable", // a schedule with a heading for the day: wrong write
  "A26 off", "A26 unreachable", // a list pasted twice by mistake: wrong write
  "A27 off", "A27 unreachable", // a list under 'Reminders:' with times: wrong write
  "A28 unreachable", // seven lines while the AI can't be reached, then Save as Task: claimed, not saved
  "B01 off", "B01 unreachable", // typed three lines: claimed, not saved
  "B02 off", "B02 unreachable", // typed seven dashes: not saved
  "B07 off", "B07 unreachable", // typed heading for the day over lines: not saved
  "B08 off", "B08 unreachable", // groceries: a, b, c: not saved
  "B10 off", "B10 unreachable", // typed numbered in one line: wrong write
  "B11 on", // typed three lines while the AI is on and answers nothing: wrong write
  "C05 off", "C05 unreachable", // a question and a task: not saved
  "C09 off", "C09 unreachable", // talk around the one thing that matters: not saved
  "C11 off", "C11 unreachable", // somebody else's job: not saved
  "C15 off", "C15 unreachable", // three in a chain, then a task for the day after: claimed, not saved
  "D01 on", // six offered by the AI, then "Add them all": wrong write
  "D03 on", // six offered by the AI, then "add all": wrong write
  "D06 on", // six offered by the AI, then "add all six": wrong write
  "D10 on", // six offered by the AI, then "save them all": wrong write
  "D11 on", // six offered by the AI, then "put them all on my list": wrong write
  "D17 on", // two offered, then 'separate tasks': wrong write
  "D19 on", // two offered, then 'as two tasks': wrong write
  "D20 on", // two offered, then 'one task': wrong write
  "D21 off", "D21 unreachable", // one line with two things, then 'separate tasks': wrong write
  "D22 off", "D22 unreachable", // one line with two things, then 'make those separate tasks': wrong write
  "D23 off", "D23 unreachable", // an event, then its time, then its place: change not made
  "D28 off", "D28 unreachable", // three tasks, then 'all of those by Monday': change not made
  "D37 off", "D37 unreachable", // same again for another day: not saved
  "D39 off", "D39 unreachable", // adds to a note over three turns: wrong write
  "D44 off", "D44 unreachable", // 'add them all' with nothing shown: wrong write
  "D45 off", "D45 unreachable", // 'separate tasks' with nothing shown: wrong write
  "E03 off", "E03 unreachable", // undo one of three by name: wrong write
  "E05 off", "E05 unreachable", // wrong name: wrong write
  "E06 off", "E06 unreachable", // wrong kind: it was a note: wrong write
  "E07 off", "E07 unreachable", // wrong kind: it was a task: wrong write
  "E13 off", "E13 unreachable", // changes mind on everything: wrong write
  "E14 off", "E14 unreachable", // corrects a spelling: wrong write
  "E16 off", "E16 unreachable", // corrects an older thing, not the last: change not made
  "E17 off", "E17 unreachable", // undo by name of an older one: wrong write
  "E20 off", "E20 unreachable", // undo, then 'put it back': not saved
  "E21 off", "E21 unreachable", // 'not that one, the other one': change not made
  "F04 off", "F04 unreachable", // a fact about Jesse: wrong write
  // No signal, clocks changing, and an AI that gets it wrong.
  "K09 off", // says the same expense twice: wrong write
  "Q10 off", "Q10 on", // three things, the app is killed after the first, then opened: claimed, not saved
  "Q11 off", "Q11 on", // three things, the app is killed while the plan is written, then opened: claimed, not saved
  "Q13 off", "Q13 on", // seven approved, the app is killed after three, then opened: not saved
  "T10 off", // a night game that ends after midnight: wrong words
  "T11 off", // clocks go forward: an hour that isn't there: wrong write
  "T12 off", // clocks go forward: in 3 hours at 11:30 PM: wrong write
  "T13 off", // clocks go back: in 3 hours at 11:30 PM: wrong write
  "T23 off", "T23 on", // an hour that has gone by today: wrong write
  "X02 on", // the AI asks for one task twice: wrong write
  "X03 on", // the AI leaves two of seven out and says all seven: wrong words
  "X07 on", // 'yes add them' after six, the AI adds all six: not saved
  // The lists of December 29.
  "W01 off", "W01 unreachable", // both lists, the question, and add them all: wrong write
  "W03 off", "W03 unreachable", // one list, and add them all: wrong write
  "W04 off", "W04 unreachable", // one list, approved: wrong write
  "W05 off", "W05 unreachable", // add them all with nothing to point at: wrong write
  // Said beside a date put right. None of these is one, and each is wrong all the same.
  "P03 off", "P03 unreachable", // until Friday, about him: wrong write
  "P08 off", "P08 unreachable", // wrong something else: wrong write
  "U21 off", "U21 unreachable", // Friday works for me: wrong write
]);
