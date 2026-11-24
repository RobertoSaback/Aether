// Aether — a tela inicial. Os dados vêm do Cofre pelo servidor local (/api); o prisma é o prism.js.
import { createPrism } from './prism.js';

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stage = $('#stage');

/* ---------------- dados ---------------- */
// notes = as Camadas: o índice é a posição no prisma (0 = a mais antiga, embaixo). base = as notas que não couberam.
let notes = [], base = [], dados = null;
const MONTHS = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const MON3 = MONTHS.map(m => m.slice(0, 3));
const pad2 = v => String(v).padStart(2, '0');
const clock = (d = new Date()) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const dayKey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
// o servidor manda a nota como está no Cofre; a tela usa estes nomes
const view = n => { const d = new Date(n.modificada); return { ...n, title: n.titulo, desc: n.resumo, when: d, date: `${pad2(d.getDate())} ${MON3[d.getMonth()]}`, day: dayKey(d) }; };

// as três habilidades ainda são fixas (viram arquivos do Cofre na Fase 5); cada uma acende as notas com a tag de mesmo nome
const SKILLS = [
  { id: 'pesquisa', name: 'PESQUISA', verbs: ['EXPLORAR', 'ANALISAR', 'SINTETIZAR'], top: 77, layers: [] },
  { id: 'escrita', name: 'ESCRITA', verbs: ['PLANEJAR', 'ESTRUTURAR', 'CRIAR'], top: 283, layers: [] },
  { id: 'agenda', name: 'AGENDA', verbs: ['ORGANIZAR', 'PRIORIZAR', 'LEMBRAR'], top: 494, layers: [] },
];

/* ---------------- prisma ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [692, 422], layers: 1,
});

const state = { selected: [], skill: null, hover: -1 };

/* ---------------- habilidades ---------------- */
const skillsEl = $('#skills');
SKILLS.forEach(s => {
  const box = el('div', 'skill', `<canvas></canvas><div class="dots"></div><b>${s.name}</b><small>${s.verbs.join('<br>')}</small>`);
  box.style.top = s.top + 'px';
  skillsEl.append(box);
  s.el = box;
  s.mini = createPrism({
    canvas: $('canvas', box), width: 115, height: 116, center: [57.5, 58],
    half: 27, tall: 74, layers: 1, grid: 13, amp: 6, alpha: 0.34, pad: [0, 0], outer: false, weak: 0.5, strong: 0.78, hill: 0.9, speed: 0.8,
  });
  [[-27, 37, -27], [-27, 37, 27], [27, 37, -27], [-27, -37, 27], [27, -37, -27], [27, -37, 27]].forEach(c => {
    const [x, y] = s.mini.toScreen(...c);
    const d = el('i'); d.style.left = x + 'px'; d.style.top = y + 'px';
    $('.dots', box).append(d);
  });
  box.addEventListener('click', () => select(s.layers, { skill: s.id }));
  box.addEventListener('pointerenter', () => s.mini.hover(0));
  box.addEventListener('pointerleave', () => s.mini.hover(-1));
});

