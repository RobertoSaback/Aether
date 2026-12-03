// The vault: reads the notes folder and builds the state the home screen shows. Nothing is cached: it all comes from the files.
import { readdir, stat, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, basename, resolve, sep } from 'node:path';

// Always absolute and without a trailing slash: the path checks and the agent's write permissions are built on it.
export const VAULT = resolve(process.env.AETHER_VAULT || join(homedir(), 'Notas'));
export const MAX_LAYERS = 30;
// Agent-owned folders never become layers: they would fill the prism with conversations and query results instead of
// ideas. Opportunities/ and Travel/ are what the removed screens left in older vaults.
// Learn/ holds the Tracks of the Learn screen, rewritten on every tick of a Card.
const OFF_PRISM = [
  'Aether/Conversations/', 'Aether/Skills/', 'Aether/Proposals/', 'Aether/Planner/', 'Aether/Usage/', 'Aether/Preferences.md', 'Aether/Settings.md',
  'Aether/Routines/Routines.md', 'Aether/Routines/Log.md', 'Opportunities/', 'Openings/', 'Travel/', 'Learn/',
];

export type Note = {
  id: string;            // path relative to the vault, with "/"
  title: string;
  summary: string;
  modified: string;      // ISO
  tags: string[];
  type: string;
  priority: string;      // "high", "medium" or ""
  pinned: boolean;
  tasks: [number, number]; // done, total
  links: number;
  to: string[];          // the notes it links to with [[…]]: the names as written, until state() turns them into ids
  bytes: number;
};

export async function files(dir: string, out: string[] = []): Promise<string[]> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;                 // .obsidian, .trash, .git
    const p = join(dir, e.name);
    if (e.isDirectory()) await files(p, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(p);
  }
  return out;
}

// Simple front matter: "key: value", "key: [a, b]" and "- item" lists.
export function split(text: string): { meta: Record<string, string | string[]>; body: string } {
  const meta: Record<string, string | string[]> = {};
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta, body: text };
  let key = '';
  for (const line of m[1].split(/\r?\n/)) {
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && key) { if (!Array.isArray(meta[key])) meta[key] = []; (meta[key] as string[]).push(clean(item[1])); continue; }
    const kv = line.match(/^([^\s:#][^:]*):\s*(.*)$/);
    if (!kv) continue;
    key = kv[1].trim().toLowerCase();
    const v = kv[2].trim();
    if (v === '') meta[key] = [];
    else if (v.startsWith('[') && v.endsWith(']')) meta[key] = v.slice(1, -1).split(',').map(clean).filter(Boolean);
    else meta[key] = clean(v);
  }
  return { meta, body: text.slice(m[0].length) };
}
// A header value as text: a double-quoted one is read the way it was written (cards.ts yaml), and a tag loses its "#".
function clean(s: string): string {
  s = s.trim();
  if (/^".*"$/.test(s)) { try { const v = JSON.parse(s); if (typeof v === 'string') s = v; } catch { s = s.slice(1, -1); } }
  else s = s.replace(/^'|'$/g, '');
  return /^#[\p{L}\d_/-]+$/u.test(s) ? s.slice(1) : s;
}
const list = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(/[,\s]+/) : []).map(s => String(s).toLowerCase());
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function summarize(body: string): string {
  for (const raw of body.split(/\r?\n/)) {
    const l = raw.trim();
    if (!l || l.startsWith('#') || l.startsWith('```') || l.startsWith('---') || /^[-*]\s*\[.\]/.test(l)) continue;
    const s = l.replace(/^[-*>]\s+/, '').replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
    return s.length > 110 ? s.slice(0, 107).trimEnd() + '…' : s;
  }
  return '';
}

