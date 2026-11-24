// Aether — o dashboard vivo. Tudo o que se mexe é código: o prisma (prism.js) e as interações daqui.
import { createPrism } from './prism.js';

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const stage = $('#stage');

/* ---------------- dados ---------------- */
// uma nota = uma camada; o índice é a posição no prisma (0 = base, a mais antiga)
const N = (title, date, desc, skill) => ({ title, date, desc, skill });
const notes = [
  N('Ideias soltas', '02 MAR', 'Fragmentos para revisitar depois.', 'escrita'),
  N('Projetos futuros', '03 ABR', 'O que pode virar projeto no próximo ano.', 'agenda'),
  N('Memórias e insights', '04 MAR', 'Coisas que eu não quero esquecer.', 'escrita'),
  N('Rascunhos de projetos', '09 MAR', 'Primeiras versões e esboços.', 'escrita'),
  N('Experimentos de IA', '12 MAR', 'Testes com modelos e prompts.', 'pesquisa'),
  N('Referências visuais', '05 ABR', 'Coleção de interfaces e diagramas.', 'pesquisa'),
  N('Inspirações', '18 MAR', 'Artistas, estúdios e trabalhos de referência.', 'pesquisa'),
  N('Ferramentas e workflows', '03 ABR', 'Avaliar novas ferramentas de IA.', 'pesquisa'),
  N('Aprendizados da semana', '23 MAR', 'O que funcionou e o que não funcionou.', 'escrita'),
  N('Metas de longo prazo', '05 ABR', 'Onde quero estar em 5 anos?', 'agenda'),
  N('Estratégia de conteúdo', '27 MAR', 'Temas e formatos para publicar.', 'escrita'),
  N('Leitura: sistemas complexos', '10 ABR', 'Notas sobre emergência e redes.', 'pesquisa'),
  N('Notas de criação', '29 MAR', 'Processo criativo, passo a passo.', 'escrita'),
  N('Sistema de notas', '08 ABR', 'Tipos, tags e conexões entre ideias.', 'agenda'),
  N('Organização do estúdio', '01 ABR', 'Pastas, arquivos e rotinas.', 'agenda'),
  N('Planejamento Q2', '16 ABR', 'Revisar metas e definir próximos passos do Aether.', 'escrita'),
  N('Organizar portfólio', '10 ABR', 'Selecionar projetos e atualizar descrições.', 'agenda'),
  N('Hábitos e rotina', '06 ABR', 'Manhãs, blocos de foco e descanso.', 'agenda'),
  N('Leitura: Naval Ravikant', '12 ABR', 'Resumo dos principais aprendizados.', 'pesquisa'),
  N('Mapa de contatos', '09 ABR', 'Quem procurar para cada assunto.', 'agenda'),
  N('Pesquisa sobre IA', '12 ABR', 'Agentes, memória e ferramentas.', 'pesquisa'),
  N('Aprendizados de hoje', '15 ABR', 'Disciplina é liberdade no longo prazo.', 'escrita'),
  N('Reflexões sobre foco', '16 ABR', 'Disciplina é liberdade no longo prazo.', 'escrita'),
  N('Ideias para o estúdio', '14 ABR', 'Explorar referências visuais e direções criativas.', 'escrita'),
];
const LIST_ORDER = [22, 15, 23, 18, 16, 13, 9, 7];          // a ordem da imagem; o resto vem depois
const CALLOUTS = [23, 20, 15, 11, 5, 1];                     // as camadas com rótulo fixo
const IMPORTANT = [[15, 'ALTA'], [23, ''], [18, 'MÉDIA'], [16, '']];
const SKILLS = [
  { id: 'pesquisa', name: 'PESQUISA', verbs: ['EXPLORAR', 'ANALISAR', 'SINTETIZAR'], top: 77, layers: [20, 11] },
  { id: 'escrita', name: 'ESCRITA', verbs: ['PLANEJAR', 'ESTRUTURAR', 'CRIAR'], top: 283, layers: [15] },
  { id: 'agenda', name: 'AGENDA', verbs: ['ORGANIZAR', 'PRIORIZAR', 'LEMBRAR'], top: 494, layers: [16, 9] },
];
const PROJECTS = [['Aether', 62], ['Portfólio', 38], ['Estúdio', 81]];
const TODAY = { d: 16, m: 3, y: 2025 };
const MONTHS = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
const MON3 = MONTHS.map(m => m.slice(0, 3));

