// AN ORDER BY ITS SHAPE (2 January 2027; deterministic.ts, orderByShape). Of 168 plain jobs, 13 were held with the AI off because their verb was on no list ("restock the first aid
// kit") and two were waved off with "Got it" ("map out the spring season"). The second list is what opens the same way and is no order: read as one, each would have been filed.
import { describe, expect, it } from "vitest";
import { orderByShape, sureTask } from "./deterministic";

describe("told to do it, whatever the verb", () => {
  it.each(["restock the first aid kit", "lease the cage for winter", "map out the spring season", "track down the missing helmet", "triple check the field times", "dig up the sprinkler line", "circle back with the sponsor", "volunteer at the food bank",
    "notarize the title", "winterize the sprinklers", "shred the old bank statements", "pressure wash the bleachers", "coach the 9U tryout", "laminate the lineup cards"])("%s", (t) => { expect(sureTask(t)).toBe(true); });
  it.each(["clear my calendar tomorrow", "restore the note I just deleted", "scrap the old roster", "cross the plumber off my list", "uncheck the report", "nudge the parent meeting to the 14th", "pin the camp ideas note", "food for the party Friday", "due for a visit",
    "finished the report", "missing the bus", "needs a ride home", "the van is making a noise", "love the new jerseys", "happy new year", "fyi the bus leaves from the north lot", "wait a minute", "leave in an hour", "meet on the second floor", "trash every Tuesday night",
    "lunch with the team", "got the permit", "left the keys at the gym", "what about the van", "is the field open", "Kim has the keys", "practice at the north field", "hold the cage for me?"])("is no order by its shape: %s", (t) => { expect(orderByShape(t)).toBe(false); });
});
