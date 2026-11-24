// Aether — a tela de Oportunidades: Buscas à esquerda, o ranking por Aderência como prisma no centro, a Oportunidade aberta à direita.
// Só leitura: daqui nada é enviado a ninguém. "Virar Processo" cria a candidatura na tela de Entrevistas.
import { createPrism } from './prism.js';
import { $, el, esc, pad2, MON3, fitStage, readStream } from './comum.js';
import { openPrefs } from './prefs.js';

const stage = $('#stage');
const api = async (path, method = 'GET', body) => {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.erro || 'Falhou.');
  return out;
};
const url = id => 'buscas/' + encodeURIComponent(id);
const when = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

let list = [], cur = null, sel = null, working = false;        // sel: o link da Oportunidade aberta

/* ---------------- prisma: uma camada por Oportunidade, a mais aderente em cima ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 452], half: 84, tall: 370, layers: 1, grid: 28, amp: 4.2, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
// a lista vem da mais aderente para a menos; no prisma a camada 0 é a de baixo
const layerOf = i => cur.oportunidades.length - 1 - i;

/* ---------------- Buscas ---------------- */
const plist = $('#plist');
function drawList() {
  plist.innerHTML = '';
  list.forEach(b => {
    const novas = b.oportunidades.filter(o => o.estado === 'nova').length;
    const c = el('div', `pcard${cur && b.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(b.nome)}</div><div class="d two">${esc(b.consulta)}</div>
       <div class="s">${b.rodou ? `${b.oportunidades.length} ${b.oportunidades.length === 1 ? 'OPORTUNIDADE' : 'OPORTUNIDADES'} · ${when(b.rodou)}` : 'AINDA NÃO RODOU'}</div>${novas ? `<span class="badge">${novas} ${novas === 1 ? 'NOVA' : 'NOVAS'}</span>` : ''}`);
    c.addEventListener('click', () => open(b.id));
    plist.append(c);
  });
  if (!list.length) plist.append(el('div', 'empty', 'Nenhuma busca. Crie a primeira acima.'));
}
const form = $('#form');
$('#novo').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.consulta.focus(); });
$('#cancelar').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { const b = await api('buscas', 'POST', Object.fromEntries(new FormData(form))); form.reset(); form.hidden = true; await refresh(b.id); run(); }
  catch (err) { alert(err.message); }
});
$('#prefs').addEventListener('click', () => openPrefs('trabalho'));

