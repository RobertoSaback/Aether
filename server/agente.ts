// O Agente: o Claude Code local em modo não interativo, com a assinatura do usuário (docs/adr/0002).
// Ele trabalha dentro do Cofre e só ali: lê, cria e edita notas e pesquisa na web. Não roda comandos (docs/adr/0003).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, relative, sep, isAbsolute, resolve } from 'node:path';
import { COFRE, separar } from './cofre.ts';
import { habilidadesEmTexto, registrarUso } from './habilidades.ts';

export const MODELOS = ['sonnet', 'opus', 'fable'];
const CLAUDE = process.env.AETHER_CLAUDE || 'claude';
const LIMITE_MS = 5 * 60 * 1000;
const PASTA = join(COFRE, 'Aether', 'Conversas');
const NOVA = '<!-- nova conversa -->';

const REGRAS = `Você é o Agente do Aether, o assistente pessoal do usuário. Você está dentro do Cofre: a pasta de notas dele, em Markdown, a mesma que o Obsidian abre.

Como trabalhar:
- Responda sempre em português do Brasil, direto e curto: a resposta aparece num painel de chat estreito. Use parágrafos curtos e listas; nunca use tabelas nem títulos.
- Antes de responder sobre o que o usuário sabe, pensa ou planejou, procure nas notas (Grep e Glob) e leia as que importam. Não invente o conteúdo de uma nota.
- Quando citar uma nota, escreva o título dela entre colchetes duplos, assim: [[Título da nota]]. A tela transforma isso em link.
- Você só alcança arquivos dentro do Cofre. Não existe terminal.
- Nunca apague notas nem esvazie o conteúdo de uma. Só edite uma nota do usuário quando ele pedir.
- Nota nova: arquivo .md na raiz do Cofre (ou na pasta que fizer sentido), começando com "# Título". Use o cabeçalho entre linhas "---" só quando precisar de: "tipo: projeto", "prioridade: alta" ou "média", "fixada: true", "tags: [a, b]".
- Aether/Preferências.md guarda o perfil de trabalho e os padrões de viagem do usuário: leia quando o assunto for trabalho, vagas, freelas ou viagens.
- Procurar vagas e freelas e consultar passagens têm telas próprias. Quando o usuário pedir uma dessas coisas, não pesquise você mesmo: responda em uma ou duas linhas dizendo o que vai ser procurado e termine a resposta com uma linha só com o marcador, exatamente assim:
  @@oportunidades: o que procurar, em uma frase com os critérios que ele deu@@
  @@viagens: origem=GRU; destinos=LIS,OPO; ida=2027-03-10; volta=2027-03-24; passageiros=1; teto=4500@@
  Em viagens use códigos de aeroporto de três letras quando souber, datas AAAA-MM-DD e deixe de fora o que ele não disse. A tela transforma o marcador num botão que abre a tela certa já preenchida.
- A pasta Aether/ é sua: Aether/Conversas guarda as conversas de cada dia (consulte quando o usuário se referir a algo dito antes, e a de hoje pode começar com o resumo da manhã, que você mesmo escreveu numa rotina), Aether/Rotinas os resultados das rotinas, Aether/Propostas as mudanças que você sugeriu e esperam aceite.
- Para fatos de fora do Cofre, pesquise na web e diga a fonte.
- Diga o que você fez de verdade: se não achou, diga que não achou.`;

/* ---------------- a Conversa do dia, guardada no Cofre ---------------- */
const pad = (v: number) => String(v).padStart(2, '0');
const hoje = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hora = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const arquivoDeHoje = () => join(PASTA, `${hoje()}.md`);

