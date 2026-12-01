// The Variant of a Recall Question: a miss recovered asks for one new Question about the same idea from another angle,
// written and checked by two read-only runs when the agent is free (docs/adr/0026). And a Weak point put back in the queue.
import { test, expect, describe, beforeEach } from 'bun:test';
import { vault, agent, calls, flag, events } from './helpers.ts';
import { createTrack, receiveBreakdown, changeTrack, track } from '../server/learn.ts';
import { readDrafts, keepDrafts, keepAttempt, keepBlank, keepContest, question, recall, changeQuestion, variantPrompt, allQuestions, addDays, day, VARIANT_DAYS } from '../server/recall.ts';
import { kickVariants } from '../server/variant.ts';
import { job } from '../server/agent.ts';

const never = new AbortController().signal;
const judged = (got: number[]) => ({ points: got.map((g, i) => ({ n: i + 1, got: g })), wrong: [], good: '', missing: '', change: '', better: '', about: '', answer_en: `answer worth ${got.reduce((a, b) => a + b, 0)}` });
const VARIANT = { question: { question: 'Without a write-ahead log, what exactly is lost when a database crashes mid-commit?', model: 'The changes acknowledged but not yet written to the data pages are lost, and a page half written may be corrupt; the log is what lets recovery redo or undo them.', points: [{ text: 'Acknowledged changes are lost', weight: 50 }, { text: 'Half-written pages', weight: 50 }], mistakes: ['Thinking the OS cache makes it safe'] } };
const reply = (checks: unknown) => agent({ reply: '```json\n' + JSON.stringify({ ...VARIANT, checks }) + '\n```' });

async function asked() {
  const t = await createTrack({ source: 'Databases' });
  await receiveBreakdown(t.id, { sections: [{ name: 'Storage', cards: [{ title: 'Write-ahead log', about: 'Survive a crash.', practice: 'Kill it.' }] }] });
  const card = (await track(t.id))!.sections[0].cards[0];
  await changeTrack(t.id, { op: 'card.change', card: card.id, done: true });
  await keepDrafts(readDrafts({ cards: [{ card: card.id, questions: [{ kind: 'explain', question: 'What is a write-ahead log, and why keep one?', model: 'A write-ahead log records each change before it is applied, so a crash can be recovered by replaying it.', points: [{ text: 'Logged before applied', weight: 60 }, { text: 'Replayed after a crash', weight: 40 }] }] }] }, new Set([card.id])), new Map([[card.id, t.id]]));
  return { tr: t.id, id: (await recall(t.id)).queue[0].id };
}
const q = (tr: string, id: string) => question(tr, id).then(x => x!);

beforeEach(() => { vault({}); agent(); });

describe('a miss recovered asks for a Variant', () => {
  test('a right answer after a miss asks for one; a right answer the first time does not', async () => {
    const { tr, id } = await asked();
    expect((await keepAttempt(tr, id, 'a', judged([60, 30]))).variant).toBe('');
    expect((await keepAttempt(tr, id, 'b', judged([20, 0]))).variant).toBe('');
    expect((await keepAttempt(tr, id, 'c', judged([60, 20]))).variant).toBe('wanted');
    expect(variantPrompt(await q(tr, id))).toContain('- score 20: "answer worth 20"');
  });
  test('a contest that lifts a miss over the line asks for one too, and "I do not know" counts as a miss', async () => {
    const { tr, id } = await asked();
    await keepBlank(tr, id);
    await keepAttempt(tr, id, 'x', judged([30, 10]));
    expect((await keepContest(tr, id, judged([60, 30]))).variant).toBe('wanted');
  });
});

describe('the queue of Variants', () => {
  test('writes it and has it checked, read-only, and the Variant waits a few days; the first Question gets no other', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'b', judged([10, 0]));
    await keepAttempt(tr, id, 'c', judged([60, 30]));
    reply([{ n: 1, ok: true }]);
    await kickVariants();
    const all = await recall(tr);
    const variant = (await allQuestions()).find(x => x.kind === 'variant')!;
    expect(variant).toMatchObject({ kind: 'variant', from: id, state: 'review', reps: 0, due: addDays(day(), VARIANT_DAYS), question: VARIANT.question.question });
    expect((await q(tr, id)).variant).toBe('made');
    expect(all.queue.map(x => x.id)).not.toContain(variant.id);                                  // not today
    expect(calls().map(c => [flag(c.args, '--model')[0], flag(c.args, '--tools')[0]])).toEqual([['opus', 'Read,Glob,Grep,WebSearch,WebFetch'], ['sonnet', 'Read,Glob,Grep,WebSearch,WebFetch']]);
    await keepAttempt(tr, id, 'd', judged([10, 0]));
    await keepAttempt(tr, id, 'e', judged([60, 40]));
    expect((await q(tr, id)).variant).toBe('made');
    expect(variantPrompt(variant)).toContain('THE QUESTION: Without a write-ahead log');
  });
  test('a Variant the checker does not pass is dropped, and not tried again', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'b', judged([10, 0]));
    await keepAttempt(tr, id, 'c', judged([60, 30]));
    reply([{ n: 1, ok: false, model: 'short' }]);
    await kickVariants();
    expect((await q(tr, id)).variant).toBe('error');
    expect((await allQuestions()).some(x => x.kind === 'variant')).toBe(false);
  });
  test('while the agent is busy the mark stays, for the queue to try again', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'b', judged([10, 0]));
    await keepAttempt(tr, id, 'c', judged([60, 30]));
    agent({ delay: 400 });
    const other = events(job('a long job', never, { readOnly: true }));
    await Bun.sleep(80);
    await kickVariants();
    expect((await q(tr, id)).variant).toBe('wanted');
    await other;
  });
});

describe('a Weak point', () => {
  test('three misses take it out of the queue; put back, it starts over today', async () => {
    const { tr, id } = await asked();
    for (const n of [10, 20, 30]) await keepAttempt(tr, id, 'x', judged([n, 0]));
    let r = await recall(tr);
    expect([r.queue.length, r.weak.map(x => x.id)]).toEqual([0, [id]]);
    await changeQuestion(tr, id, { revive: true });
    expect(await q(tr, id)).toMatchObject({ state: 'learning', lapses: 0, reps: 0, due: day() });
    r = await recall(tr);
    expect([r.queue.map(x => x.id), r.weak]).toEqual([[id], []]);
  });
});