/* ---------------- rótulos de camada ---------------- */
const calloutsEl = $('#callouts');
const calloutHtml = n => `<span class="t">${esc(short(n.title, 22))}<span class="d">${n.date}</span></span>`;
let callouts = [];                                              // até seis camadas com rótulo fixo, espalhadas pela altura
const temp = { i: -1, c: el('div', 'callout temp') };           // o rótulo que aparece na camada sem rótulo fixo
calloutsEl.append(temp.c);
const hasFixed = i => callouts.some(k => k.i === i);
function buildCallouts() {
  callouts.forEach(k => k.c.remove());
  const n = notes.length;
  const picks = [...new Set([0.04, 0.22, 0.48, 0.65, 0.85, 1].map(f => Math.round(f * (n - 1))))].filter(i => i >= 0 && i < n);
  callouts = picks.map(i => {
    const c = el('div', 'callout', calloutHtml(notes[i]));
    c.addEventListener('click', () => select([i]));
    c.addEventListener('pointerenter', () => setHover(i));
    c.addEventListener('pointerleave', () => setHover(-1));
    calloutsEl.append(c);
    return { i, c };
  });
  temp.i = -1;
}
function showTemp() {
  const want = state.hover >= 0 && !hasFixed(state.hover) ? state.hover : (state.selected.find(i => !hasFixed(i)) ?? -1);
  if (want !== temp.i && want >= 0) temp.c.innerHTML = calloutHtml(notes[want]);
  temp.i = want;
  temp.c.classList.toggle('show', want >= 0);
  temp.c.classList.toggle('on', state.selected.includes(want));
}
function placeCallouts() {
  for (const k of [...callouts, temp]) {
    const a = k.i >= 0 && prism.anchor(k.i);
    if (a) { k.c.style.transform = `translate(${a[0] - 2}px, ${a[1]}px)`; k.y = a[1]; }
  }
  // o rótulo temporário não pode cair em cima de um fixo: o texto dele sobe ou desce
  if (temp.i >= 0) {
    let dy = 0;
    for (const k of callouts) { const d = temp.y - k.y; if (Math.abs(d) < 30) dy = d <= 0 ? -30 - d : 30 - d; }
    temp.c.style.setProperty('--dy', dy + 'px');
  }
  requestAnimationFrame(placeCallouts);
}
requestAnimationFrame(placeCallouts);

/* ---------------- seleção (o centro de tudo) ---------------- */
function select(list, { skill = null } = {}) {
  state.selected = [...new Set(list)].filter(i => i >= 0 && i < notes.length);
  state.skill = skill;
  prism.select(state.selected);
  callouts.forEach(k => k.c.classList.toggle('on', state.selected.includes(k.i)));
  document.querySelectorAll('[data-layer]').forEach(n => n.classList.toggle('on', state.selected.includes(+n.dataset.layer)));
  SKILLS.forEach(s => { s.el.classList.toggle('on', s.id === skill); s.mini.select(s.id === skill ? [0] : []); });
  showTemp();
}
function setHover(i) {
  if (i >= notes.length) i = -1;
  state.hover = i;
  prism.hover(i);
  showTemp();
}
const layerOf = id => notes.findIndex(n => n.id === id);
// liga um elemento da tela a uma nota: se ela é uma Camada, acende e seleciona; se está na Base, só fica marcada como tal
function bind(node, id) {
  const i = layerOf(id);
  if (i < 0) { node.classList.add('base'); node.title = 'Esta nota está na base do prisma: não é uma das camadas recentes.'; return node; }
  node.dataset.layer = i;
  node.addEventListener('click', () => select([i]));
  node.addEventListener('pointerenter', () => setHover(i));
  node.addEventListener('pointerleave', () => setHover(-1));
  return node;
}

/* ---------------- o cursor no prisma ---------------- */
let scale = 1;
function fit() {
  scale = Math.min(innerWidth / 1536, innerHeight / 864);
  stage.style.transform = `translate(${(innerWidth - 1536 * scale) / 2}px, ${(innerHeight - 864 * scale) / 2}px) scale(${scale})`;
  prism.resize(scale);
  SKILLS.forEach(s => s.mini.resize(scale));
}
addEventListener('resize', fit); fit();
const local = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };

const hit = $('#hit'), xyz = $('#xyz');
const XYZ0 = 'X: 0.00&nbsp;&nbsp; Y: 0.00&nbsp;&nbsp; Z: 0.00';
const f2 = v => (v < 0 ? '-' : '') + Math.abs(v).toFixed(2);
hit.addEventListener('pointermove', e => {
  const p = local(e);
  const at = notes.length ? prism.locate(...p) : null;
  prism.pointer(...p);
  setHover(at ? at.i : -1);
  hit.style.cursor = at ? 'pointer' : 'default';
  xyz.innerHTML = at ? `X: ${f2(at.x)}&nbsp;&nbsp; Y: ${f2((at.i + 1) / notes.length)}&nbsp;&nbsp; Z: ${f2(at.z)}` : XYZ0;
});
hit.addEventListener('pointerleave', () => { prism.pointer(null); setHover(-1); xyz.innerHTML = XYZ0; });
hit.addEventListener('click', e => { const i = prism.pick(...local(e)); if (i >= 0) select([i]); });

