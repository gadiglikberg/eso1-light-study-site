# Light from the Universe

Interactive study site for the 1º ESO science unit "Observing light from the universe" (taught in English).
Seven modules, eleven simulations, a 40-term glossary, 63 practice questions and a mock exam.

## Use it
- Open `dist/index.html` in a browser (double-click). It is one self-contained file and needs no server or internet.
- Or run `npm install && npm run dev` and open the address shown.

## Develop
- `npm run build` writes `dist/index.html`. `npm test` runs the physics, level and content tests.
- `src/physics.ts` is the single source for reflection, shadows, eclipse geometry and scattering.
- `docs/BRIEF.md` holds the exam material and content rules.

## Known limits
- Sizes, distances and the tilt of the Moon's orbit are not to scale (labelled in the simulations).
- Sky colours use single scattering; Mars colours are approximate.
- Written answers are self-marked against a model answer.
- Content was reviewed by an automated physics review, not by the teacher or against the textbook.
