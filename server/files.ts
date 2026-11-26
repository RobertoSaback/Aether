// Reading and writing notes without losing someone else's edit (docs/adr/0013).
// Obsidian and the agent edit the same files as the server. Two rules keep the server from stepping on them:
// a write replaces the file in one step (a temporary file, then a rename), so a crash never leaves half a note; and inside
// one piece of work (a request, a job, a routine) the server refuses to overwrite a note that changed since it read it.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { readFile, writeFile, rename, mkdir, stat, realpath, unlink } from 'node:fs/promises';
import { dirname, basename, join } from 'node:path';

// An error the server translates on the way out (i18n.ts looks the message up as a key).
export class Changed extends Error {
  vars: Record<string, unknown> = {};
  constructor(public path: string, public key = 'error.note_changed') { super(key); }
}

// The version of a note's text. A page that keeps a text on screen for minutes sends it back with its change, and the
// change is refused when the note is no longer that text: the memory of one piece of work does not reach that far.
export const versionOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 12);

// What this piece of work has read so far: path → the text it saw, or null when the file was not there.
const work = new AsyncLocalStorage<Map<string, string | null>>();
// Runs fn as one piece of work. Reads made inside it are remembered, and its writes are checked against them.
export const watching = <T>(fn: () => T): T => work.run(new Map(), fn);

const current = async (path: string): Promise<string | null> => {
  try { return await readFile(path, 'utf8'); } catch (e: any) { if (e?.code === 'ENOENT') return null; throw e; }
};

// Reads a note, or null when it does not exist.
export async function load(path: string): Promise<string | null> {
  const text = await current(path);
  work.getStore()?.set(path, text);
  return text;
}

// Writes a note. Throws Changed, writing nothing, when the file is no longer what this piece of work read.
export async function store(path: string, text: string) {
  const seen = work.getStore();
  if (seen?.has(path) && (await current(path)) !== seen.get(path)) throw new Changed(path);
  await mkdir(dirname(path), { recursive: true });
  // a note that is a link keeps being a link: the file it points to is the one replaced
  let target = path, mode: number | undefined;
  try { target = await realpath(path); mode = (await stat(target)).mode & 0o777; } catch {}
  // the name starts with a dot, so the file watcher, the vault scan and Obsidian all ignore it
  const tmp = join(dirname(target), `.${basename(target)}.${Math.random().toString(36).slice(2, 8)}.tmp`);
  try {
    await writeFile(tmp, text, mode === undefined ? {} : { mode });
    await rename(tmp, target);
  } catch (e) { await unlink(tmp).catch(() => {}); throw e; }
  seen?.set(path, text);
}