/* ---------------- escala de camadas ---------------- */
function drawAxis() {
  const n = notes.length, axis = $('#axis');
  const y = v => (n > 1 ? 600 - (v - 1) * (444 / (n - 1)) : 378);   // relativo ao painel (topo em 51)
  const step = n > 12 ? 3 : n > 6 ? 2 : 1;
  const labels = new Set([1, n]);
  for (let v = 1 + step; v < n - 1; v += step) labels.add(v);
  axis.innerHTML = '';
  for (let v = 1; v <= n; v++) {
    const t = el('i', labels.has(v) ? 'maj' : ''); t.style.top = y(v) + 'px'; axis.append(t);
    if (labels.has(v)) { const s = el('span', '', v); s.style.top = y(v) + 'px'; axis.append(s); }
  }
}

/* ---------------- notas importantes, projetos, lista ---------------- */
const pinSvg = '<svg class="pin"><use href="#i-pin"/></svg>';
const empty = text => el('div', 'empty', text);
function drawImportant() {
  const box = $('#imp-cards'); box.innerHTML = '';
  const all = [...notes, ...base];
  dados.importantes.forEach(id => {
    const n = all.find(k => k.id === id); if (!n) return;
    const tag = n.prioridade ? n.prioridade.toUpperCase() : '';
    const c = el('div', 'card', `${pinSvg}<div class="t">${esc(n.title)}${tag ? `<span class="tag ${tag === 'ALTA' ? 'alta' : ''}">${tag}</span>` : ''}</div><div class="d">${esc(n.desc)}</div><span class="date">${n.date}</span>`);
    box.append(bind(c, id));
  });
  if (!box.children.length) box.append(empty('Nenhuma nota com prioridade ou fixada.'));
}
function drawProjects() {
  const box = $('#proj-rows'); box.innerHTML = '';
  dados.projetos.slice(0, 3).forEach(p => {
    const r = el('div', 'prow', `<span>${esc(short(p.nome, 22))}</span><div class="bar"><i></i></div><em>${p.pct}%</em>`);
    r.title = p.total ? `${p.feitas} de ${p.total} tarefas` : 'Sem tarefas marcadas na nota';
    box.append(bind(r, p.id));
    requestAnimationFrame(() => requestAnimationFrame(() => { $('i', r).style.width = p.pct + '%'; }));
  });
  if (!box.children.length) box.append(empty('Nenhuma nota com tipo: projeto.'));
}
const listEl = $('#note-list');
function noteRow(n) {
  return bind(el('div', 'note', `<div class="t">${esc(n.title)}</div><div class="d">${esc(n.desc)}</div><span class="date">${n.date}</span>`), n.id);
}
function drawList(fresh) {
  const draft = $('.note.draft', listEl);
  listEl.innerHTML = '';
  if (draft) listEl.append(draft);
  [...notes].reverse().forEach(n => { const r = noteRow(n); if (n.id === fresh) r.classList.add('fresh'); listEl.append(r); });
  base.forEach(n => listEl.append(noteRow(n)));
  if (!notes.length) listEl.append(empty('O cofre está vazio. Crie a primeira nota.'));
}
function drawStats() {
  const kb = dados.bytes / 1024;
  $('#st-layers').textContent = notes.length;
  $('#st-vec').textContent = dados.ligacoes.toLocaleString('pt-BR');
  $('#tt-notes').textContent = dados.total.toLocaleString('pt-BR');
  $('#tt-vol').textContent = kb >= 1024 ? (kb / 1024).toFixed(1).replace('.', ',') + ' MB' : (dados.bytes ? Math.max(1, Math.round(kb)) : 0) + ' KB';
  const d = dados.atualizado && new Date(dados.atualizado);
  $('#tt-upd').innerHTML = d ? `${pad2(d.getDate())} ${MON3[d.getMonth()]} ${d.getFullYear()}&nbsp;&nbsp;${clock(d)}` : '—';
}

