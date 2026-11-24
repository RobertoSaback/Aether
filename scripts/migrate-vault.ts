// Converts a vault from the old Portuguese layout to the English one described in docs/VAULT.md.
//   bun scripts/migrate-vault.ts /path/to/vault
// Safe to run more than once. It renames folders and files, and rewrites front-matter keys, section headings and card
// fields of the notes the server owns. It never deletes content, and it leaves the prose of the user's notes alone
// (only front-matter keys and wikilinks to renamed paths change there).
import { readdir, readFile, writeFile, rename, mkdir, rmdir, stat, utimes } from 'node:fs/promises';
import { join, dirname } from 'node:path';

const vault = process.argv[2];
if (!vault) { console.error('usage: bun scripts/migrate-vault.ts <vault>'); process.exit(1); }
const exists = async (p: string) => { try { await stat(p); return true; } catch { return false; } };
const isDir = async (p: string) => { try { return (await stat(p)).isDirectory(); } catch { return false; } };
if (!(await isDir(vault))) { console.error(`not a folder: ${vault}`); process.exit(1); }
let changes = 0;
const did = (what: string) => { changes++; console.log('  ' + what); };

/* ---------------- 1. renames ---------------- */
// Moves src to dst. When both are folders their contents are merged; an existing file at the destination is never overwritten.
async function move(src: string, dst: string) {
  const a = join(vault, src), b = join(vault, dst);
  if (!(await exists(a))) return;
  if (!(await exists(b))) { await mkdir(dirname(b), { recursive: true }); await rename(a, b); did(`moved ${src} → ${dst}`); return; }
  if ((await isDir(a)) && (await isDir(b))) {
    for (const name of await readdir(a)) await move(join(src, name), join(dst, name));
    if (!(await readdir(a)).length) { await rmdir(a); did(`merged ${src} into ${dst}`); }
    return;
  }
  console.log(`  ! kept ${src}: ${dst} already exists`);
}
console.log('Renaming folders and files');
await move('Aether/Habilidades/Usos.md', 'Aether/Habilidades/Uses.md');
await move('Aether/Habilidades', 'Aether/Skills');
await move('Aether/Conversas', 'Aether/Conversations');
await move('Aether/Rotinas/Registro.md', 'Aether/Rotinas/Log.md');
if (await isDir(join(vault, 'Aether/Rotinas'))) for (const n of await readdir(join(vault, 'Aether/Rotinas'))) if (/^Resumo /.test(n)) await move(`Aether/Rotinas/${n}`, `Aether/Rotinas/${n.replace(/^Resumo /, 'Brief ')}`);
await move('Aether/Rotinas/Rotinas.md', 'Aether/Rotinas/Routines.md');
await move('Aether/Rotinas', 'Aether/Routines');
await move('Aether/Routines/Rotinas.md', 'Aether/Routines/Routines.md');
await move('Aether/Propostas', 'Aether/Proposals');
await move('Aether/Preferências.md', 'Aether/Preferences.md');
if (await isDir(join(vault, 'Entrevistas'))) for (const d of await readdir(join(vault, 'Entrevistas'))) {
  await move(`Entrevistas/${d}/Processo.md`, `Entrevistas/${d}/Process.md`);
  await move(`Entrevistas/${d}/Dossiê.md`, `Entrevistas/${d}/Dossier.md`);
}
await move('Entrevistas', 'Interviews');
await move('Oportunidades', 'Opportunities');
await move('Viagens/Consultas', 'Viagens/Queries');
await move('Viagens/Rotas.md', 'Viagens/Routes.md');
await move('Viagens', 'Travel');
await move('Projetos', 'Projects');

