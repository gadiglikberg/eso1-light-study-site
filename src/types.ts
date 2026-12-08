// ---- Contracts shared by every part of the site. Do not change without the integrator. ----

/** Passed to every simulation. Tasks are the small goals a student completes inside a simulation. */
export type SimContext = {
  /** Mark a task complete (idempotent). Persists and updates the progress map. */
  done(taskId: string): void;
  isDone(taskId: string): boolean;
};

/** A simulation renders itself (instructions, controls, canvas, task list) inside `root`.
 *  It must return a cleanup function that stops animation loops and removes global listeners. */
export type SimMount = (root: HTMLElement, ctx: SimContext) => () => void;

export type SimTask = { id: string; label: string };

export type MCQuestion = {
  kind: 'mc'; id: string; prompt: string; choices: string[]; answer: number; explain: string;
};
export type WrittenQuestion = {
  kind: 'written'; id: string; prompt: string;
  /** A model answer in one to three clear sentences, as the exam expects. */
  model: string;
  /** Two or three things a correct answer must contain; the student self-checks against them. */
  checklist: string[];
};
export type Question = MCQuestion | WrittenQuestion;

export type ModuleContent = {
  /** One sentence shown under the title. */
  tagline: string;
  /** "Key ideas" section: 3 to 6 short blocks shown after the simulations. `body` may use <b>, <i>, <br>. */
  ideas: { title: string; body: string }[];
  /** 8 to 10 questions; ids unique across the site, e.g. "m4-q3". At least 3 written. */
  questions: Question[];
};

export type GlossaryTerm = { term: string; def: string; es: string; module: string };
