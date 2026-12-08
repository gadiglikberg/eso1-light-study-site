// Level data and solve check for "Mirror puzzles". Logical space is 800 x 450.
import { v, fromAngle, traceRay, distToPath } from '../physics';
import type { V2, Segment } from '../physics';

export const W = 800;
export const H = 450;
export const MIRROR_HALF = 45;
export const HOLD_SECONDS = 0.4;

export type Level = {
  title: string;
  hint: string;
  laser: V2;
  /** Direction of the laser beam in degrees (0 = right, y points down). */
  laserDir: number;
  /** Mirrors keep their centre; the student rotates them. `angle` is the starting angle in degrees (0..179). */
  mirrors: { c: V2; angle: number }[];
  walls: { a: V2; b: V2 }[];
  target: { p: V2; r: number };
};

export const LEVELS: Level[] = [
  {
    title: 'Level 1',
    hint: 'Turn the mirror so the beam hits the target.',
    laser: v(50, 300), laserDir: 0,
    mirrors: [{ c: v(400, 300), angle: 30 }],
    walls: [],
    target: { p: v(593, 70), r: 16 },
  },
  {
    title: 'Level 2',
    hint: 'The dark wall stops light. Send the beam over the top of it.',
    laser: v(50, 380), laserDir: 0,
    mirrors: [{ c: v(260, 380), angle: 70 }],
    walls: [{ a: v(450, 290), b: v(450, 450) }],
    target: { p: v(624, 116), r: 16 },
  },
  {
    title: 'Level 3',
    hint: 'Use both mirrors. The beam bounces from one to the other.',
    laser: v(50, 80), laserDir: 0,
    mirrors: [{ c: v(350, 80), angle: 100 }, { c: v(566, 288), angle: 40 }],
    walls: [],
    target: { p: v(735, 147), r: 16 },
  },
  {
    title: 'Level 4',
    hint: 'Walls block the light. Find a path between them.',
    laser: v(50, 225), laserDir: 0,
    mirrors: [{ c: v(250, 225), angle: 90 }, { c: v(434, 71), angle: 100 }],
    walls: [{ a: v(340, 165), b: v(340, 450) }, { a: v(580, 250), b: v(580, 450) }],
    target: { p: v(547, 381), r: 16 },
  },
  {
    title: 'Level 5',
    hint: 'Three mirrors. Set them one at a time, from the laser onwards.',
    laser: v(50, 380), laserDir: 0,
    mirrors: [{ c: v(250, 380), angle: 110 }, { c: v(434, 106), angle: 60 }, { c: v(634, 274), angle: 20 }],
    walls: [{ a: v(520, 340), b: v(520, 450) }],
    target: { p: v(726, 155), r: 16 },
  },
];

const BORDER: Segment[] = [
  { a: v(0, 0), b: v(W, 0), kind: 'wall' }, { a: v(W, 0), b: v(W, H), kind: 'wall' },
  { a: v(W, H), b: v(0, H), kind: 'wall' }, { a: v(0, H), b: v(0, 0), kind: 'wall' },
];

export function mirrorSegment(c: V2, angleDeg: number): Segment {
  const d = fromAngle(angleDeg);
  return { a: v(c.x - d.x * MIRROR_HALF, c.y - d.y * MIRROR_HALF), b: v(c.x + d.x * MIRROR_HALF, c.y + d.y * MIRROR_HALF), kind: 'mirror' };
}

export function levelSegments(level: Level, angles: number[]): Segment[] {
  return [
    ...level.mirrors.map((m, i) => mirrorSegment(m.c, angles[i])),
    ...level.walls.map(w => ({ ...w, kind: 'wall' as const })),
    ...BORDER,
  ];
}

export function levelPath(level: Level, angles: number[]): V2[] {
  return traceRay(level.laser, fromAngle(level.laserDir), levelSegments(level, angles));
}

/** The beam passes through the target disc. */
export function isHit(level: Level, angles: number[]): boolean {
  const path = levelPath(level, angles);
  // Every mirror must be used: the path needs one bounce per mirror before it reaches the target.
  return path.length >= level.mirrors.length + 2 && distToPath(level.target.p, path) < level.target.r;
}
