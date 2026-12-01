// Recall: the Agent writes the Questions and judges the Attempts, the server checks what it returns, adds up the Score
// and decides when a Question comes back (docs/adr/0026). The judge runs with no tool, in a lane of its own.
import { test, expect, describe, beforeEach } from 'bun:test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { vault, read, exists, agent, calls, flag, events, failure, VAULT } from './helpers.ts';
import { createTrack, receiveBreakdown, changeTrack, track } from '../server/learn.ts';
import { createProcess, changeProcess } from '../server/career.ts';
import { job, judge, series, JUDGE_RULES } from '../server/agent.ts';
import {
  next, scoreOf, weights, queue, stats, recall, nextBatch, interviews, INTERVIEW_DAYS, buildPrompt, readDrafts, applyChecks, keepDrafts, question,
  judgePrompt, keepAttempt, contestable, keepContest, keepBlank, changeQuestion, addDays, day, type Question, type Plan,
} from '../server/recall.ts';

const never = new AbortController().signal;
const FRESH: Plan = { state: 'new', interval: 0, ease: 2.5, reps: 0, lapses: 0, due: '' };
const T = '2026-12-01';

const DRAFT = (card: string) => ({ card, questions: [
  { kind: 'explain', question: 'What is a write-ahead log and why does a database keep one?', model: 'A write-ahead log records every change before it is applied, so that after a crash the database replays it.', points: [{ text: 'Changes are logged before they are applied', weight: 60 }, { text: 'Replay after a crash', weight: 40 }], mistakes: ['It is a backup'] },
  { kind: 'apply', question: 'Your service loses its last writes when it crashes. What would you add, and why?', model: 'Log each write durably before acknowledging it, then apply it; on restart, replay the log from the last checkpoint.', points: [{ text: 'Durable log before the acknowledgement', weight: 3 }, { text: 'Replay from a checkpoint', weight: 1 }] },
  { kind: 'explain', question: 'A second explain question, which is one too many for this card.', model: 'This one is dropped because the card already has its explain question kept.', points: [{ text: 'a', weight: 1 }, { text: 'b', weight: 1 }] },
] });

async function card() {
  const t = await createTrack({ source: 'Databases' });
  await receiveBreakdown(t.id, { sections: [{ name: 'Storage', cards: [{ title: 'Write-ahead log', about: 'Survive a crash.', practice: 'Kill a process mid-write.' }, { title: 'B-tree', about: 'Find a row fast.', practice: 'Draw one.' }] }] });
  const tr = (await track(t.id))!;
  return { tr, wal: tr.sections[0].cards[0], btree: tr.sections[0].cards[1] };
}
// a Track with the two Questions of its first Card written, the Card ticked as learned
async function asked() {
  const { tr, wal, btree } = await card();
  await changeTrack(tr.id, { op: 'card.change', card: wal.id, done: true });
  const drafts = readDrafts({ cards: [DRAFT(wal.id)] }, new Set([wal.id]));
  await keepDrafts(drafts, new Map([[wal.id, tr.id]]));
  const qs = (await recall(tr.id)).queue;
  return { tr, wal, btree, explain: qs.find(q => q.kind === 'explain')!, apply: qs.find(q => q.kind === 'apply')! };
}
const JUDGED = (got: number[], wrong: { text: string; penalty: number }[] = []) => ({ points: got.map((g, i) => ({ n: i + 1, got: g, note: `note ${i + 1}` })), wrong, good: 'Named the log.', missing: 'The replay.', change: 'Say when it is replayed.', better: 'A better answer.', about: 'What this is about.', answer_en: 'The answer in English.' });

beforeEach(() => { vault({}); agent(); });