/* ---------------- prisma ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [692, 422], layers: notes.length,
});

const state = { selected: [15], skill: 'escrita', hover: -1 };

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
const calloutHtml = n => `<span class="t">${esc(n.title).replace(': sistemas ', ': sistemas<br>')}<span class="d">${n.date}</span></span>`;
const callouts = CALLOUTS.map(i => {
  const c = el('div', 'callout', calloutHtml(notes[i]));
  c.addEventListener('click', () => select([i]));
  c.addEventListener('pointerenter', () => setHover(i));
  c.addEventListener('pointerleave', () => setHover(-1));
  calloutsEl.append(c);
  return { i, c };
});
const temp = { i: -1, c: el('div', 'callout temp') };          // o rótulo que aparece na camada sem rótulo fixo
calloutsEl.append(temp.c);
function showTemp() {
  const fixed = i => CALLOUTS.includes(i);
  const want = state.hover >= 0 && !fixed(state.hover) ? state.hover : (state.selected.find(i => !fixed(i)) ?? -1);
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
  state.hover = i;
  prism.hover(i);
  showTemp();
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
const f2 = v => (v < 0 ? '-' : '') + Math.abs(v).toFixed(2);
hit.addEventListener('pointermove', e => {
  const p = local(e);
  const at = prism.locate(...p);
  prism.pointer(...p);
  setHover(at ? at.i : -1);
  hit.style.cursor = at ? 'pointer' : 'default';
  xyz.innerHTML = at ? `X: ${f2(at.x)}&nbsp;&nbsp; Y: ${f2((at.i + 1) / notes.length)}&nbsp;&nbsp; Z: ${f2(at.z)}` : 'X: 0.00&nbsp;&nbsp; Y: 0.00&nbsp;&nbsp; Z: 0.00';
});
hit.addEventListener('pointerleave', () => { prism.pointer(null); setHover(-1); xyz.innerHTML = 'X: 0.00&nbsp;&nbsp; Y: 0.00&nbsp;&nbsp; Z: 0.00'; });
hit.addEventListener('click', e => { const i = prism.pick(...local(e)); if (i >= 0) select([i]); });

/* ---------------- escala de camadas ---------------- */
function drawAxis() {
  const n = notes.length, axis = $('#axis');
  const y = v => 600 - (v - 1) * (444 / (n - 1));              // relativo ao painel (topo em 51)
  const labels = new Set([1, n]);
  for (let v = 3; v < n - 1; v += 3) labels.add(v);
  axis.innerHTML = '';
  for (let v = 1; v <= n; v++) {
    const t = el('i', labels.has(v) ? 'maj' : ''); t.style.top = y(v) + 'px'; axis.append(t);
    if (labels.has(v)) { const s = el('span', '', v); s.style.top = y(v) + 'px'; axis.append(s); }
  }
}
drawAxis();

/* ---------------- notas importantes e projetos ---------------- */
const pinSvg = '<svg class="pin"><use href="#i-pin"/></svg>';
IMPORTANT.forEach(([i, tag]) => {
  const n = notes[i];
  const c = el('div', 'card', `${pinSvg}<div class="t">${esc(n.title)}${tag ? `<span class="tag ${tag === 'ALTA' ? 'alta' : ''}">${tag}</span>` : ''}</div><div class="d">${esc(n.desc)}</div><span class="date">${n.date}</span>`);
  c.dataset.layer = i;
  c.addEventListener('click', () => select([i]));
  c.addEventListener('pointerenter', () => setHover(i));
  c.addEventListener('pointerleave', () => setHover(-1));
  $('#imp-cards').append(c);
});
PROJECTS.forEach(([name, pct]) => {
  const r = el('div', 'prow', `<span>${name}</span><div class="bar"><i></i></div><em>${pct}%</em>`);
  $('#proj-rows').append(r);
  setTimeout(() => { $('i', r).style.width = pct + '%'; }, 250);
});

/* ---------------- lista de notas ---------------- */
const listEl = $('#note-list');
function noteRow(i) {
  const n = notes[i];
  const r = el('div', 'note', `<div class="t">${esc(n.title)}</div><div class="d">${esc(n.desc)}</div><span class="date">${n.date}</span>`);
  r.dataset.layer = i;
  r.addEventListener('click', () => select([i]));
  r.addEventListener('pointerenter', () => setHover(i));
  r.addEventListener('pointerleave', () => setHover(-1));
  return r;
}
[...LIST_ORDER, ...notes.map((_, i) => i).filter(i => !LIST_ORDER.includes(i)).reverse()].forEach(i => listEl.append(noteRow(i)));

