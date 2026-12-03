// Every run of the agent leaves one line in the month's usage note; scripts/usage.ts sums the lines up.
import { test, expect, describe, beforeEach } from 'bun:test';
import { vault, read, agent, events } from './helpers.ts';
import { ask, job, alone } from '../server/agent.ts';
import { recordJob, jobs, summary } from '../server/usage.ts';
import { state } from '../server/vault.ts';

const never = new AbortController().signal;
const month = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
beforeEach(() => { vault({}); agent(); });

describe('the usage note', () => {
  test('a chat, a job and a routine each leave a line with the kind, the mode, the model, the time and the cost', async () => {
    await events(ask('hello', 'opus', never));
    await events(job('read a posting', never, { readOnly: true, kind: 'posting' }));
    await alone('refresh', { kind: 'dossier' });
    const list = await jobs();
    expect(list.map(j => [j.kind, j.mode, j.model, j.result])).toEqual([['chat', 'chat', 'opus', 'ok'], ['posting', 'read-only', 'sonnet', 'ok'], ['dossier', 'unattended', 'sonnet', 'ok']]);
    for (const j of list) { expect(j.cost).toBeCloseTo(0.0123, 4); expect(j.seconds).toBeGreaterThanOrEqual(0); expect(j.when).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d$/); }
  });
  test('a run that failed is on record as an error', async () => {
    agent({ fail: 'boom' });
    await events(ask('hello', 'sonnet', never));
    expect((await jobs()).map(j => j.result)).toEqual(['error']);
  });
  test('it is a readable table in a note of the month, which is not a layer of the prism', async () => {
    await recordJob({ kind: 'chat', mode: 'chat', model: 'sonnet', seconds: 12.34, cost: 0.05, result: 'ok' }, new Date(2026, 10, 25, 9, 5));
    await recordJob({ kind: 'a|b\nc', mode: 'chat', model: 'sonnet', seconds: 1, cost: 0, result: 'ok' }, new Date(2026, 10, 25, 9, 6));
    const text = read('Aether/Usage/2026-11.md');
    expect(text).toContain('# Usage 2026-11');
    expect(text).toContain('| 2026-11-25 09:05 | chat | chat | sonnet | 12.3 | 0.0500 | ok |');
    expect(text.match(/^\| when /gm)!.length).toBe(1);               // the heading of the table is written once
    expect((await jobs('2026-11')).map(j => j.kind)).toEqual(['chat', 'a b c']);   // a kind cannot break the table
    expect(await jobs('2026-10')).toEqual([]);
    expect((await state()).total).toBe(0);
  });
  test('the summary gives the median, the 90th percentile and the total', () => {
    expect(summary([5, 1, 3, 2, 4, 10, 6, 7, 8, 9])).toEqual({ n: 10, p50: 5, p90: 9, total: 55 });
    expect(summary([7])).toEqual({ n: 1, p50: 7, p90: 7, total: 7 });
    expect(summary([])).toEqual({ n: 0, p50: 0, p90: 0, total: 0 });
  });
  test('the month of this run is the note it went to', async () => {
    await alone('x', { readOnly: true, kind: 'brief' });
    expect(read(`Aether/Usage/${month()}.md`)).toContain('| brief | read-only | sonnet |');
  });
});