describe('when a Question comes back', () => {
  test('the four bands of the Score: again, hard, good, easy', () => {
    expect(next(FRESH, 30, T)).toMatchObject({ state: 'learning', interval: 0, due: T, lapses: 1, reps: 0 });
    expect(next(FRESH, 60, T)).toMatchObject({ state: 'review', interval: 1, due: '2026-12-02', lapses: 1, reps: 1 });
    expect(next(FRESH, 80, T)).toMatchObject({ state: 'review', interval: 1, due: '2026-12-02', lapses: 0 });
    expect(next(FRESH, 95, T)).toMatchObject({ interval: 3, due: '2026-12-04', ease: 2.65 });
  });
  test('right answers stretch the interval, a miss starts it again, and the third miss makes a Weak point', () => {
    let p = next(FRESH, 80, T);
    p = next(p, 80, T); expect(p.interval).toBe(3);
    p = next(p, 80, T); expect(p.interval).toBe(8);                          // 3 × 2.5
    p = next(p, 40, T); expect(p).toMatchObject({ state: 'learning', interval: 0, reps: 0, lapses: 1, ease: 2.3 });
    p = next(p, 65, T); expect(p).toMatchObject({ state: 'review', lapses: 2 });
    p = next(p, 20, T); expect(p).toMatchObject({ state: 'weak', lapses: 3 });
  });
  test('the interval never passes a year, and the ease stays between 1.3 and 3', () => {
    let p: Plan = { ...FRESH, state: 'review', interval: 300, reps: 9, ease: 3 };
    p = next(p, 100, T); expect(p.interval).toBe(365); expect(p.ease).toBe(3);
    let q: Plan = { ...FRESH, ease: 1.35 };
    q = next(q, 10, T); expect(q.ease).toBe(1.3);
  });
});

