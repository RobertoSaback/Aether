// Carreira: Processos, Etapas e Dossiês. Cada Processo é uma pasta em Entrevistas/ com Processo.md e, depois, Dossiê.md.
// O servidor é dono do formato do Processo.md: lê os campos e reescreve o arquivo inteiro a cada mudança.
import { readdir, readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { COFRE, separar } from './cofre.ts';

const PASTA = join(COFRE, 'Entrevistas');
export const ETAPAS_PADRAO = ['Triagem', 'Técnica', 'Code review', 'Final', 'Proposta'];
export const DESFECHOS = ['contratado', 'recusado', 'desistência'];
export const MODALIDADES = ['remoto', 'híbrido', 'presencial'];

export type Etapa = { nome: string; feita: boolean; quando: string };       // quando: "AAAA-MM-DD" ou "AAAA-MM-DD HH:MM" ou ""
export type Processo = {
  id: string; empresa: string; vaga: string; pais: string; moeda: string; modalidade: string; link: string;
  desfecho: string; etapas: Etapa[]; atual: number; anotacoes: string; criado: string;
  dossie: string | null; dossieEm: string | null;
};

const um = (v: unknown) => (typeof v === 'string' ? v : '').replace(/[\r\n]+/g, ' ').trim();
const nomeDePasta = (s: string) => s.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, 80);
// o id vem da URL: só vale se for o nome de uma pasta direta de Entrevistas/
const idValido = (id: string) => !!id && id === nomeDePasta(id) && !id.includes('..');

