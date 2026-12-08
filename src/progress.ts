// Progress lives in the browser only (localStorage). No accounts, no server.
import { MODULES } from './modules';
type State = { tasks: Record<string, true>; answers: Record<string, 'right' | 'wrong'>; exam: number[]; seen: Record<string, true> };
const KEY = 'light-site-v1';
const load = (): State => { try { return { tasks: {}, answers: {}, exam: [], seen: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { tasks: {}, answers: {}, exam: [], seen: {} }; } };
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode */ } };
const listeners = new Set<() => void>();
export const onProgress = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
const emit = () => listeners.forEach(f => f());

export const taskDone = (id: string) => !!state.tasks[id];
export function markTask(id: string) { if (!state.tasks[id]) { state.tasks[id] = true; save(); emit(); } }
export const isSeen = (id: string) => !!state.seen[id];
export function markSeen(id: string) { if (!state.seen[id]) { state.seen[id] = true; save(); emit(); } }
export function recordAnswer(qid: string, ok: boolean) { state.answers[qid] = ok ? 'right' : 'wrong'; save(); emit(); }
export const answerState = (qid: string) => state.answers[qid];
export const missedIds = () => Object.keys(state.answers).filter(k => state.answers[k] === 'wrong');
export function recordExam(score: number) { state.exam.push(score); save(); emit(); }
export const examScores = () => state.exam.slice();
export function resetProgress() { state = { tasks: {}, answers: {}, exam: [], seen: {} }; save(); emit(); }

/** 0..1 for a module: half from simulation tasks, half from questions answered right. */
export function moduleProgress(moduleId: string, questionIds: string[]): number {
  const m = MODULES.find(x => x.id === moduleId)!;
  const t = m.sims.flatMap(s => s.taskIds);
  const td = t.filter(taskDone).length / (t.length || 1);
  const qd = questionIds.filter(q => state.answers[q] === 'right').length / (questionIds.length || 1);
  return (td + qd) / 2;
}
