# Builder brief (read fully before writing code)

A static study site for 12-13 year old students (1º ESO, Spain) who study science **in English as a second language**.
Unit: "Observing light from the universe". The exam has 8 short open questions answered in full English sentences,
plus lab-report structure. The site must be engaging, good-looking and **scientifically correct**.

## Exam material (the only content in scope)
1. Light transmitters / light receivers. Primary sources make their own light (Sun, stars, fire, lightning, light bulbs);
   natural vs artificial sources; secondary sources do not make light, they pass on light from another object (Moon, planets);
   receivers only capture light (eyes, people, plants, objects).
2. Light: lets us see things but is not itself seen; fastest thing known, about 300,000 km/s; sunlight takes about 8 minutes to reach Earth.
3. Light beams (real light) vs light rays (the arrow that models the path). Light travels in straight lines.
   Experiment 1: a torch and a laser pointer aimed at a board; talc powder in the air makes the beam visible:
   torch = thick yellow straight beam, laser = thin red straight line.
4. Shadows (a consequence of straight-line travel).
5. Light and materials. Experiment 2: a laser aimed at 4 different cards. Transparent = lets light pass easily;
   semi-transparent (translucent) = lets part of the light pass; opaque = does not let light pass;
   reflector (mirror) = light does not pass, it changes direction and goes back. Medium = the material light travels through
   (air, water); vacuum = no material (space).
6. Reflection. Experiment (lab report 3): laser on a mirror with a protractor. The normal is the line at 90 degrees
   (perpendicular) to the mirror. Angles are measured between the beam and the NORMAL. The beam leaves at the same angle it arrives.
7. Seeing the Moon: the Moon is a reflector lit by the Sun; cycle about one month; solar eclipse (Sun - Moon - Earth in line);
   relative vs absolute position; celestial objects (stars, galaxies, Sun, Moon, planets). Phases and lunar eclipse are included.
8. Atmosphere and skies of different planets: diffusion (scattering) of light by particles. Experiment 3 ("atmosphere in a
   beaker"): three beakers of water lit from below with a torch: no talc (light goes straight through to the ceiling),
   a little talc (some glow in the water), a lot of talc (light is scattered inside, none reaches the ceiling).
   Gas symbols: N nitrogen, O oxygen, Ar argon, Ne neon, He helium, K potassium, Na sodium.
9. Lab report parts: title, hypothesis, materials, process, results, conclusions. Results = what we observed; conclusion = what it means.

## Hard content rules
- Use the exam's English terms. Write "diffusion (scattering)" on first use in a view, then "scattering" is fine.
- Never show or ask sizes or distances in km, light years or astronomical units. (Speed of light 300,000 km/s and "about 8 minutes" are allowed.)
- Simple vocabulary, short sentences (under ~20 words). British/international spelling (colour). No emoji. No exclamation marks.
- The Moon is NOT a light source/transmitter; it is a secondary source / reflector.
- Anything drawn not to scale says "Not to scale" in small text.
- Do not invent facts beyond common, well-established school science. If unsure, leave it out.

## Technical contract
- Stack: TypeScript, Vite, no framework. `src/types.ts` defines `SimMount`, `SimContext`, `ModuleContent`, `Question`, `GlossaryTerm`.
- A simulation file exports `export const mount: SimMount`. It renders EVERYTHING it needs inside `root`:
  one or two sentences of instructions, controls, the canvas, live readouts, and its task list (use `taskList` from `src/ui.ts`).
  It returns a cleanup function (cancel animation frames, remove window listeners, dispose WebGL).
- Task ids are fixed in `src/modules.ts` (`taskIds` per simulation). Use exactly those ids; call `tasks.complete(id)` when
  the student really achieves the goal (detect it from simulation state, do not use an "I did it" button).
- Use the shared kit in `src/ui.ts` (`el`, `stage2d`, `slider`, `choice`, `toggle`, `taskList`, `sorter`, `onDrag`, `addStyle`)
  and the CSS classes / variables in `src/styles.css` (`.controls`, `.ctl`, `.readout`, `.note`, `.row`, `--accent`, `--laser`, ...).
- All geometry and physics must come from `src/physics.ts` where a function exists (reflection, ray tracing, shadows,
  eclipse coverage, scattering, sky colour). Do not re-derive them differently.
- **Do not edit** `src/physics.ts`, `src/ui.ts`, `src/styles.css`, `src/types.ts`, `src/modules.ts`, `src/main.ts`, `index.html`,
  config files, or any file owned by another builder. If you need something shared changed, put a helper in your own file and
  say so in your final report. Extra CSS goes through `addStyle('<sim id>', css)` with class names prefixed by the sim id.
- Must work with mouse and touch, from 360 px wide phones to desktops. Canvas text at least 12 px. Respect the dark theme.
- No network requests at runtime, no external fonts or CDNs. No new npm dependencies (three is installed for those told to use it).
- Works when opened as a single file (`dist/index.html` via file://).

## Workflow
1. Create your own git worktree and work ONLY inside it (other builders work in parallel in theirs):
   `git -C /home/user/site worktree add /home/user/wt/<your-task-letter> -b build/<your-task-letter>` then
   `cd /home/user/wt/<your-task-letter> && ln -s /home/user/site/node_modules node_modules`.
   Never edit files under /home/user/site directly. Use absolute paths under your worktree; prefix shell commands with `cd /home/user/wt/<letter> &&`.
2. Build your files. Check often: `npx tsc --noEmit` and `npx vitest run`.
3. Look at your work: `npx vite build && node scripts/shot.mjs '#/sim/<simId>' /tmp/<simId>.png 1280 900 --full`, then open the
   PNG with the Read tool and judge it critically (layout, overlap, legibility, does it look good). Also check 390x800 (phone).
   The script exits non-zero on console errors. Use `--click '<css selector>'` to exercise states. Iterate until it is right.
4. Commit in your worktree (`git add -A && git commit`). Do not push, do not merge. End every commit message with:
   `Co-Authored-By: <the model name given in your task file> <noreply@anthropic.com>`
5. Final report (short): files written, what each piece does, how each task is detected, anything unfinished or
   uncertain, any shared change you need, and your branch name.
