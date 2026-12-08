# Design: "Quiet page"

The reader is 12 or 13 and loses focus fast. Every screen shows one thing to do.

## Page
- Flat warm page `#faf8f3`, ink text `#1b1a18`, hairline rules `#e2ddd1`. No background pattern.
- One accent: torch yellow `#ffcf33`, used for the single primary button on a screen and the current step. Green and red only mean right and wrong. Blue only for links.
- Type: Bricolage Grotesque for headings, Atkinson Hyperlegible for everything else. Space Mono only for the small step kicker ("Key idea 2 of 6").
- Corners 6 to 8 px. No offset shadows, no heavy outlines, no stamps, no rotated elements, no uppercase label tags.

## Modules are paged
- A module is a sequence of pages: one activity, one key idea or one question per page, then a summary.
- The segmented bar at the top shows every page, grouped as Try it, Key ideas, Questions. Green is done, orange is a question to redo, the outlined segment is the current page.
- Back and Next sit at the bottom. Nothing is locked.

## Activities
- An activity is a window set in the page: dark for anything about light in a dark room, light (`.sim.light`) for card and writing activities.
- The current task ("mission") is shown alone at the top of the window, one task at a time, with small progress pips. It is rendered by the shared `taskList` helper.
- Below it: the picture, then at most one row of the controls needed now. Extra controls go in a closed `<details class="more">`.
- In the picture, label only what the student must name; sentence case; at most about four labels at once. Light itself (beams, glows, the eclipse scene) stays realistic.
- Nothing moves unless the student causes it or it is light.