const pad2 = v => String(v).padStart(2, '0');
const clock = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
let vectors = 1248, volume = 1.2;
function createNote(title, desc = 'Nota criada agora.') {
  title = title.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!title) return -1;
  title = title[0].toUpperCase() + title.slice(1);
  notes.push(N(title, `${pad2(TODAY.d)} ${MON3[TODAY.m]}`, desc, state.skill || 'escrita'));
  const i = prism.addLayer();
  const sk = SKILLS.find(s => s.id === notes[i].skill); if (sk && state.skill) sk.layers.push(i);
  const row = noteRow(i); row.classList.add('fresh');
  listEl.prepend(row); listEl.scrollTop = 0;
  vectors += 52; volume += 0.05;
  $('#st-layers').textContent = notes.length; $('#tt-notes').textContent = notes.length;
  $('#st-vec').textContent = vectors.toLocaleString('pt-BR');
  $('#tt-vol').textContent = volume.toFixed(2).replace(/0$/, '') + ' MB';
  $('#tt-upd').innerHTML = `${pad2(TODAY.d)} ${MON3[TODAY.m]} ${TODAY.y}&nbsp;&nbsp;${clock()}`;
  const sync = $('#st-sync'); sync.textContent = 'SINCRONIZANDO…'; setTimeout(() => { sync.textContent = 'SINCRONIZADO'; }, 1400);
  drawAxis();
  select([i], { skill: state.skill });
  return i;
}
$('#new-note').addEventListener('click', () => {
  if ($('.note.draft')) return $('.note.draft input').focus();
  const d = el('div', 'note draft', '<input placeholder="Título da nota" maxlength="60"><div class="d">Enter cria a camada · Esc cancela</div>');
  listEl.prepend(d); listEl.scrollTop = 0;
  const input = $('input', d);
  input.focus();
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const t = input.value; d.remove(); createNote(t); }
    if (e.key === 'Escape') d.remove();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (d.isConnected && !input.value.trim()) d.remove(); }, 150));
});

/* ---------------- calendário ---------------- */
const cal = { m: TODAY.m, y: TODAY.y, sel: { ...TODAY } };
const APRIL_DOTS = new Set([1, 3, 5, 7, 8, 10, 11, 14, 15, 17, 18, 21, 23, 25, 26, 28]);
const hasDot = (d, m, y) => (m === 3 && y === 2025 ? APRIL_DOTS.has(d) : (d * 7 + m * 3 + y) % 5 < 2);
function drawCal() {
  $('#cal-title').textContent = `${MONTHS[cal.m]} ${cal.y}`;
  const box = $('#cal-days'); box.innerHTML = '';
  const first = new Date(cal.y, cal.m, 1).getDay();
  const count = new Date(cal.y, cal.m + 1, 0).getDate();
  const rows = Math.ceil((first + count) / 7);
  box.style.gridAutoRows = rows > 5 ? '31.5px' : '37.5px';
  for (let k = 0; k < rows * 7; k++) {
    const dt = new Date(cal.y, cal.m, k - first + 1);
    const d = dt.getDate(), m = dt.getMonth(), y = dt.getFullYear();
    const c = el('div', 'day', `<b>${d}</b>`);
    c.style.height = rows > 5 ? '31.5px' : '';
    if (m !== cal.m) c.classList.add('out');
    else if (hasDot(d, m, y)) c.classList.add('dot');
    if (d === cal.sel.d && m === cal.sel.m && y === cal.sel.y) c.classList.add('on');
    c.addEventListener('click', () => {
      cal.sel = { d, m, y };
      if (m !== cal.m) { cal.m = m; cal.y = y; }
      drawCal();
      const key = `${pad2(d)} ${MON3[m]}`;
      const found = y === 2025 ? notes.map((n, i) => (n.date === key ? i : -1)).filter(i => i >= 0) : [];
      if (found.length) select(found.slice(-3));
    });
    box.append(c);
  }
}
const stepMonth = s => { const d = new Date(cal.y, cal.m + s, 1); cal.m = d.getMonth(); cal.y = d.getFullYear(); drawCal(); };
$('#cal-prev').addEventListener('click', () => stepMonth(-1));
$('#cal-next').addEventListener('click', () => stepMonth(1));
drawCal();