// The notes that are ideas of the user, as opposed to the agent's bookkeeping: the ones the prism and the search cover.
export const onPrism = (id: string) => !OFF_PRISM.some(p => id.startsWith(p));
export const titleOf = (meta: Record<string, string | string[]>, body: string, path: string) => {
  const h1 = body.match(/^#\s+(.+)$/m);
  return str(meta.title) || (h1 ? h1[1].trim() : basename(path, '.md'));
};

async function readNote(path: string): Promise<Note> {
  const [raw, st] = await Promise.all([readFile(path, 'utf8'), stat(path)]);
  const { meta, body } = split(raw);
  const done = (body.match(/^\s*[-*]\s*\[[xX]\]/gm) || []).length;
  const open = (body.match(/^\s*[-*]\s*\[ \]/gm) || []).length;
  const priority = str(meta.priority).toLowerCase();
  return {
    id: relative(VAULT, path).split(sep).join('/'),
    title: titleOf(meta, body, path),
    summary: summarize(body),
    modified: st.mtime.toISOString(),
    tags: list(meta.tags),
    type: str(meta.type).toLowerCase(),
    priority: priority === 'high' || priority === 'medium' ? priority : '',
    pinned: /^(true|yes)$/i.test(str(meta.pinned)),
    tasks: [done, done + open],
    links: (body.match(/\[\[[^\]]+\]\]/g) || []).length,
    to: [...new Set([...body.matchAll(/\[\[([^\]|#]+)/g)].map(m => m[1].trim()).filter(Boolean))],
    bytes: st.size,
  };
}

export async function state() {
  const notes = await Promise.all((await files(VAULT)).map(readNote));
  notes.sort((a, b) => a.modified.localeCompare(b.modified) || a.id.localeCompare(b.id));
  const candidates = notes.filter(n => onPrism(n.id));
  // a link names a note by its file name, its path or its title: the prism draws a line between the two layers
  const key = (v: string) => v.toLowerCase().replace(/\.md$/, '');
  const names = new Map<string, string>();
  for (const n of candidates) for (const k of [n.title, n.id, n.id.split('/').pop()!]) if (!names.has(key(k))) names.set(key(k), n.id);
  for (const n of notes) n.to = [...new Set(n.to.map(v => names.get(key(v))).filter((id): id is string => !!id && id !== n.id))];
  const layers = candidates.slice(-MAX_LAYERS);                        // oldest first
  const ids = new Set(layers.map(n => n.id));
  const base = candidates.filter(n => !ids.has(n.id)).reverse();       // what did not fit, newest first
  const weight = (n: Note) => (n.priority === 'high' ? 0 : n.priority === 'medium' ? 1 : 2);
  const important = candidates.filter(n => n.priority || n.pinned)
    .sort((a, b) => weight(a) - weight(b) || b.modified.localeCompare(a.modified)).slice(0, 4).map(n => n.id);
  const projects = candidates.filter(n => n.type === 'project').reverse()
    .map(n => ({ id: n.id, name: n.title, done: n.tasks[0], total: n.tasks[1], pct: n.tasks[1] ? Math.round((n.tasks[0] / n.tasks[1]) * 100) : 0 }));
  return {
    vault: VAULT,
    layers, base, important, projects,
    total: candidates.length,
    links: candidates.reduce((s, n) => s + n.links, 0),
    bytes: candidates.reduce((s, n) => s + n.bytes, 0),
    updated: candidates.length ? candidates[candidates.length - 1].modified : null,
  };
}

// Creates a note at the vault root; never overwrites.
export async function createNote(title: string, text = ''): Promise<string> {
  const safe = title.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 80);
  if (!safe) throw new Error('error.note_title');
  for (let k = 1; k < 100; k++) {
    const name = (k === 1 ? safe : `${safe} ${k}`) + '.md';
    const content = `---\ncreated: ${new Date().toISOString()}\n---\n\n# ${safe}\n\n${text.trim()}\n`;
    try { await writeFile(join(VAULT, name), content, { flag: 'wx' }); return name; }
    catch (e: any) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('error.note_too_many');
}