/* ---------------- calendário (os pontos são os dias em que alguma nota foi modificada) ---------------- */
const now = new Date();
const TODAY = { d: now.getDate(), m: now.getMonth(), y: now.getFullYear() };
const cal = { m: TODAY.m, y: TODAY.y, sel: { ...TODAY }, days: new Set() };
function drawCal() {
  $('#cal-title').textContent = `${MONTHS[cal.m]} ${cal.y}`;
  const box = $('#cal-days'); box.innerHTML = '';
  const first = new Date(cal.y, cal.m, 1).getDay();
  const count = new Date(cal.y, cal.m + 1, 0).getDate();
  const rows = Math.ceil((first + count) / 7);
  box.style.gridAutoRows = rows > 5 ? '31.5px' : '37.5px';
  for (let k = 0; k < rows * 7; k++) {
    const dt = new Date(cal.y, cal.m, k - first + 1);
    const d = dt.getDate(), m = dt.getMonth(), y = dt.getFullYear(), key = dayKey(dt);
    const c = el('div', 'day', `<b>${d}</b>`);
    c.style.height = rows > 5 ? '31.5px' : '';
    if (m !== cal.m) c.classList.add('out');
    else if (cal.days.has(key)) c.classList.add('dot');
    if (d === cal.sel.d && m === cal.sel.m && y === cal.sel.y) c.classList.add('on');
    c.addEventListener('click', () => {
      cal.sel = { d, m, y };
      if (m !== cal.m) { cal.m = m; cal.y = y; }
      drawCal();
      const found = notes.map((n, i) => (n.day === key ? i : -1)).filter(i => i >= 0);
      if (found.length) select(found.slice(-3));
    });
    box.append(c);
  }
}
const stepMonth = s => { const d = new Date(cal.y, cal.m + s, 1); cal.m = d.getMonth(); cal.y = d.getFullYear(); drawCal(); };
$('#cal-prev').addEventListener('click', () => stepMonth(-1));
$('#cal-next').addEventListener('click', () => stepMonth(1));

/* ---------------- o Cofre na tela ---------------- */
let lastJson = '';
// redesenha tudo o que depende das notas; a seleção acompanha as notas, não as posições
function render(novo, { fresh = null } = {}) {
  const keep = fresh ? [fresh] : state.selected.map(i => notes[i]?.id).filter(Boolean);
  const first = !dados;
  dados = novo;
  notes = novo.camadas.map(view);
  base = novo.base.map(view);
  prism.setCount(notes.length);
  stage.classList.toggle('vazio', !notes.length);
  SKILLS.forEach(s => { s.layers = notes.map((n, i) => (n.tags.includes(s.id) ? i : -1)).filter(i => i >= 0); });
  cal.days = new Set([...notes, ...base].map(n => n.day));
  buildCallouts(); drawAxis(); drawImportant(); drawProjects(); drawList(fresh); drawStats(); drawCal();
  let sel = keep.map(layerOf).filter(i => i >= 0);
  if (!sel.length && first && notes.length) sel = [notes.length - 1];
  select(sel, { skill: sel.length ? state.skill : null });
}
const sync = $('#st-sync');
const setSync = (text, bad = false) => { sync.textContent = text; sync.classList.toggle('bad', bad); };
async function load() {
  try {
    const r = await fetch('/api/estado');
    if (!r.ok) throw new Error((await r.json()).erro);
    const text = await r.text();
    if (text !== lastJson) { lastJson = text; render(JSON.parse(text)); }
    setSync('SINCRONIZADO');
  } catch { setSync('SEM O COFRE', true); }
}
async function createNote(title, body = '') {
  title = title.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!title) return -1;
  title = title[0].toUpperCase() + title.slice(1);
  setSync('SINCRONIZANDO…');
  try {
    const r = await fetch('/api/notas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ titulo: title, texto: body }) });
    const out = await r.json();
    if (!r.ok) throw new Error(out.erro);
    lastJson = JSON.stringify(out.estado);
    render(out.estado, { fresh: out.criada });
    listEl.scrollTop = 0;
    setSync('SINCRONIZADO');
    return layerOf(out.criada);
  } catch (e) { setSync('NÃO SALVOU', true); return -1; }
}
$('#new-note').addEventListener('click', () => {
  if ($('.note.draft')) return $('.note.draft input').focus();
  const d = el('div', 'note draft', '<input placeholder="Título da nota" maxlength="80"><div class="d">Enter cria a nota no cofre · Esc cancela</div>');
  listEl.prepend(d); listEl.scrollTop = 0;
  const input = $('input', d);
  input.focus();
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const t = input.value; d.remove(); createNote(t); }
    if (e.key === 'Escape') d.remove();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (d.isConnected && !input.value.trim()) d.remove(); }, 150));
});

