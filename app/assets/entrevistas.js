// Aether — a tela de Entrevistas: Processos à esquerda, o Processo aberto no centro (as Etapas são as camadas do prisma) e o Dossiê à direita.
import { createPrism } from './prism.js';
import { $, el, esc, pad2, MON3, fitStage, md, readStream } from './comum.js';

const stage = $('#stage');
const api = async (path, method = 'GET', body) => {
  const r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
  const out = await r.json();
  if (!r.ok) throw new Error(out.erro || 'Falhou.');
  return out;
};
const url = id => 'processos/' + encodeURIComponent(id);

let list = [], cur = null, opts = { desfechos: [], modalidades: [], padrao: [] };
let working = false;                                            // o Agente está montando um Dossiê

/* ---------------- prisma: uma camada por Etapa, a primeira embaixo ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [506, 356], half: 76, tall: 250, layers: 1, grid: 26, amp: 4.2, spread: 7, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));

/* ---------------- datas ---------------- */
// "2026-11-27 14:00" → "27 NOV · 14:00"
const showDate = q => { if (!q) return ''; const [d, h] = q.split(' '); const [, m, day] = d.split('-'); return `${day} ${MON3[+m - 1]}${h ? ' · ' + h : ''}`; };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
function daysTo(q) { const a = new Date(q.slice(0, 10) + 'T00:00'), b = new Date(today() + 'T00:00'); return Math.round((a - b) / 864e5); }
const near = q => { const n = daysTo(q); return n < 0 ? 'passou' : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : `em ${n} dias`; };

/* ---------------- lista de Processos ---------------- */
const plist = $('#plist');
function stateOf(p) {
  if (p.desfecho) return p.desfecho.toUpperCase();
  if (p.atual < 0) return 'ETAPAS CONCLUÍDAS';
  return `ETAPA ${p.atual + 1} DE ${p.etapas.length} · ${p.etapas[p.atual].nome.toUpperCase()}`;
}
function drawList() {
  plist.innerHTML = '';
  list.forEach(p => {
    const next = !p.desfecho && p.atual >= 0 ? p.etapas[p.atual].quando : '';
    const dots = p.etapas.map((e, i) => `<i class="${e.feita ? 'done' : i === p.atual && !p.desfecho ? 'now' : ''}"></i>`).join('');
    const c = el('div', `pcard${p.desfecho ? ' ended' : ''}${cur && p.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(p.empresa)}</div><div class="d">${esc(p.vaga || 'Vaga não informada')}</div>
       <div class="s">${esc(stateOf(p))}</div><div class="dots">${dots}</div>${next ? `<span class="date">${showDate(next)}<em>${near(next)}</em></span>` : ''}`);
    c.addEventListener('click', () => open(p.id));
    plist.append(c);
  });
  if (!list.length) plist.append(el('div', 'empty', 'Nenhum processo. Crie o primeiro acima.'));
  stage.classList.toggle('sem', !list.length);
}

/* ---------------- novo Processo ---------------- */
const form = $('#form');
$('#novo').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.empresa.focus(); });
$('#cancelar').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const p = await api('processos', 'POST', Object.fromEntries(new FormData(form)));
    form.reset(); form.hidden = true;
    await refresh(p.id);
  } catch (err) { alert(err.message); }
});

/* ---------------- o Processo aberto ---------------- */
const stepsEl = $('#steps'), notesEl = $('#p-notes'), savedEl = $('#p-saved');
let rows = [];
async function save(change) {
  try { cur = await api(url(cur.id), 'PATCH', change); const i = list.findIndex(p => p.id === cur.id); if (i >= 0) list[i] = cur; drawList(); return true; }
  catch (err) { alert(err.message); return false; }
}
const saveSteps = async etapas => { if (await save({ etapas })) drawProc(); };
// "a etapa atual é a i": tudo antes fica feito, ela e as seguintes ficam por fazer
const setCurrent = i => saveSteps(cur.etapas.map((e, k) => ({ ...e, feita: k < i })));

