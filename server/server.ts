// Servidor local do Aether: serve a página (app/) e a API do Cofre. Só escuta em 127.0.0.1.
import { watch } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';
import { COFRE, estado, criarNota } from './cofre.ts';
import { conversa, novaConversa, perguntar, trabalhar, jsonDaResposta } from './agente.ts';
import { preferencias, gravarPreferencias, CAMPOS } from './preferencias.ts';
import { buscas, busca, criarBusca, mudarBusca, mudarOportunidade, pedidoDeBusca, receberBusca } from './oportunidades.ts';
import { habilidades, criarHabilidade, mudarHabilidade, usos, CONEXOES } from './habilidades.ts';
import { painel, mudarRotina, rodar, rodando, decidirProposta, avisos, agendar } from './rotinas.ts';
import { consultas, consulta, criarConsulta, pedidoDeConsulta, receberConsulta, rotas, criarRota, mudarRota, linkDaRota, FONTE_DE_PRECOS } from './viagens.ts';
import { processos, processo, criarProcesso, mudarProcesso, agenda, pedidoDeDossie, ETAPAS_PADRAO, DESFECHOS, MODALIDADES } from './carreira.ts';

const PORTA = Number(process.env.AETHER_PORTA || 8731);
const APP = join(import.meta.dir, '..', 'app');

try { if (!(await stat(COFRE)).isDirectory()) throw 0; }
catch { console.error(`Não achei o cofre em ${COFRE}. Crie a pasta ou defina AETHER_COFRE.`); process.exit(1); }

/* ---- avisa a página quando o Cofre muda (por exemplo, uma nota editada no Obsidian) ---- */
const ouvintes = new Set<ReadableStreamDefaultController>();
const enc = new TextEncoder();
let espera: Timer | null = null;
watch(COFRE, { recursive: true }, (_ev, nome) => {
  if (nome && String(nome).split(sep).some(p => p.startsWith('.'))) return;   // .obsidian e afins
  if (espera) clearTimeout(espera);
  espera = setTimeout(() => { for (const c of ouvintes) { try { c.enqueue(enc.encode('event: mudou\ndata: 1\n\n')); } catch { ouvintes.delete(c); } } }, 250);
});
setInterval(() => { for (const c of ouvintes) { try { c.enqueue(enc.encode(': vivo\n\n')); } catch { ouvintes.delete(c); } } }, 25000);