/* ---------------- 2. contents ---------------- */
// A vault-relative path written in the old layout, in the new one.
function newPath(p: string): string {
  return p
    .replace(/^Aether\/Habilidades\/Usos(\.md)?$/, 'Aether/Skills/Uses$1').replace(/^Aether\/Habilidades(\/|$)/, 'Aether/Skills$1')
    .replace(/^Aether\/Conversas(\/|$)/, 'Aether/Conversations$1')
    .replace(/^Aether\/Rotinas\/Rotinas(\.md)?$/, 'Aether/Routines/Routines$1').replace(/^Aether\/Rotinas\/Registro(\.md)?$/, 'Aether/Routines/Log$1').replace(/^Aether\/Rotinas\/Resumo /, 'Aether/Routines/Brief ').replace(/^Aether\/Rotinas(\/|$)/, 'Aether/Routines$1')
    .replace(/^Aether\/Propostas(\/|$)/, 'Aether/Proposals$1').replace(/^Aether\/Preferências(\.md)?$/, 'Aether/Preferences$1')
    .replace(/^Entrevistas\/(.+)\/Processo(\.md)?$/, 'Interviews/$1/Process$2').replace(/^Entrevistas\/(.+)\/Dossiê(\.md)?$/, 'Interviews/$1/Dossier$2').replace(/^Entrevistas(\/|$)/, 'Interviews$1')
    .replace(/^Oportunidades(\/|$)/, 'Opportunities$1')
    .replace(/^Viagens\/Consultas(\/|$)/, 'Travel/Queries$1').replace(/^Viagens\/Rotas(\.md)?$/, 'Travel/Routes$1').replace(/^Viagens(\/|$)/, 'Travel$1')
    .replace(/^Projetos(\/|$)/, 'Projects$1');
}
const MODE: Record<string, string> = { remoto: 'remote', 'híbrido': 'hybrid', hibrido: 'hybrid', presencial: 'onsite' };
const TYPE: Record<string, string> = { projeto: 'project', processo: 'process', busca: 'search', consulta: 'query', proposta: 'proposal', habilidade: 'skill', resumo: 'brief' };
const ROUTINE: Record<string, string> = { 'Buscas de oportunidades': 'searches', 'Dossiê em dia': 'dossier', 'Resumo da manhã': 'brief' };
type Map = Record<string, string | [string, Record<string, string> | ((v: string) => string)]>;

