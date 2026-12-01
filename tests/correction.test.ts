// The Correction of a Recall Question: asked for by the user, written by a queue when the agent is free, with the pen
// only on its one file, and shown when ready (docs/adr/0026).
import { test, expect, describe, beforeEach } from 'bun:test';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vault, put, agent, calls, flag, events, failure, VAULT } from './helpers.ts';

const SKILLS = process.env.AETHER_SKILLS_DIR!;          // a throwaway folder, made by tests/setup.ts
const { createTrack, receiveBreakdown, changeTrack, track } = await import('../server/learn.ts');
const { readDrafts, keepDrafts, keepAttempt, keepBlank, question, recall, changeQuestion } = await import('../server/recall.ts');
const { requestCorrection, kick, correctionPrompt, correctionFile, correctionRel, resumeCorrections, unseenCorrections, typicalCost } = await import('../server/correction.ts');
const { job } = await import('../server/agent.ts');
const { notices } = await import('../server/routines.ts');

const never = new AbortController().signal;
const skill = (on: boolean) => {
  mkdirSync(join(SKILLS, 'lesson'), { recursive: true });
  if (on) { writeFileSync(join(SKILLS, 'lesson', 'SKILL.md'), '---\nname: lesson\n---\n\nTHE LESSON SKILL BODY'); writeFileSync(join(SKILLS, 'lesson', 'STYLE.md'), 'THE STYLE'); }
  else for (const f of ['SKILL.md', 'STYLE.md']) { try { require('node:fs').rmSync(join(SKILLS, 'lesson', f)); } catch {} }
};
const JUDGED = { points: [{ n: 1, got: 20 }, { n: 2, got: 0 }], wrong: [{ text: 'Called it a backup.', penalty: 10 }], good: 'Named the log.', missing: 'The replay.', change: 'Say when it is replayed.', better: 'b', about: 'a', answer_en: 'It is a backup of the data.' };

async function asked() {
  const t = await createTrack({ source: 'Databases' });
  await receiveBreakdown(t.id, { sections: [{ name: 'Storage', cards: [{ title: 'Write-ahead log', about: 'Survive a crash.', practice: 'Kill it.' }] }] });
  const card = (await track(t.id))!.sections[0].cards[0];
  await changeTrack(t.id, { op: 'card.change', card: card.id, done: true });
  await keepDrafts(readDrafts({ cards: [{ card: card.id, questions: [{ kind: 'explain', question: 'What is a write-ahead log, and why keep one?', model: 'A write-ahead log records each change before it is applied, so a crash can be recovered by replaying it.', points: [{ text: 'Logged before applied', weight: 60 }, { text: 'Replayed after a crash', weight: 40 }], mistakes: ['It is a backup'] }] }] }, new Set([card.id])), new Map([[card.id, t.id]]));
  const q = (await recall(t.id)).queue[0];
  return { tr: t.id, card: card.id, id: q.id };
}
const state = async (tr: string, id: string) => (await question(tr, id))!.correction;

beforeEach(() => { vault({}); agent(); skill(true); });

describe('asking for a Correction', () => {
  test('only after an answer, only with the lesson skill installed, and asking twice queues it once', async () => {
    const { tr, id } = await asked();
    expect(await failure(() => requestCorrection(tr, id))).toBe('error.correction_early');
    await keepAttempt(tr, id, 'x', JUDGED);
    skill(false);
    expect(await failure(() => requestCorrection(tr, id))).toBe('error.lesson_skill');
    skill(true);
    agent({ delay: 300 });
    const first = await requestCorrection(tr, id);
    expect(first.state).toBe('queued');
    expect((await requestCorrection(tr, id)).at).toBe(first.at);
    expect(await failure(() => requestCorrection(tr, 'q-nothere'))).toBe('error.question_missing');
    await kick();
  });
  test('the prompt starts from the last answer, knows the earlier ones, and ends with the model answer', async () => {
    const { tr, id } = await asked();
    await keepBlank(tr, id);
    await keepAttempt(tr, id, 'x', JUDGED);
    const q = (await question(tr, id))!;
    const p = await correctionPrompt(q);
    expect(p).toContain('the question "What is a write-ahead log, and why keep one?", about the card "Write-ahead log" of the study track "Databases"');
    expect(p).toContain('score 0: (did not know)');
    expect(p).toContain('score 10: "It is a backup of the data."');              // 20 for the points, less 10 for the wrong statement
    expect(p).toContain('- wrong: Called it a backup.');
    expect(p).toContain('"Answers that fit"');
    expect(p).toContain('A write-ahead log records each change before it is applied');
    expect(p).toContain(`The file to write is "${correctionRel(q)}"`);
    expect(p).toContain('the card has no lesson yet');
    expect(p).toContain('THE LESSON SKILL BODY');
    put(`Learn/${tr}/lessons/${q.card}/lesson.html`, '<html>lesson</html>');
    expect(await correctionPrompt(q)).toContain(`the card already has a lesson, "Learn/${tr}/lessons/${q.card}/lesson.html": read it`);
  });
});

