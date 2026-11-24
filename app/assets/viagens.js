// Aether — a tela de Viagens: Rotas acompanhadas e Consultas à esquerda, "consultar agora" no centro (as Referências de preço
// são as camadas do prisma, a mais barata em cima) e o detalhe à direita.
// Sem fonte de preços ligada, tudo aqui é Referência: valores lidos em páginas, com fonte e data. O preço de agora está no link do Google Flights.
import { createPrism } from './prism.js';
import { $, el, esc, pad2, MON3, fitStage, readStream } from './comum.js';
import { openPrefs, loadPrefs } from './prefs.js';

const stage = $('#stage');
stage.classList.add('aberto');                                 // esta tela nunca fica vazia: o formulário de consulta está sempre lá
const api = async (path, method = 'GET', body) => {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.erro || 'Falhou.');
  return out;
};
const when = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const day = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd} ${MON3[+m - 1]}${y !== String(new Date().getFullYear()) ? ' ' + y : ''}`; };
const dates = c => (c.ida ? `${day(c.ida)}${c.volta ? ' → ' + day(c.volta) : ' · só ida'}` : (c.flexivel || 'datas em aberto'));
const money = (v, cur) => `${cur === 'BRL' ? 'R$' : cur === 'USD' ? 'US$' : cur === 'EUR' ? '€' : cur === 'GBP' ? '£' : cur} ${Number(v).toLocaleString('pt-BR')}`;
const num = s => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;

let data = { consultas: [], rotas: [], fonteDePrecos: false }, cur = null, sel = -1, working = false, prefs = {};

/* ---------------- prisma: uma camada por Referência, a mais barata em cima ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 540], half: 80, tall: 290, layers: 1, grid: 28, amp: 4, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
const shown = () => (cur ? cur.referencias.slice(0, 8) : []);                // já vêm da mais barata para a mais cara
const layerOf = i => shown().length - 1 - i;

/* ---------------- esquerda: Rotas e Consultas ---------------- */
const plist = $('#plist');
function drawList() {
  plist.innerHTML = '';
  plist.append(el('h4', '', 'ROTAS ACOMPANHADAS'));
  data.rotas.forEach(r => {
    const c = el('div', `pcard${r.estado === 'pausada' ? ' paused' : ''}`,
      `<div class="t">${esc(r.origem)} → ${esc(r.destino)}</div><div class="d">${esc(r.ida ? dates(r) : r.flexivel)} · teto ${esc(money(num(r.teto), r.moeda))}</div>
       <div class="s">${r.estado === 'pausada' ? 'PAUSADA' : esc(r.fonte.toUpperCase())}</div>
       <div class="acts2"><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">VER PREÇO AGORA ↗</a><button data-a="pause">${r.estado === 'pausada' ? 'RETOMAR' : 'PAUSAR'}</button><button data-a="how">LIGAR ALERTA</button></div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a;
      if (a === 'pause') { try { data.rotas = await api('viagens/rotas/' + r.id, 'PATCH', { estado: r.estado === 'pausada' ? 'ativa' : 'pausada' }); drawList(); } catch (err) { alert(err.message); } }
      if (a === 'how') { cur = null; sel = -1; drawMain(); drawHow(r); }
    });
    plist.append(c);
  });
  if (!data.rotas.length) plist.append(el('div', 'empty', 'Nenhuma rota. Acompanhar uma rota guarda o trajeto e o seu teto de preço.'));
  plist.append(el('h4', '', 'CONSULTAS RECENTES'));
  data.consultas.forEach(c => {
    const best = c.referencias[0];
    const card = el('div', `pcard${cur && c.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(c.origem)} → ${esc(c.destinos.join(', '))}</div><div class="d">${esc(dates(c))} · ${c.passageiros} pax</div>
       <div class="s">${c.rodou ? (best ? `REFERÊNCIA A PARTIR DE ${esc(money(best.preco, best.moeda))}` : 'SEM REFERÊNCIAS') + ' · ' + when(c.rodou) : 'AINDA NÃO RODOU'}</div>`);
    card.addEventListener('click', () => open(c.id));
    plist.append(card);
  });
  if (!data.consultas.length) plist.append(el('div', 'empty', 'Nenhuma consulta ainda.'));
}
const form = $('#form');
$('#novo').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) { form.origem.value ||= prefs.origem || ''; form.moeda.value ||= prefs.moeda || 'BRL'; form.destino.focus(); } });
$('#cancelar').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { data.rotas = await api('viagens/rotas', 'POST', Object.fromEntries(new FormData(form))); const r = data.rotas[0]; form.reset(); form.hidden = true; drawList(); cur = null; sel = -1; drawMain(); drawHow(r); }
  catch (err) { alert(err.message); }
});
$('#prefs').addEventListener('click', () => openPrefs('viagens', v => { prefs = v.viagens; fillDefaults(true); }));