// Renames "key: value" lines (and maps values) inside the front matter.
function frontMatter(text: string, keys: Map): string {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return text;
  const head = m[1].split('\n').map(line => {
    const kv = line.match(/^([^\s:#][^:]*):(\s*)(.*)$/);
    if (!kv) return line;
    const rule = keys[kv[1].trim().toLowerCase()];
    if (!rule) return line;
    const [key, values] = typeof rule === 'string' ? [rule, null] : rule;
    const raw = kv[3].trim();
    const value = !values ? raw : typeof values === 'function' ? values(raw) : (values[raw.toLowerCase()] ?? raw);
    return `${key}: ${value}`.trimEnd() + (value === '' ? ' ' : '');
  }).join('\n');
  return text.replace(m[1], () => head);
}
// Renames "- field: value" card lines (and maps values) in the body.
function cardFields(text: string, keys: Map): string {
  return text.replace(/^(\s*[-*]\s+)([^:\n]{1,40}):[ \t]*(.*)$/gm, (line, bullet, k, v) => {
    const rule = keys[k.trim().toLowerCase()];
    if (!rule) return line;
    const [key, values] = typeof rule === 'string' ? [rule, null] : rule;
    const raw = v.trim();
    const value = !values ? raw : typeof values === 'function' ? values(raw) : (values[raw.toLowerCase()] ?? raw);
    return `${bullet}${key}: ${value}`;
  });
}
const lines = (text: string, pairs: [RegExp, string][]) => pairs.reduce((t, [a, b]) => t.replace(a, b), text);
const tags = (text: string) => text.replace(/^tags: \[(.*)\]$/m, (_, l) => `tags: [${l.replace(/\bcarreira\b/, 'career').replace(/\bviagens\b/, 'travel')}]`);
const wikilinks = (text: string) => text.replace(/\[\[([^\]|#]+)/g, (_, target) => '[[' + newPath(target));
const markers = (text: string) => text.replace(/@@\s*oportunidades\s*:/g, '@@opportunities:').replace(/@@\s*viagens\s*:([^@]*)@@/g, (_, body) =>
  '@@travel:' + body.replace(/\borigem=/g, 'origin=').replace(/\bdestinos=/g, 'destinations=').replace(/\bida=/g, 'depart=').replace(/\bvolta=/g, 'return=').replace(/\bpassageiros=/g, 'passengers=').replace(/\bteto=/g, 'cap=').replace(/\bflexivel=/g, 'flexible=').replace(/\bbagagem=/g, 'baggage=').replace(/\bescalas=/g, 'stops=').replace(/\bmoeda=/g, 'currency=') + '@@');

// What every note gets: the marks the user can put on any note, and links to renamed paths.
const anyNote = (t: string) => wikilinks(frontMatter(t, {
  tipo: ['type', TYPE], prioridade: ['priority', { alta: 'high', 'média': 'medium', media: 'medium' }], fixada: 'pinned', titulo: 'title', criada: 'created',
}));

// The notes the server owns, by path (already in the new layout).
const OWNED: [RegExp, (t: string) => string][] = [
  [/^Interviews\/[^/]+\/Process\.md$/, t => {
    t = tags(frontMatter(t, { empresa: 'company', vaga: 'role', pais: 'country', moeda: 'currency', modalidade: ['mode', MODE], desfecho: ['outcome', { contratado: 'hired', recusado: 'rejected', 'desistência': 'withdrawn', desistencia: 'withdrawn' }], criado: 'created' }));
    return lines(t, [[/^## Etapas[ \t]*$/m, '## Steps'], [/^## Anotações[ \t]*$/m, '## Notes'],
      [/^Processo seletivo(?: para (.+?))? na (.+?)\. O preparo está em \[\[(.+?)\|Dossiê\]\]\.$/m, 'Hiring process for $1 at $2. The preparation is in [[$3|Dossier]].'], [/^Hiring process for  at /m, 'Hiring process at ']]);
  }],
  [/^Interviews\/[^/]+\/Dossier\.md$/, t => t.replace(/^# Dossiê /m, '# Dossier ')],
  [/^Opportunities\/[^/]+\.md$/, t => {
    t = tags(frontMatter(t, { nome: 'name', consulta: 'query', valor: 'min', moeda: 'currency', modalidade: ['mode', MODE], fonte: ['source', { 'busca na web': 'web search' }], rodou: 'ran' }));
    t = lines(t, [[/^# Busca: /m, '# Search: '], [/^## Oportunidades[ \t]*$/m, '## Opportunities'], [/^## Descartadas[ \t]*$/m, '## Discarded'], [/^Nenhuma ainda\.$/m, 'None yet.']]);
    return cardFields(t, { 'aderência': ['fit', { alta: 'high', 'média': 'medium', baixa: 'low' }], motivo: 'reason', empresa: 'company', 'remuneração': ['pay', v => (/^não informada$/i.test(v) ? '' : v)], modalidade: ['mode', MODE], local: 'location', publicada: 'posted', fontes: 'sources', faltando: 'missing', estado: ['state', { nova: 'new', vista: 'seen', guardada: 'saved', processo: 'process' }], achada: 'found' });
  }],
  [/^Travel\/Queries\/[^/]+\.md$/, t => {
    t = tags(frontMatter(t, { origem: 'origin', destinos: 'destinations', ida: 'depart', volta: 'return', flexivel: 'flexible', passageiros: 'passengers', bagagem: 'baggage', escalas: 'stops', teto: 'cap', moeda: 'currency', modo: ['mode', { 'referência': 'reference' }], rodou: 'ran' }));
    t = lines(t, [[/^# Passagens /m, '# Flights '], [/^## Panorama[ \t]*$/m, '## Overview'], [/^## Referências[ \t]*$/m, '## References'], [/ no Google Flights\]/g, ' on Google Flights]'],
      [/^Consulta de .*Modo de referência:.*$/m, 'Reference mode: the prices below were read on public pages and **are not current prices**. To see the price right now, open the Google Flights link.']]);
    return cardFields(t, { destino: 'destination', 'preço': 'price', moeda: 'currency', trecho: 'trip', quando: 'when', companhia: 'airline', escalas: 'stops', fonte: 'source', 'visto em': 'seen on', faixa: 'range', 'melhor época': 'season', 'observação': 'note' });
  }],
  [/^Travel\/Routes\.md$/, t => {
    t = tags(lines(t, [[/^# Rotas acompanhadas[ \t]*$/m, '# Tracked routes'], [/^## Rotas[ \t]*$/m, '## Routes'],
      [/^Trajetos que o Aether acompanha.*$/m, 'Trips Aether tracks, each with a price cap. Until a price source is connected the routes stay "waiting": the real tracking is the Google Flights alert in your e-mail.']]));
    return cardFields(t, { origem: 'origin', destino: 'destination', ida: 'depart', volta: 'return', 'flexível': 'flexible', teto: 'cap', moeda: 'currency', estado: ['state', { ativa: 'active', pausada: 'paused' }], fonte: ['source', { 'aguardando fonte de preços': 'waiting' }], 'último preço': 'last price', 'último aviso': 'last notice', criada: 'created' });
  }],
  [/^Aether\/Preferences\.md$/, t => {
    t = lines(t, [[/^# Preferências[ \t]*$/m, '# Preferences'], [/^## Trabalho[ \t]*$/m, '## Work'], [/^## Viagens[ \t]*$/m, '## Travel'],
      [/^O Aether parte desta nota.*$/m, 'Aether starts from this note in every opportunity search and every flight query. Edit it here or from the screens.']]);
    // "moeda" appears in both sections and maps to the same key, so one pass is enough
    return cardFields(t, { habilidades: 'skills', senioridade: 'seniority', tipo: 'kind', 'valor mínimo por hora': 'min_hourly', 'valor mínimo por mês': 'min_monthly', moeda: 'currency', modalidade: 'mode', 'países': 'countries', idiomas: 'languages', evitar: 'avoid', origem: 'origin', passageiros: 'passengers', bagagem: 'baggage', 'escalas máximas': 'max_stops', 'evitar companhias': 'avoid_airlines' });
  }],
  [/^Aether\/Routines\/Routines\.md$/, t => {
    t = lines(t, [[/^# Rotinas[ \t]*$/m, '# Routines'], [/^## Rotinas[ \t]*$/m, '## Routines'], [/^O que o Aether faz sozinho e quando\..*$/m, 'What Aether does alone and when. Change the time or turn a routine off from the Routines screen.']]);
    for (const [name, id] of Object.entries(ROUTINE)) t = t.replace(new RegExp(`^### ${name}[ \\t]*$`, 'm'), `### ${id}`);
    return cardFields(t, { id: ['id', { buscas: 'searches', dossie: 'dossier', resumo: 'brief' }], ligada: ['enabled', { sim: 'yes', 'não': 'no' }], hora: 'time', 'última': 'last run' });
  }],
  [/^Aether\/Routines\/Log\.md$/, t => {
    t = lines(t, [[/^# Registro das rotinas[ \t]*$/m, '# Routine log'], [/^## Execuções[ \t]*$/m, '## Runs'], [/^As últimas execuções.*$/m, 'The latest runs, newest first. The cost is the USD-equivalent of the Claude subscription usage, not a charge.']]);
    for (const [name, id] of Object.entries(ROUTINE)) t = t.replace(new RegExp(`^(### .* · )${name}[ \\t]*$`, 'gm'), `$1${id}`);
    return cardFields(t, { rotina: ['routine', v => ROUTINE[v] || v], 'início': 'start', 'duração': 'duration', custo: 'cost', resultado: ['result', { 'nada a fazer': 'nothing', erro: 'error' }], resumo: 'summary', nota: ['note', newPath] });
  }],
  [/^Aether\/Routines\/Brief [^/]+\.md$/, t => t.replace(/^# Resumo /m, '# Brief ')],
  [/^Aether\/Proposals\/[^/]+\.md$/, t => {
    t = frontMatter(t, { alvo: ['target', newPath], estado: ['state', { pendente: 'pending', aceita: 'accepted', recusada: 'rejected' }], origem: ['origin', v => ROUTINE[v] || v] });
    return lines(t, [[/^# Proposta: /m, '# Proposal: '], [/^## Motivo[ \t]*$/m, '## Reason'], [/^## Acrescentar ao fim da nota[ \t]*$/m, '## Append to the end of the note']]);
  }],
  [/^Aether\/Skills\/Uses\.md$/, t => {
    t = lines(t, [[/^# Usos de habilidades[ \t]*$/m, '# Skill uses'], [/^## Usos[ \t]*$/m, '## Uses'], [/^Cada vez que o agente usou.*$/m, "Every time the agent used a skill, and the notes it read or changed in that job. Aether uses this list to light up each skill's layers."]]);
    return cardFields(t, { quando: 'when', habilidade: 'skill', notas: ['notes', v => v.split(';').map(s => newPath(s.trim())).filter(Boolean).join('; ')] });
  }],
  // Skill instructions are prose, but they name paths and chat markers the agent acts on: those are brought up to date.
  [/^Aether\/Skills\/[^/]+\.md$/, t => lines(markers(frontMatter(t, { descricao: 'description', verbos: 'verbs', conexoes: 'connections' })), [
    [/Aether\/Preferências\.md \(seção Trabalho\)/g, 'Aether/Preferences.md (seção Work)'], [/Aether\/Preferências\.md \(seção Viagens\)/g, 'Aether/Preferences.md (seção Travel)'], [/Aether\/Preferências\.md/g, 'Aether/Preferences.md'],
    [/Viagens\/Rotas\.md/g, 'Travel/Routes.md'], [/\bEntrevistas\//g, 'Interviews/'], [/\bOportunidades\//g, 'Opportunities/'], [/\bProjetos\//g, 'Projects/'], [/Aether\/Habilidades\//g, 'Aether/Skills/'],
  ])],
  [/^Aether\/Conversations\/[^/]+\.md$/, t => lines(markers(frontMatter(t, { sessao: 'session', modelo: 'model' })), [
    [/^# Conversa de (\d\d)\/(\d\d)\/(\d{4})[ \t]*$/m, '# Conversation of $3-$2-$1'], [/^## Você · /gm, '## You · '], [/<!-- nova conversa -->/g, '<!-- new conversation -->'],
  ])],
];

async function walk(dir: string, out: string[] = []): Promise<string[]> {
  for (const e of await readdir(join(vault, dir), { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory()) await walk(rel, out); else if (e.name.toLowerCase().endsWith('.md')) out.push(rel);
  }
  return out;
}
console.log('Rewriting keys, headings and card fields');
for (const rel of await walk('')) {
  const path = join(vault, rel);
  const before = await readFile(path, 'utf8');
  let after = anyNote(before);
  for (const [pattern, fix] of OWNED) if (pattern.test(rel)) { after = fix(after); break; }
  if (after !== before) { const st = await stat(path); await writeFile(path, after); await utimes(path, st.atime, st.mtime); did(`updated ${rel}`); }   // keeps the date, so the layers keep their order
}
console.log(changes ? `Done: ${changes} change(s).` : 'Nothing to do: the vault is already in the new layout.');
