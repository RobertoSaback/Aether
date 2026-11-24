// Fichas: o formato que o servidor usa para guardar dados estruturados em notas legíveis no Obsidian.
// Uma ficha é um título "### Nome" seguido de linhas "- campo: valor". Uma seção "## Nome" agrupa fichas.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { separar } from './cofre.ts';

export type Ficha = { titulo: string; campos: Record<string, string> };
export const um = (v: unknown) => (v == null ? '' : String(v)).replace(/[\r\n]+/g, ' ').trim();
export const nomeDeArquivo = (s: string) => s.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 80);

// lê as linhas "- campo: valor" de um trecho
export function campos(trecho: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const l of trecho.split('\n')) { const m = l.match(/^\s*[-*]\s+([^:]{1,40}):\s*(.*)$/); if (m) out[m[1].trim().toLowerCase()] = m[2].trim(); }
  return out;
}
// o texto de uma seção "## nome" (sem o título), ou '' se não existe
export function secao(corpo: string, nome: string): string {
  const linhas = corpo.split('\n'); const out: string[] = []; let dentro = false;
  for (const l of linhas) {
    const h = l.match(/^## (.+?)\s*$/);
    if (h) { dentro = h[1].trim().toLowerCase() === nome.toLowerCase(); continue; }
    if (dentro) out.push(l);
  }
  return out.join('\n');
}
export function fichas(trecho: string): Ficha[] {
  const out: Ficha[] = []; let atual: { titulo: string; linhas: string[] } | null = null;
  const fecha = () => { if (atual) out.push({ titulo: atual.titulo, campos: campos(atual.linhas.join('\n')) }); };
  for (const l of trecho.split('\n')) {
    const h = l.match(/^### (.+?)\s*$/);
    if (h) { fecha(); atual = { titulo: h[1].trim(), linhas: [] }; } else if (atual) atual.linhas.push(l);
  }
  fecha();
  return out;
}
export const escreverCampos = (c: Record<string, string>, ordem: string[]) =>
  ordem.filter(k => k in c).map(k => `- ${k}: ${um(c[k])}`).join('\n');
export const escreverFicha = (f: Ficha, ordem: string[]) => `### ${um(f.titulo).replace(/^#+\s*/, '')}\n\n${escreverCampos(f.campos, ordem)}\n`;

export async function lerNota(caminho: string): Promise<{ meta: Record<string, string | string[]>; corpo: string } | null> {
  try { return separar(await readFile(caminho, 'utf8')); } catch { return null; }
}
export async function gravarNota(caminho: string, texto: string) {
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, texto);
}
// um link sem o que muda de um lugar para outro (protocolo, www, parâmetros de rastreio, barra final): serve para achar duplicatas
export function chaveDoLink(link: string): string {
  try {
    const u = new URL(link);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref|trk|source|src|fbclid|gclid|campaign)/i.test(k)) u.searchParams.delete(k);
    return (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '') + (u.searchParams.toString() ? '?' + u.searchParams : '')).toLowerCase();
  } catch { return link.trim().toLowerCase(); }
}
export const ehLink = (v: unknown) => /^https?:\/\/[^\s<>"]+$/.test(um(v));