const ehJson = (req: Request) => (req.headers.get('content-type') || '').includes('application/json');
const json = (dados: unknown, status = 200) => new Response(JSON.stringify(dados), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// só a própria página pode falar com a API: barra outros sites e DNS rebinding
function daCasa(req: Request): boolean {
  const host = (req.headers.get('host') || '').replace(/:\d+$/, '');
  if (host !== 'localhost' && host !== '127.0.0.1') return false;
  const origem = req.headers.get('origin');
  if (origem) { try { const h = new URL(origem).hostname; if (h !== 'localhost' && h !== '127.0.0.1') return false; } catch { return false; } }
  return true;
}

Bun.serve({
  hostname: '127.0.0.1',
  port: PORTA,
  idleTimeout: 0,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      if (!daCasa(req)) return json({ erro: 'Origem não permitida.' }, 403);
      try {
        if (url.pathname === '/api/estado' && req.method === 'GET') return json({ ...(await estado()), agenda: await agenda(), habilidades: (await habilidades()).slice(0, 3).map(h => ({ id: h.id, nome: h.nome, verbos: h.verbos, usos: h.usos, notas: h.notas })) });
        if (url.pathname === '/api/notas' && req.method === 'POST') {
          if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ erro: 'Envie JSON.' }, 415);
          const { titulo, texto } = await req.json();
          const arquivo = await criarNota(String(titulo ?? ''), String(texto ?? ''));
          return json({ criada: arquivo, estado: await estado() }, 201);
        }
        if (url.pathname === '/api/conversa' && req.method === 'GET') return json(await conversa());
        if (url.pathname === '/api/conversa/nova' && req.method === 'POST') { await novaConversa(); return json(await conversa()); }
        if (url.pathname === '/api/chat' && req.method === 'POST') {
          if (!(req.headers.get('content-type') || '').includes('application/json')) return json({ erro: 'Envie JSON.' }, 415);
          const { texto, modelo } = await req.json();
          if (!String(texto ?? '').trim()) return json({ erro: 'Mensagem vazia.' }, 400);
          return new Response(perguntar(String(texto).slice(0, 8000), String(modelo ?? ''), req.signal), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
        }
        if (url.pathname === '/api/processos' && req.method === 'GET') return json({ processos: await processos(), padrao: ETAPAS_PADRAO, desfechos: DESFECHOS, modalidades: MODALIDADES });
        if (url.pathname === '/api/processos' && req.method === 'POST') {
          if (!ehJson(req)) return json({ erro: 'Envie JSON.' }, 415);
          return json(await criarProcesso(await req.json()), 201);
        }
        const mp = url.pathname.match(/^\/api\/processos\/([^/]+)(\/dossie)?$/);
        if (mp) {
          const id = decodeURIComponent(mp[1]);
          if (!mp[2] && req.method === 'GET') { const p = await processo(id); return p ? json(p) : json({ erro: 'Processo não encontrado.' }, 404); }
          if (!mp[2] && req.method === 'PATCH') { if (!ehJson(req)) return json({ erro: 'Envie JSON.' }, 415); return json(await mudarProcesso(id, await req.json())); }
          if (mp[2] && req.method === 'POST') {
            const p = await processo(id);
            if (!p) return json({ erro: 'Processo não encontrado.' }, 404);
            return new Response(trabalhar(pedidoDeDossie(p), req.signal), { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
          }
        }
        const corpo = async () => { if (!ehJson(req)) throw new Error('Envie JSON.'); return req.json(); };
        const fluxoNd = (f: ReadableStream) => new Response(f, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' } });
        const nd = (e: string) => { if (!e) return; throw new Error(e); };

        if (url.pathname === '/api/preferencias' && req.method === 'GET') return json({ valores: await preferencias(), campos: CAMPOS });
        if (url.pathname === '/api/preferencias' && req.method === 'PUT') return json({ valores: await gravarPreferencias(await corpo()), campos: CAMPOS });

        if (url.pathname === '/api/buscas' && req.method === 'GET') return json({ buscas: await buscas(), fonte: 'busca na web' });
        if (url.pathname === '/api/buscas' && req.method === 'POST') return json(await criarBusca(await corpo()), 201);
        const mb = url.pathname.match(/^\/api\/buscas\/([^/]+)(\/rodar|\/oportunidades)?$/);
        if (mb) {
          const id = decodeURIComponent(mb[1]);
          if (!mb[2] && req.method === 'PATCH') return json(await mudarBusca(id, await corpo()));
          if (mb[2] === '/oportunidades' && req.method === 'PATCH') return json(await mudarOportunidade(id, await corpo()));
          if (mb[2] === '/rodar' && req.method === 'POST') {
            const b = await busca(id);
            if (!b) return json({ erro: 'Busca não encontrada.' }, 404);
            return fluxoNd(trabalhar(await pedidoDeBusca(b), req.signal, { leitura: true, depois: async (r, e) => { nd(e); return receberBusca(id, jsonDaResposta(r)); } }));
          }
        }

        if (url.pathname === '/api/viagens' && req.method === 'GET') {
          const rs = await rotas();
          return json({ consultas: await consultas(), rotas: rs.map(r => ({ ...r, link: linkDaRota(r) })), fonteDePrecos: FONTE_DE_PRECOS });
        }
        if (url.pathname === '/api/viagens/consultas' && req.method === 'POST') return json(await criarConsulta(await corpo()), 201);
        const mc = url.pathname.match(/^\/api\/viagens\/consultas\/([^/]+)\/rodar$/);
        if (mc && req.method === 'POST') {
          const id = decodeURIComponent(mc[1]), c = await consulta(id);
          if (!c) return json({ erro: 'Consulta não encontrada.' }, 404);
          return fluxoNd(trabalhar(await pedidoDeConsulta(c), req.signal, { leitura: true, depois: async (r, e) => { nd(e); return receberConsulta(id, jsonDaResposta(r)); } }));
        }
        if (url.pathname === '/api/viagens/rotas' && req.method === 'POST') { const rs = await criarRota(await corpo()); return json(rs.map(r => ({ ...r, link: linkDaRota(r) })), 201); }
        const mr = url.pathname.match(/^\/api\/viagens\/rotas\/([^/]+)$/);
        if (mr && req.method === 'PATCH') { const rs = await mudarRota(decodeURIComponent(mr[1]), await corpo()); return json(rs.map(r => ({ ...r, link: linkDaRota(r) }))); }

        if (url.pathname === '/api/habilidades' && req.method === 'GET') return json({ habilidades: await habilidades(), conexoes: CONEXOES, usos: (await usos()).slice(0, 30) });
        if (url.pathname === '/api/habilidades' && req.method === 'POST') { const id = await criarHabilidade(await corpo()); return json({ id }, 201); }
        const mh = url.pathname.match(/^\/api\/habilidades\/([^/]+)$/);
        if (mh && req.method === 'PUT') { await mudarHabilidade(decodeURIComponent(mh[1]), await corpo()); return json({ ok: true }); }
        if (url.pathname === '/api/avisos' && req.method === 'GET') { const a = await avisos(); return json({ oportunidades: a.oportunidades, viagens: a.viagens, propostas: a.propostas, rotinas: a.rotinas }); }
        if (url.pathname === '/api/rotinas' && req.method === 'GET') return json(await painel());
        const mt = url.pathname.match(/^\/api\/rotinas\/([a-z]+)(\/rodar)?$/);
        if (mt && !mt[2] && req.method === 'PATCH') { await mudarRotina(mt[1], await corpo()); return json(await painel()); }
        if (mt && mt[2] && req.method === 'POST') {
          if (rodando) return json({ erro: 'Já há uma rotina rodando.' }, 409);
          // roda em segundo plano; a tela acompanha pelo aviso de mudança no Cofre
          rodar(mt[1]).then(ok => { if (!ok) console.error('rotina não começou: agente ocupado'); }).catch(e => console.error('rotina:', e));
          await new Promise(r => setTimeout(r, 150));
          return json(await painel(), 202);
        }
        const mpp = url.pathname.match(/^\/api\/propostas\/([^/]+)$/);
        if (mpp && req.method === 'POST') { await decidirProposta(decodeURIComponent(mpp[1]), String((await corpo()).acao || '')); return json(await painel()); }

        if (url.pathname === '/api/eventos' && req.method === 'GET') {
          let ctrl: ReadableStreamDefaultController;
          const corpo = new ReadableStream({
            start(c) { ctrl = c; ouvintes.add(c); c.enqueue(enc.encode(': ligado\n\n')); },
            cancel() { ouvintes.delete(ctrl); },
          });
          return new Response(corpo, { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' } });
        }
        return json({ erro: 'Não existe.' }, 404);
      } catch (e: any) {
        return json({ erro: e?.message || 'Falhou.' }, 400);
      }
    }
    // arquivos da página
    let caminho = decodeURIComponent(url.pathname);
    if (caminho.endsWith('/')) caminho += 'index.html';
    else if (!/\.[a-z0-9]+$/i.test(caminho)) caminho += '.html';
    const alvo = normalize(join(APP, caminho));
    if (!alvo.startsWith(APP + sep)) return new Response('Não existe.', { status: 404 });
    const arq = Bun.file(alvo);
    if (!(await arq.exists())) return new Response('Não existe.', { status: 404 });
    return new Response(arq, { headers: { 'cache-control': 'no-cache' } });
  },
});
agendar();
console.log(`Aether em http://localhost:${PORTA}  ·  cofre: ${COFRE}`);
