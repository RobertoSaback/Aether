// Aether — the home screen. Data comes from the vault through the local server (/api); the prism is prism.js.
import { createPrism } from './prism.js';
import { openProposals } from './proposals.js';
import { $, el, esc, plain, pad2, clock, fitStage, api, md as mdBase, readStream, onVaultChange } from './common.js';
import { t, tn, label, MONTHS, MON3, DOW, fmtNum, locale } from './i18n.js';

const stage = $('#stage');

/* ---------------- data ---------------- */
// notes = the Layers: the index is the position in the prism (0 = the oldest, at the bottom). base = the notes that did not fit.
let notes = [], base = [], data = null;
const dayKey = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const short = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
// adds what the screen needs to a note from the server: a short date and the day it was last modified
const view = n => { const d = new Date(n.modified); return { ...n, when: d, date: `${pad2(d.getDate())} ${MON3[d.getMonth()]}`, day: dayKey(d) }; };

// the column shows the three most used Skills; each lights the notes touched in its uses (and the ones tagged with its name)
const SKILLS = [77, 283, 494].map(top => ({ id: '', name: '', top, layers: [] }));

/* ---------------- prism ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [692, 422], layers: 1,
});

const state = { selected: [], skill: null, hover: -1 };

/* ---------------- skills column ---------------- */
const skillsEl = $('#skills');
SKILLS.forEach(s => {
  const box = el('div', 'skill', '<canvas></canvas><div class="dots"></div><b></b><small></small>');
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
  box.addEventListener('click', () => { if (s.id) select(s.layers, { skill: s.id }); });
  box.addEventListener('dblclick', () => { if (s.id) location.href = 'skills#' + encodeURIComponent(s.id); });
  box.title = t('skills.tip');
  box.addEventListener('pointerenter', () => s.mini.hover(0));
  box.addEventListener('pointerleave', () => s.mini.hover(-1));
});

/* ---------------- layer callouts ---------------- */
const calloutsEl = $('#callouts');
const calloutHtml = n => `<span class="t">${esc(short(n.title, 22))}<span class="d">${n.date}</span></span>`;
let callouts = [];                                              // up to six layers with a fixed label, spread over the height
const temp = { i: -1, c: el('div', 'callout temp') };           // the label that shows on a layer with no fixed one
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
  // the temporary label must not land on a fixed one: its text moves up or down
  if (temp.i >= 0) {
    let dy = 0;
    for (const k of callouts) { const d = temp.y - k.y; if (Math.abs(d) < 30) dy = d <= 0 ? -30 - d : 30 - d; }
    temp.c.style.setProperty('--dy', dy + 'px');
  }
  requestAnimationFrame(placeCallouts);
}
requestAnimationFrame(placeCallouts);

/* ---------------- selection (the centre of everything) ---------------- */
function select(list, { skill = null } = {}) {
  state.selected = [...new Set(list)].filter(i => i >= 0 && i < notes.length);
  state.skill = skill;
  prism.select(state.selected);
  callouts.forEach(k => k.c.classList.toggle('on', state.selected.includes(k.i)));
  document.querySelectorAll('[data-layer]').forEach(n => n.classList.toggle('on', state.selected.includes(+n.dataset.layer)));
  SKILLS.forEach(s => { const on = !!skill && s.id === skill; s.el.classList.toggle('on', on); s.mini.select(on ? [0] : []); });
  showTemp();
}
function setHover(i) {
  if (i >= notes.length) i = -1;
  state.hover = i;
  prism.hover(i);
  showTemp();
}
const layerOf = id => notes.findIndex(n => n.id === id);
// ties an element to a note: if it is a Layer, hovering lights it and clicking selects it; if it sits in the Base, it is only marked as such
function bind(node, id) {
  const i = layerOf(id);
  if (i < 0) { node.classList.add('base'); node.title = t('notes.base'); return node; }
  node.dataset.layer = i;
  node.addEventListener('click', () => select([i]));
  node.addEventListener('pointerenter', () => setHover(i));
  node.addEventListener('pointerleave', () => setHover(-1));
  return node;
}

/* ---------------- the cursor on the prism ---------------- */
const getScale = fitStage(stage, k => { prism.resize(k); SKILLS.forEach(s => s.mini.resize(k)); });
const local = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / getScale(), (e.clientY - r.top) / getScale()]; };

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

