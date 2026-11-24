// Rotinas: o que o Agente faz sozinho em horário marcado. Também as Propostas e os Avisos.
// O agendador é do próprio servidor: a cada minuto vê o que está na hora e ainda não rodou hoje. Uma Rotina perdida com o
// computador desligado roda uma vez ao ligar; dias inteiros perdidos não se acumulam.
import { readdir, readFile, appendFile, stat } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { COFRE, estado, separar } from './cofre.ts';
import { fichas, secao, escreverFicha, lerNota, gravarNota, um, nomeDeArquivo } from './fichas.ts';
import { sozinho, jsonDaResposta, abrirConversa, ocupado } from './agente.ts';
import { processos, pedidoDeDossie, agenda } from './carreira.ts';
import { buscas, pedidoDeBusca, receberBusca } from './oportunidades.ts';
import { rotas } from './viagens.ts';

const PASTA = join(COFRE, 'Aether', 'Rotinas');
const CONFIG = join(PASTA, 'Rotinas.md');
const REGISTRO = join(PASTA, 'Registro.md');
const PROPOSTAS = join(COFRE, 'Aether', 'Propostas');
const DIAS_ANTES = 2;                       // o Dossiê só é atualizado nos dias que antecedem uma Etapa com data

const pad = (v: number) => String(v).padStart(2, '0');
const dia = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hora = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const diasDesde = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);

/* ---------------- as Rotinas e a configuração de cada uma ---------------- */
// a ordem importa: as Buscas e os Dossiês rodam antes do resumo, para ele contar as novidades
const ROTINAS = [
  { id: 'buscas', nome: 'Buscas de oportunidades', hora: '07:30', oque: 'Roda cada Busca guardada uma vez por dia e marca as oportunidades novas.' },
  { id: 'dossie', nome: 'Dossiê em dia', hora: '07:45', oque: `Atualiza o Dossiê dos processos que têm uma etapa marcada para hoje ou para os próximos ${DIAS_ANTES} dias.` },
  { id: 'resumo', nome: 'Resumo da manhã', hora: '08:00', oque: 'Abre a conversa do dia com as etapas próximas, o que está parado e as novidades. Pode sugerir até duas propostas.' },
] as const;
type Id = typeof ROTINAS[number]['id'];
export type Rotina = { id: Id; nome: string; oque: string; hora: string; ligada: boolean; ultima: string };
export type Execucao = { rotina: string; inicio: string; duracao: number; custo: number; resultado: string; resumo: string; nota: string };

export async function config(): Promise<Rotina[]> {
  const nota = await lerNota(CONFIG);
  const lidas = nota ? fichas(secao(nota.corpo, 'Rotinas')) : [];
  return ROTINAS.map(r => {
    const f = lidas.find(x => x.campos['id'] === r.id)?.campos || {};
    return { id: r.id, nome: r.nome, oque: r.oque, hora: /^\d\d:\d\d$/.test(f['hora'] || '') ? f['hora'] : r.hora, ligada: f['ligada'] !== 'não', ultima: f['última'] || '' };
  });
}
async function gravarConfig(lista: Rotina[]) {
  await gravarNota(CONFIG, `---
tags: [aether]
---

# Rotinas

O que o Aether faz sozinho e quando. Mude o horário ou desligue uma rotina pela tela de Rotinas.

## Rotinas

${lista.map(r => escreverFicha({ titulo: r.nome, campos: { 'id': r.id, 'ligada': r.ligada ? 'sim' : 'não', 'hora': r.hora, 'última': r.ultima } }, ['id', 'ligada', 'hora', 'última'])).join('\n')}`);
}
export async function mudarRotina(id: string, d: any): Promise<Rotina[]> {
  const lista = await config();
  const r = lista.find(x => x.id === id);
  if (!r) throw new Error('Rotina não encontrada.');
  if ('ligada' in d) r.ligada = !!d.ligada;
  if ('hora' in d) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(um(d.hora))) throw new Error('Hora inválida.'); r.hora = um(d.hora); }
  await gravarConfig(lista);
  return lista;
}