describe('the queue', () => {
  test('writes with the pen only on the one file, and a file written during the run makes it ready, not yet seen', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'x', JUDGED);
    const q = (await question(tr, id))!;
    agent({ delay: 400 });
    await requestCorrection(tr, id);
    setTimeout(() => put(correctionRel(q), '<html>the correction</html>'), 150);
    await kick();
    expect(await state(tr, id)).toMatchObject({ state: 'ready', seen: false });
    const [c] = calls();
    expect(flag(c.args, '--allowedTools').filter(a => /^(Edit|Write)/.test(a))).toEqual([`Edit(/${VAULT}/${correctionRel(q)})`, `Write(/${VAULT}/${correctionRel(q)})`]);
    expect(await correctionFile(tr, id)).toBe(join(VAULT, correctionRel(q)));
    expect(await unseenCorrections()).toBe(1);
    expect((await notices()).corrections).toBe(1);
    expect((await recall(tr)).corrections.map((x: any) => [x.id, x.correction.state])).toEqual([[id, 'ready']]);
    await changeQuestion(tr, id, { seen: true });
    expect(await unseenCorrections()).toBe(0);
    expect((await typicalCost())?.n).toBe(1);
  });
  test('an agent that answers without writing the file leaves an error, and nothing to open', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'x', JUDGED);
    await requestCorrection(tr, id);
    await kick();
    expect(await state(tr, id)).toMatchObject({ state: 'error', error: 'The agent finished without writing the correction. Ask for it again.' });
    expect(await correctionFile(tr, id)).toBeNull();
  });
  test('while the agent is busy the request waits in the queue, and is written once it is free', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'x', JUDGED);
    agent({ delay: 500 });
    const chat = events(job('a long job', never, { readOnly: true }));
    await Bun.sleep(100);
    await requestCorrection(tr, id);
    await kick();
    expect((await state(tr, id))!.state).toBe('queued');
    await chat;
    agent();
    await kick();
    expect((await state(tr, id))!.state).toBe('error');                                        // ran: the stand-in writes nothing
  });
  test('a Correction that was being written when the server stopped goes back into the queue', async () => {
    const { tr, id } = await asked();
    await keepAttempt(tr, id, 'x', JUDGED);
    const q = (await question(tr, id))!;
    q.correction = { state: 'writing', at: new Date().toISOString(), seen: true, error: '' };
    const { save } = await import('../server/recall.ts');
    await save(q);
    await resumeCorrections();
    expect(calls()).toHaveLength(1);
    expect((await state(tr, id))!.state).toBe('error');
  });
  test('the folder with the Corrections follows its Card to another Track', async () => {
    const { tr, id, card } = await asked();
    await keepAttempt(tr, id, 'x', JUDGED);
    const q = (await question(tr, id))!;
    put(correctionRel(q), '<html>c</html>');
    const other = await createTrack({ source: 'Recovery' });
    await changeTrack(tr, { op: 'card.send', card, track: other.id });
    const moved = (await question(other.id, id))!;
    expect(existsSync(join(VAULT, correctionRel(moved)))).toBe(true);
    expect(existsSync(join(VAULT, correctionRel(q)))).toBe(false);
  });
});
