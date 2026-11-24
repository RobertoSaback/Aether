// Oportunidades: cada Busca é uma nota em Oportunidades/, com os critérios e o que o Agente já achou.
// O fluxo é só de leitura: o Agente pesquisa sem ferramentas de escrita e devolve dados; o servidor confere, tira duplicatas e grava.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { COFRE } from './cofre.ts';
import { fichas, secao, escreverFicha, lerNota, gravarNota, um, nomeDeArquivo, chaveDoLink, ehLink } from './fichas.ts';
import { preferencias, emTexto } from './preferencias.ts';

const PASTA = join(COFRE, 'Oportunidades');
export const MAX = 8;
const NIVEIS = ['alta', 'média', 'baixa'];
const ESTADOS = ['nova', 'vista', 'guardada', 'processo'];
const ORDEM = ['aderência', 'motivo', 'empresa', 'remuneração', 'modalidade', 'local', 'publicada', 'fontes', 'link', 'faltando', 'estado', 'achada'];

export type Oportunidade = {
  titulo: string; empresa: string; link: string; fontes: string; remuneracao: string; modalidade: string; local: string; publicada: string;
  aderencia: string; motivo: string; faltando: string; estado: string; achada: string;
};
export type Busca = {
  id: string; nome: string; consulta: string; tipo: string; valor: string; moeda: string; modalidade: string;
  rodou: string; criada: string; fonte: string; oportunidades: Oportunidade[]; descartadas: { link: string; titulo: string }[];
};

const idValido = (id: string) => !!id && id === nomeDeArquivo(id) && !id.includes('..');
const arquivo = (id: string) => join(PASTA, id + '.md');
const peso = (o: Oportunidade) => NIVEIS.indexOf(o.aderencia);

async function ler(id: string): Promise<Busca | null> {
  const nota = await lerNota(arquivo(id));
  if (!nota) return null;
  const m = nota.meta, t = (k: string) => (typeof m[k] === 'string' ? (m[k] as string) : '');
  const oportunidades = fichas(secao(nota.corpo, 'Oportunidades')).map(f => ({
    titulo: f.titulo, empresa: f.campos['empresa'] || '', link: f.campos['link'] || '', fontes: f.campos['fontes'] || '',
    remuneracao: (f.campos['remuneração'] || '').replace(/^não informada$/i, ''), modalidade: f.campos['modalidade'] || '', local: f.campos['local'] || '', publicada: f.campos['publicada'] || '',
    aderencia: NIVEIS.includes(f.campos['aderência']) ? f.campos['aderência'] : 'baixa', motivo: f.campos['motivo'] || '', faltando: f.campos['faltando'] || '',
    estado: ESTADOS.includes(f.campos['estado']) ? f.campos['estado'] : 'vista', achada: f.campos['achada'] || '',
  })).filter(o => ehLink(o.link));
  const descartadas = secao(nota.corpo, 'Descartadas').split('\n').map(l => l.match(/^\s*[-*]\s+(\S+)(?:\s+\|\s+(.*))?$/)).filter(Boolean).map(mm => ({ link: mm![1], titulo: mm![2] || '' }));
  return { id, nome: t('nome') || id, consulta: t('consulta'), tipo: '', valor: t('valor'), moeda: t('moeda'), modalidade: t('modalidade'), rodou: t('rodou'), criada: t('criada'), fonte: t('fonte') || 'busca na web', oportunidades, descartadas };
}