function etapasDe(corpo: string): Etapa[] {
  const sec = corpo.match(/^## Etapas[ \t]*\n([\s\S]*?)(?=^## |\s*$(?![\s\S]))/m);
  const out: Etapa[] = [];
  for (const l of (sec ? sec[1] : '').split('\n')) {
    const m = l.match(/^\s*[-*]\s*\[( |x|X)\]\s*(.+?)\s*$/);
    if (!m) continue;
    const [nome, quando = ''] = m[2].split(/\s+·\s+/);
    out.push({ nome: nome.trim(), feita: m[1] !== ' ', quando: /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(quando.trim()) ? quando.trim() : '' });
  }
  return out;
}

async function ler(id: string): Promise<Processo | null> {
  let bruto: string;
  try { bruto = await readFile(join(PASTA, id, 'Processo.md'), 'utf8'); } catch { return null; }
  const { meta, corpo } = separar(bruto);
  const etapas = etapasDe(corpo);
  const an = corpo.match(/^## Anotações[ \t]*\n([\s\S]*)$/m);
  let dossie: string | null = null, dossieEm: string | null = null;
  try {
    const arq = join(PASTA, id, 'Dossiê.md');
    dossie = separar(await readFile(arq, 'utf8')).corpo.trim();
    dossieEm = (await stat(arq)).mtime.toISOString();
  } catch {}
  const atual = etapas.findIndex(e => !e.feita);
  const desfecho = um(meta.desfecho).toLowerCase().replace('desistencia', 'desistência');
  return {
    id, empresa: um(meta.empresa) || id, vaga: um(meta.vaga), pais: um(meta.pais), moeda: um(meta.moeda).toUpperCase(),
    modalidade: um(meta.modalidade).toLowerCase(), link: um(meta.link), desfecho: DESFECHOS.includes(desfecho) ? desfecho : '',
    etapas, atual, anotacoes: an ? an[1].trim() : '', criado: um(meta.criado), dossie, dossieEm,
  };
}

// valores com ":" ou "#" vão entre aspas, para o Obsidian ler o cabeçalho sem erro
const yaml = (v: string) => (/[:#\[\]{}]/.test(v) ? `"${v.replace(/"/g, "'")}"` : v);
async function gravar(p: Processo) {
  const linhas = p.etapas.map(e => `- [${e.feita ? 'x' : ' '}] ${e.nome}${e.quando ? ` · ${e.quando}` : ''}`);
  const texto = `---
tipo: processo
empresa: ${yaml(p.empresa)}
vaga: ${yaml(p.vaga)}
pais: ${p.pais}
moeda: ${p.moeda}
modalidade: ${p.modalidade}
link: ${p.link}
desfecho: ${p.desfecho}
criado: ${p.criado}
tags: [carreira]
---

# ${p.empresa}${p.vaga ? ` — ${p.vaga}` : ''}

Processo seletivo${p.vaga ? ` para ${p.vaga}` : ''} na ${p.empresa}. O preparo está em [[Entrevistas/${p.id}/Dossiê|Dossiê]].

## Etapas

${linhas.join('\n')}

## Anotações

${p.anotacoes.trim()}
`;
  await mkdir(join(PASTA, p.id), { recursive: true });
  await writeFile(join(PASTA, p.id, 'Processo.md'), texto);
}

export async function processos(): Promise<Processo[]> {
  let pastas: string[] = [];
  try { pastas = (await readdir(PASTA, { withFileTypes: true })).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name); } catch {}
  const todos = (await Promise.all(pastas.map(ler))).filter(Boolean) as Processo[];
  // ativos primeiro; dentro de cada grupo, o criado mais recentemente em cima
  return todos.sort((a, b) => Number(!!a.desfecho) - Number(!!b.desfecho) || b.criado.localeCompare(a.criado));
}
export const processo = (id: string) => (idValido(id) ? ler(id) : Promise.resolve(null));

function limparEtapas(v: unknown): Etapa[] {
  if (!Array.isArray(v)) throw new Error('Etapas inválidas.');
  const out = v.map(e => ({
    nome: um(e?.nome).replace(/·/g, '-').slice(0, 60),
    feita: !!e?.feita,
    quando: /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(um(e?.quando)) ? um(e.quando) : '',
  })).filter(e => e.nome);
  if (out.length > 20) throw new Error('Etapas demais.');
  return out;
}

export async function criarProcesso(d: any): Promise<Processo> {
  const empresa = um(d?.empresa).slice(0, 60), vaga = um(d?.vaga).slice(0, 80);
  if (!empresa) throw new Error('Diga o nome da empresa.');
  const basePasta = nomeDePasta(vaga ? `${empresa} - ${vaga}` : empresa);
  if (!basePasta) throw new Error('Nome de empresa inválido.');
  let id = basePasta;
  for (let k = 2; await ler(id); k++) id = `${basePasta} ${k}`;
  const modalidade = um(d?.modalidade).toLowerCase();
  const p: Processo = {
    id, empresa, vaga, pais: um(d?.pais).slice(0, 40), moeda: um(d?.moeda).toUpperCase().slice(0, 6),
    modalidade: MODALIDADES.includes(modalidade) ? modalidade : '', link: /^https?:\/\//.test(um(d?.link)) ? um(d.link).slice(0, 300) : '',
    desfecho: '', etapas: ETAPAS_PADRAO.map(nome => ({ nome, feita: false, quando: '' })), atual: 0,
    anotacoes: '', criado: new Date().toISOString(), dossie: null, dossieEm: null,
  };
  await gravar(p);
  return (await ler(id))!;
}

export async function mudarProcesso(id: string, d: any): Promise<Processo> {
  const p = await processo(id);
  if (!p) throw new Error('Processo não encontrado.');
  if ('etapas' in d) p.etapas = limparEtapas(d.etapas);
  if ('anotacoes' in d) p.anotacoes = String(d.anotacoes ?? '').replace(/\r/g, '').replace(/^## /gm, '### ').slice(0, 20000);
  if ('desfecho' in d) { const v = um(d.desfecho).toLowerCase(); if (v && !DESFECHOS.includes(v)) throw new Error('Desfecho inválido.'); p.desfecho = v; }
  for (const k of ['vaga', 'pais'] as const) if (k in d) p[k] = um(d[k]).slice(0, 80);
  if ('moeda' in d) p.moeda = um(d.moeda).toUpperCase().slice(0, 6);
  if ('modalidade' in d) { const v = um(d.modalidade).toLowerCase(); p.modalidade = MODALIDADES.includes(v) ? v : ''; }
  if ('link' in d) p.link = /^https?:\/\//.test(um(d.link)) ? um(d.link).slice(0, 300) : '';
  await gravar(p);
  return (await ler(id))!;
}

// as Etapas com data de todos os Processos ativos, para o calendário da tela inicial
export async function agenda() {
  const out: { dia: string; quando: string; etapa: string; empresa: string; id: string }[] = [];
  for (const p of await processos()) {
    if (p.desfecho) continue;
    for (const e of p.etapas) if (e.quando && !e.feita) out.push({ dia: e.quando.slice(0, 10), quando: e.quando, etapa: e.nome, empresa: p.empresa, id: p.id });
  }
  return out.sort((a, b) => a.quando.localeCompare(b.quando));
}

// o pedido que o Agente recebe para montar ou atualizar o Dossiê de um Processo
export function pedidoDeDossie(p: Processo): string {
  const atual = p.atual >= 0 ? p.etapas[p.atual] : null;
  const arquivo = `Entrevistas/${p.id}/Dossiê.md`;
  return `Monte o Dossiê de preparo para este processo seletivo e grave em "${arquivo}"${p.dossie ? ' (o arquivo já existe: leia, mantenha o que continua valendo e atualize o resto)' : ''}.

Processo:
- Empresa: ${p.empresa}
- Vaga: ${p.vaga || '(não informada)'}
- País: ${p.pais || '(não informado)'}
- Moeda: ${p.moeda || '(não informada)'}
- Modalidade: ${p.modalidade || '(não informada)'}
- Anúncio da vaga: ${p.link || '(sem link)'}
- Etapa atual: ${atual ? atual.nome + (atual.quando ? `, em ${atual.quando}` : '') : 'todas concluídas'}
- Etapas: ${p.etapas.map(e => e.nome).join(', ')}

Como fazer:
1. Leia "Entrevistas/${p.id}/Processo.md" (as anotações do usuário estão lá) e procure no Cofre notas que ajudem no preparo: perguntas para entrevistas, portfólio, projetos, aprendizados.
2. Pesquise na web sobre a empresa${p.link ? ' e leia o anúncio da vaga' : ''}. Poucas buscas bem escolhidas valem mais que muitas.
3. Grave o arquivo exatamente com este formato, em português:

# Dossiê ${p.id}

Atualizado em AAAA-MM-DD. Uma frase dizendo o que a empresa faz.

## A empresa
O que faz, tamanho, produto, momento atual. De 3 a 6 linhas ou itens.

## Artigos e notícias
De 3 a 6 itens: - [título](link) (fonte, data): por que importa para a entrevista.

## Faixa salarial
A faixa para esta vaga${p.pais ? ` em ${p.pais}` : ''}${p.moeda ? `, em ${p.moeda}` : ''}, dizendo sempre o país, a moeda, se é por mês ou por ano e se é bruto. Cada número com o link da fonte. Se as fontes divergem, mostre as duas. Se não achar dado confiável para esta empresa, diga isso e dê a faixa do mercado para o cargo, deixando claro que é do mercado. Nunca invente número.

## Perguntas prováveis
De 5 a 8 perguntas para a etapa atual (${atual ? atual.nome : 'geral'}), cada uma com uma dica de resposta que use o que está nas notas do usuário quando houver.

## Perguntas para fazer
De 3 a 5 perguntas boas para o usuário fazer a esta empresa.

## Preparo
Uma lista curta de tarefas "- [ ]" para antes da próxima etapa.

Regras: só afirme o que você leu numa fonte ou numa nota; quando não achar, escreva "não encontrei". Cite notas do usuário como [[Título]]. Não mude o Processo.md. Ao terminar, responda no chat em duas ou três linhas: o que achou de mais importante e o que não conseguiu achar.`;
}
