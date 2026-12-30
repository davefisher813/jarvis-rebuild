# The menu's order, 26 December 2026

Dave's picture of 26 December showed Communications and Finances, which open one page each and show no arrow, above Health & Wellness and
Your Life, which unfold. His rule (25 December, 8:47 PM, through Alfred): "Doors with a dropdown go up top as a group ... Doors with no
dropdown go to the bottom: Communications and Finances."

Live on build `a2e231b` (the change itself is `f9becff8`):
1. AI Hub
2. My Day, with the Needs You count on the door
3. Health & Wellness
4. Your Life, with Work leading his areas
5. Communications
6. Finances
7. Settings, the gear only

No door for the conversation. All seven are still there under their names.

## The pictures
The real app, built from the commit that is live, at 430 wide, with the demo account's things in it.
- `menu-light.png`, `menu-dark.png`: the menu as it opens.
- `menu-your-life-light.png`, `menu-your-life-dark.png`: Your Life unfolded, Work first.

## How it was checked
- Read off the page in the browser, light and dark: the four doors that unfold each show an arrow and stand above the two that do not; My Day
  shows its count; no sideways scroll; no errors.
- The live site answers build `a2e231b`, its signed-out page opens at 430 with no errors, and the menu's code in the live bundle holds the
  doors in this order with Work first.
- Full suite on the change: 15,916 passed, none failed; the build passed. `shell/form.test.tsx` holds the order and the rule.

Not seen: his own menu with his own areas. P1 cannot sign in as him. This is Chromium, not his iPhone.

Not built: the team's answer to his second question (Email inside My Day, Finances inside Your Life). It takes two named doors off the menu,
and Duet put it to him for his yes.
