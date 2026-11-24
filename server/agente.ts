// O Agente: o Claude Code local em modo não interativo, com a assinatura do usuário (docs/adr/0002).
// Ele trabalha dentro do Cofre e só ali: lê, cria e edita notas e pesquisa na web. Não roda comandos (docs/adr/0003).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, relative, sep, isAbsolute, resolve } from 'node:path';
import { COFRE, separar } from './cofre.ts';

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
- A pasta Aether/ é sua: Aether/Conversas guarda as conversas de cada dia (consulte quando o usuário se referir a algo dito antes), Aether/Rotinas os resultados das rotinas.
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

/* ---------------- uma pergunta ao Agente ---------------- */
export let ocupado = false;
type Evento = Record<string, unknown>;

// o caminho de um arquivo que o Agente tocou, como id de nota (relativo ao Cofre), ou null se não é uma nota
function idDaNota(caminho: unknown): string | null {
  if (typeof caminho !== 'string' || !caminho.toLowerCase().endsWith('.md')) return null;
  const rel = relative(COFRE, isAbsolute(caminho) ? caminho : resolve(COFRE, caminho));
  if (rel.startsWith('..') || isAbsolute(rel)) return null;
  return rel.split(sep).join('/');
}

export function perguntar(texto: string, modelo: string, sinal: AbortSignal): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(saida) {
      const manda = (e: Evento) => { try { saida.enqueue(enc.encode(JSON.stringify(e) + '\n')); } catch {} };
      if (ocupado) { manda({ tipo: 'erro', texto: 'O agente ainda está respondendo a mensagem anterior.' }); saida.close(); return; }
      ocupado = true;
      const inicio = hora();
      let resposta = '', sessao = '', erro = '', custo = 0, fim = false;
      try {
        const c = await lerConversa();
        if (!MODELOS.includes(modelo)) modelo = MODELOS[0];
        const args = [
          '-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
          '--model', modelo,
          '--tools', 'Read,Glob,Grep,Edit,Write,WebSearch,WebFetch',
          '--allowedTools', `Edit(/${COFRE}/**)`, `Write(/${COFRE}/**)`, 'Glob', 'Grep', 'WebSearch', 'WebFetch',
          '--permission-mode', 'dontAsk',
          '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',     // nenhuma Conexão por enquanto
          '--disable-slash-commands', '--setting-sources', '',
          '--append-system-prompt', `${REGRAS}\n\nHoje é ${hoje()}, ${hora()}.`,
        ];
        if (c.sessao) args.push('--resume', c.sessao);
        const env = { ...process.env };
        delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;   // com chave de API o uso seria cobrado por token
        const proc = Bun.spawn([CLAUDE, ...args], { cwd: COFRE, env, stdin: new Blob([texto]), stdout: 'pipe', stderr: 'pipe' });
        const mata = () => { try { proc.kill(); } catch {} };
        sinal.addEventListener('abort', mata);
        const relogio = setTimeout(() => { erro = 'O agente demorou mais de cinco minutos e foi interrompido.'; mata(); }, LIMITE_MS);

        const trata = (linha: string) => {
          let d: any; try { d = JSON.parse(linha); } catch { return; }
          if (d.session_id) sessao = d.session_id;
          if (d.type === 'stream_event') {
            const ev = d.event;
            if (ev?.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { resposta += ev.delta.text; manda({ tipo: 'texto', delta: ev.delta.text }); }
            // entre uma ferramenta e outra o Agente costuma escrever uma frase solta: separa do que vem depois
            if (ev?.type === 'content_block_start' && ev.content_block?.type === 'text' && resposta && !resposta.endsWith('\n')) { resposta += '\n\n'; manda({ tipo: 'texto', delta: '\n\n' }); }
          } else if (d.type === 'assistant') {
            for (const b of d.message?.content || []) {
              if (b.type !== 'tool_use') continue;
              const id = idDaNota(b.input?.file_path);
              const acao = b.name === 'Read' ? 'lendo' : b.name === 'Edit' || b.name === 'Write' ? 'escrevendo' : b.name === 'WebSearch' || b.name === 'WebFetch' ? 'pesquisando na web' : 'procurando nas notas';
              manda({ tipo: 'passo', acao, nota: id });
            }
          } else if (d.type === 'result') {
            fim = true; custo = d.total_cost_usd || 0;
            if (d.is_error) erro = String(d.result || 'O agente não conseguiu responder.');
            else if (!resposta && d.result) { resposta = String(d.result); manda({ tipo: 'texto', delta: resposta }); }
          }
        };
        const dec = new TextDecoder(); let resto = '';
        for await (const pedaco of proc.stdout as any) {
          resto += dec.decode(pedaco, { stream: true });
          let i; while ((i = resto.indexOf('\n')) >= 0) { trata(resto.slice(0, i)); resto = resto.slice(i + 1); }
        }
        if (resto.trim()) trata(resto);
        const codigo = await proc.exited;
        clearTimeout(relogio); sinal.removeEventListener('abort', mata);
        if (!fim && !erro) {
          const err = (await new Response(proc.stderr).text()).trim().split('\n').pop() || '';
          erro = sinal.aborted ? 'Resposta interrompida.' : `O Claude Code parou sem responder (código ${codigo}). ${err}`.trim();
        }
        if (erro && /login|log in|authenticat|credential|oauth|401/i.test(erro)) erro = 'O login do Claude expirou. Abra um terminal, rode "claude" e use /login; depois tente de novo.';
        // a Conversa fica no Cofre mesmo quando deu erro, para o registro bater com o que a tela mostrou
        const bloco = `\n## Você · ${inicio}\n\n${texto.trim()}\n\n## Aether · ${hora()}\n\n${(resposta.trim() || '_(sem resposta)_')}${erro ? `\n\n_Erro: ${erro}_` : ''}\n`;
        await gravarConversa(erro && !resposta ? c.sessao : sessao, modelo, bloco);
        manda(erro ? { tipo: 'erro', texto: erro } : { tipo: 'fim', custo, hora: hora() });
      } catch (e: any) {
        manda({ tipo: 'erro', texto: e?.code === 'ENOENT' ? 'Não achei o Claude Code nesta máquina.' : (e?.message || 'Falhou.') });
      } finally {
        ocupado = false;
        try { saida.close(); } catch {}
      }
    },
  });
}