function drawProc() {
  const p = cur;
  $('#p-empresa').textContent = p.empresa.toUpperCase();
  $('#p-vaga').textContent = (p.vaga || 'VAGA NÃO INFORMADA').toUpperCase();
  const st = $('#p-state'); st.textContent = stateOf(p); st.className = 'state' + (p.desfecho ? ' ended ' + (p.desfecho === 'contratado' ? 'win' : '') : '');

  // país, moeda, modalidade e link: campos que parecem texto e salvam ao sair
  const meta = $('#p-meta'); meta.innerHTML = '';
  const field = (key, ph, w, list) => {
    const i = el('input'); i.value = p[key]; i.placeholder = ph; i.style.width = w + 'px'; if (list) i.setAttribute('list', list);
    i.addEventListener('change', () => save({ [key]: i.value }).then(drawProc));
    return i;
  };
  const mod = el('select'); mod.innerHTML = '<option value="">MODALIDADE</option>' + opts.modalidades.map(m => `<option${m === p.modalidade ? ' selected' : ''}>${m}</option>`).join('');
  mod.addEventListener('change', () => save({ modalidade: mod.value }).then(drawProc));
  meta.append(field('pais', 'PAÍS', 96, 'paises'), field('moeda', 'MOEDA', 48, 'moedas'), mod, field('link', 'LINK DO ANÚNCIO', 190));
  if (p.link) { const a = el('a', 'go', 'ABRIR ↗'); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; meta.append(a); }

  // as Etapas: uma linha por camada do prisma
  prism.setCount(p.etapas.length);
  prism.select(!p.desfecho && p.atual >= 0 ? [p.atual] : []);
  stepsEl.innerHTML = '';
  rows = p.etapas.map((e, i) => {
    const now = i === p.atual && !p.desfecho;
    const r = el('div', `step${e.feita ? ' done' : ''}${now ? ' now' : ''}`,
      `<span class="n">${i + 1}</span><span class="t" title="Clique para tornar esta a etapa atual; duplo clique para renomear">${esc(e.nome)}</span>
       <button class="when${e.quando ? ' set' : ''}" title="Data e hora da etapa">${e.quando ? showDate(e.quando) : '+ DATA'}</button>
       <input type="datetime-local" tabindex="-1" value="${e.quando ? (e.quando.length > 10 ? e.quando.replace(' ', 'T') : e.quando + 'T09:00') : ''}">
       <span class="tools"><button data-a="up" title="Mover para depois">↑</button><button data-a="down" title="Mover para antes">↓</button><button data-a="del" title="Tirar esta etapa">×</button></span>`);
    const name = $('.t', r), picker = $('input', r);
    name.addEventListener('click', () => { if (!name.isContentEditable) setCurrent(i); });
    name.addEventListener('dblclick', () => { name.contentEditable = 'plaintext-only'; name.focus(); document.getSelection().selectAllChildren(name); });
    name.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); name.blur(); } if (ev.key === 'Escape') { name.textContent = e.nome; name.blur(); } });
    name.addEventListener('blur', () => {
      if (!name.isContentEditable) return;
      name.contentEditable = 'false';
      const v = name.textContent.trim();
      if (v && v !== e.nome) saveSteps(p.etapas.map((s, k) => (k === i ? { ...s, nome: v } : s))); else name.textContent = e.nome;
    });
    $('.when', r).addEventListener('click', () => { try { picker.showPicker(); } catch { picker.focus(); } });
    picker.addEventListener('change', () => saveSteps(p.etapas.map((s, k) => (k === i ? { ...s, quando: picker.value.replace('T', ' ') } : s))));
    $('.tools', r).addEventListener('click', ev => {
      const a = ev.target.dataset.a; if (!a) return;
      const etapas = p.etapas.map(s => ({ ...s }));
      if (a === 'del') etapas.splice(i, 1);
      else { const j = a === 'up' ? i + 1 : i - 1; if (j < 0 || j >= etapas.length) return; [etapas[i], etapas[j]] = [etapas[j], etapas[i]]; }
      saveSteps(etapas);
    });
    r.addEventListener('pointerenter', () => prism.hover(i));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    stepsEl.append(r);
    return r;
  });

  // ações
  const acts = $('#p-acts'); acts.innerHTML = '';
  if (!p.desfecho && p.atual >= 0) {
    const b = el('button', 'solid', `CONCLUIR ${esc(p.etapas[p.atual].nome.toUpperCase())}`);
    b.addEventListener('click', () => setCurrent(p.atual + 1));
    acts.append(b);
  }
  if (!p.desfecho) {
    const add = el('input'); add.placeholder = '+ NOVA ETAPA'; add.maxLength = 60;
    add.addEventListener('keydown', ev => { if (ev.key === 'Enter' && add.value.trim()) saveSteps([...p.etapas, { nome: add.value.trim(), feita: false, quando: '' }]); });
    acts.append(add);
  }
  const ends = $('#p-ends'); ends.innerHTML = '<span>DESFECHO</span>';
  opts.desfechos.forEach(d => {
    const b = el('button', p.desfecho === d ? 'on' : '', d.toUpperCase());
    b.addEventListener('click', () => save({ desfecho: p.desfecho === d ? '' : d }).then(drawProc));   // clicar de novo reabre o processo
    ends.append(b);
  });

  if (document.activeElement !== notesEl) notesEl.value = p.anotacoes;
  drawDossie();
}
// as linhas das Etapas seguem as camadas do prisma, que ondulam
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(i); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

