# Chat branch handoff for Alfred

The starting point for `astra/chat-brain-finish` was `331e0d6`, including main at `950ed78`. [Run 52467489711](https://github.com/davefisher813/jarvis-rebuild/actions/runs/52467489711) failed four app tests and skipped the production build.

## What changed

- `5a6f7e9` fixes the guard introduced in `9ca412b`. An ordinary draft can become the saved text under an interim transcript. The transcript can change or be cancelled without losing the draft. An earlier failed send stays in its own queue during dictation. Nothing arriving after a tap on Send is added to the recording.
- `e124022` restores the compatibility path removed by `9ca412b`. If the Room lacks the named posting function, the message goes to the same connection with one leading name and the same key. All seats on that older connection can read it. A refused name, a missing destination or a lost reply never causes that fallback. Long messages keep the selected route and distinct keys per part.
- `1a9e125` corrects the corpus expectation behind both Tuesday failures. Neither earlier commit changed recurrence. The existing rule in `paste/repeats.test.ts` includes today for untimed repeats. On 29 December, “every Tuesday” starts on 29 December while bare “Tuesday” after 5 AM means 5 January. Both corpus runs now check the saved weekly frequency as well as the due date and title. The zero-wrong-writes and 95% thresholds are unchanged.

## Evidence and handoff

The focused box, Room, recall, mobile and recurrence tests passed 218 of 218 in 18 files. A fixed-clock check in the chat confirmed that completing the task advanced it to 5 January with the model stub on and off. The model stub exercises the local reader and makes no live model call.

The [branch workflow](https://github.com/davefisher813/jarvis-rebuild/actions/workflows/ci.yml?query=branch%3Aastra%2Fchat-brain-finish) records the full app run including both 200-line corpus passes, the separate core run, production build and legal page check. Use the run for the branch tip. Alfred handles landing and verification at 430 points on the live app.
