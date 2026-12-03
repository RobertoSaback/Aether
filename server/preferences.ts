// Preferences: the note Aether/Preferences.md, with the user's work profile and planning defaults.
// A section the server does not know (the Travel section of an older vault, one the user added) is kept as it is.
import { join } from 'node:path';
import { VAULT } from './vault.ts';
import { fields, section, writeFields, readDoc, writeDoc, one } from './cards.ts';

const FILE = join(VAULT, 'Aether', 'Preferences.md');
export const FIELDS = {
  work: ['skills', 'seniority', 'kind', 'min_hourly', 'min_monthly', 'currency', 'mode', 'countries', 'languages', 'avoid'],
  planner: ['day_start', 'day_end', 'focus_minutes', 'break_minutes', 'city'],
} as const;
type Area = keyof typeof FIELDS;
const HEADING: Record<Area, string> = { work: 'Work', planner: 'Planner' };
export type Preferences = Record<Area, Record<string, string>>;

export async function preferences(): Promise<Preferences> {
  const doc = await readDoc(FILE);
  const out = { work: {}, planner: {} } as Preferences;
  for (const a of Object.keys(FIELDS) as Area[]) {
    const read = doc ? fields(section(doc.body, HEADING[a])) : {};
    for (const k of FIELDS[a]) out[a][k] = read[k] || '';
  }
  return out;
}

export async function savePreferences(d: any): Promise<Preferences> {
  const cur = await preferences(), doc = await readDoc(FILE);
  for (const a of Object.keys(FIELDS) as Area[]) for (const k of FIELDS[a]) if (d?.[a] && k in d[a]) cur[a][k] = one(d[a][k]).slice(0, 300);
  await writeDoc(FILE, `---
tags: [aether]
---

# Preferences

Aether starts every day of the Planner from this note; the agent reads the Work section when the subject is work. Edit it here or from the screens.

## Work

${writeFields(cur.work, [...FIELDS.work])}

## Planner

${writeFields(cur.planner, [...FIELDS.planner])}
${doc ? others(doc.body) : ''}`);
  return cur;
}
// The "## " sections of the note that are not the server's own, with their text, as they were.
function others(body: string): string {
  const known = new Set(Object.values(HEADING).map(h => h.toLowerCase()));
  const out: string[] = []; let keep = false;
  for (const l of body.split('\n')) {
    const h = l.match(/^## (.+?)\s*$/);
    if (h) keep = !known.has(h[1].trim().toLowerCase());
    if (keep) out.push(l);
  }
  const text = out.join('\n').trim();
  return text ? `\n${text}\n` : '';
}
// The filled-in preferences of one area, as text for the agent's prompt.
export const asText = (p: Record<string, string>) => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `- ${k.replace(/_/g, ' ')}: ${v}`).join('\n') || '- (nothing filled in)';
