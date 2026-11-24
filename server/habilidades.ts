// Habilidades: arquivos de instruções em Aether/Habilidades/ que ensinam o Agente a fazer um tipo de trabalho (docs/adr/0004).
// O Agente recebe a lista delas e lê o arquivo quando o pedido combina; o servidor anota cada uso e as notas tocadas junto.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { COFRE } from './cofre.ts';
import { fichas, secao, escreverFicha, lerNota, gravarNota, um, nomeDeArquivo } from './fichas.ts';

const PASTA = join(COFRE, 'Aether', 'Habilidades');
const USOS = join(PASTA, 'Usos.md');
export type Habilidade = { id: string; nome: string; descricao: string; verbos: string[]; conexoes: string[]; instrucoes: string; usos: number; ultimoUso: string; notas: string[] };
export type Uso = { quando: string; habilidade: string; notas: string[] };

// as Conexões candidatas: nenhuma ligada ainda; o usuário decide quando ligar cada uma
export const CONEXOES = [
  { id: 'google-calendar', nome: 'Google Calendar', para: 'Compromissos no calendário e no resumo da manhã.', exige: 'Conectar em claude.ai.', estado: 'não ligada' },
  { id: 'gmail', nome: 'Gmail', para: 'Convites de entrevista e os alertas do LinkedIn e do Google Flights.', exige: 'Conectar em claude.ai e ativar os alertas em cada serviço.', estado: 'não ligada' },
  { id: 'serpapi', nome: 'SerpApi', para: 'Preços atuais de passagens, faixa típica, histórico e calendário de datas.', exige: 'Uma chave; grátis até 250 consultas por mês.', estado: 'não ligada' },
  { id: 'upwork', nome: 'Upwork', para: 'Busca de freelas com o seu perfil, só leitura.', exige: 'Um login no navegador.', estado: 'não ligada' },
  { id: 'firecrawl', nome: 'Firecrawl', para: 'Ler páginas que a busca embutida não consegue abrir.', exige: 'Uma chave.', estado: 'não ligada' },
];

const lista = (v: unknown) => (Array.isArray(v) ? v : um(v).split(',')).map(x => um(x)).filter(Boolean);
const idValido = (id: string) => !!id && id === nomeDeArquivo(id) && !id.includes('..') && id !== 'Usos';

export async function usos(): Promise<Uso[]> {
  const nota = await lerNota(USOS);
  if (!nota) return [];
  return fichas(secao(nota.corpo, 'Usos')).map(f => ({ quando: f.campos['quando'] || '', habilidade: f.campos['habilidade'] || '', notas: (f.campos['notas'] || '').split(';').map(s => s.trim()).filter(Boolean) })).filter(u => u.quando && u.habilidade);
}
// o Agente leu o arquivo de uma Habilidade durante um trabalho: anota o uso e as notas tocadas no mesmo trabalho
export async function registrarUso(ids: string[], notas: string[]) {
  const todas = await usos(), agora = new Date().toISOString();
  for (const id of new Set(ids)) todas.unshift({ quando: agora, habilidade: id, notas: [...new Set(notas)].slice(0, 12) });
  await gravarNota(USOS, `---
tags: [aether]
---

# Usos de habilidades

Cada vez que o agente usou uma habilidade, e as notas em que ele mexeu ou que leu naquele trabalho. O Aether usa esta lista para acender as camadas de cada habilidade.

## Usos

${todas.slice(0, 200).map(u => escreverFicha({ titulo: `${u.quando.slice(0, 16).replace('T', ' ')} · ${u.habilidade}`, campos: { 'quando': u.quando, 'habilidade': u.habilidade, 'notas': u.notas.join('; ') } }, ['quando', 'habilidade', 'notas'])).join('\n')}`);
}

