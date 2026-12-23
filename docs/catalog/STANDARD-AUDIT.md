# The standard audit

Dave's order, 22 December 2026, through Alfred: "Done now means it passed the standard audit, not just the tests." "Standard things get built
without asking Dave. He gets asked only about taste, his picks, and his calls." "A short list is a failed list."

Run it on the real app at 390 by 844, light and dark, on every new build, before anyone calls that build done. Walk each line on every screen it
could apply to. A miss that is standard is built. A miss that is taste goes to him as a render. A new pattern met in the wild joins the list.

Where one of his own rulings and a standard disagree, his ruling wins and the line is not a gap: a delete always asks first; the day card moves
at all times; on a phone Return is a new line; a failure notice stays until it is closed.

## The list, and the app each one is learned from

### Dismissal and undo
1. Swipe a notice away: iOS Notification Center
2. Undo after an action: Gmail
3. Undo send: Gmail
4. Recently Deleted: Apple Photos
5. Drag a sheet down to close: Apple Maps
6. Warn before losing typed work: Apple Mail

### Lists

7. Swipe row actions: Apple Mail
8. Hold for a menu: iMessage
9. Pull to refresh: Apple Mail
10. Multi-select: Apple Photos
11. Drag to reorder: Todoist
12. Load more as you scroll: Instagram
13. Tap the status bar to go to the top: Safari

### Loading

14. Skeletons in the page's shape: Facebook
15. Show the change before the server answers: iMessage
16. Show saved content first, refresh behind: Gmail
17. Buttons cannot fire twice: Stripe Checkout

### Errors

18. Failed send stays, with a retry: iMessage
19. Error under the field: Stripe Checkout
20. Say the cause and next step: Slack

### Empty states

21. Explain and offer the first action: Notion
22. No match offers "create it": Notion

### Forms and keyboard

23. The right keypad per field: Apple Contacts
24. Password autofill: Safari
25. The keyboard never covers the field: iMessage
26. Drafts kept in place: iMessage
27. Plain-word dates: Todoist

### Navigation and back

28. Edge swipe back: Apple Settings
29. Scroll place kept: Safari
30. One clear back and title: Apple Settings
31. Drawer follows the finger: ChatGPT
32. Links open the exact item: Slack

### Motion

33. Motion you can interrupt: iOS Home Screen
34. Reduce Motion respected: iOS
35. Light haptic on completion: Apple Reminders

### Text and touch

36. 44pt targets: Apple's own guideline, seen in Settings
37. Larger text reflows: Apple Mail
38. Links and phone numbers detected: iMessage

### Time and data truth

39. "Today" and "Yesterday", not raw dates: Apple Mail
40. Last updated time: Apple Mail
41. Same number on every screen: Apple Health
42. Time zone aware events: Google Calendar

### Notifications and badges

43. Badge equals what is waiting: Apple Mail
44. Act from the alert: iMessage
45. Snooze: Gmail

### Settings

46. Changes apply at once: Apple Settings
47. Search settings: Apple Settings

### Search

48. Results while typing: Spotlight
49. Recent searches: Google Maps
50. Matches highlighted: Slack

### Accessibility

51. Every control named: Apple Settings
52. New messages announced: iMessage
53. Never colour alone: Apple Calendar

### Offline

54. Opens and edits offline: Apple Notes
55. Queued work visible: WhatsApp

### Chat and AI

56. Streaming answers: ChatGPT
57. Stop: ChatGPT
58. Copy, edit, regenerate: ChatGPT
59. Jump to latest: WhatsApp
60. Search past chats: Claude
61. Sources you can open: Perplexity

## The first audit, build 0413597b, and where each gap stands

| Gap | State |
|---|---|
| A thinking mark at once; Stop; copy, edit, try again; tappable links; a held reading place and the way to the latest | Built 23 December |
| A held row fired what was under the finger | Built 23 December |
| Sheets drag down to close; swipe back from the left edge; the sidebar swipes closed | Built 23 December |
| The chat lost its place when he came back from a page | Built 23 December |
| Pages never opened went blank with no signal | Built 23 December: every page is fetched once the app is quiet, and three builds are kept (it kept less than one) |
| Search showed nothing while typing, needed the exact phrase and forgave no slip | Built 23 December |
| The two agents' conversations were three taps deep | Built 23 December: HAiGEN and Your Agents on the main screen |
| Switches that did nothing; raw dates in Related Records; the third starter line cut off; two lists of accounts with one name | Built 23 December |
| The link box in a note was the browser's own | Built 23 December |
| Answers arriving word by word | Open: an answer is checked for a false "done" before it is shown, so it cannot be shown as it is written |
| The browser's own Back leaves the app | Built with the redesign, 23 December (`shared/useBrowserBack.ts`) |
| Pull to refresh outside Email; row swipes on Schedule and Contacts | Built with the redesign, 23 December |
| Two back buttons under Brain and Settings; the mark on a Needs You row looks ticked | Built with the redesign: one back, and the task mark is a list |
| Pause on the day card is 26 points | Gone from the day as it opens: plain lines have no Pause. The frozen guide keeps its own |