/* ---------------- centro: consultar agora ---------------- */
const query = $('#query'), rowsEl = $('#rows'), statusEl = $('#q-status'), noneEl = $('#q-none'), runBtn = $('#q-run');
let rows = [];
function fillDefaults(force) {
  const set = (k, v) => { if (force || !query[k].value) query[k].value = v || ''; };
  set('origem', prefs.origem); set('passageiros', prefs.passageiros || '1'); set('bagagem', prefs.bagagem); set('escalas', prefs['escalas máximas']); set('moeda', prefs.moeda || 'BRL');
}
function fillFrom(c) {
  for (const k of ['origem', 'ida', 'volta', 'flexivel', 'passageiros', 'bagagem', 'escalas', 'teto', 'moeda']) query[k].value = c[k] || '';
  query.destinos.value = c.destinos.join(', ');
}
function drawMain() {
  const refs = shown();
  runBtn.textContent = working ? 'CONSULTANDO…' : 'CONSULTAR';
  runBtn.disabled = working;
  if (sel >= refs.length) sel = refs.length ? 0 : -1;
  prism.setCount(Math.max(1, refs.length));
  prism.select(sel >= 0 ? [layerOf(sel)] : []);
  rowsEl.innerHTML = '';
  const teto = cur ? num(cur.teto) : 0;
  rows = refs.map((r, i) => {
    const under = teto && r.moeda === cur.moeda && r.preco <= teto;
    const row = el('div', `row${i === sel ? ' on' : ''}`,
      `<span class="t">${esc(money(r.preco, r.moeda))} &nbsp;·&nbsp; ${esc(r.destino)}${r.companhia ? ' · ' + esc(r.companhia) : ''}</span>
       <span class="m">${under ? '<span class="novo">ABAIXO DO TETO</span>' : ''}${esc(r.fonte)}${r.vistoEm ? ' · VISTO EM ' + esc(r.vistoEm) : ' · SEM DATA'}</span>`);
    row.addEventListener('click', () => { sel = i; drawMain(); });
    row.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    row.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(row);
    return row;
  });
  stage.classList.toggle('sem-linhas', !refs.length);
  noneEl.hidden = !!refs.length;
  if (!refs.length) noneEl.innerHTML = cur
    ? (cur.rodou ? '<b>NENHUM PREÇO DE REFERÊNCIA ENCONTRADO</b>O agente não achou valores publicados para esta rota. Os links do Google Flights ao lado continuam valendo.' : '<b>CONSULTA CRIADA</b>Os links do Google Flights já estão ao lado. Clique em “Consultar” para o agente levantar as referências.')
    : '<b>PREENCHA E CONSULTE</b>O agente levanta preços de referência e a tela monta o link do Google Flights com a sua busca pronta.';
  $('#q-foot').innerHTML = data.fonteDePrecos ? '' : '<b>Sem fonte de preços ligada.</b> Os valores vêm de páginas públicas e servem para saber a ordem de grandeza. Com a SerpApi ligada, este prisma passa a mostrar opções de voo com preço atual, e a tela diz se o preço está bom.';
  if (cur) drawDetail(); else if (!$('#detail').dataset.how) drawIntro();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();
query.addEventListener('submit', async e => {
  e.preventDefault();
  if (working) return;
  try { const c = await api('viagens/consultas', 'POST', Object.fromEntries(new FormData(query))); await refresh(c.id); run(); }
  catch (err) { alert(err.message); }
});
async function run() {
  if (working || !cur) return;
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('falando');
  statusEl.hidden = false; statusEl.className = 'status'; statusEl.textContent = 'Começando…';
  drawMain();
  let error = '', done = null;
  try {
    const r = await fetch(`/api/viagens/consultas/${id}/rodar`, { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).erro);
    await readStream(r, ev => {
      if (ev.tipo === 'passo') statusEl.textContent = (ev.alvo ? `${ev.acao}: ${ev.alvo}` : ev.acao) + '…';
      else if (ev.tipo === 'erro') error = ev.texto;
      else if (ev.tipo === 'fim') done = ev;
    });
  } catch (e) { error = e.message || 'Não consegui falar com o servidor do Aether.'; }
  working = false; prism.speak(false); stage.classList.remove('falando');
  await refresh(id);
  statusEl.className = error ? 'status' : 'status ok';
  statusEl.textContent = error || (done ? `${done.referencias} ${done.referencias === 1 ? 'referência' : 'referências'} · consulta das ${done.hora} · equivalente a US$ ${done.custo.toFixed(2)} da cota` : 'Terminou sem resultado.');
}

/* ---------------- direita ---------------- */
const detail = $('#detail'), title = $('#s-title');
const linkBtn = (l, origem) => `<a class="linkbtn" href="${esc(l.link)}" target="_blank" rel="noopener noreferrer"><span>${esc(origem)} → ${esc(l.destino)} · PREÇO DE AGORA NO GOOGLE FLIGHTS</span><span>↗</span></a>`;
const MISSING = `<div class="lab">O que só chega com uma fonte de preços</div>
  <ul class="miss"><li>Preço atual de cada opção de voo, com escalas, bagagem e link direto</li><li>Se o preço está bom, comparado com a faixa típica e o histórico</li><li>Calendário de preços para datas flexíveis</li><li>Acompanhamento automático das rotas, com aviso no teto</li></ul>
  <p class="small" style="margin-top:8px">A FONTE É A SERPAPI: UMA CHAVE, GRÁTIS ATÉ 250 CONSULTAS POR MÊS.</p>`;
function drawIntro() {
  title.textContent = 'COMO FUNCIONA';
  delete detail.dataset.how;
  detail.innerHTML = `
    <div class="box warn"><b>Modo de referência.</b> O Aether ainda não tem uma fonte de preços ao vivo. Uma consulta entrega duas coisas: o link do Google Flights com a sua busca pronta, onde está o preço de agora, e valores de referência lidos em páginas públicas, cada um com a fonte e a data.</div>
    <div class="lab">Consultar agora</div>
    <p>Preencha origem, um ou mais destinos e as datas (exatas ou um período). Passageiros, bagagem, escalas e moeda já vêm das suas preferências. O teto serve para marcar o que está abaixo dele.</p>
    <div class="lab">Acompanhar uma rota</div>
    <p>Guarda o trajeto e o teto. Enquanto não houver fonte de preços, a rota fica “aguardando fonte” e o acompanhamento de verdade é o alerta do próprio Google Flights, que chega no seu e-mail. O passo a passo aparece ao criar a rota.</p>
    ${MISSING}`;
}
function drawHow(r) {
  title.textContent = 'ROTA ACOMPANHADA';
  detail.dataset.how = '1';
  detail.innerHTML = `
    <div class="big">${esc(r.origem)} → ${esc(r.destino)}</div>
    <div class="who">${esc(r.ida ? dates(r) : r.flexivel)} · teto de ${esc(money(num(r.teto), r.moeda))}</div>
    <div class="box warn"><b>Aguardando fonte de preços.</b> A rota está guardada com o seu teto, mas o Aether ainda não consegue ver o preço dela sozinho. Até lá, quem avisa é o Google Flights, por e-mail.</div>
    <div class="lab">Ligar o alerta do Google Flights</div>
    <ol>
      <li>Abra a rota pelo botão abaixo, já com ${r.ida ? 'origem, destino e datas' : 'origem e destino'} preenchidos.</li>
      <li>Confira passageiros, classe e escalas no topo da página.</li>
      <li>Ative <b>Monitorar preços</b>. ${r.ida ? 'Para estas datas exatas, deixe a opção das datas pesquisadas.' : 'Como as suas datas são flexíveis, escolha <b>Qualquer data</b>.'}</li>
      <li>O Google envia um e-mail quando o preço muda de forma relevante. Compare com o seu teto de ${esc(money(num(r.teto), r.moeda))}.</li>
    </ol>
    <a class="linkbtn" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer"><span>ABRIR ${esc(r.origem)} → ${esc(r.destino)} NO GOOGLE FLIGHTS</span><span>↗</span></a>
    <p class="small" style="margin-top:10px">O ALERTA SÓ FUNCIONA COM VOCÊ LOGADO NA SUA CONTA GOOGLE. A COMPRA É SEMPRE SUA.</p>
    <div class="lab">Quando o Aether passa a acompanhar sozinho</div>
    <p>Com a SerpApi ligada, ele consulta a rota uma vez por dia e avisa quando o preço chega ao teto ou cai 10% desde o último aviso. Com o Gmail ligado, ele lê os e-mails de alerta do Google Flights e traz a novidade para o resumo da manhã.</p>`;
}
function drawDetail() {
  const c = cur, r = shown()[sel];
  delete detail.dataset.how;
  title.textContent = `${c.origem} → ${c.destinos.join(', ')}`.toUpperCase();
  const teto = num(c.teto);
  let html = `<p class="small">${esc(dates(c).toUpperCase())} · ${c.passageiros} PASSAGEIRO${c.passageiros === '1' ? '' : 'S'}${c.bagagem ? ' · BAGAGEM ' + esc(c.bagagem.toUpperCase()) : ''}${c.escalas ? ' · ESCALAS ' + esc(c.escalas.toUpperCase()) : ''}${c.rodou ? ' · CONSULTA DE ' + when(c.rodou) : ''}</p>
    <div class="lab">Preço de agora</div>${c.links.map(l => linkBtn(l, c.origem)).join('')}
    <p class="small">PASSAGEIROS, BAGAGEM E ESCALAS SE AJUSTAM NA PÁGINA DO GOOGLE.</p>`;
  if (r) {
    const cmp = !teto ? '' : r.moeda !== c.moeda ? `<p>Seu teto está em ${esc(c.moeda)} e este valor em ${esc(r.moeda)}: não comparei.</p>`
      : r.preco <= teto ? `<p><b style="color:#fff">${esc(money(teto - r.preco, r.moeda))} abaixo</b> do seu teto de ${esc(money(teto, c.moeda))}.</p>` : `<p>${esc(money(r.preco - teto, r.moeda))} acima do seu teto de ${esc(money(teto, c.moeda))}.</p>`;
    html += `<div class="lab">Referência selecionada</div>
      <div class="box warn"><div class="num">${esc(money(r.preco, r.moeda))}<small>${esc(r.trecho || 'trecho não informado')} · não é preço atual</small></div>${cmp}
      <p>${[r.destino, r.companhia, r.escalas].filter(Boolean).map(esc).join(' · ')}</p>
      <p>${r.quando ? 'Refere-se a: ' + esc(r.quando) + '.' : 'A página não diz a que período o valor se refere.'}</p>
      <p class="small">FONTE: <a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(r.fonte.toUpperCase())}</a> · ${r.vistoEm ? 'VISTO EM ' + esc(r.vistoEm) : 'A PÁGINA NÃO INFORMA A DATA'}</p></div>`;
  }
  if (c.panorama.length) html += `<div class="lab">O preço parece bom?</div><p>Sem histórico ao vivo, o que dá para dizer vem da faixa que as fontes publicam para a rota:</p>` + c.panorama.map(p => `<div class="box"><b>${esc(p.destino)}</b>
      <p style="margin-top:5px">${esc(p.faixa || 'Faixa não encontrada.')}</p>${p.epoca ? `<p>${esc(p.epoca)}</p>` : ''}${p.observacao ? `<p>${esc(p.observacao)}</p>` : ''}
      ${p.link ? `<p class="small" style="margin:0">FONTE: <a href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">${esc((p.fonte || 'link').toUpperCase())}</a></p>` : ''}</div>`).join('');
  else if (c.rodou) html += `<div class="lab">O preço parece bom?</div><p>Não dá para dizer: o agente só achou valores soltos, sem faixa típica nem histórico para esta rota.</p>`;
  html += `<div class="lab">Acompanhar</div>` + c.destinos.map(d => `<a class="linkbtn" data-track="${esc(d)}" href="#"><span>ACOMPANHAR ${esc(c.origem)} → ${esc(d)}${teto ? ' COM TETO DE ' + esc(money(teto, c.moeda)) : ''}</span><span>+</span></a>`).join('') + MISSING;
  detail.innerHTML = html;
  detail.querySelectorAll('[data-track]').forEach(a => a.addEventListener('click', async e => {
    e.preventDefault();
    if (!teto) { alert('Preencha o teto na consulta: é ele que decide quando avisar.'); query.teto.focus(); return; }
    try { data.rotas = await api('viagens/rotas', 'POST', { origem: c.origem, destino: a.dataset.track, ida: c.ida, volta: c.volta, flexivel: c.flexivel, teto: c.teto, moeda: c.moeda }); drawList(); cur = null; sel = -1; drawMain(); drawHow(data.rotas[0]); }
    catch (err) { alert(err.message); }
  }));
}

/* ---------------- carregar ---------------- */
function open(id) {
  cur = data.consultas.find(c => c.id === id) || null;
  sel = cur && cur.referencias.length ? 0 : -1;
  if (!working) statusEl.hidden = true;
  if (cur) fillFrom(cur);
  drawList(); drawMain();
}
async function refresh(id) {
  try {
    data = await api('viagens');
    $('#conn').textContent = 'CONEXÃO ESTÁVEL';
    $('#seal').hidden = data.fonteDePrecos;
    const want = id || cur?.id;
    cur = want ? data.consultas.find(c => c.id === want) || null : null;
    if (cur && sel < 0 && cur.referencias.length) sel = 0;
    drawList(); drawMain();
  } catch { $('#conn').textContent = 'SEM O SERVIDOR'; }
}
try { prefs = (await loadPrefs()).valores.viagens; } catch {}
fillDefaults(false);
await refresh();
// veio do chat: "viagens?origem=GRU&destinos=LIS&ida=…" preenche e já consulta
const q = new URLSearchParams(location.search);
if (q.get('destinos') || q.get('destino')) {
  for (const k of ['origem', 'ida', 'volta', 'flexivel', 'passageiros', 'bagagem', 'escalas', 'teto', 'moeda']) if (q.get(k)) query[k].value = q.get(k);
  query.destinos.value = q.get('destinos') || q.get('destino');
  history.replaceState(null, '', location.pathname);
  query.requestSubmit();
}
let quiet = null;
new EventSource('/api/eventos').addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!working) refresh(); }, 500); });
window.aether = { prism, refresh, open, get data() { return data; } };
