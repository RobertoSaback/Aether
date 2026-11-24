// Viagens: Consultas de passagens (uma nota cada, em Viagens/Consultas/) e Rotas acompanhadas (Viagens/Rotas.md).
// Sem fonte de preços ligada, a Consulta roda em modo de Referência: link pronto para o Google Flights e preços
// lidos em páginas públicas, sempre com fonte e data, nunca apresentados como atuais (docs/adr/0006).
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { COFRE } from './cofre.ts';
import { fichas, secao, escreverFicha, lerNota, gravarNota, um, ehLink } from './fichas.ts';
import { preferencias, emTexto } from './preferencias.ts';

const PASTA = join(COFRE, 'Viagens');
const ROTAS = join(PASTA, 'Rotas.md');
export const FONTE_DE_PRECOS = false;                      // vira true quando a Conexão de preços (SerpApi) for ligada

export type Referencia = { destino: string; preco: number; moeda: string; trecho: string; quando: string; companhia: string; escalas: string; fonte: string; link: string; vistoEm: string };
export type Panorama = { destino: string; faixa: string; epoca: string; observacao: string; fonte: string; link: string };
export type Consulta = {
  id: string; origem: string; destinos: string[]; ida: string; volta: string; flexivel: string; passageiros: string; bagagem: string; escalas: string;
  teto: string; moeda: string; criada: string; rodou: string; modo: string; links: { destino: string; link: string }[]; referencias: Referencia[]; panorama: Panorama[];
};
export type Rota = { id: string; origem: string; destino: string; ida: string; volta: string; flexivel: string; teto: string; moeda: string; estado: string; fonte: string; criada: string; ultimoPreco: string; ultimoAviso: string };