/* ---------------- o registro das execuções ---------------- */
const ORDEM = ['rotina', 'início', 'duração', 'custo', 'resultado', 'resumo', 'nota'];
export async function registro(): Promise<Execucao[]> {
  const nota = await lerNota(REGISTRO);
  if (!nota) return [];
  return fichas(secao(nota.corpo, 'Execuções')).map(f => ({
    rotina: f.campos['rotina'] || '', inicio: f.campos['início'] || '', duracao: Number(f.campos['duração']) || 0, custo: Number(f.campos['custo']) || 0,
    resultado: f.campos['resultado'] || '', resumo: f.campos['resumo'] || '', nota: f.campos['nota'] || '',
  })).filter(e => e.inicio);
}
async function registrar(e: Execucao) {
  const lista = [e, ...(await registro())].slice(0, 60);
  await gravarNota(REGISTRO, `---
tags: [aether]
---

# Registro das rotinas

As últimas execuções, da mais recente para a mais antiga. O custo é o equivalente em dólares do uso da assinatura do Claude.

## Execuções

${lista.map(x => escreverFicha({ titulo: `${x.inicio.slice(0, 16).replace('T', ' ')} · ${x.rotina}`, campos: { 'rotina': x.rotina, 'início': x.inicio, 'duração': String(x.duracao), 'custo': x.custo.toFixed(4), 'resultado': x.resultado, 'resumo': x.resumo, 'nota': x.nota } }, ORDEM)).join('\n')}`);
}

/* ---------------- Propostas ---------------- */
export type Proposta = { id: string; titulo: string; alvo: string; motivo: string; texto: string; estado: string; criada: string; origem: string };
const dentroDoCofre = (rel: string) => { const alvo = normalize(join(COFRE, rel)); return alvo.startsWith(COFRE + sep) ? alvo : null; };