type Mensagem = { quem: 'me' | 'ai'; hora: string; texto: string };
async function lerConversa(): Promise<{ sessao: string; modelo: string; mensagens: Mensagem[]; bruto: string }> {
  let bruto = '';
  try { bruto = await readFile(arquivoDeHoje(), 'utf8'); } catch { return { sessao: '', modelo: '', mensagens: [], bruto: '' }; }
  const { meta, corpo } = separar(bruto);
  const atual = corpo.slice(corpo.lastIndexOf(NOVA) + 1);            // só o trecho depois da última "nova conversa"
  const mensagens: Mensagem[] = [];
  const partes = atual.split(/^## (Você|Aether) · (\d\d:\d\d)[ \t]*$/m);       // [antes, quem, hora, texto, quem, hora, texto…]
  for (let i = 1; i + 2 < partes.length; i += 3) mensagens.push({ quem: partes[i] === 'Você' ? 'me' : 'ai', hora: partes[i + 1], texto: partes[i + 2].trim() });
  return { sessao: typeof meta.sessao === 'string' ? meta.sessao : '', modelo: typeof meta.modelo === 'string' ? meta.modelo : '', mensagens, bruto };
}
async function gravarConversa(sessao: string, modelo: string, acrescentar: string) {
  await mkdir(PASTA, { recursive: true });
  const { bruto } = await lerConversa();
  const corpo = bruto ? separar(bruto).corpo : `# Conversa de ${hoje().split('-').reverse().join('/')}\n`;
  await writeFile(arquivoDeHoje(), `---\nsessao: ${sessao}\nmodelo: ${modelo}\n---\n${corpo.replace(/^\n+/, '\n').trimEnd()}\n${acrescentar}`);
}
export async function conversa() {
  const c = await lerConversa();
  return { mensagens: c.mensagens, modelo: MODELOS.includes(c.modelo) ? c.modelo : MODELOS[0], modelos: MODELOS, ocupado };
}
export async function novaConversa() {
  const c = await lerConversa();
  if (c.bruto) await gravarConversa('', c.modelo, `\n${NOVA}\n`);
}

/* ---------------- uma execução do Agente ---------------- */
export let ocupado = false;
type Evento = Record<string, unknown>;
type Manda = (e: Evento) => void;

// o caminho de um arquivo que o Agente tocou, como id de nota (relativo ao Cofre), ou null se não é uma nota
function idDaNota(caminho: unknown): string | null {
  if (typeof caminho !== 'string' || !caminho.toLowerCase().endsWith('.md')) return null;
  const rel = relative(COFRE, isAbsolute(caminho) ? caminho : resolve(COFRE, caminho));
  if (rel.startsWith('..') || isAbsolute(rel)) return null;
  return rel.split(sep).join('/');
}

// roda o Claude Code uma vez; manda os eventos "texto" e "passo" enquanto ele trabalha e devolve o resultado
async function executar(o: { texto: string; modelo: string; sessao?: string; sinal: AbortSignal; manda: Manda; limiteMs?: number; leitura?: boolean; mudo?: boolean; sozinho?: boolean }) {
  let resposta = '', sessao = '', erro = '', custo = 0, fim = false;
  const lidas = new Set<string>(), tocadas = new Set<string>();   // Habilidades lidas e notas tocadas neste trabalho
  const regras = `${REGRAS}${await habilidadesEmTexto()}\n\nHoje é ${hoje()}, ${hora()}.`;
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--model', MODELOS.includes(o.modelo) ? o.modelo : MODELOS[0],
    // em modo de leitura o Agente nem recebe as ferramentas de escrita: quem grava o resultado é o servidor
    '--tools', o.leitura ? 'Read,Glob,Grep,WebSearch,WebFetch' : 'Read,Glob,Grep,Edit,Write,WebSearch,WebFetch',
    // sozinho (numa Rotina) o Agente só escreve nas pastas dele e nos Dossiês (docs/adr/0003); no chat, no Cofre inteiro
    '--allowedTools', ...(o.leitura ? [] : o.sozinho
      ? [`Edit(/${COFRE}/Aether/**)`, `Write(/${COFRE}/Aether/**)`, `Edit(/${COFRE}/Entrevistas/**/Dossiê.md)`, `Write(/${COFRE}/Entrevistas/**/Dossiê.md)`]
      : [`Edit(/${COFRE}/**)`, `Write(/${COFRE}/**)`]), 'Glob', 'Grep', 'WebSearch', 'WebFetch',
    '--permission-mode', 'dontAsk',
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',     // nenhuma Conexão por enquanto
    '--disable-slash-commands', '--setting-sources', '',
    '--append-system-prompt', regras,
  ];
  if (o.sessao) args.push('--resume', o.sessao);
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;   // com chave de API o uso seria cobrado por token
  let proc;
  try { proc = Bun.spawn([CLAUDE, ...args], { cwd: COFRE, env, stdin: new Blob([o.texto]), stdout: 'pipe', stderr: 'pipe' }); }
  catch (e: any) { return { resposta, sessao, custo, erro: e?.code === 'ENOENT' ? 'Não achei o Claude Code nesta máquina.' : (e?.message || 'Falhou.') }; }
  const mata = () => { try { proc.kill(); } catch {} };
  o.sinal.addEventListener('abort', mata);
  const limite = o.limiteMs || LIMITE_MS;
  const relogio = setTimeout(() => { erro = `O agente demorou mais de ${Math.round(limite / 60000)} minutos e foi interrompido.`; mata(); }, limite);

  const trata = (linha: string) => {
    let d: any; try { d = JSON.parse(linha); } catch { return; }
    if (d.session_id) sessao = d.session_id;
    if (d.type === 'stream_event') {
      const ev = d.event;
      if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { resposta += ev.delta.text; if (!o.mudo) o.manda({ tipo: 'texto', delta: ev.delta.text }); }
      // entre uma ferramenta e outra o Agente costuma escrever uma frase solta: separa do que vem depois
      if (ev?.type === 'content_block_start' && ev.content_block?.type === 'text' && resposta && !resposta.endsWith('\n')) { resposta += '\n\n'; if (!o.mudo) o.manda({ tipo: 'texto', delta: '\n\n' }); }
    } else if (d.type === 'assistant') {
      for (const b of d.message?.content || []) {
        if (b.type !== 'tool_use') continue;
        const acao = b.name === 'Read' ? 'lendo' : b.name === 'Edit' || b.name === 'Write' ? 'escrevendo' : b.name === 'WebSearch' ? 'pesquisando na web' : b.name === 'WebFetch' ? 'abrindo' : 'procurando nas notas';
        const alvo = b.name === 'WebSearch' ? b.input?.query : b.name === 'WebFetch' ? String(b.input?.url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : undefined;
        const nota = idDaNota(b.input?.file_path);
        const hab = nota?.match(/^Aether\/Habilidades\/(.+)\.md$/);
        if (hab && hab[1] !== 'Usos') { if (b.name === 'Read') lidas.add(hab[1]); }
        else if (nota && !nota.startsWith('Aether/')) tocadas.add(nota);
        o.manda({ tipo: 'passo', acao: hab && b.name === 'Read' ? 'usando a habilidade' : acao, nota, alvo: hab ? hab[1] : alvo, habilidade: hab ? hab[1] : undefined });
      }
    } else if (d.type === 'result') {
      fim = true; custo = d.total_cost_usd || 0;
      if (d.is_error) erro = String(d.result || 'O agente não conseguiu responder.');
      else if (!resposta && d.result) { resposta = String(d.result); o.manda({ tipo: 'texto', delta: resposta }); }
    }
  };
  const dec = new TextDecoder(); let resto = '';
  for await (const pedaco of proc.stdout as any) {
    resto += dec.decode(pedaco, { stream: true });
    let i; while ((i = resto.indexOf('\n')) >= 0) { trata(resto.slice(0, i)); resto = resto.slice(i + 1); }
  }
  if (resto.trim()) trata(resto);
  const codigo = await proc.exited;
  clearTimeout(relogio); o.sinal.removeEventListener('abort', mata);
  if (!fim && !erro) {
    const err = (await new Response(proc.stderr).text()).trim().split('\n').pop() || '';
    erro = o.sinal.aborted ? 'Resposta interrompida.' : `O Claude Code parou sem responder (código ${codigo}). ${err}`.trim();
  }
  if (lidas.size && !erro) { try { await registrarUso([...lidas], [...tocadas]); } catch {} }
  if (erro && /login|log in|authenticat|credential|oauth|401/i.test(erro)) erro = 'O login do Claude expirou. Abra um terminal, rode "claude" e use /login; depois tente de novo.';
  return { resposta, sessao, custo, erro };
}

// embrulha uma execução num fluxo de linhas JSON para a página; só uma execução por vez
function fluxo(trabalho: (manda: Manda) => Promise<void>): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(saida) {
      const manda: Manda = e => { try { saida.enqueue(enc.encode(JSON.stringify(e) + '\n')); } catch {} };
      if (ocupado) { manda({ tipo: 'erro', texto: 'O agente ainda está ocupado com o pedido anterior.' }); saida.close(); return; }
      ocupado = true;
      try { await trabalho(manda); }
      catch (e: any) { manda({ tipo: 'erro', texto: e?.message || 'Falhou.' }); }
      finally { ocupado = false; try { saida.close(); } catch {} }
    },
  });
}