const data = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(um(v)) ? um(v) : '');
const lugar = (v: unknown) => um(v).replace(/[^\p{L}\p{N} .'()-]/gu, '').trim().slice(0, 40);
const lugares = (v: unknown) => (Array.isArray(v) ? v : um(v).split(/[,;]/)).map(lugar).filter(Boolean).slice(0, 5);
const maiusc = (s: string) => (/^[a-z]{3}$/i.test(s) ? s.toUpperCase() : s);
const idValido = (id: string) => /^[0-9a-z-]{6,40}$/.test(id);
const novoId = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);

// o link do Google Flights com a busca já escrita; passageiros, bagagem e escalas se ajustam lá
export function linkDoGoogle(c: { origem: string; ida: string; volta: string; moeda: string }, destino: string): string {
  let q = `Flights from ${c.origem} to ${destino}`;
  if (c.ida) q += ` on ${c.ida}` + (c.volta ? ` through ${c.volta}` : ' one way');
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}&hl=pt-BR${c.moeda ? '&curr=' + encodeURIComponent(c.moeda) : ''}`;
}

/* ---------------- Consultas ---------------- */
const arquivo = (id: string) => join(PASTA, 'Consultas', id + '.md');
const ORDEM_REF = ['destino', 'preço', 'moeda', 'trecho', 'quando', 'companhia', 'escalas', 'fonte', 'link', 'visto em'];
const ORDEM_PAN = ['faixa', 'melhor época', 'observação', 'fonte', 'link'];

async function ler(id: string): Promise<Consulta | null> {
  const nota = await lerNota(arquivo(id));
  if (!nota) return null;
  const m = nota.meta, t = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
  const c: Consulta = {
    id, origem: t('origem'), destinos: Array.isArray(m.destinos) ? (m.destinos as string[]) : t('destinos').split(',').map(s => s.trim()).filter(Boolean),
    ida: t('ida'), volta: t('volta'), flexivel: t('flexivel'), passageiros: t('passageiros') || '1', bagagem: t('bagagem'), escalas: t('escalas'),
    teto: t('teto'), moeda: t('moeda'), criada: t('criada'), rodou: t('rodou'), modo: t('modo') || 'referência', links: [], referencias: [], panorama: [],
  };
  c.links = c.destinos.map(d => ({ destino: d, link: linkDoGoogle(c, d) }));
  c.referencias = fichas(secao(nota.corpo, 'Referências')).map(f => ({
    destino: f.campos['destino'] || '', preco: Number(f.campos['preço']) || 0, moeda: f.campos['moeda'] || '', trecho: f.campos['trecho'] || '', quando: f.campos['quando'] || '',
    companhia: f.campos['companhia'] || '', escalas: f.campos['escalas'] || '', fonte: f.campos['fonte'] || '', link: f.campos['link'] || '', vistoEm: f.campos['visto em'] || '',
  })).filter(r => r.preco > 0 && ehLink(r.link)).sort((a, b) => a.preco - b.preco);
  c.panorama = fichas(secao(nota.corpo, 'Panorama')).map(f => ({ destino: f.titulo, faixa: f.campos['faixa'] || '', epoca: f.campos['melhor época'] || '', observacao: f.campos['observação'] || '', fonte: f.campos['fonte'] || '', link: f.campos['link'] || '' }));
  return c;
}
async function gravar(c: Consulta) {
  const quando = c.ida ? `${c.ida}${c.volta ? ' a ' + c.volta : ' (só ida)'}` : (c.flexivel || 'datas em aberto');
  const texto = `---
tipo: consulta
origem: ${c.origem}
destinos: [${c.destinos.join(', ')}]
ida: ${c.ida}
volta: ${c.volta}
flexivel: ${c.flexivel}
passageiros: ${c.passageiros}
bagagem: ${c.bagagem}
escalas: ${c.escalas}
teto: ${c.teto}
moeda: ${c.moeda}
modo: ${c.modo}
criada: ${c.criada}
rodou: ${c.rodou}
tags: [viagens]
---

# Passagens ${c.origem} → ${c.destinos.join(', ')}

Consulta de ${quando}, ${c.passageiros} passageiro(s). Modo de referência: os preços abaixo foram lidos em páginas públicas e **não são preços atuais**. Para ver o preço de agora, abra o link do Google Flights.

## Links

${c.destinos.map(d => `- [${c.origem} → ${d} no Google Flights](${linkDoGoogle(c, d)})`).join('\n')}

## Panorama

${c.panorama.map(p => escreverFicha({ titulo: p.destino, campos: { 'faixa': p.faixa, 'melhor época': p.epoca, 'observação': p.observacao, 'fonte': p.fonte, 'link': p.link } }, ORDEM_PAN)).join('\n')}
## Referências

${c.referencias.map(r => escreverFicha({ titulo: `${r.destino} · ${r.moeda} ${r.preco}`, campos: { 'destino': r.destino, 'preço': String(r.preco), 'moeda': r.moeda, 'trecho': r.trecho, 'quando': r.quando, 'companhia': r.companhia, 'escalas': r.escalas, 'fonte': r.fonte, 'link': r.link, 'visto em': r.vistoEm } }, ORDEM_REF)).join('\n')}
`;
  await gravarNota(arquivo(c.id), texto);
}
export async function consultas(): Promise<Consulta[]> {
  let nomes: string[] = [];
  try { nomes = (await readdir(join(PASTA, 'Consultas'))).filter(n => n.endsWith('.md')).map(n => n.slice(0, -3)); } catch {}
  const todas = (await Promise.all(nomes.sort().reverse().slice(0, 15).map(ler))).filter(Boolean) as Consulta[];
  return todas;
}
export const consulta = (id: string) => (idValido(id) ? ler(id) : Promise.resolve(null));

export async function criarConsulta(d: any): Promise<Consulta> {
  const p = (await preferencias()).viagens;
  const origem = maiusc(lugar(d?.origem) || lugar(p['origem']));
  const destinos = lugares(d?.destinos).map(maiusc);
  if (!origem) throw new Error('Diga de onde você sai.');
  if (!destinos.length) throw new Error('Diga pelo menos um destino.');
  const ida = data(d?.ida), volta = data(d?.volta);
  if (ida && volta && volta < ida) throw new Error('A volta está antes da ida.');
  const c: Consulta = {
    id: novoId(), origem, destinos, ida, volta: ida ? volta : '', flexivel: ida ? '' : um(d?.flexivel).slice(0, 80),
    passageiros: String(Math.min(9, Math.max(1, parseInt(um(d?.passageiros) || p['passageiros'] || '1') || 1))),
    bagagem: um(d?.bagagem ?? p['bagagem']).slice(0, 40), escalas: um(d?.escalas ?? p['escalas máximas']).slice(0, 20),
    teto: um(d?.teto).replace(/[^\d.,]/g, '').slice(0, 12), moeda: (um(d?.moeda) || p['moeda'] || 'BRL').toUpperCase().slice(0, 6),
    criada: new Date().toISOString(), rodou: '', modo: 'referência', links: [], referencias: [], panorama: [],
  };
  await gravar(c);
  return (await ler(c.id))!;
}

export async function pedidoDeConsulta(c: Consulta): Promise<string> {
  const p = await preferencias();
  return `Levante preços de REFERÊNCIA de passagens aéreas para o usuário. Você está em modo de leitura: não grave arquivos; devolva só os dados.

Importante: você não tem acesso a preços atuais. O que você consegue é ler valores publicados em páginas (agregadores, páginas de rota de companhias e de buscadores, matérias, promoções). Esses valores são referência, com fonte e data. Nunca apresente um valor como preço de hoje.

Consulta:
- Origem: ${c.origem}
- Destinos: ${c.destinos.join(', ')}
- Datas: ${c.ida ? `${c.ida}${c.volta ? ' a ' + c.volta : ' (só ida)'}` : (c.flexivel || 'em aberto')}
- Passageiros: ${c.passageiros}
- Bagagem: ${c.bagagem || '(não informada)'}
- Escalas: ${c.escalas || '(tanto faz)'}
- Teto: ${c.teto ? `${c.moeda} ${c.teto}` : '(sem teto)'}
- Moeda desejada: ${c.moeda}

Preferências de viagem do usuário:
${emTexto(p.viagens)}

Hoje é ${new Date().toISOString().slice(0, 10)}.

Como fazer: para cada destino, faça de 2 a 4 buscas na web e abra as páginas que mostram valores para essa rota. Anote cada valor que você LEU, com a página onde leu.

Responda APENAS com um bloco \`\`\`json contendo um objeto:
{
  "referencias": [
    {
      "destino": "o destino como está na consulta",
      "preco": 4200,
      "moeda": "BRL",
      "trecho": "ida e volta ou só ida",
      "quando": "o período a que o valor se refere, como a página diz (ex.: março de 2027), ou \\"\\"",
      "companhia": "companhia, ou \\"\\"",
      "escalas": "direto, 1 escala…, ou \\"\\"",
      "fonte": "nome do site",
      "link": "URL da página onde você leu o valor",
      "visto_em": "data em que a página publicou ou atualizou o valor (AAAA-MM-DD ou AAAA-MM), ou \\"\\" se a página não diz"
    }
  ],
  "panorama": [
    {
      "destino": "o destino",
      "faixa": "quanto essa rota costuma custar, com moeda e se é ida e volta, ou \\"não encontrei\\"",
      "epoca": "meses mais baratos e mais caros, se alguma fonte diz, ou \\"\\"",
      "observacao": "uma frase útil: aeroportos alternativos, escalas comuns, se o período pedido é alta temporada…",
      "fonte": "nome do site de onde veio a faixa",
      "link": "URL"
    }
  ]
}
Regras: "preco" é número, sem símbolo, na moeda em que a página mostra (não converta). Até 6 referências por destino. Um item de panorama por destino, mesmo quando não achar a faixa. Nunca invente valor, link ou data: sem fonte, não entra.`;
}

