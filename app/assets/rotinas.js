// Aether — a tela de Rotinas: o que o Agente faz sozinho, quando rodou, o que produziu e quanto pesou. E as Propostas.
import { createPrism } from './prism.js';
import { $, el, esc, pad2, MON3, fitStage } from './comum.js';
import { drawPropostas } from './propostas.js';

const stage = $('#stage');
stage.classList.add('aberto');
const api = async (path, method = 'GET', body) => {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.erro || 'Falhou.');
  return out;
};
const when = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
const cost = v => 'US$ ' + v.toFixed(2).replace('.', ',');

let data = { rodando: '', rotinas: [], registro: [], propostas: [] }, sel = 0;

/* ---------------- prisma: uma camada por execução, a mais recente em cima ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 452], half: 84, tall: 370, layers: 1, grid: 28, amp: 4.2, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
const shown = () => data.registro.slice(0, 10);
const layerOf = i => shown().length - 1 - i;

/* ---------------- esquerda: as Rotinas ---------------- */
const plist = $('#plist');
function drawList() {
  if (plist.contains(document.activeElement)) return;              // não redesenha por cima de um horário sendo editado
  plist.innerHTML = '';
  data.rotinas.forEach(r => {
    const run = data.rodando === r.id;
    const c = el('div', `pcard rcard${r.ligada ? '' : ' off'}${run ? ' run' : ''}`,
      `<div class="t">${esc(r.nome)}</div><input class="hora" type="time" value="${r.hora}" title="Horário de todo dia">
       <div class="d">${esc(r.oque)}</div>
       <div class="s">${run ? 'RODANDO AGORA…' : !r.ligada ? 'DESLIGADA' : `PRÓXIMA: ${esc(r.proxima.toUpperCase())}${r.ultima ? ' · ÚLTIMA: ' + when(r.ultima) : ''}`}</div>
       <div class="acts2"><button data-a="run"${data.rodando ? ' disabled' : ''}>RODAR AGORA</button><button data-a="toggle">${r.ligada ? 'DESLIGAR' : 'LIGAR'}</button></div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return;
      try {
        if (a === 'toggle') data = await api('rotinas/' + r.id, 'PATCH', { ligada: !r.ligada });
        if (a === 'run') { data = await api(`rotinas/${r.id}/rodar`, 'POST'); prism.speak(true); }
        draw();
      } catch (err) { alert(err.message); }
    });
    $('.hora', c).addEventListener('change', async e => { try { data = await api('rotinas/' + r.id, 'PATCH', { hora: e.target.value }); e.target.blur(); draw(); } catch (err) { alert(err.message); } });
    plist.append(c);
  });
}

/* ---------------- centro: o registro ---------------- */
const rowsEl = $('#rows'), noneEl = $('#r-none');
let rows = [];
function drawLog() {
  const list = shown();
  if (sel >= list.length) sel = 0;
  prism.setCount(Math.max(1, list.length));
  prism.select(list.length ? [layerOf(sel)] : []);
  rowsEl.innerHTML = '';
  rows = list.map((e, i) => {
    const r = el('div', `row${i === sel ? ' on' : ''}${e.resultado === 'nada a fazer' ? ' dim' : ''}`,
      `<span class="t">${esc(e.rotina)}</span><span class="m">${e.resultado === 'erro' ? '<b class="erro">ERRO</b>' : `<b>${esc(e.resultado)}</b>`} · ${when(e.inicio)} · ${e.duracao}s · ${cost(e.custo)}</span>`);
    r.addEventListener('click', () => { sel = i; drawLog(); });
    r.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(r);
    return r;
  });
  stage.classList.toggle('sem-linhas', !list.length);
  noneEl.hidden = !!list.length;
  noneEl.innerHTML = '<b>NENHUMA EXECUÇÃO AINDA</b>As rotinas rodam sozinhas no horário de cada uma. Para ver uma agora, use “Rodar agora” à esquerda.';
  // quanto pesou nos últimos 7 dias
  const semana = data.registro.filter(e => Date.now() - new Date(e.inicio).getTime() < 7 * 864e5);
  $('#r-total').textContent = `7 DIAS: ${semana.length} ${semana.length === 1 ? 'EXECUÇÃO' : 'EXECUÇÕES'} · ${cost(semana.reduce((s, e) => s + e.custo, 0))}`;
  $('#r-sub').textContent = data.rodando ? 'O agente está trabalhando numa rotina agora.' : 'O que o agente fez sozinho, e quanto pesou no uso da sua assinatura.';
  drawSide();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

/* ---------------- direita: Propostas e a execução aberta ---------------- */
const detail = $('#detail');
function drawSide() {
  const e = shown()[sel];
  const pend = data.propostas.filter(p => p.estado === 'pendente').length;
  $('#s-title').textContent = pend ? `${pend} ${pend === 1 ? 'PROPOSTA' : 'PROPOSTAS'} · EXECUÇÃO` : 'EXECUÇÃO';
  detail.innerHTML = `<div class="lab" style="margin-top:0">Propostas esperando você</div><div id="props"></div><div class="lab">Execução selecionada</div><div id="exec"></div><div class="lab">Propostas já decididas</div><div id="old"></div>`;
  drawPropostas($('#props', detail), data.propostas, lista => { data.propostas = lista; drawSide(); });
  $('#exec', detail).innerHTML = e ? `
    <div class="big" style="font-size:15px">${esc(e.rotina)}</div>
    <p class="small">${when(e.inicio)} · ${e.duracao} SEGUNDOS · ${cost(e.custo)} EQUIVALENTES · ${esc(e.resultado.toUpperCase())}</p>
    <div class="box${e.resultado === 'erro' ? ' warn' : ''}">${esc(e.resumo || 'Sem descrição.')}</div>
    ${e.nota ? `<p class="small">RESULTADO NO COFRE: ${esc(e.nota.replace(/\.md$/, ''))}${e.nota === 'Oportunidades' ? ' · <a href="oportunidades">ABRIR OPORTUNIDADES</a>' : e.nota.startsWith('Entrevistas/') ? ' · <a href="entrevistas">ABRIR ENTREVISTAS</a>' : ' · <a href="./">VER NO CHAT DO INÍCIO</a>'}</p>` : ''}` : '<div class="empty">Nenhuma execução selecionada.</div>';
  const old = data.propostas.filter(p => p.estado !== 'pendente').slice(0, 6);
  $('#old', detail).innerHTML = old.length ? old.map(p => `<p>${esc(p.titulo)} <span class="small">· ${esc(p.estado.toUpperCase())} · ${esc(p.alvo.replace(/\.md$/, ''))}</span></p>`).join('') : '<div class="empty">Nenhuma ainda.</div>';
}

/* ---------------- carregar ---------------- */
function draw() { drawList(); drawLog(); prism.speak(!!data.rodando); stage.classList.toggle('falando', !!data.rodando); }
async function refresh() {
  try { data = await api('rotinas'); $('#conn').textContent = 'CONEXÃO ESTÁVEL'; draw(); } catch { $('#conn').textContent = 'SEM O SERVIDOR'; }
}
await refresh();
let quiet = null;
new EventSource('/api/eventos').addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(refresh, 400); });
setInterval(() => { if (data.rodando) refresh(); }, 4000);      // enquanto uma rotina roda, confere se terminou
window.aether = { prism, refresh, get data() { return data; } };