/* ---------------- chat (respostas prontas: não há um modelo por trás) ---------------- */
const msgs = $('#msgs');
function say(who, html, time = clock()) {
  const m = el('div', `msg ${who}`, `${html}<time>${time}</time>`);
  msgs.append(m);
  m.querySelectorAll('mark[data-go]').forEach(k => k.addEventListener('click', () => select([+k.dataset.go])));
  msgs.scrollTop = msgs.scrollHeight;
  return m;
}
const go = i => `<mark data-go="${i}">${esc(notes[i].title)}</mark>`;
const plain = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function answer(text) {
  const q = plain(text);
  const note = q.match(/^(?:anote|anota|anotar|nova nota|crie uma nota|cria uma nota|criar nota|lembre|lembrar)\s*(?:de|que|:|-)?\s*(.+)$/);
  if (note) {
    const title = text.replace(/^[^:\s]+(\s+(uma\s+)?nota)?\s*(de|que|:|-)?\s*/i, '');
    const i = createNote(title, 'Criada pelo chat.');
    return i < 0 ? 'Me diga o título da nota. Por exemplo: “anote: revisar o orçamento”.' : `Anotado. A nota “${esc(notes[i].title)}” virou uma camada nova no topo do prisma.`;
  }
  if (/prioridad/.test(q)) {
    select([15, 16, 23]);
    return `Com base nas suas notas e agenda, suas principais prioridades hoje são:<ol><li>Finalizar o ${go(15)}</li><li>Revisar: ${go(16)}</li><li>Estudar as ${go(23)}</li></ol>`;
  }
  if (/quebr|passos|menores|por onde/.test(q)) {
    select([15]);
    return `Claro. Para o ${go(15)}:<ol><li>Listar as metas do trimestre</li><li>Dar um prazo para cada uma</li><li>Marcar a revisão na agenda</li></ol>`;
  }
  if (/quantas|total de notas|quantos/.test(q)) return `Você tem ${notes.length} notas, uma por camada. A mais recente é ${go(notes.length - 1)}.`;
  const skill = SKILLS.find(s => q.includes(s.id));
  if (skill) { select(skill.layers, { skill: skill.id }); return `Ativei a habilidade ${skill.name}. Acendi no prisma as notas ligadas a ela: ${skill.layers.map(go).join(', ')}.`; }
  const words = q.split(/[^a-z0-9]+/).filter(w => w.length > 3);
  let best = -1, score = 0;
  notes.forEach((n, i) => { const t = plain(n.title + ' ' + n.desc); const s = words.filter(w => t.includes(w)).length; if (s > score || (s === score && s > 0 && i > best)) { best = i; score = s; } });
  if (best >= 0) { select([best]); return `Encontrei a nota ${go(best)}, de ${notes[best].date}: “${esc(notes[best].desc)}” Ela está acesa no prisma.`; }
  return 'Não achei isso nas suas notas. Nesta versão eu só consulto e crio notas: tente “quais são minhas prioridades?” ou “anote: …”.';
}
function seedChat() {
  msgs.innerHTML = '';
  say('me', 'Quais são minhas principais prioridades hoje?', '14:20');
  say('ai', 'Com base nas suas notas e agenda, suas principais prioridades hoje são:<ol><li>Finalizar o planejamento do Q2</li><li>Revisar o portfólio</li><li>Estudar as referências para o estúdio</li></ol>', '14:21');
  say('me', 'Ótimo. Pode me ajudar a quebrar a primeira tarefa em passos menores?', '14:22');
  msgs.querySelectorAll('.msg').forEach(m => { m.style.animation = 'none'; });
}
seedChat();
$('#chat-form').addEventListener('submit', e => {
  e.preventDefault();
  const input = $('#chat-input'), text = input.value.trim();
  if (!text) return;
  input.value = '';
  say('me', esc(text));
  const typing = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
  msgs.append(typing); msgs.scrollTop = msgs.scrollHeight;
  setTimeout(() => { typing.remove(); say('ai', answer(text)); }, 850);
});
$('#chat-clear').addEventListener('click', () => { msgs.innerHTML = ''; });

/* ---------------- menu ---------------- */
const NAV = { PENSAR: 'pesquisa', ORGANIZAR: 'agenda', CRIAR: 'escrita' };
document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => {
  document.querySelectorAll('.nav a').forEach(b => b.classList.toggle('on', b === a));
  const s = SKILLS.find(k => k.id === NAV[a.textContent]);
  if (s) select(s.layers, { skill: s.id }); else select([notes.length - 1]);
}));

select([15], { skill: 'escrita' });
window.aether = { prism, select, createNote, notes };
