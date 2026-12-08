# Design system: "Field manual"

Why: the first version used the generic AI-site look (dark navy gradients, amber accent, rounded glassy cards, soft glows,
system font, pill badges). The owner asked for a design that does not look like that. This system is the replacement and
is mandatory everywhere. The base is implemented in the first part of `src/styles.css`; read it.

## Idea
A printed lab field manual on squared notebook paper (the students' own notebooks are squared paper), with dark
"instrument windows" cut into the page where the experiments run. Print logic: flat ink, hard edges, visible structure,
big confident type. Light itself (beams, glows, the sky, the eclipse) is the only thing allowed to glow, and only inside
a simulation scene.

## Rules
- Shapes: square corners (radius 0; at most 2 px on tiny chips). Borders are solid 2 px. Elevation = hard offset shadow
  (`4px 4px 0` ink) on paper; NO soft drop shadows, NO blur glows on UI, NO gradients on UI surfaces, NO glassmorphism,
  NO rounded pills, NO translucent panels.
- Colour (paper context): paper `#f4efe4`, white paper `#fffdf7`, ink `#14110f`, grid blue lines, and three spot colours:
  laser red `#e63b2e`, cobalt `#2447d8`, torch yellow `#ffcf33`. Green `#167a41` / red `#c22a1e` only for right/wrong.
  Use spot colours as flat blocks, thick underlines, highlighter strokes behind words, number blocks. One dominant colour
  per screen region; do not rainbow.
- Colour (inside `.sim`, dark context): background `#0b0c10`, panels `#15171e` / `#1d2029`, lines `#3b3d47` / `#55586a`,
  text `#f2efe6`, muted `#a9a595`, accent yellow `#ffcf33` (replaces the old amber `#ffc247`), secondary `#7fd4ff`,
  good `#5fe39a`, bad `#ff6f61`. The old navy blues (`#070b16`, `#0d1426`, `#121b33`, `#18233f`, `#2a3760`, `#1a2550`) and
  navy gradients are banned in UI chrome; replace with the neutral blacks/greys above. Scene art inside canvases may
  keep dark blue night/space tones where it depicts a real dark room or space.
- Type: display = `var(--display)` (Bricolage Grotesque, weight 700-800, tight tracking) for titles and big numbers;
  body = `var(--font)` (Atkinson Hyperlegible); labels, readouts, small caps, counters = `var(--mono)` (Space Mono),
  uppercase with letter-spacing for labels. On canvas use the same families:
  `'700 13px SpaceMono, monospace'` for labels/readouts, `'800 20px Bricolage, sans-serif'` for titles,
  `'14px Atkinson, sans-serif'` for sentences. Never `system-ui`/`Inter`/`Segoe UI` as first choice.
- Labels on canvases: square tags (solid black or yellow rectangle, 2 px border, mono uppercase text), not rounded pills
  with translucent backgrounds.
- Buttons inside `.sim`: flat dark `#1d2029`, 2 px border `#55586a`; selected/primary = solid yellow with ink text.
  On paper: white paper with ink border and hard shadow; primary = yellow.
- Status and badges: square stamps. "Task done" = a stamp (rotated 3-4 degrees, thick border, mono uppercase), not a
  glowing rounded toast.
- Motion: snappy and mechanical (80-160 ms, steps or ease-out), things slide/stamp/flip; no floaty glows or pulsing
  halos on UI. Particle bursts are allowed only as light effects inside a scene. Respect reduced motion.
- Layout: strong grid, visible rules (2 px ink lines), numbered sections (01, 02 ...), generous size. Large touch targets.
- Illustrations (cards, tiles, icons): flat print style: solid fills, 2-2.5 px ink outlines, limited palette
  (ink, paper, yellow, red, cobalt, plus one or two neutrals), optional halftone/hatching for shading. No gradients-as-
  glow, no glossy 3D look. Exception: light sources may have a flat yellow halo ring or rays.
- Keep all behaviour, texts, task ids and task detection exactly as they are. Visual change only.

## What stays
- The eclipse 3D scene, sky rendering, beam/bloom rendering inside scenes: light effects are the content.
- Accessibility: contrast at least 4.5:1 for text, nothing under 12 px, right/wrong never by colour alone.

## Process for restyle builders
1. Worktree: `git -C /home/user/site worktree add /home/user/wt/<LETTER> -b design/<LETTER>`; `cd` there;
   `ln -s /home/user/site/node_modules node_modules`.
2. Build and screenshot the module page `#/m/m4` first to see the new shell (paper page, dark `.sim` window), and your
   own screens to see how the old style clashes with it.
3. Restyle your files. After each: `npx tsc --noEmit`, `npx vitest run`, `npx vite build`, screenshots at 1280x900 and
   390x800 (`node scripts/shot.mjs '<route>' /tmp/x.png W H --full`), open them and judge against this document:
   list every remaining rounded pill, soft glow on UI, navy panel, gradient surface, system font, and remove it.
   View your activities BOTH standalone (`#/sim/<id>`) and inside their module page (`#/m/<module>`).
4. Re-verify by Playwright script (under /tmp; import from /home/user/site/node_modules/playwright; chrome at
   /usr/bin/google-chrome with the args in scripts/shot.mjs) that every task of your activities still completes through
   the UI and there are no console errors.
5. Commit in your worktree (no push, no merge), ending commit messages with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
6. Report: what changed per file, tasks re-verified, anything that still deviates from this document and why, branch name.
   Be honest about anything unverified.
