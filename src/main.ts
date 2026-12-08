import './styles.css';
import { MODULES } from './modules';
import { CONTENT, GLOSSARY } from './content';
import { SIMS } from './sims';
import { el, questionView, shuffle } from './ui';
import { markTask, taskDone, moduleProgress, missedIds, recordExam, examScores, resetProgress } from './progress';
import type { Question, SimContext } from './types';

const app = document.getElementById('app')!;
let cleanups: (() => void)[] = [];
const ctx: SimContext = { done: markTask, isDone: taskDone };
const allQuestions = (): (Question & { module: string })[] => MODULES.flatMap(m => (CONTENT[m.id]?.questions || []).map(q => ({ ...q, module: m.id })));

function shell(...kids: Node[]) {
  const top = el('header', { class: 'top' },
    el('a', { class: 'brand', href: '#/' }, el('i'), 'LIGHT', el('span', {}, ' from the Universe')),
    el('nav', {}, el('a', { href: '#/' }, 'Modules'), el('a', { href: '#/glossary' }, 'Glossary'), el('a', { href: '#/review' }, 'Review'), el('a', { href: '#/exam' }, 'Mock exam')));
  app.replaceChildren(top, el('main', { class: 'wrap' }, ...kids));
  window.scrollTo(0, 0);
}

function mountSim(id: string): HTMLElement {
  const root = el('div', { class: 'sim', 'data-sim': id });
  const m = SIMS[id];
  if (!m) { root.append(el('p', { class: 'bad' }, `Unknown simulation "${id}".`)); return root; }
  // Mount after the element is in the page so simulations can measure their size.
  queueMicrotask(() => { try { cleanups.push(m(root, ctx)); } catch (e) { console.error(e); root.append(el('p', { class: 'bad' }, 'This simulation failed to start.')); } });
  return root;
}

