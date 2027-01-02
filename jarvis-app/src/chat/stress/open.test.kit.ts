// KNOWN TO BE WRONG TODAY (31 December 2026): the lines of the stress bench that HAiGEN does not get right yet, by id and by how the AI stood. They run in every build and
// do not fail it. Fix one and take it out, and from then on it can never break again. Nothing is ever added here to make a build pass: a line that was right and is
// wrong now is a line that was broken. STRESS_STRICT=1 names the ones that are right now.
export const OPEN = new Set<string>([
]);
