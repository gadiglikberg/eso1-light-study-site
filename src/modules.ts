// The fixed map of modules and the simulations each one shows.
export type ModuleDef = { id: string; n: number; title: string; topics: string; sims: { id: string; title: string; taskIds: string[] }[] };

export const MODULES: ModuleDef[] = [
  { id: 'm1', n: 1, title: 'Sources and receivers', topics: 'Light transmitters, secondary sources, receivers', sims: [
    { id: 'lightpath', title: 'Light path builder', taskIds: ['lightpath-lamp', 'lightpath-book', 'lightpath-moon'] },
    { id: 'sources', title: 'Source, secondary source or receiver?', taskIds: ['sources-sorted'] } ] },
  { id: 'm2', n: 2, title: 'Straight lines and shadows', topics: 'Beams, rays, straight-line travel, shadows', sims: [
    { id: 'beam', title: 'Experiment 1: seeing the beam', taskIds: ['beam-torch', 'beam-laser'] },
    { id: 'shadow', title: 'Shadow lab', taskIds: ['shadow-sharp', 'shadow-blurred', 'shadow-bigger'] } ] },
  { id: 'm3', n: 3, title: 'Light and materials', topics: 'Transparent, semi-transparent, opaque, reflectors', sims: [
    { id: 'materials', title: 'Experiment 2: material bench', taskIds: ['materials-tested', 'materials-classified'] } ] },
  { id: 'm4', n: 4, title: 'Reflection', topics: 'Mirrors, the normal, equal angles', sims: [
    { id: 'mirror', title: 'Mirror lab', taskIds: ['mirror-30', 'mirror-60', 'mirror-normal'] },
    { id: 'mirrorPuzzles', title: 'Mirror puzzles', taskIds: ['puzzle-1', 'puzzle-2', 'puzzle-3', 'puzzle-4', 'puzzle-5'] } ] },
  { id: 'm5', n: 5, title: 'Seeing the Moon', topics: 'The Moon as a reflector, phases, eclipses', sims: [
    { id: 'eclipse', title: 'Eclipse studio', taskIds: ['eclipse-total', 'eclipse-partial', 'eclipse-ring', 'eclipse-fullmoon', 'eclipse-lunar'] } ] },
  { id: 'm6', n: 6, title: 'Skies of other worlds', topics: 'Diffusion (scattering), atmospheres, sky colours', sims: [
    { id: 'beaker', title: 'Experiment 3: atmosphere in a beaker', taskIds: ['beaker-clear', 'beaker-some', 'beaker-lots'] },
    { id: 'sky', title: 'Sky explorer', taskIds: ['sky-earth-sunset', 'sky-mars', 'sky-moon'] } ] },
  { id: 'm7', n: 7, title: 'Lab reports', topics: 'Title, hypothesis, process, results, conclusions', sims: [
    { id: 'report', title: 'Report builder', taskIds: ['report-1', 'report-2', 'report-3'] } ] },
];