function home() {
  // Home page: the cover and contents page of the field manual. Flat print illustrations in ink and three spot colours.
  const K = '#14110f', P = '#fffdf7', P2 = '#e9e2d2', Y = '#ffcf33', R = '#e63b2e', B = '#2447d8';
  const sunRays = (cx: number, cy: number, r0: number, r1: number, n: number) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, w = Math.PI / n * 0.55;
    const p = (rr: number, aa: number) => `${(cx + Math.cos(aa) * rr).toFixed(1)} ${(cy + Math.sin(aa) * rr).toFixed(1)}`;
    return `<path d="M${p(r0, a - w)} L${p(r1, a)} L${p(r0, a + w)}Z" fill="${Y}"/>`;
  }).join('');
  const arrow = (x: number, y: number, deg: number, c = K) => `<path d="M0 -7 L14 0 L0 7Z" fill="${c}" stroke="none" transform="translate(${x} ${y}) rotate(${deg})"/>`;
  const eye = (cx: number, cy: number, s = 1) => `<g transform="translate(${cx} ${cy}) scale(${s})"><path d="M-24 0 Q0 -24 24 0 Q0 24 -24 0Z" fill="${P}"/><circle r="10" fill="${B}"/><circle r="4.5" fill="${K}" stroke="none"/><rect x="-6" y="-7" width="4" height="4" fill="${P}" stroke="none"/><path d="M-14 -12 l-4 -6 M0 -16 v-7 M14 -12 l4 -6" fill="none"/></g>`;
  const halfMoon = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${K}"/><path d="M${cx} ${cy - r} A${r} ${r} 0 0 0 ${cx} ${cy + r}Z" fill="${P2}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none"/>`;
  const ART: Record<string, string> = {
    m1: `<circle cx="52" cy="46" r="34" fill="none" stroke="${Y}" stroke-width="5"/>
      <path d="M52 22c13 0 21 9 21 20 0 9-8 13-10 20H41c-2-7-10-11-10-20 0-11 8-20 21-20z" fill="${Y}"/>
      <path d="M46 56l3-10 3 6 3-6 3 10" fill="none" stroke-width="2"/>
      <rect x="42" y="62" width="20" height="16" fill="${P2}"/><path d="M42 67h20M42 72h20" stroke-width="2"/><path d="M47 78h10l-2 6h-6z" fill="${K}"/>
      <path d="M92 46H166" stroke-width="3"/>${arrow(166, 46, 0)}
      ${eye(206, 46)}`,
    m2: `<path d="M50 46 L196 12 L196 102 L50 68Z" fill="${Y}" stroke="none"/>
      <path d="M122 42 L196 26 L196 88 L122 72Z" fill="${P}" stroke="none"/>
      <path d="M50 46 L196 12 M50 68 L196 102" stroke-width="1.5" stroke-dasharray="4 4"/>
      <rect x="8" y="48" width="30" height="18" fill="${R}"/><path d="M38 46 L50 40 L50 74 L38 68Z" fill="${P2}"/>
      <circle cx="122" cy="57" r="15" fill="${R}"/><path d="M114 50 l4 -3" stroke="${P}" stroke-width="3"/>
      <rect x="196" y="8" width="30" height="96" fill="${P}"/><path d="M211 29 C220 29 220 85 211 85 C202 85 202 29 211 29Z" fill="${K}"/>`,
    m3: `<rect x="6" y="46" width="28" height="20" fill="${K}"/><rect x="34" y="51" width="6" height="10" fill="${P2}"/>
      <path d="M40 56 H84" stroke="${R}" stroke-width="4"/><path d="M94 56 H116" stroke="${R}" stroke-width="4"/><path d="M126 56 H164" stroke="${R}" stroke-width="3" stroke-dasharray="6 4"/>
      <rect x="84" y="16" width="10" height="76" fill="${P}"/><path d="M86 30 l6 -6 M86 44 l6 -6" stroke="${B}" stroke-width="2"/>
      <rect x="116" y="16" width="10" height="76" fill="${P2}"/><path d="M116 28 l10 -10 M116 40 l10 -10 M116 52 l10 -10 M116 64 l10 -10 M116 76 l10 -10 M116 88 l10 -10" stroke-width="1.2"/>
      <rect x="164" y="16" width="10" height="76" fill="${K}"/><rect x="160" y="52" width="4" height="8" fill="${R}" stroke="none"/>
      <text x="89" y="108" text-anchor="middle" fill="${K}" stroke="none" font-family="SpaceMono, monospace" font-weight="700" font-size="13">clear</text>
      <text x="169" y="108" text-anchor="middle" fill="${K}" stroke="none" font-family="SpaceMono, monospace" font-weight="700" font-size="13">opaque</text>`,
    m4: `<path d="M120 80 L102.3 63.8 A24 24 0 0 1 120 56Z M120 80 L120 56 A24 24 0 0 1 137.7 63.8Z" fill="${Y}" stroke-width="2"/>
      <path d="M120 80 V8" stroke-width="2" stroke-dasharray="5 4"/>
      <path d="M48 14 L120 80 L192 14" fill="none" stroke="${R}" stroke-width="4" stroke-linejoin="miter"/>
      ${arrow(84, 47, 42.5, R)}${arrow(156, 47, -42.5, R)}
      <rect x="36" y="80" width="168" height="8" fill="${P}"/>
      <path d="M44 88 l-6 10 M58 88 l-6 10 M72 88 l-6 10 M86 88 l-6 10 M100 88 l-6 10 M114 88 l-6 10 M128 88 l-6 10 M142 88 l-6 10 M156 88 l-6 10 M170 88 l-6 10 M184 88 l-6 10 M198 88 l-6 10" stroke-width="2"/>`,
    m5: `${sunRays(34, 52, 27, 40, 12)}<circle cx="34" cy="52" r="22" fill="${Y}"/>
      <circle cx="150" cy="52" r="40" fill="none" stroke-width="2" stroke-dasharray="4 5"/>
      <circle cx="150" cy="52" r="15" fill="${B}"/><path d="M142 46 q6 -5 11 1 q-3 7 -10 4z M150 60 q6 -3 9 2 q-4 4 -9 1z" fill="${P2}" stroke-width="1.5"/>
      ${halfMoon(190, 52, 9)}
      <text x="236" y="106" text-anchor="end" fill="${K}" stroke="none" font-family="SpaceMono, monospace" font-weight="700" font-size="12">NOT TO SCALE</text>`,
    m6: `<rect x="2" y="2" width="236" height="106" fill="${B}" stroke="none"/>
      <rect x="2" y="62" width="236" height="12" fill="${Y}" stroke="none"/><rect x="2" y="74" width="236" height="14" fill="${R}" stroke="none"/>
      <circle cx="196" cy="70" r="13" fill="${Y}"/>
      <path d="M182 64 L118 38" stroke="${P}" stroke-width="2.5"/>
      <path d="M118 38 L92 24 M118 38 L96 50 M118 38 L120 14 M118 38 L84 38" stroke="${P}" stroke-width="2" stroke-dasharray="3 3"/>
      <circle cx="118" cy="38" r="3.5" fill="${P}" stroke="none"/>
      <path d="M-4 112 Q120 62 244 112Z" fill="${P2}" stroke-width="2.5"/>
      <path d="M40 98 l8 -4 M70 90 l10 -3 M160 90 l10 3 M196 98 l8 4" stroke-width="2"/>`,
    m7: `<rect x="60" y="8" width="118" height="96" fill="${P}"/>
      <g stroke="${B}" stroke-width="1" opacity=".3">${[20, 32, 44, 56, 68, 80, 92].map(y => `<path d="M61 ${y}h116"/>`).join('')}${[72, 84, 96, 108, 120, 132, 144, 156, 168].map(x => `<path d="M${x} 9v94"/>`).join('')}</g>
      <path d="M78 9v94" stroke="${R}" stroke-width="2"/>
      <g stroke="${B}" stroke-width="3">${[[22, 76], [34, 60], [46, 70], [58, 52], [70, 66]].map(([y, w]) => `<path d="M86 ${y}h${w}"/>`).join('')}</g>
      <g transform="rotate(-8 200 82)"><rect x="176" y="70" width="50" height="26" fill="${P}" stroke="${R}" stroke-width="3"/><path d="M188 83l6 6 12-12" fill="none" stroke="${R}" stroke-width="3.5"/></g>
      <path d="M26 100 L46 58 L56 63 L36 105Z" fill="${Y}"/><path d="M26 100 L36 105 L24 110Z" fill="${P2}"/><path d="M46 58 L49 52 L59 57 L56 63Z" fill="${R}"/>`,
  };
  const ICON: Record<string, string> = {
    exam: `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="${K}" stroke-width="2.5" stroke-linejoin="miter"><rect x="9" y="7" width="30" height="36" fill="${P}"/><rect x="17" y="3" width="14" height="8" fill="${Y}"/><path d="M14 21l3 3 6-6M14 33l3 3 6-6" fill="none" stroke-width="3"/><path d="M28 21h6M28 33h6" stroke-width="3"/></g></svg>`,
    review: `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="${K}" stroke-width="2.5"><rect x="7" y="10" width="34" height="31" fill="${P}"/><rect x="7" y="10" width="34" height="8" fill="${R}"/><path d="M15 5v9M33 5v9" stroke-width="3"/><path d="M31 30a7 7 0 1 1-2-5" fill="none" stroke-width="3"/><path d="M31 21v5h-5" fill="none" stroke-width="3"/></g></svg>`,
    glossary: `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="${K}" stroke-width="2.5" stroke-linejoin="miter"><path d="M5 9h17l2 3v29l-2-2H5z" fill="${B}"/><path d="M43 9H26l-2 3v29l2-2h17z" fill="${P}"/><path d="M29 18h10M29 24h10M29 30h7" stroke-width="2.5"/></g><text x="14" y="29" text-anchor="middle" font-family="Bricolage, sans-serif" font-size="12" font-weight="800" fill="${P}">Aa</text></svg>`,
  };
  const svgArt = (m: string) => `<svg viewBox="0 0 240 110" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"><g stroke="${K}" stroke-width="2.5" stroke-linejoin="round">${ART[m] || ''}</g></svg>`;
  const cover = `<svg viewBox="0 0 360 270" aria-hidden="true" focusable="false"><g stroke="${K}" stroke-width="2.5" stroke-linejoin="round">
    <circle cx="70" cy="78" r="58" fill="none" stroke="${Y}" stroke-width="6"/>
    ${sunRays(70, 78, 38, 54, 14)}<circle cx="70" cy="78" r="33" fill="${Y}"/>
    <path d="M118 74 L262 64" stroke-width="3.5"/>${arrow(258, 64.3, -4)}
    ${halfMoon(290, 62, 24)}<circle cx="282" cy="72" r="4" fill="none" stroke-width="2"/><circle cx="298" cy="52" r="3" fill="none" stroke-width="2"/>
    <path d="M282 90 L232 176" stroke-width="3.5"/>${arrow(234, 172.5, 120)}
    ${eye(216, 204, 1.5)}
    <g font-family="SpaceMono, monospace" font-weight="700" font-size="12" stroke="none">
      <rect x="20" y="150" width="70" height="24" fill="${Y}" stroke="${K}" stroke-width="2"/><text x="55" y="166" text-anchor="middle" fill="${K}">SOURCE</text>
      <rect x="206" y="104" width="148" height="24" fill="${P}" stroke="${K}" stroke-width="2"/><text x="280" y="120" text-anchor="middle" fill="${K}">SECONDARY SOURCE</text>
      <rect x="258" y="196" width="84" height="24" fill="${K}" stroke="${K}" stroke-width="2"/><text x="300" y="212" text-anchor="middle" fill="${P}">RECEIVER</text>
      <text x="356" y="264" text-anchor="end" fill="${K}">NOT TO SCALE</text></g></g></svg>`;

  const prog = MODULES.map(m => moduleProgress(m.id, (CONTENT[m.id]?.questions || []).map(q => q.id)));
  const started = prog.some(p => p > 0);
  const nextIdx = prog.findIndex(p => p < 1);
  const entries = MODULES.map((m, i) => {
    const pc = Math.round(prog[i] * 100), isNext = i === nextIdx, complete = prog[i] >= 1;
    return el('li', {}, el('a', { class: 'home-entry' + (isNext ? ' home-next' : '') + (complete ? ' home-done' : ''), href: `#/m/${m.id}` },
      el('span', { class: 'home-n', 'aria-hidden': 'true' }, String(m.n).padStart(2, '0')),
      el('span', { class: 'home-art', html: svgArt(m.id) }),
      el('span', { class: 'home-txt' },
        el('span', { class: 'num' }, `MODULE ${m.n}`),
        el('h2', {}, m.title),
        el('span', { class: 'home-topics' }, m.topics)),
      el('span', { class: 'home-prog' },
        isNext ? el('span', { class: 'home-stamp home-stamp-next' }, started ? 'Continue here' : 'Start here')
          : complete ? el('span', { class: 'home-stamp home-stamp-done' }, '✓ Complete') : null,
        el('span', { class: 'bar' }, el('i', { style: { width: pc + '%' } })),
        el('span', { class: 'home-pc' }, el('b', {}, pc + '%'), ' complete'))));
  });
  const scores = examScores();
  const missed = missedIds().length;
  const next = nextIdx >= 0 ? MODULES[nextIdx] : null;
  const cta = next
    ? el('a', { class: 'home-cta', href: `#/m/${next.id}` }, el('span', { class: 'home-cta-k' }, started ? 'Continue where you left off' : 'Start here'), el('b', {}, `Module ${next.n}: ${next.title}`), el('span', { class: 'home-cta-arrow', 'aria-hidden': 'true' }, '→'))
    : el('a', { class: 'home-cta', href: '#/exam' }, el('span', { class: 'home-cta-k' }, 'All modules complete'), el('b', {}, 'Try a mock exam'), el('span', { class: 'home-cta-arrow', 'aria-hidden': 'true' }, '→'));
  const tool = (href: string, code: string, icon: string, title: string, sub: string, extra?: HTMLElement | null) =>
    el('a', { class: 'home-tool', href },
      el('span', { class: 'home-tool-stub' }, el('span', { class: 'home-tool-ic', html: icon }), el('span', { class: 'home-tool-code' }, code)),
      el('span', { class: 'home-tool-t' }, el('b', {}, title), el('span', { class: 'home-tool-sub' }, sub), extra || ''));
  shell(
    el('section', { class: 'home-cover' },
      el('div', { class: 'home-cover-in' },
        el('div', { class: 'home-kicker' }, 'Unit exam · 7 modules'),
        el('h1', { class: 'home-title' }, 'Observing ', el('span', { class: 'home-hl' }, 'light'), ' from the universe'),
        el('p', { class: 'home-lede' }, 'Seven modules for the unit exam. In each one: try the simulation first, read the key ideas, then answer the questions in full English sentences.'),
        cta),
      el('div', { class: 'home-cover-art', html: cover })),
    el('div', { class: 'home-tools' },
      tool('#/exam', 'T-1', ICON.exam, 'Mock exam', '8 questions, like the real exam', scores.length ? el('span', { class: 'tag' }, `Best mock exam: ${Math.max(...scores)}/8`) : null),
      tool('#/review', 'T-2', ICON.review, 'Daily review', `${missed} to fix`),
      tool('#/glossary', 'T-3', ICON.glossary, 'Glossary', 'Key terms in English, with Spanish')),
    el('div', { class: 'home-contents-h' }, el('span', {}, 'Contents'), el('span', { class: 'home-contents-n' }, `${MODULES.length} modules`)),
    el('ol', { class: 'home-list' }, ...entries),
    el('p', { class: 'small muted', style: { marginTop: '28px' } }, 'Progress is saved in this browser only. ',
      el('a', { href: '#/', onclick: (e: Event) => { e.preventDefault(); if (confirm('Erase all progress?')) { resetProgress(); route(); } } }, 'Reset progress')));
}