// anotações: salvam sozinhas um instante depois de parar de digitar
let noteTimer = null;
const flushNotes = async () => {
  clearTimeout(noteTimer); noteTimer = null;
  if (!cur || notesEl.value === cur.anotacoes) return;
  savedEl.textContent = 'SALVANDO…';
  savedEl.textContent = (await save({ anotacoes: notesEl.value })) ? 'SALVO NO COFRE' : 'NÃO SALVOU';
};
notesEl.addEventListener('input', () => { savedEl.textContent = ''; clearTimeout(noteTimer); noteTimer = setTimeout(flushNotes, 900); });
notesEl.addEventListener('blur', flushNotes);

/* ---------------- Dossiê ---------------- */
const doc = $('#d-doc'), work = $('#d-work'), goBtn = $('#d-go');
function drawDossie() {
  const p = cur;
  goBtn.textContent = working ? 'MONTANDO…' : p.dossie ? 'ATUALIZAR' : 'MONTAR DOSSIÊ';
  goBtn.disabled = working;
  const d = p.dossieEm && new Date(p.dossieEm);
  $('#d-when').textContent = d ? `ATUALIZADO EM ${pad2(d.getDate())} ${MON3[d.getMonth()]} ${d.getFullYear()} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : 'AINDA NÃO MONTADO';
  if (p.dossie) doc.innerHTML = md(p.dossie.replace(/^# .*\n+/, ''));
  else doc.innerHTML = `<div class="empty">O Dossiê é o material de preparo deste processo: o que a empresa faz, artigos e notícias, faixa salarial com fonte, perguntas prováveis para a etapa atual e o que perguntar.<br><br>O agente pesquisa na web, cruza com as suas notas e grava o resultado no cofre. Costuma levar de um a três minutos e gasta cota da sua assinatura.</div>`;
}
goBtn.addEventListener('click', async () => {
  if (working || !cur) return;
  await flushNotes();
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('falando');
  work.hidden = false; work.innerHTML = '<small>COMEÇANDO…</small>';
  drawDossie();
  let said = '', step = '', error = '', cost = 0;
  const paint = () => { work.innerHTML = `<small>${esc(step || 'pensando')}…</small>${said ? md(said) : ''}`; };
  try {
    const r = await fetch('/api/' + url(id) + '/dossie', { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).erro);
    await readStream(r, ev => {
      if (ev.tipo === 'texto') said += ev.delta;
      else if (ev.tipo === 'passo') step = ev.alvo ? `${ev.acao}: ${ev.alvo}` : ev.nota ? `${ev.acao} ${ev.nota.split('/').pop().replace(/\.md$/, '')}` : ev.acao;
      else if (ev.tipo === 'erro') error = ev.texto;
      else if (ev.tipo === 'fim') cost = ev.custo;
      paint();
    });
  } catch (e) { error = e.message || 'Não consegui falar com o servidor do Aether.'; }
  working = false; prism.speak(false); stage.classList.remove('falando');
  await refresh(cur?.id);
  if (cur?.id === id) {
    work.innerHTML = error ? `<p class="err">${esc(error)}</p>` : `<small class="ok">PRONTO · EQUIVALENTE A US$ ${cost.toFixed(2)} DA COTA</small>${md(said)}`;
    if (!error && !cur.dossie) work.innerHTML += '<p class="err">O agente terminou, mas não gravou o arquivo do Dossiê.</p>';
  }
});

/* ---------------- carregar ---------------- */
async function open(id) {
  if (noteTimer) await flushNotes();
  cur = list.find(p => p.id === id) || list[0] || null;
  stage.classList.toggle('aberto', !!cur);
  if (!working) { work.hidden = true; work.innerHTML = ''; }
  savedEl.textContent = '';
  drawList();
  if (cur) { history.replaceState(null, '', '#' + encodeURIComponent(cur.id)); drawProc(); }
  else { rows = []; stepsEl.innerHTML = ''; prism.setCount(1); prism.select([]); }
}
async function refresh(id) {
  try {
    const out = await api('processos');
    opts = out; list = out.processos;
    $('#conn').textContent = 'CONEXÃO ESTÁVEL';
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    const editing = document.activeElement?.closest?.('#steps, #p-meta, #p-acts');   // não redesenha por cima do que está sendo digitado
    cur = list.find(p => p.id === want) || list[0] || null;
    stage.classList.toggle('aberto', !!cur);
    drawList();
    if (cur && !editing) drawProc();
    if (!cur) { rows = []; stepsEl.innerHTML = ''; prism.setCount(1); prism.select([]); }
  } catch { $('#conn').textContent = 'SEM O SERVIDOR'; }
}
await refresh();
// o Cofre mudou por fora (o Obsidian, o chat, o Agente): recarrega
let quiet = null;
const es = new EventSource('/api/eventos');
es.addEventListener('mudou', () => { clearTimeout(quiet); quiet = setTimeout(() => { if (!noteTimer) refresh(); }, 400); });
window.aether = { prism, refresh, get cur() { return cur; } };
