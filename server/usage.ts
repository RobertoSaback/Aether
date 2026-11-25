// Usage: one line for every run of the agent, in a note per month (Aether/Usage/2026-11.md).
// It answers "what does each kind of job take and use?" with every run instead of one measurement; scripts/usage.ts
// sums it up. The cost is what the CLI reports: the USD-equivalent of subscription usage, not a charge.
import { appendFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { VAULT } from './vault.ts';

const FOLDER = join(VAULT, 'Aether', 'Usage');
export type Job = { when: string; kind: string; mode: string; model: string; seconds: number; cost: number; result: string };

const pad = (v: number) => String(v).padStart(2, '0');
const cell = (v: unknown) => String(v ?? '').replace(/[|\r\n]+/g, ' ').trim();
const head = (month: string) => `---
tags: [aether]
---

# Usage ${month}

Every run of the agent this month. The cost is the USD-equivalent of the Claude subscription usage, not a charge.

| when | kind | mode | model | seconds | cost | result |
| --- | --- | --- | --- | --- | --- | --- |
`;

export async function recordJob(j: Omit<Job, 'when'>, now = new Date()) {
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`, file = join(FOLDER, `${month}.md`);
  const when = `${month}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const row = `| ${[when, j.kind, j.mode, j.model, j.seconds.toFixed(1), j.cost.toFixed(4), j.result].map(cell).join(' | ')} |\n`;
  await mkdir(FOLDER, { recursive: true });
  let started = true;
  try { await readFile(file); } catch { started = false; }
  await appendFile(file, started ? row : head(month) + row);
}

// The runs on record, oldest first; of one month ("2026-11") or of all of them.
export async function jobs(month = ''): Promise<Job[]> {
  let names: string[] = [];
  try { names = (await readdir(FOLDER)).filter(n => /^\d{4}-\d{2}\.md$/.test(n) && (!month || n === `${month}.md`)).sort(); } catch {}
  const out: Job[] = [];
  for (const n of names) {
    for (const l of (await readFile(join(FOLDER, n), 'utf8')).split('\n')) {
      const c = l.split('|').map(s => s.trim());
      if (c.length < 9 || !/^\d{4}-\d{2}-\d{2} \d\d:\d\d$/.test(c[1])) continue;
      out.push({ when: c[1], kind: c[2], mode: c[3], model: c[4], seconds: Number(c[5]) || 0, cost: Number(c[6]) || 0, result: c[7] });
    }
  }
  return out;
}

// n, median, 90th percentile and total of a list of numbers (nearest rank: with few runs the percentiles are indicative)
export function summary(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b), at = (p: number) => (s.length ? s[Math.max(0, Math.ceil(p * s.length) - 1)] : 0);
  return { n: s.length, p50: at(0.5), p90: at(0.9), total: s.reduce((a, b) => a + b, 0) };
}