function modulePage(id: string) {
  const m = MODULES.find(x => x.id === id); if (!m) return home();
  const c = CONTENT[id]; const i = MODULES.indexOf(m);
  shell(
    el('div', { class: 'crumb' }, el('a', { href: '#/' }, 'Modules'), ` / Module ${m.n} of ${MODULES.length}`),
    el('div', { class: 'modhead' }, el('div', { class: 'big', 'aria-hidden': 'true' }, String(m.n).padStart(2, '0')), el('h1', {}, m.title)), el('p', { class: 'lede' }, c?.tagline || m.topics),
    ...m.sims.map(s => el('section', { class: 'card' }, el('h2', {}, s.title), mountSim(s.id))),
    c?.ideas.length ? el('section', { class: 'card' }, el('h2', {}, 'Key ideas'), el('div', { class: 'ideas' }, ...c.ideas.map(k => el('div', {}, el('div', {}, el('h3', {}, k.title), el('div', { html: k.body })))))) : el('span'),
    c?.questions.length ? el('section', { class: 'card' }, el('h2', {}, 'Practice questions'), ...c.questions.map((q, n) => questionView(q, n + 1))) : el('span'),
    el('div', { class: 'row', style: { justifyContent: 'space-between' } },
      i > 0 ? el('a', { class: 'btn', href: `#/m/${MODULES[i - 1].id}` }, `← ${MODULES[i - 1].title}`) : el('span'),
      i < MODULES.length - 1 ? el('a', { class: 'btn', href: `#/m/${MODULES[i + 1].id}` }, `${MODULES[i + 1].title} →`) : el('a', { class: 'btn', href: '#/exam' }, 'Mock exam →')));
}