/* ---------------- a Busca aberta ---------------- */
const rowsEl = $('#rows'), statusEl = $('#b-status'), noneEl = $('#b-none'), runBtn = $('#b-run');
let rows = [];
const pay = o => (o.remuneracao ? esc(o.remuneracao) : '<span class="baixa">REMUNERAÇÃO NÃO INFORMADA</span>');
function drawBusca() {
  const b = cur, ops = b.oportunidades;
  $('#b-nome').textContent = b.nome.toUpperCase();
  $('#b-consulta').textContent = b.consulta;
  runBtn.textContent = working ? 'BUSCANDO…' : b.rodou ? 'BUSCAR DE NOVO' : 'BUSCAR AGORA';
  runBtn.disabled = working;
  $('#b-foot').innerHTML = `<b>Fonte: ${esc(b.fonte)}.</b> O agente só alcança anúncios em páginas públicas e nem sempre consegue abri-los; o que ele não confirmou aparece marcado. Com o Upwork e o Gmail ligados, a mesma tela ganha essas fontes.`;
  if (!ops.some(o => o.link === sel)) sel = ops[0]?.link || null;
  prism.setCount(Math.max(1, ops.length));
  rowsEl.innerHTML = '';
  rows = ops.map((o, i) => {
    const r = el('div', `row${o.link === sel ? ' on' : ''}${o.aderencia === 'baixa' ? ' dim' : ''}`,
      `<span class="t">${esc(o.titulo)}</span><span class="m">${o.estado === 'nova' ? '<span class="novo">NOVA</span>' : ''}${o.estado === 'guardada' ? '<span class="novo">GUARDADA</span>' : ''}${o.estado === 'processo' ? '<span class="novo">VIROU PROCESSO</span>' : ''}<b class="${o.aderencia}">${o.aderencia}</b> · ${pay(o)}</span>`);
    r.addEventListener('click', () => pick(o.link));
    r.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(r);
    return r;
  });
  prism.select(ops.length && sel ? [layerOf(ops.findIndex(o => o.link === sel))] : []);
  noneEl.hidden = !!ops.length;
  stage.classList.toggle('sem-linhas', !ops.length);
  if (!ops.length) noneEl.innerHTML = b.rodou
    ? '<b>NADA ENCONTRADO DESTA VEZ</b>O agente não achou anúncios públicos que combinem. Tente critérios mais amplos ou rode de novo outro dia.'
    : '<b>ESTA BUSCA AINDA NÃO RODOU</b>Clique em “Buscar agora”. Costuma levar de um a dois minutos e gasta cota da sua assinatura.';
  drawDetail();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

/* ---------------- a Oportunidade aberta ---------------- */
const detail = $('#detail'), does = $('#does');
const WHY = { alta: 'Combina com o que você procura.', média: 'Combina em parte, ou falta dado para ter certeza.', baixa: 'Pouco do que você procura.' };
function drawDetail() {
  const o = cur.oportunidades.find(k => k.link === sel);
  does.innerHTML = '';
  if (!o) { detail.innerHTML = '<div class="empty">Escolha uma oportunidade no prisma para ver o detalhe.</div>'; return; }
  const host = (() => { try { return new URL(o.link).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const miss = o.faltando.split(',').map(s => s.trim()).filter(Boolean);
  const chips = [o.modalidade, o.local, o.publicada && 'publicada em ' + o.publicada.split('-').reverse().join('/')].filter(Boolean).map(c => `<span class="seal">${esc(c.toUpperCase())}</span>`).join('');
  detail.innerHTML = `
    <div class="big">${esc(o.titulo)}</div>
    <div class="who">${esc(o.empresa || 'Empresa não informada')}</div>
    <div class="chips">${chips}</div>
    <div class="lab">Aderência</div>
    <div class="fit ${o.aderencia}"><i></i><i></i><i></i></div>
    <p><span class="fitname">${o.aderencia}</span> &nbsp;${WHY[o.aderencia]}</p>
    <p>${esc(o.motivo || 'O agente não escreveu o motivo.')}</p>
    <div class="lab">Remuneração</div>
    ${o.remuneracao ? `<p class="num" style="font-size:16px;line-height:22px">${esc(o.remuneracao)}</p>` : '<div class="box warn">Não informada no que o agente conseguiu ler. Confira no anúncio antes de decidir.</div>'}
    ${miss.length ? `<div class="lab">O que falta saber</div><ul class="miss">${miss.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    <div class="lab">Fonte</div>
    <p>${esc(o.fontes || host)} &nbsp;·&nbsp; <a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a></p>
    <p class="small">ACHADA EM ${when(o.achada)} · ${esc(cur.fonte.toUpperCase())}</p>`;
  const act = (label, cls, fn) => { const b = el('button', cls, label); b.addEventListener('click', fn); does.append(b); return b; };
  act('DESCARTAR', '', () => setState(o, 'descartada'));
  act(o.estado === 'guardada' ? 'GUARDADA' : 'GUARDAR', o.estado === 'guardada' ? 'on' : '', () => setState(o, o.estado === 'guardada' ? 'vista' : 'guardada'));
  const a = el('a', '', 'ABRIR ANÚNCIO ↗'); a.href = o.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; does.append(a);
  if (o.estado === 'processo') act('VER EM ENTREVISTAS →', 'go', () => { location.href = 'entrevistas'; });
  else act('VIRAR PROCESSO →', 'go', () => toProcess(o));
}
async function setState(o, estado) {
  try { cur = await api(url(cur.id) + '/oportunidades', 'PATCH', { link: o.link, estado }); sync(); drawList(); drawBusca(); }
  catch (err) { alert(err.message); }
}
const sync = () => { const i = list.findIndex(b => b.id === cur.id); if (i >= 0) list[i] = cur; };
async function pick(link) {
  sel = link;
  const o = cur.oportunidades.find(k => k.link === link);
  if (o?.estado === 'nova') { try { cur = await api(url(cur.id) + '/oportunidades', 'PATCH', { link, estado: 'vista' }); sync(); drawList(); } catch {} }
  drawBusca();
}
// a Oportunidade vira uma candidatura em Entrevistas, com o que já se sabe preenchido
async function toProcess(o) {
  try {
    const moeda = (o.remuneracao.match(/US\$|USD/i) && 'USD') || (o.remuneracao.match(/R\$|BRL/i) && 'BRL') || (o.remuneracao.match(/€|EUR/i) && 'EUR') || (o.remuneracao.match(/£|GBP/i) && 'GBP') || cur.moeda || '';
    const p = await api('processos', 'POST', { empresa: o.empresa || o.fontes || 'Empresa não informada', vaga: o.titulo.slice(0, 80), pais: o.local, moeda, modalidade: o.modalidade, link: o.link });
    await api(url(cur.id) + '/oportunidades', 'PATCH', { link: o.link, estado: 'processo' });
    location.href = 'entrevistas#' + encodeURIComponent(p.id);
  } catch (err) { alert(err.message); }
}

/* ---------------- rodar a Busca ---------------- */
async function run() {
  if (working || !cur) return;
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('falando');
  statusEl.hidden = false; statusEl.className = 'status'; statusEl.textContent = 'Começando…';
  drawBusca();
  let error = '', done = null;
  try {
    const r = await fetch('/api/' + url(id) + '/rodar', { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).erro);
    await readStream(r, ev => {
      if (ev.tipo === 'passo') statusEl.textContent = (ev.alvo ? `${ev.acao}: ${ev.alvo}` : ev.acao) + '…';
      else if (ev.tipo === 'erro') error = ev.texto;
      else if (ev.tipo === 'fim') done = ev;
    });
  } catch (e) { error = e.message || 'Não consegui falar com o servidor do Aether.'; }
  working = false; prism.speak(false); stage.classList.remove('falando');
  await refresh(id);
  statusEl.className = 'status ok';
  statusEl.textContent = error || (done ? `${done.novas} ${done.novas === 1 ? 'nova' : 'novas'} · ${done.total} na lista · equivalente a US$ ${done.custo.toFixed(2)} da cota` : 'Terminou sem resultado.');
  if (error) statusEl.className = 'status';
}
runBtn.addEventListener('click', run);

/* ---------------- carregar ---------------- */
function open(id) {
  cur = list.find(b => b.id === id) || list[0] || null;
  sel = null;
  if (!working) statusEl.hidden = true;
  stage.classList.toggle('aberto', !!cur);
  drawList();
  if (cur) { history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id)); drawBusca(); }
}
async function refresh(id) {
  try {
    list = (await api('buscas')).buscas;
    $('#conn').textContent = 'CONEXÃO ESTÁVEL';
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    cur = list.find(b => b.id === want) || list[0] || null;
    stage.classList.toggle('aberto', !!cur);
    drawList();
    if (cur) drawBusca(); else { rows = []; rowsEl.innerHTML = ''; }
  } catch { $('#conn').textContent = 'SEM O SERVIDOR'; }
}
await refresh();
// veio do chat: "oportunidades?nova=texto" cria a Busca e já roda
const nova = new URLSearchParams(location.search).get('nova');
if (nova) {
  history.replaceState(null, '', location.pathname);
  try { const b = await api('buscas', 'POST', { consulta: nova }); await refresh(b.id); run(); } catch (err) { alert(err.message); }
}
let quiet = null;
new EventSource('/api/eventos').addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!working) refresh(); }, 500); });
window.aether = { prism, refresh, run, get cur() { return cur; } };