describe('the Score is added up by the server', () => {
  test('each point counts up to its weight, and each wrong statement takes away up to 15, at most 40 in all', () => {
    const pts = [{ text: 'a', weight: 60 }, { text: 'b', weight: 40 }];
    expect(scoreOf(pts, [{ got: 60, note: '' }, { got: 20, note: '' }], [])).toBe(80);
    expect(scoreOf(pts, [{ got: 999, note: '' }, { got: -5, note: '' }], [])).toBe(60);          // a judge cannot give more than the weight
    expect(scoreOf(pts, [{ got: 60, note: '' }, { got: 40, note: '' }], [10, 99])).toBe(75);     // 10 + 15
    expect(scoreOf(pts, [{ got: 60, note: '' }, { got: 40, note: '' }], [15, 15, 15, 15])).toBe(60);
    expect(scoreOf(pts, [{ got: 5, note: '' }], [15])).toBe(0);
  });
  test('weights always add up to exactly 100, in proportion', () => {
    expect(weights([3, 1])).toEqual([75, 25]);
    expect(weights([1, 1, 1])).toEqual([34, 33, 33]);
    expect(weights([0, 'x' as any])).toEqual([50, 50]);
    for (const w of [[7, 13, 2], [1, 1, 1, 1, 1, 1, 1], [33.3, 33.3, 33.4]]) expect(weights(w).reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe('writing the Questions', () => {
  test('only the Cards ticked as learned wait for Questions, unless the whole Track is practised', async () => {
    const { tr, wal, btree } = await card();
    expect((await recall(tr.id)).pending).toEqual([]);
    await changeTrack(tr.id, { op: 'card.change', card: wal.id, done: true });
    expect((await recall(tr.id)).pending.map(p => p.card)).toEqual([wal.id]);
    await changeTrack(tr.id, { op: 'track', recall: true });
    expect((await recall(tr.id)).pending.map(p => p.card)).toEqual([wal.id, btree.id]);
    expect(read(`Learn/${tr.id}/Track.md`)).toContain('recall: all');
    expect((await nextBatch(tr.id)).map(b => b.c.title)).toEqual(['Write-ahead log', 'B-tree']);
    expect(buildPrompt(await nextBatch(tr.id))).toContain(`card "${wal.id}"`);
  });
  test('two Questions per Card, one of each kind, with weights that add up to 100; anything else is dropped', async () => {
    const { wal } = await card();
    const drafts = readDrafts({ cards: [DRAFT(wal.id), DRAFT('c-unknown'), { card: wal.id, questions: 'no' }] }, new Set([wal.id]));
    expect(drafts.map(d => d.kind)).toEqual(['explain', 'apply']);
    expect(drafts[1].points.map(p => p.weight)).toEqual([75, 25]);
    expect(readDrafts({ cards: [{ card: wal.id, questions: [{ kind: 'explain', question: 'short', model: 'm', points: [] }] }] }, new Set([wal.id]))).toEqual([]);
    expect(await failure(() => readDrafts('nothing', new Set()))).toBe('error.bad_data');
  });
  test('the checker corrects a Model answer, and a Question it did not check is not kept', async () => {
    const { wal } = await card();
    const drafts = readDrafts({ cards: [DRAFT(wal.id)] }, new Set([wal.id]));
    const fixed = 'A write-ahead log is appended and flushed before the data pages change; recovery replays it from the last checkpoint.';
    const out = applyChecks(drafts, { checks: [{ n: 1, ok: false, note: 'missed the flush', model: fixed }, { n: 9, ok: true }] });
    expect(out).toHaveLength(1);
    expect(out[0].model).toBe(fixed);
    expect(out[0].points).toEqual(drafts[0].points);                                             // points not given stay as they were
    expect(applyChecks(drafts, { checks: [{ n: 1, ok: false, model: 'too short' }, { n: 2, ok: true }] }).map(d => d.kind)).toEqual(['apply']);
  });
  test('a Question is a note of its own, readable in Obsidian, that the server reads back the same', async () => {
    const { tr, explain } = await asked();
    const q = (await question(tr.id, explain.id))!;
    expect(q).toMatchObject({ card: explain.card, kind: 'explain', state: 'new', reps: 0, last: null });
    expect(q.points.map(p => p.weight)).toEqual([60, 40]);
    expect(q.mistakes).toEqual(['It is a backup']);
    const text = read(`Learn/${tr.id}/recall/${explain.id}.md`);
    expect(text).toContain('# What is a write-ahead log');
    expect(text).toContain('## Model answer\n\nA write-ahead log records');
    expect(text).toContain('## Key points\n\n- 60 · Changes are logged before they are applied\n- 40 · Replay after a crash');
  });
  test('the two runs go one after the other under one lock, and the batch is told in phases', async () => {
    agent({ reply: '```json\n{"cards": []}\n```' });
    const ev = await events(series(never, { kind: 'questions' }, async (ask, send) => {
      send({ type: 'phase', key: 'write' });
      await ask('write', 'opus');
      await ask('check', 'sonnet');
      return { added: 0 };
    }));
    expect(ev.map(e => e.type)).toEqual(['phase', 'done']);
    expect(calls().map(c => flag(c.args, '--model')[0])).toEqual(['opus', 'sonnet']);
    for (const c of calls()) expect(flag(c.args, '--tools')).toEqual(['Read,Glob,Grep,WebSearch,WebFetch']);
  });
});

describe('an Attempt', () => {
  test('the judge gets the rubric and the answer, but no earlier Score of that Question', async () => {
    const { tr, explain } = await asked();
    await keepAttempt(tr.id, explain.id, 'first', JUDGED([60, 40]));
    const p = judgePrompt((await question(tr.id, explain.id))!, 'my answer');
    expect(p).toContain('1. (60) Changes are logged before they are applied');
    expect(p).toContain('"""\nmy answer\n"""');
    expect(p).not.toContain('100');
  });
  test('the Score, the Feedback and the schedule are kept in the note, with the answer in English', async () => {
    const { tr, explain } = await asked();
    const r = await keepAttempt(tr.id, explain.id, 'minha resposta', JUDGED([50, 10], [{ text: 'Called it a backup', penalty: 10 }]));
    expect(r.score).toBe(50);
    expect(r.plan).toMatchObject({ state: 'review', interval: 1, lapses: 1, due: addDays(day(), 1) });
    expect(r.feedback!.wrong).toEqual(['Called it a backup']);
    const q = (await question(tr.id, explain.id))!;
    expect(q).toMatchObject({ last: 50, reps: 1, lapses: 1 });
    expect(q.attempts).toHaveLength(1);
    expect(q.attempts[0]).toMatchObject({ score: 50, answer: 'The answer in English.', contested: false, prior: { state: 'new', reps: 0 } });
    expect(q.feedback).toMatchObject({ score: 50, good: 'Named the log.', better: 'A better answer.', points: [{ got: 50, note: 'note 1' }, { got: 10, note: 'note 2' }] });
  });
  test('a contested Score is judged once more, from where the Question stood before', async () => {
    const { tr, explain } = await asked();
    await keepAttempt(tr.id, explain.id, 'x', JUDGED([20, 0]));
    const { previous, answer } = await contestable(tr.id, explain.id);
    expect([previous.score, answer]).toEqual([20, 'The answer in English.']);
    expect(judgePrompt((await question(tr.id, explain.id))!, answer, { previous, reason: 'I did say it is replayed.' })).toContain('The person contests it: "I did say it is replayed."');
    const r = await keepContest(tr.id, explain.id, JUDGED([60, 30]));
    expect(r).toMatchObject({ score: 90, contested: true, plan: { state: 'review', lapses: 0, interval: 3 } });
    const q = (await question(tr.id, explain.id))!;
    expect(q.attempts.map(a => [a.score, a.contested])).toEqual([[90, true]]);
    expect(await failure(() => contestable(tr.id, explain.id))).toBe('error.contested');
  });
  test("'I do not know' is a Score of 0 with no judge, and it cannot be contested", async () => {
    const { tr, explain } = await asked();
    const r = await keepBlank(tr.id, explain.id);
    expect(r).toMatchObject({ score: 0, plan: { state: 'learning', lapses: 1 } });
    expect(r.model).toContain('A write-ahead log');
    expect(calls()).toEqual([]);
    expect(await failure(() => contestable(tr.id, explain.id))).toBe('error.contested');
  });
  test('a Model answer reported wrong takes the Question out of the queue until it is fixed', async () => {
    const { tr, explain } = await asked();
    await changeQuestion(tr.id, explain.id, { report: true });
    let p = await recall(tr.id);
    expect(p.queue.map(q => q.id)).not.toContain(explain.id);
    expect(p.reported.map(q => q.id)).toEqual([explain.id]);
    await changeQuestion(tr.id, explain.id, { model: 'A corrected model answer that is long enough.' });
    p = await recall(tr.id);
    expect(p.queue.map(q => q.id)).toContain(explain.id);
    expect((await question(tr.id, explain.id))!.model).toBe('A corrected model answer that is long enough.');
    expect(await failure(() => changeQuestion(tr.id, explain.id, { model: 'x' }))).toBe('error.model_short');
    expect(await failure(() => changeQuestion(tr.id, 'q-nothere', {}))).toBe('error.question_missing');
  });
  test('the Questions follow their Card to another Track, and go to the trash with it', async () => {
    const { tr, wal, explain } = await asked();
    const other = await createTrack({ source: 'Recovery' });
    await changeTrack(tr.id, { op: 'card.send', card: wal.id, track: other.id });
    expect(exists(`Learn/${tr.id}/recall/${explain.id}.md`)).toBe(false);
    const moved = (await question(other.id, explain.id))!;
    expect(moved.card).toBe((await track(other.id))!.sections[0].cards[0].id);
    await changeTrack(other.id, { op: 'card.remove', card: moved.card });
    expect(readdirSync(join(VAULT, 'Learn', other.id, 'recall'))).toEqual([]);
  });
});

describe('the session and the scoreboard', () => {
  const q = (id: string, o: Partial<Question>): Question => ({ ...FRESH, id, track: 't', card: 'c', kind: 'explain', question: id, model: '', points: [], mistakes: [], created: '2026-11-01', last: null, attempts: [], feedback: null, correction: null, ...o } as Question);
  test('due Questions first, the longest overdue first; then at most five new; weak and reported ones never', () => {
    const qs = [
      q('later', { state: 'review', due: '2026-12-05' }), q('due', { state: 'review', due: '2026-12-01' }), q('old', { state: 'review', due: '2026-11-20' }),
      q('weak', { state: 'weak', due: '2026-11-01' }), q('bad', { state: 'reported', due: '2026-11-01' }), q('again', { state: 'learning', due: T }),
      ...Array.from({ length: 7 }, (_, i) => q(`new${i}`, { created: `2026-11-0${i + 1}` })),
    ];
    expect(queue(qs, T).map(x => x.id)).toEqual(['old', 'due', 'again', 'new0', 'new1', 'new2', 'new3', 'new4']);
    const started = [...qs, q('today', { state: 'review', due: '2026-12-02', attempts: [{ when: `${T} 08:00`, score: 80, answer: '', prior: FRESH, contested: false }] })];
    expect(queue(started, T).filter(x => x.id.startsWith('new'))).toHaveLength(4);
  });
  test('streak, retention of spaced answers, mastered Questions and the average per Track', () => {
    const a = (when: string, score: number, reps: number) => ({ when: `${when} 09:00`, score, answer: '', prior: { ...FRESH, reps }, contested: false });
    const qs = [
      q('a', { track: 't1', last: 80, interval: 30, state: 'review', attempts: [a('2026-11-29', 80, 0), a('2026-11-30', 90, 1), a(T, 60, 2)] }),
      q('b', { track: 't2', last: 40, attempts: [a('2026-11-25', 40, 0)] }),
    ];
    const s = stats(qs, { t1: 'One' }, T);
    expect(s).toMatchObject({ streak: 3, retention: 50, reviewed: 2, mastered: 1, total: 2 });
    expect(s.tracks).toEqual([{ id: 't1', title: 'One', average: 80, count: 1 }, { id: 't2', title: 't2', average: 40, count: 1 }]);
    expect(stats(qs, {}, '2026-12-02').streak).toBe(3);                                         // before today's first answer
    expect(stats(qs, {}, '2026-12-03').streak).toBe(0);
  });
});

describe('the judge', () => {
  test('runs with no tool at all, no MCP server, and rules of its own', async () => {
    agent({ reply: '{"ok": 1}' });
    const ev = await events(judge('judge this', never, { kind: 'grade', model: 'sonnet', after: async r => ({ got: r }) }));
    expect(ev.at(-1)).toMatchObject({ type: 'done', got: '{"ok": 1}' });
    const [c] = calls();
    expect(c.args[c.args.indexOf('--tools') + 1]).toBe('');
    expect(c.args).not.toContain('--allowedTools');
    // the only tool named is the one denied in every mode (docs/adr/0010)
    const named = c.args.filter(x => !x.startsWith('WebFetch(domain:') && x !== JUDGE_RULES).join(' ');
    expect(named).not.toMatch(/\b(Read|Edit|Write|Glob|Grep|WebSearch|WebFetch|ToolSearch|Bash)\b/);
    expect(c.args).toContain('--strict-mcp-config');
    expect(flag(c.args, '--append-system-prompt')).toEqual([JUDGE_RULES]);
  });
  test('has a lane of its own: it runs while another job works, but only one judge at a time', async () => {
    agent({ reply: '{}', delay: 600 });
    const long = events(job('a lesson', never, { readOnly: true }));
    await Bun.sleep(100);
    const [first, second] = await Promise.all([
      events(judge('one', never, { kind: 'grade', after: async () => ({}) })),
      (async () => { await Bun.sleep(100); return events(judge('two', never, { kind: 'grade', after: async () => ({}) })); })(),
    ]);
    expect(first.at(-1).type).toBe('done');
    expect(second.at(-1)).toMatchObject({ type: 'error' });
    expect((await long).at(-1).type).toBe('done');
  });
  test('leaves no commit of its own in a vault under Git', async () => {
    const { tr, explain } = await asked();
    const git = (...a: string[]) => Bun.spawnSync(['git', '-C', VAULT, ...a]).stdout.toString().trim();
    Bun.spawnSync(['git', 'init', '-q', VAULT]);
    agent({ reply: '```json\n' + JSON.stringify(JUDGED([60, 40])) + '\n```' });
    const q = (await question(tr.id, explain.id))!;
    const ev = await events(judge(judgePrompt(q, 'answer'), never, { kind: 'grade', after: async r => keepAttempt(tr.id, explain.id, 'answer', JSON.parse(r.replace(/```(json)?/g, ''))) }));
    expect(ev.at(-1)).toMatchObject({ type: 'done', score: 100 });
    expect(git('rev-list', '--all', '--count') || '0').toBe('0');
  });
});

describe('before an interview', () => {
  const q = (id: string, o: Partial<Question>): Question => ({ ...FRESH, id, track: 't', card: 'c', kind: 'explain', question: id, model: '', points: [], mistakes: [], created: '2026-11-01', last: null, attempts: [], feedback: null, correction: null, from: '', variant: '', ...o } as Question);
  test('the Questions of its Track go first, what would come back by that day is due now, and its new ones are not held back', () => {
    const qs = [
      q('other-due', { track: 'o', state: 'review', due: '2026-11-30' }),
      ...Array.from({ length: 6 }, (_, i) => q(`other-new${i}`, { track: 'o', created: `2026-11-0${i + 1}` })),
      q('job-soon', { track: 'job', state: 'review', due: '2026-12-03' }),             // before the interview: now
      q('job-after', { track: 'job', state: 'review', due: '2026-12-20' }),            // known well: left alone
      q('job-today', { track: 'job', state: 'learning', due: T }),
      q('job-weak', { track: 'job', state: 'weak', due: T }),
      ...Array.from({ length: 6 }, (_, i) => q(`job-new${i}`, { track: 'job', created: `2026-11-0${i + 1}` })),
    ];
    const ids = queue(qs, T, new Map([['job', '2026-12-04']])).map(x => x.id);
    expect(ids.slice(0, 8)).toEqual(['job-today', 'job-soon', 'job-new0', 'job-new1', 'job-new2', 'job-new3', 'job-new4', 'job-new5']);
    expect(ids).not.toContain('job-after');
    expect(ids).not.toContain('job-weak');
    expect(ids.slice(8)).toEqual(['other-due', 'other-new0', 'other-new1', 'other-new2', 'other-new3', 'other-new4']);
    expect(queue(qs, T).map(x => x.id)).not.toContain('job-soon');                        // with no interview, it waits its day
  });
  test('an interview is the dated current step of an open process with a track, in the days ahead', async () => {
    const { tr: t, explain } = await asked(), tr = t.id;
    const p = await createProcess({ company: 'Acme', role: 'Engineer' });
    const other = await createProcess({ company: 'Initech', role: 'Engineer' });
    await changeProcess(p.id, { steps: [{ name: 'Applied', done: true, when: '' }, { name: 'Technical', done: false, when: `${addDays(day(), 2)} 10:00` }] });
    await changeProcess(other.id, { steps: [{ name: 'Technical', done: false, when: addDays(day(), INTERVIEW_DAYS + 1) }] });
    expect(await interviews([(await track(tr))!])).toEqual([]);                               // no track of that process yet
    const { linkTrack } = await import('../server/learn.ts');
    await linkTrack(tr, p.id);
    const r = await recall(tr);
    expect(r.interviews).toEqual([{ track: tr, process: p.id, company: 'Acme', role: 'Engineer', step: 'Technical', when: `${addDays(day(), 2)} 10:00` }]);
    expect(r.queue.find(x => x.id === explain.id)?.interview).toBe(true);
    await changeProcess(p.id, { outcome: 'withdrawn' });
    expect((await recall(tr)).interviews).toEqual([]);
  });
});