function simPage(id: string) { const t = MODULES.flatMap(m => m.sims).find(s => s.id === id)?.title || id; shell(el('section', { class: 'card' }, el('h2', {}, t), mountSim(id))); }

// Terms whose definitions overlap must not appear as choices for each other.
const CONFUSE = [['mirror', 'reflector', 'reflection', 'opaque'], ['normal', 'perpendicular'], ['light source', 'natural light source', 'artificial light source', 'star', 'light'], ['celestial object', 'planet', 'star', 'galaxy'], ['light beam', 'light ray', 'straight line'], ['results', 'conclusion', 'hypothesis']];
const key = (s: string) => s.toLowerCase().split(' (')[0];
const clash = (a: string, b: string) => CONFUSE.some(g => g.includes(key(a)) && g.includes(key(b)));

function glossary() {
  let quiz: HTMLElement = el('div');
  const startQuiz = () => {
    const terms = shuffle(GLOSSARY).slice(0, 10); let n = 0, right = 0;
    const next = () => {
      if (n >= terms.length) { quiz.replaceChildren(el('p', {}, `Finished: ${right} of ${terms.length} correct.`), el('button', { onclick: startQuiz }, 'Again')); return; }
      const t = terms[n]; const opts = shuffle([t, ...shuffle(GLOSSARY.filter(x => x !== t && !clash(x.term, t.term))).slice(0, 3)]);
      const q: Question = { kind: 'mc', id: 'gl-' + t.term, prompt: `What does "${t.term}" mean?`, choices: opts.map(o => o.def), answer: opts.indexOf(t), explain: `${t.term}: ${t.def}` };
      const more = el('button', { class: 'primary', style: { display: 'none', marginTop: '8px' }, onclick: () => { n++; next(); } }, 'Next');
      quiz.replaceChildren(questionView(q, n + 1, ok => { right += ok ? 1 : 0; more.style.display = 'inline-block'; }, false), more);
    };
    next();
  };
  shell(el('h1', {}, 'Glossary'), el('p', { class: 'muted' }, 'The English terms the exam expects, with the Spanish word for reference.'),
    el('section', { class: 'card' }, el('h2', {}, 'Term quiz'), quiz, GLOSSARY.length >= 4 ? el('button', { class: 'primary', onclick: (e: Event) => { (e.target as HTMLElement).remove(); startQuiz(); } }, 'Start a 10-term quiz') : el('span')),
    el('section', { class: 'card' }, el('table', { class: 'gl' }, el('tr', {}, el('th', {}, 'Term'), el('th', {}, 'Meaning'), el('th', {}, 'Spanish')),
      ...GLOSSARY.slice().sort((a, b) => a.term.localeCompare(b.term)).map(t => el('tr', {}, el('td', {}, el('b', {}, t.term)), el('td', {}, t.def), el('td', { class: 'muted' }, t.es))))));
}

