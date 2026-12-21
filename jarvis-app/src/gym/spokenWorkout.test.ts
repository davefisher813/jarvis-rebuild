import {expect,it} from "vitest";
import {spokenWorkout} from "./spokenWorkout";
const lifts=[{name:"Bench Press",unit:"lb"},{name:"Deadlift",unit:"kg"}];
it("maps whole spoken clauses to their own exercise and unit",()=>{
  expect(spokenWorkout("I did bench press two sets of eight at 135 pounds, then deadlift 82.5 kg for 5",lifts)).toMatchObject([
    {index:0,load:135,sets:2,reps:8,unit:"lb"},{index:1,load:82.5,reps:5,unit:"kg"}
  ]);
});
it.each(["bench press 100 kg for 8","100 for 8 and send a message","100 for 8 then fly 20 for 8","100 for 0","100 for 8?","tomorrow bench press 100 for 8","-10 for 8"])("rejects the whole report %s",line=>{
  expect(spokenWorkout(line,lifts,0)).toBeNull();
});