const y = (v: string) => (/[:#\[\]{}"']/.test(v) ? JSON.stringify(v) : v);
async function gravar(b: Busca) {
  b.oportunidades.sort((a, c) => peso(a) - peso(c) || c.achada.localeCompare(a.achada));
  const texto = `---
tipo: busca
nome: ${y(b.nome)}
consulta: ${y(b.consulta)}
valor: ${y(b.valor)}
moeda: ${y(b.moeda)}
modalidade: ${y(b.modalidade)}
fonte: ${y(b.fonte)}
rodou: ${b.rodou}
criada: ${b.criada}
tags: [carreira]
---

# Busca: ${b.nome}

${b.consulta}

## Oportunidades

${b.oportunidades.map(o => escreverFicha({ titulo: o.titulo, campos: { 'aderência': o.aderencia, 'motivo': o.motivo, 'empresa': o.empresa, 'remuneração': o.remuneracao || 'não informada', 'modalidade': o.modalidade, 'local': o.local, 'publicada': o.publicada, 'fontes': o.fontes, 'link': o.link, 'faltando': o.faltando, 'estado': o.estado, 'achada': o.achada } }, ORDEM)).join('\n') || 'Nenhuma ainda.\n'}
## Descartadas

${b.descartadas.map(d => `- ${d.link} | ${um(d.titulo)}`).join('\n')}
`;
  await gravarNota(arquivo(b.id), texto);
}

export async function buscas(): Promise<Busca[]> {
  let nomes: string[] = [];
  try { nomes = (await readdir(PASTA)).filter(n => n.toLowerCase().endsWith('.md') && !n.startsWith('.')).map(n => n.slice(0, -3)); } catch {}
  const todas = (await Promise.all(nomes.map(ler))).filter(Boolean) as Busca[];
  return todas.sort((a, b) => (b.rodou || b.criada).localeCompare(a.rodou || a.criada));
}
export const busca = (id: string) => (idValido(id) ? ler(id) : Promise.resolve(null));

function criterios(b: Busca, d: any) {
  if ('consulta' in d) b.consulta = um(d.consulta).slice(0, 400);
  if ('valor' in d) b.valor = um(d.valor).slice(0, 40);
  if ('moeda' in d) b.moeda = um(d.moeda).toUpperCase().slice(0, 6);
  if ('modalidade' in d) b.modalidade = um(d.modalidade).toLowerCase().slice(0, 40);
}
export async function criarBusca(d: any): Promise<Busca> {
  const consulta = um(d?.consulta).slice(0, 400);
  if (!consulta) throw new Error('Diga o que procurar.');
  const base = nomeDeArquivo(um(d?.nome) || consulta.slice(0, 50));
  if (!base) throw new Error('Nome inválido.');
  let id = base;
  for (let k = 2; await ler(id); k++) id = `${base} ${k}`;
  const b: Busca = { id, nome: um(d?.nome).slice(0, 60) || id, consulta, tipo: '', valor: '', moeda: '', modalidade: '', rodou: '', criada: new Date().toISOString(), fonte: 'busca na web', oportunidades: [], descartadas: [] };
  criterios(b, d);
  await gravar(b);
  return (await ler(id))!;
}
export async function mudarBusca(id: string, d: any): Promise<Busca> {
  const b = await busca(id);
  if (!b) throw new Error('Busca não encontrada.');
  criterios(b, d);
  if ('nome' in d && um(d.nome)) b.nome = um(d.nome).slice(0, 60);
  await gravar(b);
  return (await ler(id))!;
}
// guardar, marcar como vista, virar Processo ou descartar uma Oportunidade (pelo link)
export async function mudarOportunidade(id: string, d: any): Promise<Busca> {
  const b = await busca(id);
  if (!b) throw new Error('Busca não encontrada.');
  const chave = chaveDoLink(um(d?.link));
  const i = b.oportunidades.findIndex(o => chaveDoLink(o.link) === chave);
  if (i < 0) throw new Error('Oportunidade não encontrada.');
  const estado = um(d?.estado);
  if (estado === 'descartada') { const [o] = b.oportunidades.splice(i, 1); b.descartadas.push({ link: o.link, titulo: o.titulo }); }
  else if (ESTADOS.includes(estado)) b.oportunidades[i].estado = estado;
  else throw new Error('Estado inválido.');
  await gravar(b);
  return (await ler(id))!;
}

// o pedido ao Agente para rodar uma Busca
export async function pedidoDeBusca(b: Busca): Promise<string> {
  const p = await preferencias();
  const conhecidas = [...b.oportunidades.map(o => o.link), ...b.descartadas.map(d => d.link)];
  return `Procure oportunidades de trabalho na web para o usuário. Você está em modo de leitura: não grave arquivos; devolva só os dados.

O que procurar: ${b.consulta}
Ajustes desta busca: ${[b.valor && `valor mínimo ${b.valor}`, b.moeda && `moeda ${b.moeda}`, b.modalidade && `modalidade ${b.modalidade}`].filter(Boolean).join('; ') || '(nenhum além das preferências)'}

Preferências de trabalho do usuário (os ajustes da busca valem mais que elas):
${emTexto(p.trabalho)}

Hoje é ${new Date().toISOString().slice(0, 10)}.

Como fazer:
1. Faça de 3 a 6 buscas na web bem escolhidas (sites de vagas, páginas de carreira de empresas, plataformas de freelance, agregadores). Prefira anúncios recentes.
2. Abra os anúncios mais promissores para conferir que existem e ler remuneração, modalidade, local e data. Só entra na lista o que tiver link direto para um anúncio específico (não vale página de resultados de busca).
3. Escolha no máximo ${MAX}, as que mais combinam. Se a mesma vaga aparece em dois sites, é uma só: liste os dois em "fontes". Menos de ${MAX} boas é melhor que ${MAX} forçadas.
4. Já vistas pelo usuário, não repita: ${conhecidas.length ? conhecidas.join(' , ') : '(nenhuma)'}

Responda APENAS com um bloco \`\`\`json contendo uma lista. Cada item:
{
  "titulo": "título do anúncio",
  "empresa": "empresa ou cliente, ou \\"\\" se não aparece",
  "link": "URL direta do anúncio, copiada de uma página que você abriu ou de um resultado de busca",
  "fontes": "nome do site; se achou em mais de um: \\"Site A, Site B\\"",
  "remuneracao": "valor com moeda e período, como está no anúncio, ou \\"\\" se não informa",
  "modalidade": "remoto, híbrido, presencial ou \\"\\"",
  "local": "país ou cidade, ou \\"\\"",
  "publicada": "AAAA-MM-DD se o anúncio diz, ou \\"\\"",
  "aderencia": "alta, média ou baixa",
  "motivo": "uma ou duas frases: o que combina com as preferências e o que não combina",
  "faltando": "o que você não conseguiu confirmar, separado por vírgula (ex.: remuneração, data de publicação), ou \\"\\""
}
Regras: nunca invente link, valor ou data; o que não achou fica "" e entra em "faltando". Aderência alta só quando combina com habilidades, modalidade e valor conhecidos; sem remuneração informada, no máximo média. Se não achar nada que preste, devolva [].`;
}

// confere o que o Agente devolveu, tira duplicatas e descartadas, e grava a Busca
export async function receberBusca(id: string, dados: any): Promise<{ novas: number; total: number }> {
  const b = await busca(id);
  if (!b) throw new Error('Busca não encontrada.');
  if (!Array.isArray(dados)) throw new Error('O agente não devolveu uma lista.');
  const vistas = new Set([...b.oportunidades.map(o => chaveDoLink(o.link)), ...b.descartadas.map(d => chaveDoLink(d.link))]);
  const titulos = new Set(b.oportunidades.map(o => (o.titulo + '|' + o.empresa).toLowerCase()));
  const agora = new Date().toISOString();
  let novas = 0;
  // o que já estava como "nova" e não foi aberto continua na lista, mas deixa de ser novidade
  b.oportunidades.forEach(o => { if (o.estado === 'nova') o.estado = 'vista'; });
  for (const d of dados.slice(0, MAX)) {
    if (!d || !ehLink(d.link) || !um(d.titulo)) continue;
    const chave = chaveDoLink(um(d.link)), tk = (um(d.titulo) + '|' + um(d.empresa)).toLowerCase();
    if (vistas.has(chave) || titulos.has(tk)) continue;
    vistas.add(chave); titulos.add(tk);
    const aderencia = um(d.aderencia).toLowerCase().replace('media', 'média');
    const remuneracao = um(d.remuneracao).slice(0, 120);
    const falta = new Set(um(d.faltando).split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
    if (!remuneracao) falta.add('remuneração');
    if (!um(d.publicada)) falta.add('data de publicação');
    if (!um(d.modalidade)) falta.add('modalidade');
    b.oportunidades.push({
      titulo: um(d.titulo).slice(0, 140), empresa: um(d.empresa).slice(0, 80), link: um(d.link), fontes: um(d.fontes).slice(0, 120) || new URL(um(d.link)).hostname.replace(/^www\./, ''),
      remuneracao, modalidade: um(d.modalidade).toLowerCase().slice(0, 30), local: um(d.local).slice(0, 60), publicada: /^\d{4}-\d\d-\d\d$/.test(um(d.publicada)) ? um(d.publicada) : '',
      aderencia: NIVEIS.includes(aderencia) ? aderencia : 'baixa', motivo: um(d.motivo).slice(0, 400), faltando: [...falta].join(', '), estado: 'nova', achada: agora,
    });
    novas++;
  }
  b.rodou = agora;
  await gravar(b);
  return { novas, total: b.oportunidades.length };
}