function review() {
  const ids = new Set(missedIds()); const qs = allQuestions().filter(q => ids.has(q.id)).slice(0, 8);
  shell(el('h1', {}, 'Daily review'), el('p', { class: 'muted' }, 'Questions you missed come back here until you get them right.'),
    qs.length ? el('section', { class: 'card' }, ...qs.map((q, n) => questionView(q, n + 1))) : el('section', { class: 'card' }, el('p', {}, 'Nothing to review. Answer some module questions or try the mock exam.')));
}

function exam() {
  const pool = allQuestions();
  const start = () => {
    // 8 questions like the real exam: mostly written, drawn from as many modules as possible.
    const byMod = MODULES.map(m => shuffle(pool.filter(q => q.module === m.id)));
    const picked: Question[] = [];
    for (let round = 0; picked.length < 8 && round < 10; round++) for (const list of byMod) { const q = list.find(x => !picked.includes(x) && (round > 0 || x.kind === 'written')) || list.find(x => !picked.includes(x)); if (q && picked.length < 8) picked.push(q); }
    let answered = 0, score = 0; const t0 = Date.now();
    const clock = el('span', { class: 'readout' }, '00:00');
    const timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); clock.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 1000);
    cleanups.push(() => clearInterval(timer));
    const result = el('div', { class: 'card', style: { display: 'none' } });
    const views = picked.map((q, n) => questionView(q, n + 1, ok => {
      answered++; score += ok ? 1 : 0;
      if (answered === picked.length) { clearInterval(timer); recordExam(score); result.style.display = 'block'; result.replaceChildren(el('h2', {}, `Score: ${score} / ${picked.length}`), el('p', { class: 'muted' }, 'Missed questions are now in your daily review.'), el('button', { class: 'primary', onclick: () => route() }, 'New mock exam')); result.scrollIntoView({ behavior: 'smooth' }); }
    }));
    shell(el('div', { class: 'row', style: { justifyContent: 'space-between' } }, el('h1', {}, 'Mock exam'), clock),
      el('p', { class: 'muted' }, 'Eight questions, one point each. Write whole ideas in clear English, then mark yourself honestly against the model answer.'),
      el('section', { class: 'card' }, ...views), result);
  };
  if (pool.length < 8) return shell(el('h1', {}, 'Mock exam'), el('p', {}, 'Not enough questions yet.'));
  shell(el('h1', {}, 'Mock exam'), el('section', { class: 'card' }, el('p', {}, 'Like the real exam: 8 questions, 1 point each, answers in English. A timer runs so you can practise your pace.'), el('button', { class: 'primary', onclick: start }, 'Start')));
}

function route() {
  cleanups.forEach(f => { try { f(); } catch (e) { console.error(e); } }); cleanups = [];
  const [, a, b0] = location.hash.split('/'); const b = b0?.split('?')[0];
  if (a === 'm' && b) modulePage(b); else if (a === 'sim' && b) simPage(b); else if (a === 'glossary') glossary(); else if (a === 'review') review(); else if (a === 'exam') exam(); else home();
}
window.addEventListener('hashchange', route);
route();
