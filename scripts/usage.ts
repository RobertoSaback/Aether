#!/usr/bin/env bun
// Sums up the usage notes of the vault: for each kind of job, how many runs, how long they take and what they use.
//   bun scripts/usage.ts            every month on record
//   bun scripts/usage.ts 2026-11    one month
// It reads Aether/Usage/ in the vault AETHER_VAULT points at (default ~/Notas) and spends no plan usage.
import { jobs, summary } from '../server/usage.ts';

const month = process.argv[2] || '';
if (month && !/^\d{4}-\d{2}$/.test(month)) { console.error('Give the month as YYYY-MM.'); process.exit(2); }
const all = await jobs(month);
if (!all.length) { console.log(`No run on record${month ? ` for ${month}` : ''}.`); process.exit(0); }

const kinds = [...new Set(all.map(j => j.kind))].sort();
const rows = [['kind', 'runs', 'errors', 's p50', 's p90', 'cost p50', 'cost total']];
for (const kind of [...kinds, '']) {
  const of = kind ? all.filter(j => j.kind === kind) : all;
  const time = summary(of.filter(j => j.result === 'ok').map(j => j.seconds)), cost = summary(of.map(j => j.cost));
  rows.push([kind || 'all', String(of.length), String(of.filter(j => j.result !== 'ok').length), time.p50.toFixed(1), time.p90.toFixed(1), cost.p50.toFixed(4), cost.total.toFixed(2)]);
}
const width = rows[0].map((_, c) => Math.max(...rows.map(r => r[c].length)));
console.log(`${all[0].when} to ${all[all.length - 1].when}. Times are of the runs that worked; with few runs the percentiles are indicative.\n`);
for (const r of rows) console.log(r.map((v, c) => (c ? v.padStart(width[c]) : v.padEnd(width[c]))).join('  '));