export async function receberConsulta(id: string, dados: any): Promise<{ referencias: number }> {
  const c = await consulta(id);
  if (!c) throw new Error('Consulta não encontrada.');
  if (!dados || typeof dados !== 'object') throw new Error('O agente não devolveu os dados no formato combinado.');
  c.referencias = (Array.isArray(dados.referencias) ? dados.referencias : []).slice(0, 30).map((r: any) => ({
    destino: lugar(r?.destino), preco: Math.round(Number(r?.preco) || 0), moeda: um(r?.moeda).toUpperCase().slice(0, 6), trecho: um(r?.trecho).slice(0, 20), quando: um(r?.quando).slice(0, 110),
    companhia: um(r?.companhia).slice(0, 40), escalas: um(r?.escalas).slice(0, 70), fonte: um(r?.fonte).slice(0, 50), link: um(r?.link), vistoEm: um(r?.visto_em).slice(0, 10),
  })).filter((r: Referencia) => r.preco > 0 && ehLink(r.link));
  c.panorama = (Array.isArray(dados.panorama) ? dados.panorama : []).slice(0, 5).map((p: any) => ({
    destino: lugar(p?.destino), faixa: um(p?.faixa).slice(0, 160), epoca: um(p?.epoca).slice(0, 200), observacao: um(p?.observacao).slice(0, 500), fonte: um(p?.fonte).slice(0, 50), link: ehLink(p?.link) ? um(p.link) : '',
  })).filter((p: Panorama) => p.destino);
  c.rodou = new Date().toISOString();
  await gravar(c);
  return { referencias: c.referencias.length };
}