// o servidor avisa quando o Cofre muda por fora (uma nota editada no Obsidian, por exemplo)
function listen() {
  const es = new EventSource('/api/eventos');
  es.addEventListener('mudou', load);
  es.onopen = load;
  es.onerror = () => setSync('SEM O COFRE', true);
}

/* ---------------- chat: o Agente de verdade (o Claude Code local, pelo servidor) ---------------- */
const msgs = $('#msgs'), chatInput = $('#chat-input'), modelEl = $('#chat-model');
const chat = { busy: false, model: 'sonnet', models: ['sonnet'], abort: null };
const byTitle = t => { const k = plain(t.trim()); return [...notes, ...base].find(n => plain(n.title) === k || plain(n.id.replace(/\.md$/, '').split('/').pop()) === k); };
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// o Markdown que o Agente usa: negrito, código, links, [[notas]] e listas
function inline(t) {
  return esc(t)
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => { const n = byTitle(a); return n ? `<mark data-go="${esc(n.id)}">${b || a}</mark>` : `<i>${b || a}</i>`; })
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>').replace(/(^|[\s(])_([^_\s][^_]*)_(?=$|[\s.,;:)!?])/g, '$1<em>$2</em>');
}
function md(text) {
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const l = raw.trim();
    const ul = l.match(/^[-*•]\s+(.*)$/), ol = l.match(/^\d+[.)]\s+(.*)$/), h = l.match(/^#{1,6}\s+(.*)$/);
    if (ul || ol) { const kind = ul ? 'ul' : 'ol'; if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; } out.push(`<li>${inline((ul || ol)[1])}</li>`); continue; }
    close();
    if (!l) continue;
    out.push(h ? `<p><b>${inline(h[1])}</b></p>` : `<p>${inline(l)}</p>`);
  }
  close();
  return out.join('');
}
function fill(m, html, time) {
  m.innerHTML = `${html}${time ? `<time>${time}</time>` : ''}`;
  m.querySelectorAll('mark[data-go]').forEach(k => k.addEventListener('click', () => { const i = layerOf(k.dataset.go); if (i >= 0) select([i]); }));
}
function say(who, html, time = clock()) {
  const m = el('div', `msg ${who}`);
  fill(m, html, time);
  msgs.append(m);
  msgs.scrollTop = msgs.scrollHeight;
  return m;
}
const greet = () => say('ai', '<p>Sou o agente do Aether. Leio e escrevo nas notas do seu cofre e pesquiso na web. O que você quer fazer?</p>', '');
function setModel(m) {
  chat.model = chat.models.includes(m) ? m : chat.models[0];
  modelEl.textContent = chat.model.toUpperCase();
  try { localStorage.setItem('aether-modelo', chat.model); } catch {}
}
modelEl.addEventListener('click', () => { if (!chat.busy) setModel(chat.models[(chat.models.indexOf(chat.model) + 1) % chat.models.length]); });
async function loadChat() {
  try {
    const c = await (await fetch('/api/conversa')).json();
    chat.models = c.modelos;
    let saved = null; try { saved = localStorage.getItem('aether-modelo'); } catch {}
    setModel(saved || c.modelo);
    msgs.innerHTML = '';
    c.mensagens.forEach(m => say(m.quem, m.quem === 'me' ? `<p>${esc(m.texto).replace(/\n/g, '<br>')}</p>` : md(m.texto), m.hora));
    msgs.querySelectorAll('.msg').forEach(m => { m.style.animation = 'none'; });
    if (!c.mensagens.length) greet();
  } catch { say('ai', '<p>Não consegui falar com o servidor do Aether.</p>', ''); }
}
function setBusy(on) {
  chat.busy = on;
  prism.speak(on);                                                   // o prisma inteiro pulsa enquanto o Agente trabalha
  stage.classList.toggle('falando', on);
  chatInput.placeholder = on ? 'O agente está respondendo… (Esc interrompe)' : 'Digite sua mensagem...';
}
async function ask(text) {
  if (chat.busy) return;
  say('me', `<p>${esc(text).replace(/\n/g, '<br>')}</p>`);
  const bubble = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
  msgs.append(bubble); msgs.scrollTop = msgs.scrollHeight;
  const cited = [];                                                  // ids das notas que o Agente leu, escreveu ou citou
  const light = () => { const l = cited.map(layerOf).filter(i => i >= 0).slice(-4); if (l.length) select(l); };
  let reply = '', step = '', error = '', done = null;
  const paint = () => {
    bubble.classList.toggle('typing', !reply);
    if (reply) fill(bubble, md(reply) + (step ? `<small class="step">${esc(step)}…</small>` : ''));
    else if (step) bubble.innerHTML = `<small class="step">${esc(step)}…</small>`;
    msgs.scrollTop = msgs.scrollHeight;
  };
  setBusy(true);
  chat.abort = new AbortController();
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ texto: text, modelo: chat.model }), signal: chat.abort.signal });
    if (!r.ok) throw new Error((await r.json()).erro);
    const reader = r.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.tipo === 'texto') { reply += ev.delta; step = ''; }
        else if (ev.tipo === 'passo') {
          const n = ev.nota && [...notes, ...base].find(k => k.id === ev.nota);
          step = n ? `${ev.acao} ${n.title}` : ev.acao;
          if (ev.nota) { cited.push(ev.nota); light(); }
        }
        else if (ev.tipo === 'fim') done = ev;
        else if (ev.tipo === 'erro') error = ev.texto;
        paint();
      }
    }
  } catch (e) { error = e.name === 'AbortError' ? 'Resposta interrompida.' : (e.message || 'Não consegui falar com o servidor do Aether.'); }
  chat.abort = null;
  await load();                                                      // o Agente pode ter criado ou mudado notas
  step = '';
  bubble.classList.remove('typing');
  fill(bubble, (reply ? md(reply) : '') + (error ? `<p class="err">${esc(error)}</p>` : ''), done?.hora || clock());
  if (done) bubble.title = `Modelo ${chat.model} · equivalente a US$ ${done.custo.toFixed(3)} da cota da assinatura`;
  bubble.querySelectorAll('mark[data-go]').forEach(k => cited.push(k.dataset.go));
  light();
  setBusy(false);
  msgs.scrollTop = msgs.scrollHeight;
  chatInput.focus();
}
$('#chat-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || chat.busy) return;
  chatInput.value = '';
  ask(text);
});
addEventListener('keydown', e => { if (e.key === 'Escape' && chat.abort) chat.abort.abort(); });
$('#chat-clear').addEventListener('click', async () => {
  if (chat.busy) return;
  await fetch('/api/conversa/nova', { method: 'POST' });
  loadChat();
});

/* ---------------- menu (ainda sem telas próprias: só troca a habilidade ativa) ---------------- */
const NAV = { PENSAR: 'pesquisa', ORGANIZAR: 'agenda', CRIAR: 'escrita' };
document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => {
  document.querySelectorAll('.nav a').forEach(b => b.classList.toggle('on', b === a));
  const s = SKILLS.find(k => k.id === NAV[a.textContent]);
  if (s) select(s.layers, { skill: s.id }); else if (notes.length) select([notes.length - 1]);
}));

drawCal();
await load();
listen();
loadChat();
window.aether = { prism, select, createNote, load, ask, get notes() { return notes; }, get dados() { return dados; } };