async function ler(id: string, us: Uso[]): Promise<Habilidade | null> {
  const nota = await lerNota(join(PASTA, id + '.md'));
  if (!nota) return null;
  const m = nota.meta, meus = us.filter(u => u.habilidade === id);
  const h1 = nota.corpo.match(/^# (.+)$/m);
  return {
    id, nome: h1 ? h1[1].trim() : id, descricao: typeof m.descricao === 'string' ? m.descricao : '', verbos: lista(m.verbos).map(v => v.toUpperCase()).slice(0, 3), conexoes: lista(m.conexoes),
    instrucoes: nota.corpo.replace(/^\s*# .+\n+/, '').trim(), usos: meus.length, ultimoUso: meus[0]?.quando || '', notas: [...new Set(meus.flatMap(u => u.notas))],
  };
}
export async function habilidades(): Promise<Habilidade[]> {
  let nomes: string[] = [];
  try { nomes = (await readdir(PASTA)).filter(n => n.endsWith('.md') && n !== 'Usos.md' && !n.startsWith('.')).map(n => n.slice(0, -3)); } catch {}
  const us = await usos();
  const todas = (await Promise.all(nomes.map(n => ler(n, us)))).filter(Boolean) as Habilidade[];
  return todas.sort((a, b) => b.usos - a.usos || a.nome.localeCompare(b.nome));       // a mais usada primeiro
}
const y = (v: string) => (/[:#\[\]{}"']/.test(v) ? JSON.stringify(v) : v);
async function gravar(h: Pick<Habilidade, 'id' | 'nome' | 'descricao' | 'verbos' | 'conexoes' | 'instrucoes'>) {
  await gravarNota(join(PASTA, h.id + '.md'), `---
tipo: habilidade
descricao: ${y(h.descricao)}
verbos: [${h.verbos.join(', ')}]
conexoes: [${h.conexoes.join(', ')}]
tags: [aether]
---

# ${h.nome}

${h.instrucoes.trim()}
`);
}
export async function criarHabilidade(d: any): Promise<string> {
  const nome = um(d?.nome).slice(0, 40), id = nomeDeArquivo(nome);
  if (!idValido(id)) throw new Error('Dê um nome à habilidade.');
  if (await lerNota(join(PASTA, id + '.md'))) throw new Error('Já existe uma habilidade com esse nome.');
  await gravar({ id, nome, descricao: um(d?.descricao).slice(0, 200), verbos: [], conexoes: [], instrucoes: 'Escreva aqui, em frases diretas, como o agente deve fazer este tipo de trabalho: por onde começar, o que conferir, em que formato entregar e o que nunca fazer.' });
  return id;
}
export async function mudarHabilidade(id: string, d: any) {
  if (!idValido(id)) throw new Error('Habilidade não encontrada.');
  const h = await ler(id, []);
  if (!h) throw new Error('Habilidade não encontrada.');
  if ('descricao' in d) h.descricao = um(d.descricao).slice(0, 200);
  if ('verbos' in d) h.verbos = lista(d.verbos).map(v => v.toUpperCase().slice(0, 14)).slice(0, 3);
  if ('conexoes' in d) h.conexoes = lista(d.conexoes).map(c => c.toLowerCase()).filter(c => CONEXOES.some(x => x.id === c));
  if ('instrucoes' in d) h.instrucoes = String(d.instrucoes ?? '').replace(/\r/g, '').replace(/^# /gm, '## ').slice(0, 12000);
  await gravar(h);
}
// a lista que entra nas regras do Agente
export async function habilidadesEmTexto(): Promise<string> {
  const hs = await habilidades();
  if (!hs.length) return '';
  return `\n\nHABILIDADES. São instruções que o usuário escreveu para tipos de trabalho. Regra obrigatória: antes de responder, compare o pedido com a lista abaixo; se combinar com uma habilidade, a sua PRIMEIRA ação é ler o arquivo dela com Read, e só depois procurar notas ou pesquisar. Siga o que o arquivo diz, mesmo que você ache que já sabe fazer. Se ele pedir uma Conexão que não está ligada, faça o que der sem ela e avise. Não leia o arquivo de uma habilidade que não combina com o pedido. Não comente com o usuário que vai ler ou que leu a habilidade: apenas use.\n${hs.map(h => `- ${h.nome} — quando usar: ${h.descricao || 'sem descrição'} — arquivo: ${PASTA}/${h.id}.md`).join('\n')}`;
}
