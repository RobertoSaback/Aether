// Search: a keyword index over the notes, ranked, that ignores accents and case (docs/adr/0015).
// The index lives in memory and is derived from the files: nothing is stored, and each search first brings it up to
// date with the notes that changed (by their modification time and size). Deleting it loses nothing.
import { Database } from 'bun:sqlite';
import { readFile, stat } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import { VAULT, files, split, onPrism, titleOf } from './vault.ts';

export type Hit = { id: string; title: string; snippet: string };

const db = new Database(':memory:');
// "prefix" makes the start of a word quick to match: "plan" finds "planning"
db.run(`CREATE VIRTUAL TABLE notes USING fts5(id UNINDEXED, title, body, tokenize = "unicode61 remove_diacritics 2", prefix = '2 3 4')`);
const add = db.query('INSERT INTO notes (id, title, body) VALUES (?, ?, ?)');
const remove = db.query('DELETE FROM notes WHERE id = ?');
// a word in the title weighs six times the same word in the text
const find = db.query<Hit, [string, number]>(`SELECT id, title, snippet(notes, 2, '', '', '…', 16) AS snippet FROM notes WHERE notes MATCH ? ORDER BY bm25(notes, 0, 6, 1), id LIMIT ?`);

const known = new Map<string, string>();   // note id → the modification time and size it was indexed at
let updating: Promise<void> = Promise.resolve();
async function update() {
  const present = new Set<string>();
  for (const path of await files(VAULT)) {
    const id = relative(VAULT, path).split(sep).join('/');
    if (!onPrism(id)) continue;
    try {
      const st = await stat(path), mark = `${st.mtimeMs}:${st.size}`;
      present.add(id);
      if (known.get(id) === mark) continue;
      const { meta, body } = split(await readFile(path, 'utf8'));
      remove.run(id); add.run(id, titleOf(meta, body, path), readable(body));
      known.set(id, mark);
    } catch {}                              // the note went away between the listing and the read
  }
  for (const id of [...known.keys()]) if (!present.has(id)) { remove.run(id); known.delete(id); }
}

// The text of a note as a person reads it: the title is indexed on its own, and the marks of Markdown would only
// clutter the piece of text shown with each result.
const readable = (body: string) => body.replace(/^\s*#\s+.+\n/, '')
  .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a).replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/^\s*[-*]\s+\[.\]\s+/gm, '').replace(/^\s*(#{1,6}|[-*>])\s+/gm, '').replace(/[*_`]/g, '');

// Words that say nothing about a note, in the two languages of the interface.
const COMMON = new Set(`a o e de da do das dos em no na nos nas um uma uns umas para por com sem que se ao aos as os ou mas como mais menos
muito muita ja nao sim eu tu ele ela nos eles elas me te lhe meu minha meus minhas seu sua seus suas este esta esse essa isso isto aquele
aquela ser estar ter foi era sao esta estao tem tinha quando onde qual quais quem porque sobre entre ate tambem so
the an and or but of to in on at by for with from as is are was were be been it its this that these those i you he she we they my your
his her our their me him us them what which who when where why how do does did have has had not no yes can could will would should
about into than then there here also just only very`.split(/\s+/));

// The words of a query the index is asked for: no accents, no common words, nothing the query syntax could trip on.
export function words(query: string): string[] {
  const all = query.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return [...new Set(all.filter(w => w.length > 1 && !COMMON.has(w)))].slice(0, 16);
}

// The notes that hold any of the words, best first: rarer words and words in the title count for more.
export async function search(query: string, limit = 8): Promise<Hit[]> {
  const ws = words(String(query ?? '').slice(0, 2000));
  if (!ws.length) return [];
  await (updating = updating.then(update, update));
  const n = Math.min(50, Math.max(1, Math.floor(Number(limit)) || 8));
  // each word is quoted and matches as the start of a word; any of them is enough, and the ranking does the rest
  return find.all(ws.map(w => `"${w}"*`).join(' OR '), n).map(h => ({ ...h, snippet: h.snippet.replace(/\s+/g, ' ').trim() }));
}

// What a chat message is given along with the user's words: where to look first.
export async function related(text: string): Promise<string> {
  let hits: Hit[] = [];
  try { hits = await search(text, 5); } catch (e) { console.error('search:', e); }
  if (!hits.length) return '';
  return `[Notes that share words with this message, from an index that ignores accents and case. They may be unrelated: open one only if the request is about the notes.]\n${hits.map(h => `- ${h.id}`).join('\n')}`;
}