/* ---------------- Rotas acompanhadas ---------------- */
const ORDEM_ROTA = ['id', 'origem', 'destino', 'ida', 'volta', 'flexível', 'teto', 'moeda', 'estado', 'fonte', 'último preço', 'último aviso', 'criada'];
export async function rotas(): Promise<Rota[]> {
  const nota = await lerNota(ROTAS);
  if (!nota) return [];
  return fichas(secao(nota.corpo, 'Rotas')).map(f => ({
    id: f.campos['id'] || '', origem: f.campos['origem'] || '', destino: f.campos['destino'] || '', ida: f.campos['ida'] || '', volta: f.campos['volta'] || '', flexivel: f.campos['flexível'] || '',
    teto: f.campos['teto'] || '', moeda: f.campos['moeda'] || '', estado: f.campos['estado'] === 'pausada' ? 'pausada' : 'ativa', fonte: f.campos['fonte'] || 'aguardando fonte de preços',
    criada: f.campos['criada'] || '', ultimoPreco: f.campos['último preço'] || '', ultimoAviso: f.campos['último aviso'] || '',
  })).filter(r => idValido(r.id));
}
async function gravarRotas(lista: Rota[]) {
  await gravarNota(ROTAS, `---
tags: [viagens]
---

# Rotas acompanhadas

Trajetos que o Aether acompanha, cada um com um teto de preço. Enquanto não houver uma fonte de preços ligada, as rotas ficam "aguardando fonte": o acompanhamento de verdade é o alerta do Google Flights no seu e-mail.

## Rotas

${lista.map(r => escreverFicha({ titulo: `${r.origem} → ${r.destino}`, campos: { 'id': r.id, 'origem': r.origem, 'destino': r.destino, 'ida': r.ida, 'volta': r.volta, 'flexível': r.flexivel, 'teto': r.teto, 'moeda': r.moeda, 'estado': r.estado, 'fonte': r.fonte, 'último preço': r.ultimoPreco, 'último aviso': r.ultimoAviso, 'criada': r.criada } }, ORDEM_ROTA)).join('\n')}`);
}
export async function criarRota(d: any): Promise<Rota[]> {
  const p = (await preferencias()).viagens;
  const origem = maiusc(lugar(d?.origem) || lugar(p['origem'])), destino = maiusc(lugar(d?.destino));
  if (!origem || !destino) throw new Error('A rota precisa de origem e destino.');
  const teto = um(d?.teto).replace(/[^\d.,]/g, '').slice(0, 12);
  if (!teto) throw new Error('Diga o teto de preço: é ele que decide quando avisar.');
  const ida = data(d?.ida);
  const lista = await rotas();
  lista.unshift({ id: novoId(), origem, destino, ida, volta: ida ? data(d?.volta) : '', flexivel: ida ? '' : (um(d?.flexivel).slice(0, 80) || 'qualquer data'), teto, moeda: (um(d?.moeda) || p['moeda'] || 'BRL').toUpperCase().slice(0, 6), estado: 'ativa', fonte: 'aguardando fonte de preços', criada: new Date().toISOString(), ultimoPreco: '', ultimoAviso: '' });
  await gravarRotas(lista);
  return lista;
}
export async function mudarRota(id: string, d: any): Promise<Rota[]> {
  const lista = await rotas();
  const r = lista.find(x => x.id === id);
  if (!r) throw new Error('Rota não encontrada.');
  if ('estado' in d) r.estado = um(d.estado) === 'pausada' ? 'pausada' : 'ativa';
  if ('teto' in d) { const t = um(d.teto).replace(/[^\d.,]/g, '').slice(0, 12); if (!t) throw new Error('Teto inválido.'); r.teto = t; }
  await gravarRotas(lista);
  return lista;
}
export const linkDaRota = (r: Rota) => linkDoGoogle({ origem: r.origem, ida: r.ida, volta: r.volta, moeda: r.moeda }, r.destino);
