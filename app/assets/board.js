// The pure pieces of the Interviews board: where a card sits, what dropping it asks of the server, the order of the
// Openings and the sections of a Dossier. No page in here, so tests/pages.test.ts can run them.

// The column of a Process is the Step it is at: the first one not done. With every Step done it stays in the last.
export const columnOf = p => (p.steps.length ? (p.current < 0 ? p.steps.length - 1 : p.current) : 0);
export const columnCount = (processes, defaults) => Math.max(defaults.length, 1, ...processes.map(p => p.steps.length));
// What a card dropped on column j asks of the server: every Step before j done, and an ended Process open again.
// null when nothing would change, or when the Process has no such Step.
export function dropChange(p, j) {
  if (!Number.isInteger(j) || j < 0 || j >= p.steps.length || (j === columnOf(p) && !p.outcome && p.current >= 0)) return null;
  return { outcome: '', steps: p.steps.map((s, k) => ({ ...s, done: k < j })) };
}
// the best Fit first; inside a level, the latest posting
const RANK = { high: 0, medium: 1, '': 2, low: 3 };
export const byFit = (a, b) => (RANK[a.fit] ?? 3) - (RANK[b.fit] ?? 3) || (b.posted || '').localeCompare(a.posted || '');
// "## Heading" starts a section of a Dossier; what comes before the first one is the summary, with no title
export function sections(text) {
  const out = []; let now = { title: '', body: [] };
  for (const line of String(text).replace(/\r/g, '').replace(/^# .*\n+/, '').split('\n')) {
    const h = line.match(/^##\s+(.*)$/);
    if (h) { out.push(now); now = { title: h[1].trim(), body: [] }; } else now.body.push(line);
  }
  out.push(now);
  return out.map(s => ({ title: s.title, text: s.body.join('\n').trim() })).filter(s => s.text);
}
