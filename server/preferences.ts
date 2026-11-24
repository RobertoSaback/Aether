// Preferences: the note Aether/Preferences.md, with the user's work profile, travel defaults and planning defaults.
import { join } from 'node:path';
import { VAULT } from './vault.ts';
import { fields, section, writeFields, readDoc, writeDoc, one } from './cards.ts';

const FILE = join(VAULT, 'Aether', 'Preferences.md');
export const FIELDS = {
  work: ['skills', 'seniority', 'kind', 'min_hourly', 'min_monthly', 'currency', 'mode', 'countries', 'languages', 'avoid'],
  travel: ['origin', 'passengers', 'baggage', 'max_stops', 'currency', 'avoid_airlines', 'stay_type', 'spending_level'],
  planner: ['day_start', 'day_end', 'focus_minutes', 'break_minutes', 'city'],
} as const;
type Area = keyof typeof FIELDS;
const HEADING: Record<Area, string> = { work: 'Work', travel: 'Travel', planner: 'Planner' };
export type Preferences = Record<Area, Record<string, string>>;

export async function preferences(): Promise<Preferences> {
  const doc = await readDoc(FILE);
  const out = { work: {}, travel: {}, planner: {} } as Preferences;
  for (const a of Object.keys(FIELDS) as Area[]) {
    const read = doc ? fields(section(doc.body, HEADING[a])) : {};
    for (const k of FIELDS[a]) out[a][k] = read[k] || '';
  }
  if (!out.travel.passengers) out.travel.passengers = '1';
  return out;
}

export async function savePreferences(d: any): Promise<Preferences> {
  const cur = await preferences();
  for (const a of Object.keys(FIELDS) as Area[]) for (const k of FIELDS[a]) if (d?.[a] && k in d[a]) cur[a][k] = one(d[a][k]).slice(0, 300);
  await writeDoc(FILE, `---
tags: [aether]
---

# Preferences

Aether starts from this note in every flight query and every day in the Planner; the agent reads the Work section when the subject is work. Edit it here or from the screens.

## Work

${writeFields(cur.work, [...FIELDS.work])}

## Travel

${writeFields(cur.travel, [...FIELDS.travel])}

## Planner

${writeFields(cur.planner, [...FIELDS.planner])}
`);
  return cur;
}
// The filled-in preferences of one area, as text for the agent's prompt.
export const asText = (p: Record<string, string>) => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `- ${k.replace(/_/g, ' ')}: ${v}`).join('\n') || '- (nothing filled in)';