/* ---------------- layer scale ---------------- */
function drawAxis() {
  const n = notes.length, axis = $('#axis');
  const y = v => (n > 1 ? 600 - (v - 1) * (444 / (n - 1)) : 378);   // relative to the panel (top at 51)
  const step = n > 12 ? 3 : n > 6 ? 2 : 1;
  const labels = new Set([1, n]);
  for (let v = 1 + step; v < n - 1; v += step) labels.add(v);
  axis.innerHTML = '';
  for (let v = 1; v <= n; v++) {
    const tick = el('i', labels.has(v) ? 'maj' : ''); tick.style.top = y(v) + 'px'; axis.append(tick);
    if (labels.has(v)) { const s = el('span', '', v); s.style.top = y(v) + 'px'; axis.append(s); }
  }
}

/* ---------------- important notes, projects, note list ---------------- */
const pinSvg = '<svg class="pin"><use href="#i-pin"/></svg>';
const empty = text => el('div', 'empty', text);
function drawImportant() {
  const box = $('#imp-cards'); box.innerHTML = '';
  const all = [...notes, ...base];
  data.important.forEach(id => {
    const n = all.find(k => k.id === id); if (!n) return;
    const tag = n.priority ? `<span class="tag ${n.priority === 'high' ? 'high' : ''}">${esc(label('priority', n.priority))}</span>` : '';
    const c = el('div', 'card', `${pinSvg}<div class="t">${esc(n.title)}${tag}</div><div class="d">${esc(n.summary)}</div><span class="date">${n.date}</span>`);
    box.append(bind(c, id));
  });
  if (!box.children.length) box.append(empty(t('imp.empty')));
}
function drawProjects() {
  const box = $('#proj-rows'); box.innerHTML = '';
  data.projects.slice(0, 3).forEach(p => {
    const r = el('div', 'prow', `<span>${esc(short(p.name, 22))}</span><div class="bar"><i></i></div><em>${p.pct}%</em>`);
    r.title = p.total ? t('proj.tasks', { done: p.done, total: p.total }) : t('proj.notasks');
    box.append(bind(r, p.id));
    requestAnimationFrame(() => requestAnimationFrame(() => { $('i', r).style.width = p.pct + '%'; }));
  });
  if (!box.children.length) box.append(empty(t('proj.empty')));
}
const listEl = $('#note-list');
function noteRow(n) {
  return bind(el('div', 'note', `<div class="t">${esc(n.title)}</div><div class="d">${esc(n.summary)}</div><span class="date">${n.date}</span>`), n.id);
}
function drawList(fresh) {
  const draft = $('.note.draft', listEl);
  listEl.innerHTML = '';
  if (draft) listEl.append(draft);
  [...notes].reverse().forEach(n => { const r = noteRow(n); if (n.id === fresh) r.classList.add('fresh'); listEl.append(r); });
  base.forEach(n => listEl.append(noteRow(n)));
  if (!notes.length) listEl.append(empty(t('notes.empty')));
}
function drawStats() {
  const kb = data.bytes / 1024;
  $('#st-layers').textContent = notes.length;
  $('#st-links').textContent = fmtNum(data.links);
  $('#tt-notes').textContent = fmtNum(data.total);
  $('#tt-vol').textContent = kb >= 1024 ? (kb / 1024).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' MB' : (data.bytes ? Math.max(1, Math.round(kb)) : 0) + ' KB';
  const d = data.updated && new Date(data.updated);
  $('#tt-upd').innerHTML = d ? `${pad2(d.getDate())} ${MON3[d.getMonth()]} ${d.getFullYear()}&nbsp;&nbsp;${clock(d)}` : '—';
}

/* ---------------- calendar (dots are days when a note was modified; rings are interview Steps) ---------------- */
const now = new Date();
const TODAY = { d: now.getDate(), m: now.getMonth(), y: now.getFullYear() };
const cal = { m: TODAY.m, y: TODAY.y, sel: { ...TODAY }, days: new Set(), steps: new Map() };   // steps: day → interview Steps
$('#cal-dow').innerHTML = DOW.map(d => `<span>${d}</span>`).join('');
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
    const steps = cal.steps.get(key);
    if (steps) {
      c.classList.add('step');
      c.title = steps.map(e => (e.when.length > 10 ? t('cal.at', { company: e.company, step: e.step, time: e.when.slice(11) }) : t('cal.on', { company: e.company, step: e.step }))).join('\n');
    }
    if (d === cal.sel.d && m === cal.sel.m && y === cal.sel.y) c.classList.add('on');
    c.addEventListener('click', () => {
      cal.sel = { d, m, y };
      if (m !== cal.m) { cal.m = m; cal.y = y; }
      drawCal();
      const found = notes.map((n, i) => (n.day === key ? i : -1)).filter(i => i >= 0);
      if (found.length) select(found.slice(-3));
      else if (steps) location.href = 'interviews#' + encodeURIComponent(steps[0].id);
    });
    box.append(c);
  }
}
const stepMonth = s => { const d = new Date(cal.y, cal.m + s, 1); cal.m = d.getMonth(); cal.y = d.getFullYear(); drawCal(); };
$('#cal-prev').addEventListener('click', () => stepMonth(-1));
$('#cal-next').addEventListener('click', () => stepMonth(1));