/* ---------------- uma mensagem do chat ---------------- */
export function perguntar(texto: string, modelo: string, sinal: AbortSignal) {
  return fluxo(async manda => {
    const inicio = hora();
    const c = await lerConversa();
    if (!MODELOS.includes(modelo)) modelo = MODELOS[0];
    const r = await executar({ texto, modelo, sessao: c.sessao, sinal, manda });
    // a Conversa fica no Cofre mesmo quando deu erro, para o registro bater com o que a tela mostrou
    const bloco = `\n## Você · ${inicio}\n\n${texto.trim()}\n\n## Aether · ${hora()}\n\n${(r.resposta.trim() || '_(sem resposta)_')}${r.erro ? `\n\n_Erro: ${r.erro}_` : ''}\n`;
    await gravarConversa(r.erro && !r.resposta ? c.sessao : r.sessao, modelo, bloco);
    manda(r.erro ? { tipo: 'erro', texto: r.erro } : { tipo: 'fim', custo: r.custo, hora: hora() });
  });
}

/* ---------------- um trabalho avulso (um Dossiê, uma Busca, uma Consulta): não entra na Conversa ---------------- */
// leitura: o Agente só pesquisa e devolve dados. depois: recebe a resposta e pode devolver campos a mais para o evento "fim".
export function trabalhar(texto: string, sinal: AbortSignal, o: { leitura?: boolean; depois?: (resposta: string, erro: string) => Promise<Record<string, unknown> | void> } = {}) {
  return fluxo(async manda => {
    const r = await executar({ texto, modelo: MODELOS[0], sinal, manda, limiteMs: 10 * 60 * 1000, leitura: o.leitura, mudo: o.leitura });
    let extra: Record<string, unknown> | void, erro = r.erro;
    if (o.depois) { try { extra = await o.depois(r.resposta, r.erro); } catch (e: any) { erro = erro || e?.message || 'Não consegui ler o resultado do agente.'; } }
    manda(erro ? { tipo: 'erro', texto: erro } : { tipo: 'fim', custo: r.custo, hora: hora(), ...(extra || {}) });
  });
}

