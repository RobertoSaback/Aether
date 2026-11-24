// O Cofre: lê a pasta de notas e monta o estado que a tela mostra. Nada aqui guarda cópia: tudo vem dos arquivos.
import { readdir, stat, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, relative, basename, sep } from 'node:path';

export const COFRE = process.env.AETHER_COFRE || join(homedir(), 'Notas');
export const MAX_CAMADAS = 30;
// pastas do Agente cujas notas nunca viram Camada
// e as notas de dados das telas de Oportunidades e Viagens, que encheriam o prisma de resultados de pesquisa
const FORA_DO_PRISMA = ['Aether/Conversas/', 'Aether/Habilidades/', 'Aether/Propostas/', 'Aether/Preferências.md', 'Aether/Rotinas/Rotinas.md', 'Aether/Rotinas/Registro.md', 'Oportunidades/', 'Viagens/'];

export type Nota = {
  id: string;            // caminho relativo ao Cofre, com "/"
  titulo: string;
  resumo: string;
  modificada: string;    // ISO
  tags: string[];
  tipo: string;
  prioridade: string;    // "alta", "média" ou ""
  fixada: boolean;
  tarefas: [number, number]; // feitas, total
  ligacoes: number;
  bytes: number;
};

async function arquivos(dir: string, out: string[] = []): Promise<string[]> {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;                 // .obsidian, .trash, .git
    const p = join(dir, e.name);
    if (e.isDirectory()) await arquivos(p, out);
    else if (e.isFile() && e.name.toLowerCase().endsWith('.md')) out.push(p);
  }
  return out;
}

// frontmatter simples: "chave: valor", "chave: [a, b]" e listas com "- item"
export function separar(texto: string): { meta: Record<string, string | string[]>; corpo: string } {
  const meta: Record<string, string | string[]> = {};
  const m = texto.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta, corpo: texto };
  let chave = '';
  for (const linha of m[1].split(/\r?\n/)) {
    const item = linha.match(/^\s+-\s+(.*)$/);
    if (item && chave) { ((meta[chave] ||= []) as string[]).push?.(limpo(item[1])); continue; }
    const kv = linha.match(/^([^\s:#][^:]*):\s*(.*)$/);
    if (!kv) continue;
    chave = kv[1].trim().toLowerCase();
    const v = kv[2].trim();
    if (v === '') meta[chave] = [];
    else if (v.startsWith('[') && v.endsWith(']')) meta[chave] = v.slice(1, -1).split(',').map(limpo).filter(Boolean);
    else meta[chave] = limpo(v);
  }
  return { meta, corpo: texto.slice(m[0].length) };
}
const limpo = (s: string) => s.trim().replace(/^["']|["']$/g, '').replace(/^#/, '');
const lista = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' && v ? v.split(/[,\s]+/) : []).map(s => String(s).toLowerCase());
const texto = (v: unknown) => (typeof v === 'string' ? v : '');

function resumir(corpo: string): string {
  for (const bruta of corpo.split(/\r?\n/)) {
    const l = bruta.trim();
    if (!l || l.startsWith('#') || l.startsWith('```') || l.startsWith('---') || /^[-*]\s*\[.\]/.test(l)) continue;
    const s = l.replace(/^[-*>]\s+/, '').replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a, b) => b || a)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
    return s.length > 110 ? s.slice(0, 107).trimEnd() + '…' : s;
  }
  return '';
}

async function lerNota(caminho: string): Promise<Nota> {
  const [bruto, st] = await Promise.all([readFile(caminho, 'utf8'), stat(caminho)]);
  const { meta, corpo } = separar(bruto);
  const h1 = corpo.match(/^#\s+(.+)$/m);
  const feitas = (corpo.match(/^\s*[-*]\s*\[[xX]\]/gm) || []).length;
  const abertas = (corpo.match(/^\s*[-*]\s*\[ \]/gm) || []).length;
  return {
    id: relative(COFRE, caminho).split(sep).join('/'),
    titulo: texto(meta.titulo) || texto(meta.title) || (h1 ? h1[1].trim() : basename(caminho, '.md')),
    resumo: resumir(corpo),
    modificada: st.mtime.toISOString(),
    tags: lista(meta.tags),
    tipo: texto(meta.tipo).toLowerCase(),
    prioridade: texto(meta.prioridade).toLowerCase().replace('media', 'média'),
    fixada: /^(true|sim|yes)$/i.test(texto(meta.fixada)),
    tarefas: [feitas, feitas + abertas],
    ligacoes: (corpo.match(/\[\[[^\]]+\]\]/g) || []).length,
    bytes: st.size,
  };
}

export async function estado() {
  const notas = await Promise.all((await arquivos(COFRE)).map(lerNota));
  notas.sort((a, b) => a.modificada.localeCompare(b.modificada) || a.id.localeCompare(b.id));
  const cabe = (n: Nota) => !FORA_DO_PRISMA.some(p => n.id.startsWith(p));
  const candidatas = notas.filter(cabe);
  const camadas = candidatas.slice(-MAX_CAMADAS);                       // da mais antiga para a mais recente
  const ids = new Set(camadas.map(n => n.id));
  const base = candidatas.filter(n => !ids.has(n.id)).reverse();        // o que não coube, da mais recente para a mais antiga
  const peso = (n: Nota) => (n.prioridade === 'alta' ? 0 : n.prioridade === 'média' ? 1 : 2);
  const importantes = candidatas.filter(n => n.prioridade === 'alta' || n.prioridade === 'média' || n.fixada)
    .sort((a, b) => peso(a) - peso(b) || b.modificada.localeCompare(a.modificada)).slice(0, 4).map(n => n.id);
  const projetos = candidatas.filter(n => n.tipo === 'projeto').reverse()
    .map(n => ({ id: n.id, nome: n.titulo, feitas: n.tarefas[0], total: n.tarefas[1], pct: n.tarefas[1] ? Math.round((n.tarefas[0] / n.tarefas[1]) * 100) : 0 }));
  return {
    cofre: COFRE,
    camadas, base, importantes, projetos,
    total: candidatas.length,
    ligacoes: candidatas.reduce((s, n) => s + n.ligacoes, 0),
    bytes: candidatas.reduce((s, n) => s + n.bytes, 0),
    atualizado: candidatas.length ? candidatas[candidatas.length - 1].modificada : null,
  };
}

// cria uma Nota na raiz do Cofre; nunca sobrescreve
export async function criarNota(titulo: string, corpo = ''): Promise<string> {
  const limpa = titulo.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 80);
  if (!limpa) throw new Error('A nota precisa de um título.');
  for (let k = 1; k < 100; k++) {
    const nome = (k === 1 ? limpa : `${limpa} ${k}`) + '.md';
    const conteudo = `---\ncriada: ${new Date().toISOString()}\n---\n\n# ${limpa}\n\n${corpo.trim()}\n`;
    try { await writeFile(join(COFRE, nome), conteudo, { flag: 'wx' }); return nome; }
    catch (e: any) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('Já existem notas demais com esse título.');
}