/* ---------------- the vault on screen ---------------- */
let lastJson = '';
// redraws everything that depends on the notes; the selection follows the notes, not their positions
function render(next, { fresh = null } = {}) {
  const keep = fresh ? [fresh] : state.selected.map(i => notes[i]?.id).filter(Boolean);
  const first = !data;
  data = next;
  notes = next.layers.map(view);
  base = next.base.map(view);
  prism.setCount(notes.length);
  stage.classList.toggle('empty-vault', !notes.length);
  SKILLS.forEach((s, k) => {
    const skill = (next.skills || [])[k];
    s.id = skill ? skill.id : ''; s.name = skill ? skill.name.toUpperCase() : '';
    s.el.style.visibility = skill ? '' : 'hidden';
    if (!skill) { s.layers = []; return; }
    $('b', s.el).textContent = s.name; $('small', s.el).innerHTML = skill.verbs.map(esc).join('<br>');
    const tag = plain(skill.name);
    s.layers = notes.map((n, i) => (skill.notes.includes(n.id) || n.tags.some(x => plain(x) === tag) ? i : -1)).filter(i => i >= 0);
  });
  cal.days = new Set([...notes, ...base].map(n => n.day));
  cal.steps = new Map();
  (next.agenda || []).forEach(e => cal.steps.set(e.day, [...(cal.steps.get(e.day) || []), e]));
  buildCallouts(); drawAxis(); drawImportant(); drawProjects(); drawList(fresh); drawStats(); drawCal();
  let sel = keep.map(layerOf).filter(i => i >= 0);
  if (!sel.length && first && notes.length) sel = [notes.length - 1];
  select(sel, { skill: sel.length ? state.skill : null });
}
const sync = $('#st-sync');
const setSync = (key, bad = false) => { sync.textContent = t(key); sync.classList.toggle('bad', bad); };
async function load() {
  try {
    const r = await fetch('/api/state');
    if (!r.ok) throw new Error((await r.json()).error);
    const text = await r.text();
    if (text !== lastJson) { lastJson = text; render(JSON.parse(text)); }
    setSync('sync.ok');
  } catch { setSync('sync.down', true); }
}
async function createNote(title, body = '') {
  title = title.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!title) return -1;
  title = title[0].toUpperCase() + title.slice(1);
  setSync('sync.busy');
  try {
    const out = await api('notes', 'POST', { title, text: body });
    lastJson = JSON.stringify(out.state);
    render(out.state, { fresh: out.created });
    listEl.scrollTop = 0;
    setSync('sync.ok');
    return layerOf(out.created);
  } catch { setSync('sync.failed', true); return -1; }
}
$('#new-note').addEventListener('click', () => {
  if ($('.note.draft')) return $('.note.draft input').focus();
  const d = el('div', 'note draft', `<input placeholder="${esc(t('notes.draft'))}" maxlength="80"><div class="d">${t('notes.hint')}</div>`);
  listEl.prepend(d); listEl.scrollTop = 0;
  const input = $('input', d);
  input.focus();
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const title = input.value; d.remove(); createNote(title); }
    if (e.key === 'Escape') d.remove();
  });
  input.addEventListener('blur', () => setTimeout(() => { if (d.isConnected && !input.value.trim()) d.remove(); }, 150));
});

