export const PARTS = ['Title', 'Hypothesis', 'Materials', 'Process', 'Results', 'Conclusions'] as const;
export type Part = (typeof PARTS)[number];
export const PART_INFO: Record<Part, string> = {
  Title: 'The name of the experiment.',
  Hypothesis: 'What we think will happen. We write it before the test.',
  Materials: 'The things we use.',
  Process: 'What we do, step by step.',
  Results: 'What we observed.',
  Conclusions: 'What the results mean.',
};
export type Sentence = { text: string; part: Part; why: string };
export type RoundData = { id: string; tab: string; name: string; sentences: Sentence[] };

const RES = 'A result is what we observed.';
const CON = 'A conclusion is what the results mean.';

// Sentences are listed in the order they appear in the finished report.
export const ROUNDS: RoundData[] = [
  { id: 'report-1', tab: 'Experiment 1', name: 'Light travels in a straight line', sentences: [
    { text: 'Experiment 1: Light travels in a straight line', part: 'Title', why: 'This names the experiment, so it is the title.' },
    { text: 'I think the light will travel in a straight line.', part: 'Hypothesis', why: 'This is our idea before we test it, so it is the hypothesis.' },
    { text: 'A torch, a laser pointer, a board and talc powder.', part: 'Materials', why: 'This lists the things we use, so it is the materials.' },
    { text: 'Point the torch at the board.', part: 'Process', why: 'This is something we do, so it is part of the process.' },
    { text: 'Sprinkle talc powder in the air between the torch and the board.', part: 'Process', why: 'This is a step that we do, so it is part of the process.' },
    { text: 'Repeat with the laser pointer.', part: 'Process', why: 'This is a step that we do, so it is part of the process.' },
    { text: 'With the torch, we saw a thick yellow straight beam.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'With the laser, we saw a thin red straight line.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'Light travels in a straight line from both the torch and the laser.', part: 'Conclusions', why: `This explains what the observations mean. ${CON}` },
  ] },
  { id: 'report-2', tab: 'Experiment 2', name: 'Light and materials', sentences: [
    { text: 'Experiment 2: Light and materials', part: 'Title', why: 'This names the experiment, so it is the title.' },
    { text: 'I think each card will do something different to the light.', part: 'Hypothesis', why: 'This is our idea before we test it, so it is the hypothesis.' },
    { text: 'A laser pointer and four different cards.', part: 'Materials', why: 'This lists the things we use, so it is the materials.' },
    { text: 'Point the laser at each card.', part: 'Process', why: 'This is something we do, so it is part of the process.' },
    { text: 'Look at the wall behind the card.', part: 'Process', why: 'This is a step that we do, so it is part of the process.' },
    { text: 'The light passed through two cards and reached the wall.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'One card stopped the light and one card sent it back.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'Some materials are transparent, some are semi-transparent, some are opaque, and reflectors send light back.', part: 'Conclusions', why: `This explains what the observations mean. ${CON}` },
  ] },
  { id: 'report-3', tab: 'Experiment 3', name: 'Atmosphere in a beaker', sentences: [
    { text: 'Experiment 3: Atmosphere in a beaker', part: 'Title', why: 'This names the experiment, so it is the title.' },
    { text: 'I think the talc will stop some of the light from reaching the ceiling.', part: 'Hypothesis', why: 'This is our idea before we test it, so it is the hypothesis.' },
    { text: 'Three beakers, water, talc powder, a stirring rod and a torch.', part: 'Materials', why: 'This lists the things we use, so it is the materials.' },
    { text: 'Put the same amount of water in each beaker.', part: 'Process', why: 'This is something we do, so it is part of the process.' },
    { text: 'Add no talc to the first beaker, a little to the second and a lot to the third.', part: 'Process', why: 'This is a step that we do, so it is part of the process.' },
    { text: 'Stir each beaker, then shine the torch from below.', part: 'Process', why: 'This is a step that we do, so it is part of the process.' },
    { text: 'With no talc, the light reached the ceiling.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'With a little talc, some light glowed in the water.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'With a lot of talc, the water glowed and no light reached the ceiling.', part: 'Results', why: `We saw this during the test. ${RES}` },
    { text: 'Talc particles scatter the light in many directions, as the particles in an atmosphere do. This is diffusion (scattering).', part: 'Conclusions', why: `This explains what the observations mean. ${CON}` },
  ] },
];
