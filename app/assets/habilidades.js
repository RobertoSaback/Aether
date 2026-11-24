// Aether — a tela de Habilidades: os arquivos de instruções do Agente, as Conexões que cada uma pode usar e os usos recentes.
import { createPrism } from './prism.js';
import { $, el, esc, pad2, MON3, fitStage } from './comum.js';

const stage = $('#stage');
const api = async (path, method = 'GET', body) => {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.erro || 'Falhou.');
  return out;
};
const when = iso => { if (!iso) return ''; const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
let data = { habilidades: [], conexoes: [], usos: [] }, cur = null, minis = [], scale = 1;
fitStage(stage, k => { scale = k; minis.forEach(m => m.resize(k)); });

/* ---------------- esquerda ---------------- */
const plist = $('#plist');
function drawList() {
  minis.forEach(m => m.stop()); minis = [];
  plist.innerHTML = '';
  data.habilidades.forEach((h, i) => {
    const c = el('div', `pcard hcard${cur && h.id === cur.id ? ' on' : ''}`,
      `${i < 8 ? '<canvas></canvas>' : ''}<div class="t">${esc(h.nome)}</div><div class="d">${esc(h.descricao || 'Sem descrição: o agente não sabe quando usar.')}</div>
       <div class="s">${h.usos ? `${h.usos} ${h.usos === 1 ? 'USO' : 'USOS'} · ÚLTIMO EM ${when(h.ultimoUso)}` : 'AINDA NÃO USADA'}${i < 3 ? ' · NA TELA INICIAL' : ''}</div>`);
    c.addEventListener('click', () => open(h.id));
    plist.append(c);
    if (i < 8) {                                                   // o mesmo prisma pequeno da tela inicial
      const m = createPrism({ canvas: $('canvas', c), width: 72, height: 72, center: [36, 36], half: 17, tall: 46, layers: 1, grid: 11, amp: 4, alpha: 0.4, pad: [0, 0], outer: false, weak: 0.5, strong: 0.8, hill: 0.9, speed: 0.8 });
      m.resize(scale); m.select(cur && h.id === cur.id ? [0] : []);
      minis.push(m);
    }
  });
  if (!data.habilidades.length) plist.append(el('div', 'empty', 'Nenhuma habilidade. Crie a primeira acima.'));
}
const form = $('#form');
$('#novo').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.nome.focus(); });
$('#cancelar').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { const { id } = await api('habilidades', 'POST', Object.fromEntries(new FormData(form))); form.reset(); form.hidden = true; await refresh(id); $('#hform').instrucoes.focus(); }
  catch (err) { alert(err.message); }
});

/* ---------------- centro: a Habilidade aberta ---------------- */
const hform = $('#hform'), savedEl = $('#h-saved');
let timer = null, picked = new Set();
function drawMain() {
  const h = cur;
  $('#h-nome').textContent = h.nome.toUpperCase();
  $('#h-usos').textContent = h.usos ? `${h.usos} ${h.usos === 1 ? 'USO' : 'USOS'}` : 'AINDA NÃO USADA';
  $('#h-file').textContent = `Aether/Habilidades/${h.id}`;
  if (!hform.contains(document.activeElement)) { hform.descricao.value = h.descricao; hform.verbos.value = h.verbos.join(', '); hform.instrucoes.value = h.instrucoes; }
  picked = new Set(h.conexoes);
  const box = $('#h-con'); box.innerHTML = '';
  data.conexoes.forEach(c => {
    const b = el('button', picked.has(c.id) ? 'on' : '', esc(c.nome.toUpperCase())); b.type = 'button';
    b.addEventListener('click', () => { picked.has(c.id) ? picked.delete(c.id) : picked.add(c.id); b.classList.toggle('on'); save(); });
    box.append(b);
  });
  drawSide();
}
async function save() {
  clearTimeout(timer); timer = null;
  if (!cur) return;
  savedEl.textContent = 'SALVANDO…';
  try { await api('habilidades/' + encodeURIComponent(cur.id), 'PUT', { descricao: hform.descricao.value, verbos: hform.verbos.value, conexoes: [...picked], instrucoes: hform.instrucoes.value }); savedEl.textContent = 'SALVO NO COFRE'; }
  catch (err) { savedEl.textContent = 'NÃO SALVOU: ' + err.message.toUpperCase(); }
}
hform.addEventListener('input', () => { savedEl.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 900); });
hform.addEventListener('focusout', () => { if (timer) save(); });
hform.addEventListener('submit', e => e.preventDefault());

/* ---------------- direita: Conexões e usos ---------------- */
const detail = $('#detail');
function drawSide() {
  const mine = data.usos.filter(u => u.habilidade === cur.id).slice(0, 6);
  detail.innerHTML = `<div class="lab" style="margin-top:0">Usos recentes de ${esc(cur.nome)}</div>` +
    (mine.length ? mine.map(u => `<div class="box"><span class="small">${when(u.quando)}</span><p style="margin:4px 0 0">${u.notas.length ? u.notas.map(n => esc(n.replace(/\.md$/, '').split('/').pop())).join(' · ') : 'Nenhuma nota tocada nesse trabalho.'}</p></div>`).join('')
      : '<div class="empty">O agente ainda não usou esta habilidade. Ele a usa sozinho quando um pedido no chat combina com a frase “quando usar”. As notas tocadas em cada uso acendem no prisma da tela inicial ao clicar na habilidade.</div>') +
    `<div class="lab">Conexões</div><p>Uma Conexão liga o agente a um serviço de fora do cofre. Nenhuma está ligada: você decide quando ligar cada uma. Até lá, as habilidades trabalham sem elas e avisam quando isso limita a resposta.</p>` +
    data.conexoes.map(c => {
      const users = data.habilidades.filter(h => h.conexoes.includes(c.id)).map(h => h.nome);
      return `<div class="box"><div class="con"><b>${esc(c.nome)}</b><span class="seal${c.estado === 'ligada' ? '' : ' warn'}">${esc(c.estado.toUpperCase())}</span></div>
        <p style="margin:6px 0 4px">${esc(c.para)}</p><p class="small" style="margin:0">EXIGE: ${esc(c.exige.toUpperCase())}${users.length ? ' · USADA POR: ' + esc(users.join(', ').toUpperCase()) : ''}</p></div>`;
    }).join('');
}

/* ---------------- carregar ---------------- */
function open(id) {
  if (timer) save();
  cur = data.habilidades.find(h => h.id === id) || data.habilidades[0] || null;
  savedEl.textContent = '';
  stage.classList.toggle('aberto', !!cur);
  drawList();
  if (cur) { document.activeElement?.blur?.(); history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id)); drawMain(); }
}
async function refresh(id) {
  try {
    data = await api('habilidades');
    $('#conn').textContent = 'CONEXÃO ESTÁVEL';
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    cur = data.habilidades.find(h => h.id === want) || data.habilidades[0] || null;
    stage.classList.toggle('aberto', !!cur);
    drawList();
    if (cur) drawMain();
  } catch { $('#conn').textContent = 'SEM O SERVIDOR'; }
}
await refresh();
let quiet = null;
new EventSource('/api/eventos').addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!timer && !hform.contains(document.activeElement)) refresh(); }, 600); });
window.aether = { refresh, get data() { return data; } };
