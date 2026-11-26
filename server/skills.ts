// Skills: instruction files in Aether/Skills/ that teach the agent how to do one kind of work (docs/adr/0004).
// The agent gets the list and reads the file when the request matches; the server records each use and the notes touched with it.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { VAULT, split } from './vault.ts';
import { load, versionOf, Changed } from './files.ts';
import { cards, section, writeCard, readDoc, writeDoc, one, fileName, yaml } from './cards.ts';
import { language, t, Fail } from './i18n.ts';

const FOLDER = join(VAULT, 'Aether', 'Skills');
const USES = join(FOLDER, 'Uses.md');
export type Skill = { id: string; name: string; description: string; verbs: string[]; connections: string[]; instructions: string; uses: number; lastUse: string; notes: string[]; version: string };
export type Use = { when: string; skill: string; notes: string[] };

// The candidate connections: none is on yet; the user decides when to connect each one.
export const CONNECTIONS = ['google-calendar', 'gmail', 'serpapi', 'numbeo', 'firecrawl'].map(id => ({ id, state: 'off' }));

const list = (v: unknown) => (Array.isArray(v) ? v : one(v).split(',')).map(x => one(x)).filter(Boolean);
const validId = (id: string) => !!id && id === fileName(id) && !id.includes('..') && id !== 'Uses';

export async function uses(): Promise<Use[]> {
  const doc = await readDoc(USES);
  if (!doc) return [];
  return cards(section(doc.body, 'Uses')).map(c => ({ when: c.fields['when'] || '', skill: c.fields['skill'] || '', notes: (c.fields['notes'] || '').split(';').map(s => s.trim()).filter(Boolean) })).filter(u => u.when && u.skill);
}
// The agent read a skill file during a job: record the use and the notes touched in the same job.
export async function recordUse(ids: string[], notes: string[]) {
  const all = await uses(), now = new Date().toISOString();
  for (const id of new Set(ids)) all.unshift({ when: now, skill: id, notes: [...new Set(notes)].slice(0, 12) });
  await writeDoc(USES, `---
tags: [aether]
---

# Skill uses

Every time the agent used a skill, and the notes it read or changed in that job. Aether uses this list to light up each skill's layers.

## Uses

${all.slice(0, 200).map(u => writeCard({ title: `${u.when.slice(0, 16).replace('T', ' ')} · ${u.skill}`, fields: { 'when': u.when, 'skill': u.skill, 'notes': u.notes.join('; ') } }, ['when', 'skill', 'notes'])).join('\n')}`);
}

async function read(id: string, all: Use[]): Promise<Skill | null> {
  const text = await load(join(FOLDER, id + '.md'));
  if (text === null) return null;
  const doc = split(text), m = doc.meta, mine = all.filter(u => u.skill === id);
  const h1 = doc.body.match(/^# (.+)$/m);
  return {
    id, name: h1 ? h1[1].trim() : id, description: typeof m.description === 'string' ? m.description : '', verbs: list(m.verbs).map(v => v.toUpperCase()).slice(0, 3), connections: list(m.connections),
    instructions: doc.body.replace(/^\s*# .+\n+/, '').trim(), uses: mine.length, lastUse: mine[0]?.when || '', notes: [...new Set(mine.flatMap(u => u.notes))],
    version: versionOf(text),
  };
}
export async function skills(): Promise<Skill[]> {
  let names: string[] = [];
  try { names = (await readdir(FOLDER)).filter(n => n.endsWith('.md') && n !== 'Uses.md' && !n.startsWith('.')).map(n => n.slice(0, -3)); } catch {}
  const all = await uses();
  const found = (await Promise.all(names.map(n => read(n, all)))).filter(Boolean) as Skill[];
  return found.sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name));       // most used first
}
// Writes the skill's file and returns the version of what was written.
async function write(s: Pick<Skill, 'id' | 'name' | 'description' | 'verbs' | 'connections' | 'instructions'>): Promise<string> {
  const text = `---
type: skill
description: ${yaml(s.description)}
verbs: [${s.verbs.join(', ')}]
connections: [${s.connections.join(', ')}]
tags: [aether]
---

# ${s.name}

${s.instructions.trim()}
`;
  await writeDoc(join(FOLDER, s.id + '.md'), text);
  return versionOf(text);
}
export async function createSkill(d: any): Promise<string> {
  const name = one(d?.name).slice(0, 40), id = fileName(name);
  if (!validId(id)) throw new Fail('error.skill_name');
  if (await readDoc(join(FOLDER, id + '.md'))) throw new Fail('error.skill_exists');
  await write({ id, name, description: one(d?.description).slice(0, 200), verbs: [], connections: [], instructions: t(await language(), 'skill.template') });
  return id;
}
// A change comes with the version of the text it was made on (docs/adr/0013). The editor keeps a skill open for minutes
// and sends its whole text back: without the version, an edit made meanwhile in Obsidian or by the agent would be
// replaced by the page's older copy. A change that names no version is refused too, so the check cannot be left out.
// Returns the new version, which the page sends with its next save.
export async function changeSkill(id: string, d: any): Promise<string> {
  const s = validId(id) ? await read(id, []) : null;
  if (!s) throw new Fail('error.skill_missing');
  if (String(d?.version ?? '') !== s.version) throw new Changed(join(FOLDER, id + '.md'), 'error.skill_changed');
  if ('description' in d) s.description = one(d.description).slice(0, 200);
  if ('verbs' in d) s.verbs = list(d.verbs).map(v => v.toUpperCase().slice(0, 14)).slice(0, 3);
  if ('connections' in d) s.connections = list(d.connections).map(c => c.toLowerCase()).filter(c => CONNECTIONS.some(x => x.id === c));
  if ('instructions' in d) s.instructions = String(d.instructions ?? '').replace(/\r/g, '').replace(/^# /gm, '## ').slice(0, 12000);
  return write(s);
}
// The list that goes into the agent's rules. The rule is mandatory on purpose: with a soft wording the agent answered without opening the file.
export async function skillsAsText(): Promise<string> {
  const all = await skills();
  if (!all.length) return '';
  return `\n\nSKILLS. These are instructions the user wrote for kinds of work. Mandatory rule: before answering, compare the request with the list below; if it matches a skill, your FIRST action is to read its file with Read, and only then search notes or the web. Follow what the file says, even if you think you already know how. If it asks for a connection that is not on, do what you can without it and say so. Do not read the file of a skill that does not match the request. Do not tell the user that you are going to read or have read the skill: just use it.\n${all.map(s => `- ${s.name} — when to use: ${s.description || 'no description'} — file: ${FOLDER}/${s.id}.md`).join('\n')}`;
}