/* ---------------- chat: the real agent (the local Claude Code, through the server) ---------------- */
const msgs = $('#msgs'), chatInput = $('#chat-input'), modelEl = $('#chat-model');
const chat = { busy: false, model: 'sonnet', models: ['sonnet'], abort: null, count: -1 };
const byTitle = title => { const k = plain(title.trim()); return [...notes, ...base].find(n => plain(n.title) === k || plain(n.id.replace(/\.md$/, '').split('/').pop()) === k); };
// the agent ends a reply with a marker when the request belongs to another screen; here it becomes a button that opens that screen filled in
function jumps(text) {
  const links = [];
  const rest = text.replace(/@@\s*(opportunities|travel)\s*:\s*([^@]+)@@/g, (_, kind, body) => {
    if (kind === 'opportunities') links.push(`<a class="jump" href="opportunities?new=${encodeURIComponent(body.trim())}">${t('chat.jump.opportunities')}</a>`);
    else {
      const q = new URLSearchParams();
      body.split(';').forEach(kv => { const [k, ...v] = kv.split('='); if (k.trim() && v.length) q.set(k.trim().toLowerCase(), v.join('=').trim()); });
      links.push(`<a class="jump" href="travel?${q}">${t('chat.jump.travel')}</a>`);
    }
    return '';
  });
  return [rest, links.join('')];
}
const md = text => { const [rest, links] = jumps(text); return mdBase(rest, title => byTitle(title)?.id || null) + links; };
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
const greet = () => say('ai', `<p>${t('chat.greet')}</p>`, '');
function setModel(m) {
  chat.model = chat.models.includes(m) ? m : chat.models[0];
  modelEl.textContent = chat.model.toUpperCase();
  try { localStorage.setItem('aether-model', chat.model); } catch {}
}
modelEl.addEventListener('click', () => { if (!chat.busy) setModel(chat.models[(chat.models.indexOf(chat.model) + 1) % chat.models.length]); });
async function loadChat() {
  try {
    const c = await api('conversation');
    if (c.messages.length === chat.count && msgs.children.length) return;   // nothing new: do not redraw
    chat.count = c.messages.length;
    chat.models = c.models;
    let saved = null; try { saved = localStorage.getItem('aether-model'); } catch {}
    setModel(saved || c.model);
    msgs.innerHTML = '';
    c.messages.forEach(m => say(m.who, m.who === 'me' ? `<p>${esc(m.text).replace(/\n/g, '<br>')}</p>` : md(m.text), m.time));
    msgs.querySelectorAll('.msg').forEach(m => { m.style.animation = 'none'; });
    if (!c.messages.length) greet();
  } catch { say('ai', `<p>${t('err.server')}</p>`, ''); }
}
function setBusy(on) {
  chat.busy = on;
  prism.speak(on);                                                   // the whole prism pulses while the agent works
  stage.classList.toggle('speaking', on);
  chatInput.placeholder = t(on ? 'chat.busy' : 'chat.placeholder');
}
// what the agent is doing right now, in words: "reading Portfolio", "searching the web: react jobs"
function describe(ev) {
  const action = label('step', ev.action) || ev.action || '';
  const note = ev.note && [...notes, ...base].find(k => k.id === ev.note);
  return note ? `${action} ${note.title}` : ev.target ? `${action}: ${ev.target}` : action;
}
async function ask(text) {
  if (chat.busy) return;
  say('me', `<p>${esc(text).replace(/\n/g, '<br>')}</p>`);
  const bubble = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
  msgs.append(bubble); msgs.scrollTop = msgs.scrollHeight;
  const cited = [];                                                  // ids of the notes the agent read, wrote or cited
  let used = null;                                                   // the Skill the agent opened in this job, if it is in the column
  const light = () => { const l = cited.map(layerOf).filter(i => i >= 0).slice(-4); if (l.length || used) select(l.length ? l : state.selected, { skill: used }); };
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
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, model: chat.model }), signal: chat.abort.signal });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'text') { reply += ev.delta; step = ''; }
      else if (ev.type === 'step') {
        step = describe(ev);
        if (ev.skill) { if (SKILLS.some(k => k.id === ev.skill)) used = ev.skill; light(); }
        else if (ev.note) { cited.push(ev.note); light(); }
      }
      else if (ev.type === 'done') done = ev;
      else if (ev.type === 'error') error = ev.text;
      paint();
    });
  } catch (e) { error = e.name === 'AbortError' ? t('chat.stopped') : (e.message || t('err.server')); }
  chat.abort = null;
  await load();                                                      // the agent may have created or changed notes
  step = '';
  bubble.classList.remove('typing');
  fill(bubble, (reply ? md(reply) : '') + (error ? `<p class="err">${esc(error)}</p>` : ''), done?.time || clock());
  if (done) bubble.title = t('chat.cost', { model: chat.model, cost: Number(done.cost || 0).toFixed(3) });
  bubble.querySelectorAll('mark[data-go]').forEach(k => cited.push(k.dataset.go));
  light();
  chat.count += 2;                                                   // this exchange is already on screen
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
  try { await api('conversation/new', 'POST'); } catch {}
  chat.count = -1;
  loadChat();
});

/* ---------------- Proposals from the agent: a notice on the important-notes panel ---------------- */
const propsEl = $('#props');
async function loadProps() {
  try { const n = await api('notices'); propsEl.hidden = !n.proposals; propsEl.textContent = tn('imp.props', n.proposals); } catch {}
}
propsEl.addEventListener('click', () => openProposals(() => { loadProps(); load(); }));

drawCal();
await load();
loadProps();
loadChat();
// the server says when the vault changes from outside (a note edited in Obsidian, a Routine that just ran)
const events = onVaultChange(() => { load(); loadProps(); if (!chat.busy) loadChat(); }, 300);
events.onerror = () => setSync('sync.down', true);
events.onopen = () => load();
window.aether = { prism, select, createNote, load, ask, get notes() { return notes; }, get data() { return data; } };
