#!/usr/bin/env bun
// Measures the search against questions whose answer is known, so a change to the index can be compared before and after.
//   bun scripts/search-eval.ts <cases.jsonl> [k]      (k defaults to 5)
// One case per line: {"query": "what did I decide about the bank", "expected": "Meetings/Bank.md"}
// The cases are your own searches over your own notes: keep the file outside the repository.
// It prints recall@k (how often the note is among the first k) and the mean reciprocal rank, then every case that was
// not first. It searches the vault AETHER_VAULT points at (default ~/Notas) and spends no plan usage.
import { readFileSync } from 'node:fs';
import { search } from '../server/search.ts';

const [file, kArg] = process.argv.slice(2);
if (!file) { console.error('Usage: bun scripts/search-eval.ts <cases.jsonl> [k]'); process.exit(2); }
const k = Math.max(1, Number(kArg) || 5);
const cases: { query: string; expected: string }[] = readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(l => JSON.parse(l));
if (!cases.length) { console.error(`No case in ${file}.`); process.exit(2); }

let within = 0, reciprocal = 0;
const notFirst: string[] = [];
for (const c of cases) {
  const ids = (await search(c.query, 50)).map(h => h.id), rank = ids.indexOf(c.expected) + 1;
  if (rank && rank <= k) within++;
  if (rank) reciprocal += 1 / rank;
  if (rank !== 1) notFirst.push(`${!rank ? 'not found' : rank > k ? `rank ${rank}, outside the first ${k}` : `rank ${rank}`}: ${c.query}\n  expected ${c.expected}\n  got      ${ids.slice(0, k).join(', ') || 'nothing'}`);
}
console.log(JSON.stringify({ cases: cases.length, [`recall@${k}`]: +(within / cases.length).toFixed(3), mrr: +(reciprocal / cases.length).toFixed(3) }));
if (notFirst.length) console.log('\n' + notFirst.join('\n\n'));