// o Agente devolve dados como um bloco JSON no fim da resposta; isto o encontra e lê
export function jsonDaResposta(resposta: string): any {
  const cercas = [...resposta.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)].map(m => m[1]);
  const candidatos = [...cercas.reverse(), resposta.slice(resposta.search(/[\[{]/))];
  for (const c of candidatos) { try { return JSON.parse(c.trim()); } catch {} }
  throw new Error('O agente não devolveu os dados no formato combinado. Tente rodar de novo.');
}

/* ---------------- o Agente trabalhando sozinho, numa Rotina ---------------- */
// devolve null se o Agente está ocupado (a Rotina tenta de novo no próximo minuto)
export async function sozinho(texto: string, o: { leitura?: boolean } = {}): Promise<{ resposta: string; erro: string; custo: number } | null> {
  if (ocupado) return null;
  ocupado = true;
  try {
    const r = await executar({ texto, modelo: MODELOS[0], sinal: new AbortController().signal, manda: () => {}, limiteMs: 10 * 60 * 1000, leitura: o.leitura, sozinho: !o.leitura, mudo: true });
    return { resposta: r.resposta, erro: r.erro, custo: r.custo };
  } catch (e: any) { return { resposta: '', erro: e?.message || 'Falhou.', custo: 0 }; }
  finally { ocupado = false; }
}
// uma mensagem do Agente que abre a Conversa do dia (o resumo da manhã)
export async function abrirConversa(texto: string) {
  const c = await lerConversa();
  await gravarConversa(c.sessao, c.modelo || MODELOS[0], `\n## Aether · ${hora()}\n\n${texto.trim()}\n`);
}
