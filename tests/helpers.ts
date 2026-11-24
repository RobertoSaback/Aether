// What the test files share: the throwaway vault, the stand-in agent's mailbox and a few date helpers.
import { rmSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const VAULT = process.env.AETHER_VAULT!;
export const FAKE = process.env.FAKE_CLAUDE_DIR!;

// empties the vault and writes the given notes: { 'Folder/Note.md': 'text' }
export function vault(notes: Record<string, string> = {}) {
  for (const n of readdirSync(VAULT)) rmSync(join(VAULT, n), { recursive: true, force: true });
  for (const [rel, text] of Object.entries(notes)) put(rel, text);
}
export function put(rel: string, text: string, root = VAULT) { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); }
export const read = (rel: string, root = VAULT) => readFileSync(join(root, rel), 'utf8');
export const exists = (rel: string, root = VAULT) => existsSync(join(root, rel));

// what the stand-in agent will answer next, and how it was called
export function agent(o: { reply?: string; tools?: unknown[]; delay?: number; fail?: string } = {}, dir = FAKE) {
  for (const n of ['reply.txt', 'tools.json', 'delay.txt', 'fail.txt', 'calls.jsonl']) rmSync(join(dir, n), { force: true });
  if (o.reply != null) writeFileSync(join(dir, 'reply.txt'), o.reply);
  if (o.tools) writeFileSync(join(dir, 'tools.json'), JSON.stringify(o.tools));
  if (o.delay) writeFileSync(join(dir, 'delay.txt'), String(o.delay));
  if (o.fail) writeFileSync(join(dir, 'fail.txt'), o.fail);
}
export type Call = { args: string[]; prompt: string; cwd: string; apiKey: boolean };
export const calls = (dir = FAKE): Call[] => (existsSync(join(dir, 'calls.jsonl')) ? readFileSync(join(dir, 'calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []);
// the values that follow a flag, up to the next flag
export function flag(args: string[], name: string): string[] {
  const i = args.indexOf(name); if (i < 0) return [];
  const out: string[] = []; for (let k = i + 1; k < args.length && !args[k].startsWith('--'); k++) out.push(args[k]);
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// reads a stream of JSON lines to the end
export async function events(stream: ReadableStream<Uint8Array>): Promise<any[]> {
  return (await new Response(stream).text()).trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
}
// the key of an error thrown by the server ("error.task_moved"), or '' when nothing was thrown
export async function failure(fn: () => unknown): Promise<string> {
  try { await fn(); return ''; } catch (e: any) { return e?.key || e?.message || 'error'; }
}