export async function propostas(): Promise<Proposta[]> {
  let nomes: string[] = [];
  try { nomes = (await readdir(PROPOSTAS)).filter(n => n.endsWith('.md')); } catch {}
  const out: Proposta[] = [];
  for (const n of nomes) {
    const nota = await lerNota(join(PROPOSTAS, n));
    if (!nota) continue;
    const t = (k: string) => (typeof nota.meta[k] === 'string' ? (nota.meta[k] as string) : '');
    const h1 = nota.corpo.match(/^# (?:Proposta: )?(.+)$/m);
    out.push({ id: n.slice(0, -3), titulo: h1 ? h1[1].trim() : n.slice(0, -3), alvo: t('alvo'), motivo: secao(nota.corpo, 'Motivo').trim(), texto: secao(nota.corpo, 'Acrescentar ao fim da nota').trim(), estado: t('estado') || 'pendente', criada: t('criada'), origem: t('origem') });
  }
  return out.sort((a, b) => b.criada.localeCompare(a.criada));
}
async function gravarProposta(p: Proposta) {
  await gravarNota(join(PROPOSTAS, p.id + '.md'), `---
tipo: proposta
alvo: ${p.alvo}
estado: ${p.estado}
origem: ${p.origem}
criada: ${p.criada}
tags: [aether]
---

# Proposta: ${p.titulo}

## Motivo

${p.motivo}

## Acrescentar ao fim da nota

${p.texto}
`);
}
// o Agente sugeriu; aqui se confere que o alvo é uma nota do usuário que existe
async function criarProposta(d: any, origem: string): Promise<boolean> {
  const alvo = um(d?.alvo).replace(/^\/+/, ''), texto = String(d?.texto ?? '').replace(/\r/g, '').replace(/^#{1,2} /gm, '### ').trim().slice(0, 2000), titulo = um(d?.titulo).slice(0, 80);
  if (!alvo.toLowerCase().endsWith('.md') || !texto || !titulo || alvo.startsWith('Aether/')) return false;
  const caminho = dentroDoCofre(alvo);
  if (!caminho) return false;
  try { if (!(await stat(caminho)).isFile()) return false; } catch { return false; }
  const pendentes = (await propostas()).filter(p => p.estado === 'pendente');
  if (pendentes.length >= 6 || pendentes.some(p => p.alvo === alvo && p.texto === texto)) return false;
  const id = nomeDeArquivo(`${dia()} ${titulo}`) + (pendentes.some(p => p.titulo === titulo) ? ' ' + Math.random().toString(36).slice(2, 5) : '');
  await gravarProposta({ id, titulo, alvo, motivo: um(d?.motivo).slice(0, 400), texto, estado: 'pendente', criada: new Date().toISOString(), origem });
  return true;
}
// aceitar aplica a mudança na nota do usuário (só acrescenta ao fim; nunca apaga nem reescreve); recusar só marca
export async function decidirProposta(id: string, acao: string): Promise<Proposta[]> {
  const p = (await propostas()).find(x => x.id === id);
  if (!p) throw new Error('Proposta não encontrada.');
  if (p.estado !== 'pendente') throw new Error('Esta proposta já foi decidida.');
  if (acao === 'aceitar') {
    const caminho = dentroDoCofre(p.alvo);
    if (!caminho || p.alvo.startsWith('Aether/')) throw new Error('O alvo da proposta não é uma nota sua.');
    let atual: string;
    try { atual = await readFile(caminho, 'utf8'); } catch { throw new Error('A nota-alvo não existe mais.'); }
    await appendFile(caminho, `${atual.endsWith('\n') ? '' : '\n'}\n${p.texto}\n`);
    p.estado = 'aceita';
  } else if (acao === 'recusar') p.estado = 'recusada';
  else throw new Error('Ação inválida.');
  await gravarProposta(p);
  return propostas();
}

/* ---------------- Avisos: o que há de novo, para o menu e para o resumo ---------------- */
export async function avisos() {
  const bs = await buscas();
  const novas = bs.flatMap(b => b.oportunidades.filter(o => o.estado === 'nova' && o.aderencia !== 'baixa').map(o => ({ busca: b.nome, titulo: o.titulo, aderencia: o.aderencia })));
  const pend = (await propostas()).filter(p => p.estado === 'pendente').length;
  const ultimo = (await registro())[0];
  return { oportunidades: novas.length, viagens: 0, propostas: pend, rotinas: pend + (ultimo && ultimo.resultado === 'erro' ? 1 : 0), novas };
}

/* ---------------- o que cada Rotina faz ---------------- */
type Saida = { resultado: 'ok' | 'erro' | 'nada a fazer'; resumo: string; custo: number; nota: string } | null;   // null = Agente ocupado

async function rodarBuscas(): Promise<Saida> {
  const bs = (await buscas()).slice(0, 5);
  if (!bs.length) return { resultado: 'nada a fazer', resumo: 'Nenhuma busca guardada.', custo: 0, nota: '' };
  let custo = 0, novas = 0; const erros: string[] = [];
  for (const b of bs) {
    const r = await sozinho(await pedidoDeBusca(b), { leitura: true });
    if (!r) return custo ? { resultado: 'erro', resumo: 'O agente ficou ocupado no meio das buscas.', custo, nota: '' } : null;
    custo += r.custo;
    if (r.erro) { erros.push(`${b.nome}: ${r.erro}`); continue; }
    try { novas += (await receberBusca(b.id, jsonDaResposta(r.resposta))).novas; } catch (e: any) { erros.push(`${b.nome}: ${e.message}`); }
  }
  return { resultado: erros.length === bs.length ? 'erro' : 'ok', resumo: `${bs.length} ${bs.length === 1 ? 'busca' : 'buscas'}, ${novas} ${novas === 1 ? 'oportunidade nova' : 'oportunidades novas'}.${erros.length ? ' Falhas: ' + erros.join(' | ') : ''}`.slice(0, 400), custo, nota: 'Oportunidades' };
}

async function rodarDossies(): Promise<Saida> {
  const hoje = dia(), limite = dia(new Date(Date.now() + DIAS_ANTES * 864e5));
  const alvo = (await processos()).filter(p => {
    if (p.desfecho || p.atual < 0) return false;
    const q = p.etapas[p.atual].quando.slice(0, 10);
    return q && q >= hoje && q <= limite && (!p.dossieEm || dia(new Date(p.dossieEm)) !== hoje);
  }).slice(0, 3);
  if (!alvo.length) return { resultado: 'nada a fazer', resumo: `Nenhuma etapa marcada para os próximos ${DIAS_ANTES} dias.`, custo: 0, nota: '' };
  let custo = 0; const feitos: string[] = [], erros: string[] = [];
  for (const p of alvo) {
    const r = await sozinho(pedidoDeDossie(p));
    if (!r) return custo ? { resultado: 'erro', resumo: 'O agente ficou ocupado no meio dos dossiês.', custo, nota: '' } : null;
    custo += r.custo;
    (r.erro ? erros : feitos).push(r.erro ? `${p.empresa}: ${r.erro}` : p.empresa);
  }
  return { resultado: feitos.length ? 'ok' : 'erro', resumo: `${feitos.length ? 'Dossiê atualizado: ' + feitos.join(', ') + '.' : ''}${erros.length ? ' Falhas: ' + erros.join(' | ') : ''}`.trim().slice(0, 400), custo, nota: `Entrevistas/${alvo[0].id}/Dossiê.md` };
}

async function rodarResumo(): Promise<Saida> {
  const [e, ag, av, rs, ps] = [await estado(), await agenda(), await avisos(), await rotas(), await processos()];
  const todas = [...e.camadas, ...e.base];
  const em7 = dia(new Date(Date.now() + 7 * 864e5));
  const etapas = ag.filter(x => x.dia <= em7).map(x => `- ${x.empresa}: ${x.etapa} em ${x.quando}${x.dia < dia() ? ' (a data já passou e a etapa não foi concluída)' : ''}`);
  const importantes = e.importantes.map(id => todas.find(n => n.id === id)).filter(Boolean).map(n => `- [[${n!.titulo}]] (${n!.prioridade || 'fixada'}; mexida há ${diasDesde(n!.modificada)} dias) — arquivo: ${n!.id}`);
  const projetos = e.projetos.map(p => { const n = todas.find(x => x.id === p.id); return `- [[${p.nome}]]: ${p.feitas} de ${p.total} tarefas (${p.pct}%); mexido há ${n ? diasDesde(n.modificada) : '?'} dias — arquivo: ${p.id}`; });
  const semData = ps.filter(p => !p.desfecho && p.atual >= 0 && !p.etapas[p.atual].quando).map(p => `- ${p.empresa}: etapa atual "${p.etapas[p.atual].nome}" sem data marcada`);
  const pedido = `Escreva o resumo da manhã do usuário. Você está em modo de leitura: não grave arquivos; devolva só os dados. O servidor já levantou os fatos abaixo; use-os e leia uma nota só se precisar de um detalhe para dizer algo útil.

Hoje é ${dia()}, ${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][new Date().getDay()]}.

Etapas de entrevista nos próximos 7 dias:
${etapas.join('\n') || '- nenhuma'}

Processos ativos sem data na etapa atual:
${semData.join('\n') || '- nenhum'}

Notas importantes:
${importantes.join('\n') || '- nenhuma'}

Projetos:
${projetos.join('\n') || '- nenhum'}

Oportunidades novas (aderência alta ou média) achadas pelas buscas:
${av.novas.map(n => `- ${n.titulo} (${n.aderencia}; busca "${n.busca}")`).join('\n') || '- nenhuma'}

Rotas de passagem acompanhadas:
${rs.filter(r => r.estado === 'ativa').map(r => `- ${r.origem} → ${r.destino}, teto ${r.moeda} ${r.teto}: ${r.fonte}`).join('\n') || '- nenhuma'}

Não há agenda de compromissos ligada: não fale de reuniões nem de compromissos.

Responda APENAS com um bloco \`\`\`json contendo um objeto:
{
  "resumo": "o texto do resumo, em Markdown",
  "propostas": [ { "alvo": "caminho do arquivo da nota, como aparece acima", "titulo": "o que muda, em poucas palavras", "motivo": "uma frase", "texto": "o que acrescentar ao fim da nota" } ]
}
Regras do resumo: no máximo 9 linhas, para um painel estreito. Comece pelo que tem data (etapas de hoje e dos próximos dias), depois o que está parado há mais tempo, depois as novidades. Parágrafos curtos e listas; sem títulos nem tabelas. Cite notas como [[Título]]. Termine com uma sugestão do que fazer primeiro hoje. Se não há quase nada a dizer, diga isso em duas linhas: não encha.
Regras das propostas: de 0 a 2, só quando houver algo claramente útil e pequeno (por exemplo, acrescentar a um projeto parado uma lista "- [ ]" com o próximo passo, ou ligar duas notas com [[...]]). O alvo tem de ser um dos arquivos listados acima. A proposta só acrescenta texto ao fim da nota; nunca peça para apagar ou reescrever. Na dúvida, devolva [].`;
  const r = await sozinho(pedido, { leitura: true });
  if (!r) return null;
  if (r.erro) return { resultado: 'erro', resumo: r.erro.slice(0, 400), custo: r.custo, nota: '' };
  let dados: any;
  try { dados = jsonDaResposta(r.resposta); } catch (err: any) { return { resultado: 'erro', resumo: err.message, custo: r.custo, nota: '' }; }
  const texto = String(dados?.resumo ?? '').trim().slice(0, 3000);
  if (!texto) return { resultado: 'erro', resumo: 'O agente devolveu um resumo vazio.', custo: r.custo, nota: '' };
  let feitas = 0;
  for (const p of (Array.isArray(dados.propostas) ? dados.propostas : []).slice(0, 2)) if (await criarProposta(p, 'Resumo da manhã')) feitas++;
  const nome = `Resumo ${dia()}`;
  await gravarNota(join(PASTA, nome + '.md'), `---\ntipo: resumo\ntags: [aether]\n---\n\n# ${nome}\n\n${texto}\n`);
  await abrirConversa(`**Resumo da manhã**\n\n${texto}${feitas ? `\n\nDeixei ${feitas} ${feitas === 1 ? 'proposta' : 'propostas'} para você aceitar ou recusar.` : ''}`);
  return { resultado: 'ok', resumo: `Resumo escrito${feitas ? ` e ${feitas} ${feitas === 1 ? 'proposta' : 'propostas'}` : ''}.`, custo: r.custo, nota: `Aether/Rotinas/${nome}.md` };
}
const FAZ: Record<Id, () => Promise<Saida>> = { buscas: rodarBuscas, dossie: rodarDossies, resumo: rodarResumo };

/* ---------------- rodar e agendar ---------------- */
export let rodando = '';                    // o id da Rotina em execução, ou ''
// devolve false se não deu para começar (Agente ocupado ou outra Rotina rodando)
export async function rodar(id: string, { calado = false } = {}): Promise<boolean> {
  const r = (await config()).find(x => x.id === id);
  if (!r) throw new Error('Rotina não encontrada.');
  if (rodando || ocupado) return false;
  rodando = r.id;
  const inicio = new Date();
  try {
    let s: Saida;
    try { s = await FAZ[r.id](); } catch (e: any) { s = { resultado: 'erro', resumo: (e?.message || 'Falhou.').slice(0, 400), custo: 0, nota: '' }; }
    if (!s) return false;
    const lista = await config();
    lista.find(x => x.id === r.id)!.ultima = inicio.toISOString();
    await gravarConfig(lista);
    // "nada a fazer" numa execução agendada não entra no registro, para ele não encher de linhas vazias
    if (!(calado && s.resultado === 'nada a fazer')) await registrar({ rotina: r.nome, inicio: inicio.toISOString(), duracao: Math.round((Date.now() - inicio.getTime()) / 1000), custo: s.custo, resultado: s.resultado, resumo: s.resumo, nota: s.nota });
    return true;
  } finally { rodando = ''; }
}
// a cada minuto: a primeira Rotina ligada que já passou da hora e ainda não rodou hoje
async function tique() {
  if (rodando || ocupado) return;
  try {
    const agora = hora(), hoje = dia();
    for (const r of await config()) {
      if (!r.ligada || agora < r.hora || (r.ultima && dia(new Date(r.ultima)) === hoje)) continue;
      await rodar(r.id, { calado: true });
      return;                                // uma por minuto, na ordem
    }
  } catch (e) { console.error('agendador:', e); }
}
export function agendar() {
  if (process.env.AETHER_SEM_ROTINAS) return;
  setTimeout(tique, 20_000);
  setInterval(tique, 60_000);
}
export async function painel() {
  const cfg = await config(), agora = hora(), hoje = dia();
  return {
    rodando,
    rotinas: cfg.map(r => ({ ...r, hoje: !!r.ultima && dia(new Date(r.ultima)) === hoje, proxima: !r.ligada ? '' : (r.ultima && dia(new Date(r.ultima)) === hoje) || agora < r.hora ? ((r.ultima && dia(new Date(r.ultima)) === hoje) ? 'amanhã às ' + r.hora : 'hoje às ' + r.hora) : 'agora' })),
    registro: await registro(),
    propostas: await propostas(),
  };
}
