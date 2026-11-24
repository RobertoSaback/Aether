// Cards: the format the server uses to keep structured data in notes that stay readable in Obsidian.
// A card is a "### Title" followed by "- field: value" lines. A "## Section" groups cards.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { split } from './vault.ts';

export type Card = { title: string; fields: Record<string, string> };
export const one = (v: unknown) => (v == null ? '' : String(v)).replace(/[\r\n]+/g, ' ').trim();
export const fileName = (s: string) => s.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 80);

// Reads the "- field: value" lines of a chunk.
export function fields(chunk: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of chunk.split('\n')) { const m = l.match(/^\s*[-*]\s+([^:]{1,40}):\s*(.*)$/); if (m) out[m[1].trim().toLowerCase()] = m[2].trim(); }
  return out;
}
// The text of a "## name" section (without the heading), or '' when it does not exist.
export function section(body: string, name: string): string {
  const out: string[] = []; let inside = false;
  for (const l of body.split('\n')) {
    const h = l.match(/^## (.+?)\s*$/);
    if (h) { inside = h[1].trim().toLowerCase() === name.toLowerCase(); continue; }
    if (inside) out.push(l);
  }
  return out.join('\n');
}
export function cards(chunk: string): Card[] {
  const out: Card[] = []; let cur: { title: string; lines: string[] } | null = null;
  const close = () => { if (cur) out.push({ title: cur.title, fields: fields(cur.lines.join('\n')) }); };
  for (const l of chunk.split('\n')) {
    const h = l.match(/^### (.+?)\s*$/);
    if (h) { close(); cur = { title: h[1].trim(), lines: [] }; } else if (cur) cur.lines.push(l);
  }
  close();
  return out;
}
export const writeFields = (f: Record<string, string>, order: string[]) => order.filter(k => k in f).map(k => `- ${k}: ${one(f[k])}`).join('\n');
export const writeCard = (c: Card, order: string[]) => `### ${one(c.title).replace(/^#+\s*/, '')}\n\n${writeFields(c.fields, order)}\n`;

export async function readDoc(path: string): Promise<{ meta: Record<string, string | string[]>; body: string } | null> {
  try { return split(await readFile(path, 'utf8')); } catch { return null; }
}
export async function writeDoc(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}
// A link without what changes from place to place (protocol, www, tracking parameters, trailing slash): used to spot duplicates.
export function linkKey(link: string): string {
  try {
    const u = new URL(link);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref|trk|source|src|fbclid|gclid|campaign)/i.test(k)) u.searchParams.delete(k);
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + (u.searchParams.toString() ? '?' + u.searchParams : '')).toLowerCase();
  } catch { return link.trim().toLowerCase(); }
}
export const isLink = (v: unknown) => /^https?:\/\/[^\s<>"]+$/.test(one(v));
// Front-matter values with ":" or "#" go in quotes so Obsidian reads the header without errors.
export const yaml = (v: string) => (/[:#\[\]{}"']/.test(v) ? JSON.stringify(v) : v);
export const metaStr = (meta: Record<string, string | string[]>, k: string) => (typeof meta[k] === 'string' ? (meta[k] as string) : '');
