// Aether — the Planner screen: the Tasks written in your notes, the Blocks of the day, the Goals of the week, the Timer,
// the weather and, behind a sheet, the Routines. Everything it changes is a line in a note: see docs/VAULT.md.
import { $, el, esc, pad2, clock, stamp, fitStage, api, readStream, onVaultChange, md } from './common.js';
import { createWeather, skyOf } from './weather.js';
import { nearestCity } from './airports.js';
import { openPrefs } from './prefs.js';
import { drawProposals } from './proposals.js';
import { refreshMenu } from './menu.js';
import { t, tn, label, has, cost, DOW, MON3 } from './i18n.js';

const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const replay = (node, cls, ms) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); setTimeout(() => node.classList.remove(cls), ms); };
const up = s => String(s).toLocaleUpperCase();
const store = { get(k) { try { return JSON.parse(localStorage.getItem('aether-planner-' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('aether-planner-' + k, JSON.stringify(v)); } catch {} } };

/* ---------------- days and hours ---------------- */
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dateOf = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return ymd(d); };
const dayLabel = s => { const d = dateOf(s); return `${DOW[d.getDay()]} ${d.getDate()} ${MON3[d.getMonth()]}`; };
const hours = hm => +hm.slice(0, 2) + +hm.slice(3) / 60;                    // "09:30" → 9.5
const hhmm = h => { const m = Math.round(h * 60); return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`; };
const mins = m => (m >= 60 && m % 60 === 0 ? `${m / 60}h` : m > 60 ? `${Math.floor(m / 60)}h${pad2(m % 60)}` : `${m}m`);
const snap = h => Math.round(h * 4) / 4;

const stage = $('#stage');
stage.classList.add('open');
const scale = fitStage(stage);
const toastEl = $('#toast'); let toastTimer = 0;
function toast(text) { toastEl.textContent = text; toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4200); }

/* ---------------- state ---------------- */
let D = null, seen = '', busy = false;                                      // D: what GET /api/planner returned; busy: a Block is being dragged
const S = { day: ymd(new Date()), view: 'day', scope: 'day', sel: store.get('sel') || null, goal: null, metric: store.get('metric') || 'temp', addDay: 0, addMin: 30 };
let FROM = 8, TO = 20;
const key = k => (k ? `${k.note}|${k.text}` : '');
const ref = k => ({ note: k.note, line: k.line, raw: k.raw });
const everyTask = () => [...D.tasks.day, ...D.tasks.week, ...D.tasks.nodate, ...D.blocks.map(b => b.task).filter(Boolean)];
const find = k => (k ? everyTask().find(x => key(x) === k) : null);
const past = day => day < D.today;
const goalName = slug => D.goals.find(g => g.slug === slug)?.name || '';

async function load() {
  if (busy) return;
  let next;
  try { next = await api('planner?day=' + S.day); $('#conn').textContent = t('conn.ok'); } catch { $('#conn').textContent = t('conn.down'); return; }
  const text = JSON.stringify(next);
  if (text === seen) return;
  const first = !D; seen = text; D = next;
  if (first) S.day = D.day;
  render(false);
}
// a change: the server answers with the whole Planner again
async function act(path, method, body) {
  try { D = await api(`planner/${path}?day=${S.day}`, method, body); seen = JSON.stringify(D); render(true); return true; }
  catch (e) { toast(e.message); seen = ''; await load(); return false; }
}
function render(live) {
  const from = Math.floor(hours(D.prefs.start)), to = Math.max(from + 4, Math.ceil(hours(D.prefs.end)));
  if (from !== FROM || to !== TO) { FROM = from; TO = to; renderWeather(); }
  if (S.sel) { const now = find(S.sel.key); if (now) S.sel = { ...ref(now), text: now.text, key: key(now), done: now.done }; }
  if (T.task) { const now = find(T.task.key); if (now) T.task = { ...ref(now), text: now.text, key: key(now) }; }
  renderSchedule(); renderPlan(); renderTasks(); renderGoals(); renderProgress(live); renderTimer();
}

/* ---------------- schedule ---------------- */
const hoursEl = $('#hours'), itemsEl = $('#items'), nowEl = $('#now'), dropEl = $('#drop'), timeline = $('#timeline');
const WX0 = 56, WCOL = (780 - WX0 - 4) / 7;                                 // week view: where the seven columns start and how wide each is
const geo = () => (S.view === 'week' ? { top: 30, px: 428 / (TO - FROM) } : { top: 18, px: 440 / (TO - FROM) });
const Y = h => { const g = geo(); return g.top + (h - FROM) * g.px; };
const fit = (start, dur) => Math.min(TO - dur, Math.max(FROM, start));       // what falls outside the day's hours sits at its edge
const nodes = new Map();
function place(node, w) {
  const g = geo();
  node.style.top = Y(fit(w.start, w.dur)) - 4 + 'px'; node.style.height = Math.max(w.min ?? 22, w.dur * g.px - 3) + 'px';
  node.style.left = w.col == null ? '' : WX0 + w.col * WCOL + 3 + 'px'; node.style.width = w.col == null ? '' : WCOL - 6 + 'px';
}
function blockItem(b, col) {
  const running = T.running && T.mode === 'focus' && T.task && b.task && key(b.task) === T.task.key && b.day === D.today && !b.done;
  const tag = goalName(b.goal) || b.task?.tag || '', len = mins(b.minutes);
  return { kind: `block${b.done ? ' done' : ''}${running ? ' running' : ''}${col == null ? '' : ' wk'}`, start: hours(b.start), dur: b.minutes / 60, col, min: col == null ? 22 : 15,
    title: col == null ? '' : `${b.start} · ${b.title} · ${len}`,
    html: col == null ? `<span class="what">${esc(b.title)}</span><i>·</i><span>${len}</span>${tag ? `<i>·</i><span class="ptag">${esc(up(tag))}</span>` : ''}${past(b.day) ? '' : `<span class="rm" title="${esc(t('pl.block.remove'))}"><svg><use href="#i-x"/></svg></span>`}`
      : `<span class="what">${esc(b.title)}</span>` };
}
function stepItem(a, col) {
  const start = a.start ? hours(a.start) : FROM;
  return { kind: `ext go${col == null ? '' : ' wk'}`, start, dur: a.minutes / 60, col, min: col == null ? 25 : 15, title: `${a.start} ${a.title} · ${a.sub}`.trim(),
    html: col == null ? `<a href="interviews"><span class="kind">${t('pl.interview')}</span><i>·</i><span>${esc(a.title)}</span><i>·</i><span>${esc(a.sub)}</span><svg><use href="#i-arrow"/></svg></a>` : `<a href="interviews"><span class="what">${esc(a.sub || a.title)}</span></a>` };
}
function renderSchedule() {
  const week = S.view === 'week', g = geo(), want = new Map();
  timeline.classList.toggle('week', week);
  // the hour lines, and in the week view one column per day
  let html = '';
  const every = TO - FROM > 14 ? 2 : 1;
  for (let h = FROM; h <= TO; h += every) html += `<div class="hr" style="top:${Y(h)}px"><span>${pad2(h)}:00</span></div>`;
  if (week) D.week.days.forEach((d, i) => { html += `<div class="wk-day${d === D.today ? ' today' : ''}${past(d) ? ' past' : ''}" data-day="${d}" style="left:${WX0 + i * WCOL}px;width:${WCOL}px" title="${esc(t('pl.open.day'))}"><span>${dayLabel(d).slice(0, -4)}</span></div>`; });
  hoursEl.innerHTML = html;

  if (week) {
    D.week.days.forEach((d, i) => {
      D.appointments.filter(a => a.kind === 'step' && a.day === d).forEach(a => want.set(`s-${a.id}-${a.title}-${d}`, stepItem(a, i)));
      D.blocks.filter(b => b.day === d).forEach(b => want.set(b.id, { ...blockItem(b, i), block: b }));
    });
  } else {
    if (!past(S.day)) {                                                     // routines run every day; the ones close together share a line
      const slots = new Map();
      for (const r of D.appointments.filter(a => a.kind === 'routine')) { const at = fit(hours(r.start), .5), k = Math.round(at * 2); slots.set(k, [...(slots.get(k) || []), r]); }
      for (const [k, list] of slots) want.set('r-' + k, { kind: 'ext', start: k / 2, dur: .5, min: 25, html: `<span class="kind">${t('pl.routine')}</span>` + list.map(r => `<i>·</i><span>${r.start} ${esc(has(`rt.${r.id}.name`) ? t(`rt.${r.id}.name`) : r.id)}</span>`).join('') });
    }
    D.appointments.filter(a => a.kind === 'step' && a.day === S.day).forEach(a => want.set(`s-${a.id}-${a.title}`, stepItem(a)));
    D.blocks.filter(b => b.day === S.day).forEach(b => want.set(b.id, { ...blockItem(b), block: b }));
    // the Agent's draft shows as dotted ghosts until accepted
    D.plan.forEach(p => want.set('g-' + p.id, { kind: 'ghost', start: hours(p.start), dur: p.minutes / 60, min: 22, html: `<span class="what">${esc(p.text)}</span><i>·</i><span>${mins(p.minutes)}</span><i>·</i><span class="ptag">${t('pl.plan.tag')}</span>` }));
  }
  for (const [id, node] of nodes) if (!want.has(id)) { node.style.opacity = 0; nodes.delete(id); setTimeout(() => node.remove(), 400); }
  for (const [id, w] of want) {
    let node = nodes.get(id);
    if (!node) { node = el('div', 'item'); node.dataset.id = id; node.style.opacity = 0; itemsEl.append(node); nodes.set(id, node); requestAnimationFrame(() => { node.style.opacity = ''; }); }
    const keep = ['started', 'finished', 'moving'].filter(c => node.classList.contains(c)).join(' ');
    node.className = `item ${w.kind} ${keep}`; node.innerHTML = w.html; node.title = w.title ?? '';
    if (!node.classList.contains('moving')) place(node, w);
  }
  $('#readonly').textContent = !week && past(S.day) ? t('pl.readonly') : '';
  $('#day-label').textContent = week ? `${t('pl.week', { n: D.week.number })}` : dayLabel(S.day);
  $('#day-today').classList.toggle('on', week ? D.week.days.includes(D.today) : S.day === D.today);
  $('#view-day').classList.toggle('on', !week); $('#view-week').classList.toggle('on', week);
  renderNow();
}
function renderNow() {
  if (!D) return;
  const d = new Date(), h = d.getHours() + d.getMinutes() / 60, week = S.view === 'week', col = D.week.days.indexOf(D.today);
  const show = h >= FROM && h <= TO && (week ? col >= 0 : S.day === D.today) && ymd(d) === D.today;
  nowEl.hidden = !show;
  $$('.hr span', hoursEl).forEach(x => { x.style.visibility = show && !week && Math.abs(Y(+x.textContent.slice(0, 2)) - Y(h)) < 10 ? 'hidden' : ''; });   // the hour under the NOW label steps aside
  if (!show) return;
  nowEl.style.top = Y(h) + 'px'; nowEl.style.left = week ? WX0 + col * WCOL + 'px' : ''; nowEl.style.width = week ? WCOL + 'px' : '';
  $('span', nowEl).textContent = `${t('pl.now')} ${clock(d)}`;
}
setInterval(() => { renderNow(); if (D && ymd(new Date()) !== D.today) { if (S.day === D.today) S.day = ymd(new Date()); seen = ''; load(); } }, 30000);

function go(day, view = S.view) { S.day = day; if (view !== S.view) { S.view = view; itemsEl.innerHTML = ''; nodes.clear(); } seen = ''; renderWeather(); load(); }
$('#day-prev').onclick = () => go(addDays(S.day, S.view === 'week' ? -7 : -1));
$('#day-next').onclick = () => go(addDays(S.day, S.view === 'week' ? 7 : 1));
$('#day-today').onclick = () => go(D.today);
$('#view-day').onclick = () => go(S.day, 'day');
$('#view-week').onclick = () => go(S.day, 'week');
hoursEl.addEventListener('click', e => { const c = e.target.closest('.wk-day'); if (c) go(c.dataset.day, 'day'); });

// where the pointer is on the timeline: the hour and, in the week view, the day
function spot(ev, dur) {
  const r = timeline.getBoundingClientRect(), k = scale(), g = geo(), x = (ev.clientX - r.left) / k, y = (ev.clientY - r.top) / k;
  const col = S.view === 'week' ? Math.min(6, Math.max(0, Math.floor((x - WX0) / WCOL))) : null;
  return { start: fit(snap(FROM + (y - g.top) / g.px - dur / 2), dur), col, day: col == null ? S.day : D.week.days[col] };
}
// moving a Block along the day (and, in the week view, to another day); a plain click selects its Task
itemsEl.addEventListener('pointerdown', e => {
  const node = e.target.closest('.item.block'); if (!node || e.button) return;
  const b = D.blocks.find(x => x.id === node.dataset.id); if (!b) return;
  if (e.target.closest('.rm')) { act('blocks/' + encodeURIComponent(b.id), 'DELETE'); return; }
  const dur = b.minutes / 60, k = scale(), g = geo(), x0 = e.clientX, y0 = e.clientY, s0 = fit(hours(b.start), dur), c0 = S.view === 'week' ? D.week.days.indexOf(b.day) : null;
  let start = s0, col = c0, moved = false;
  node.setPointerCapture(e.pointerId);
  const move = ev => {
    if (past(b.day)) return;
    const s = fit(snap(s0 + (ev.clientY - y0) / k / g.px), dur);
    let c = c0; if (c0 != null) { c = Math.min(6, Math.max(0, c0 + Math.round((ev.clientX - x0) / k / WCOL))); if (past(D.week.days[c])) c = col; }
    if (s === start && c === col) return;
    start = s; col = c; moved = true; busy = true; node.classList.add('moving'); place(node, { start, dur, col, min: c0 == null ? 22 : 15 });
  };
  const end = async () => {
    node.removeEventListener('pointermove', move); node.classList.remove('moving'); busy = false;
    if (!moved) { if (b.task) select(b.task); return; }
    const day = col == null ? b.day : D.week.days[col], id = `${day}@${hhmm(start)}@${b.id.split('@')[2]}`;
    nodes.delete(b.id); nodes.set(id, node); node.dataset.id = id;          // the Block keeps its node: no blink while the server answers
    await act('blocks/' + encodeURIComponent(b.id), 'PATCH', { start: hhmm(start), day });
  };
  node.addEventListener('pointermove', move); node.addEventListener('pointerup', end, { once: true }); node.addEventListener('pointercancel', end, { once: true });
});
// dropping a Task on the day makes a Block
let dragging = null;
timeline.addEventListener('dragover', e => {
  if (!dragging) return;
  const dur = (dragging.minutes || 30) / 60, p = spot(e, dur);
  if (past(p.day)) { dropEl.classList.remove('on'); return; }
  e.preventDefault();
  place(dropEl, { start: p.start, dur, col: p.col }); dropEl.textContent = p.col == null ? `${hhmm(p.start)} · ${up(dragging.text)}` : hhmm(p.start); dropEl.classList.add('on');
});
timeline.addEventListener('dragleave', e => { if (!timeline.contains(e.relatedTarget)) dropEl.classList.remove('on'); });
timeline.addEventListener('drop', e => {
  if (!dragging) return;
  const k = dragging, min = k.minutes || 30, p = spot(e, min / 60);
  dropEl.classList.remove('on'); dragging = null;
  if (past(p.day)) return;
  e.preventDefault();
  act('blocks', 'POST', { ...ref(k), day: p.day, start: hhmm(p.start), minutes: min });
});

/* ---------------- agent plan: a draft the Agent writes on request (and every morning); nothing changes until accepted ---------------- */
const pRows = $('#p-rows'), planRows = new Map(), planning = { busy: false, step: '', abort: null };
function renderPlan() {
  const open = past(S.day) ? [] : D.plan;
  for (const [id, r] of planRows) if (!open.some(p => p.id === id) && !r.classList.contains('lit')) { planRows.delete(id); r.classList.add('gone'); setTimeout(() => r.remove(), 380); }
  $('.p-empty', pRows)?.remove();
  for (const p of open) {
    if (planRows.has(p.id)) continue;
    const r = el('div', 'p-row', `<span class="at">${p.start}</span><span class="what">${esc(p.text)}</span><span class="why">${esc(p.why)}</span><span class="dur">${mins(p.minutes)}</span>
      <button class="yes" title="${esc(t('pl.accept'))}"><svg><use href="#i-check"/></svg></button><button class="no" title="${esc(t('pl.decline'))}"><svg><use href="#i-x"/></svg></button>`);
    r.dataset.id = p.id; r.title = `${p.text} · ${p.why}`; pRows.append(r); planRows.set(p.id, r);
  }
  [...planRows.values()].sort((a, b) => a.dataset.id.localeCompare(b.dataset.id)).forEach(r => pRows.append(r));
  if (!planRows.size) pRows.append(el('div', 'p-empty', planning.busy ? '' : t(past(S.day) ? 'pl.plan.past' : 'pl.plan.empty')));
  $('#plan-cap').innerHTML = planning.busy ? esc(planning.step || t('pl.plan.busy')) : t('pl.plan.cap');
  $('#plan').classList.toggle('busy', planning.busy);
  $('#replan').textContent = planning.busy ? t('pl.plan.stop') : open.length ? t('pl.replan') : t('pl.plan.make'); $('#replan').hidden = past(S.day);
  $('#accept-all').disabled = !open.length || planning.busy;
}
// the row shines as it is accepted, then leaves; its Block is already on the day
async function accept(ids, all) {
  const rows = ids.map(id => planRows.get(id)).filter(Boolean);
  rows.forEach((r, i) => setTimeout(() => r.classList.add('lit'), i * 220));
  const ok = await act('plan/accept', 'POST', all ? { all: true } : { id: ids[0] });
  setTimeout(() => { rows.forEach(r => { r.classList.remove('lit'); if (ok) { planRows.delete(r.dataset.id); r.classList.add('gone'); setTimeout(() => r.remove(), 380); } }); setTimeout(renderPlan, 400); }, still ? 200 : 1250 + rows.length * 220);
}
pRows.addEventListener('click', e => {
  const r = e.target.closest('.p-row'); if (!r || planning.busy) return;
  if (e.target.closest('.yes')) accept([r.dataset.id]); else if (e.target.closest('.no')) act('plan/decline', 'POST', { id: r.dataset.id });
});
$('#accept-all').onclick = () => accept(D.plan.map(p => p.id), true);
async function replan() {
  if (planning.busy) { planning.abort?.abort(); return; }
  if (chat.busy) return toast(t('chat.busy.short'));
  Object.assign(planning, { busy: true, step: '', abort: new AbortController() }); renderPlan();
  let error = '', done = null;
  try {
    const where = spotNow ? (spotNow.city ? { city: spotNow.city } : { lat: spotNow.lat, lon: spotNow.lon }) : {};
    const r = await fetch('/api/planner/plan?day=' + S.day, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(where), signal: planning.abort.signal });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => { if (ev.type === 'step') { planning.step = describe(ev); renderPlan(); } else if (ev.type === 'done') done = ev; else if (ev.type === 'error') error = ev.text; });
  } catch (e) { error = e.name === 'AbortError' ? t('chat.stopped') : (e.message || t('err.server')); }
  Object.assign(planning, { busy: false, abort: null });
  seen = ''; await load(); renderPlan();
  if (error) toast(error); else if (done?.note) toast(done.note); else if (done && !done.planned) toast(t('pl.plan.none'));
}
$('#replan').onclick = replan;

/* ---------------- tasks ---------------- */
const kRows = $('#k-rows');
let shown = [];
function renderTasks() {
  shown = D.tasks[S.scope];
  $('#scope-day').textContent = S.day === D.today ? t('pl.today') : dayLabel(S.day).slice(0, -4);
  $$('.k-tools .more').forEach(b => b.classList.toggle('on', b.dataset.scope === S.scope));
  const top = kRows.scrollTop; kRows.innerHTML = ''; let group = '';
  shown.forEach((k, i) => {
    if (S.scope === 'nodate' && k.title !== group) { group = k.title; kRows.append(el('div', 'k-group', esc(up(k.note.replace(/\.md$/, ''))))); }
    const tag = k.tag || '', where = S.scope === 'nodate' ? '' : k.note.startsWith('Aether/Planner/') ? '' : k.title, on = k.due && k.due !== S.day ? dayLabel(k.due).slice(0, -4) : '';
    const r = el('div', `k-row${k.done ? ' done' : ''}${S.sel && key(k) === S.sel.key ? ' sel' : ''}${S.goal && k.goal !== S.goal ? ' dim' : ''}`,
      `<span class="box" title="${esc(t(k.done ? 'pl.reopen' : 'pl.complete'))}"><svg><use href="#i-check"/></svg></span>
       <span class="line"><span class="t">${esc(k.text)}</span>${k.minutes ? `<i>·</i><span class="d">${mins(k.minutes)}</span>` : ''}${tag ? `<span class="ptag">${esc(up(tag))}</span>` : ''}</span>
       <span class="from">${esc([where, k.goal ? goalName(k.goal) || '#' + k.goal : '', on].filter(Boolean).join(' · '))}</span>${k.late ? `<span class="late">${esc(tn('pl.late', k.late))}</span>` : ''}`);
    r.dataset.i = i; r.draggable = !k.done; r.title = k.text; kRows.append(r);
  });
  if (!shown.length) kRows.append(el('div', 'k-empty', t(`pl.empty.${S.scope}`)));
  kRows.scrollTop = top;
  const base = S.day > D.today ? S.day : D.today, day = addDays(base, S.addDay);
  $('#add-date').title = t('pl.add.date', { day: day === D.today ? t('pl.today').toLowerCase() : dayLabel(day) }); $('#add-date').classList.toggle('set', day !== D.today);
  $('#add-dur').title = t('pl.add.dur', { min: mins(S.addMin) }); $('#add-dur').classList.toggle('set', S.addMin !== 30);
}
kRows.addEventListener('click', e => { const r = e.target.closest('.k-row'); if (!r) return; const k = shown[r.dataset.i]; if (e.target.closest('.box')) toggle(k); else select(k); });
kRows.addEventListener('dragstart', e => { const r = e.target.closest('.k-row'); if (!r) return; dragging = shown[r.dataset.i]; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragging.text); });
kRows.addEventListener('dragend', () => { dragging = null; dropEl.classList.remove('on'); $$('.g-row.over').forEach(r => r.classList.remove('over')); });
$$('.k-tools .more').forEach(b => { b.onclick = () => { S.scope = b.dataset.scope; renderTasks(); }; });
function select(k) { S.sel = S.sel && S.sel.key === key(k) ? null : { ...ref(k), text: k.text, key: key(k), done: k.done }; store.set('sel', S.sel); renderTasks(); renderTimer(); }
async function toggle(k) {
  const done = !k.done, id = key(k);
  if (done && T.running && T.mode === 'focus' && T.task?.key === id) pause();
  if (!(await act('tasks', 'PATCH', { ...ref(k), done })) || !done) return;
  for (const b of D.blocks) if (b.task && key(b.task) === id) { const n = nodes.get(b.id); if (n) replay(n, 'finished', 1700); }    // the Block shines once and stays dim
}
const DURS = [15, 30, 45, 60, 90];
$('#add-dur').onclick = () => { S.addMin = DURS[(DURS.indexOf(S.addMin) + 1) % DURS.length]; renderTasks(); };
$('#add-date').onclick = () => { S.addDay = (S.addDay + 1) % 3; renderTasks(); };
$('#add').onsubmit = async e => {
  e.preventDefault(); const input = $('#add-input'), text = input.value.trim(); if (!text) return;
  const base = S.day > D.today ? S.day : D.today, day = addDays(base, S.addDay);
  if (!(await act('tasks', 'POST', { text, day, minutes: S.addMin }))) return;
  input.value = '';
  if (day !== S.day && S.scope === 'day') S.scope = 'week';
  if (S.scope === 'nodate') S.scope = 'day';
  renderTasks();
};

/* ---------------- week goals ---------------- */
const gRows = $('#g-rows'), GC = 2 * Math.PI * 14;
function renderGoals() {
  $('#week-label').textContent = t('pl.week', { n: D.week.number });
  $('#goal-add').hidden = D.goals.length >= D.maxGoals;
  const adding = $('.g-new', gRows);
  $$('.g-row, .g-empty', gRows).forEach(r => { if (!D.goals.some(g => g.slug === r.dataset.id) || r.classList.contains('old')) r.remove(); });
  for (const g of D.goals) {
    let r = $(`.g-row[data-id="${g.slug}"]`, gRows);
    if (!r) { r = el('div', 'g-row', `<svg viewBox="0 0 34 34"><circle class="gb" cx="17" cy="17" r="14"/><circle class="ga" cx="17" cy="17" r="14" transform="rotate(-90 17 17)" stroke-dasharray="${GC}" stroke-dashoffset="${GC}"/></svg><span class="name"></span><span class="count"></span><span class="pct"></span>`); r.dataset.id = g.slug; gRows.append(r); }
    const f = g.total ? g.done / g.total : 0;
    $('.name', r).textContent = g.name; r.title = t('pl.goal.tip'); $('.count', r).textContent = `${g.done} / ${g.total}`; $('.pct', r).textContent = Math.round(f * 100) + '%';
    requestAnimationFrame(() => $('.ga', r).setAttribute('stroke-dashoffset', GC * (1 - f)));
    r.classList.toggle('full', f >= 1); r.classList.toggle('on', S.goal === g.slug);
  }
  for (const g of D.carry) {                                                // last week's unfinished Goals come along only if asked
    const r = el('div', 'g-row old', `<span class="name" style="left:4px">${esc(g.name)} <small>· ${g.done} / ${g.total}</small></span><span class="count">${t('pl.goal.bring')}</span>`);
    r.dataset.id = g.slug; r.dataset.name = g.name; gRows.append(r);
  }
  if (!D.goals.length && !D.carry.length && !adding) gRows.append(el('div', 'g-empty', t('pl.goals.empty')));
}
gRows.addEventListener('click', e => {
  const r = e.target.closest('.g-row'); if (!r) return;
  if (r.classList.contains('old')) { if (e.target.closest('.count')) act('goals', 'POST', { name: r.dataset.name, slug: r.dataset.id, day: S.day }); return; }
  S.goal = S.goal === r.dataset.id ? null : r.dataset.id; if (S.goal && S.scope !== 'week') S.scope = 'week'; renderGoals(); renderTasks();
});
// dropping a Task on a Goal links them
gRows.addEventListener('dragover', e => { const r = e.target.closest('.g-row:not(.old)'); $$('.g-row.over').forEach(x => x !== r && x.classList.remove('over')); if (!r || !dragging) return; e.preventDefault(); r.classList.add('over'); });
gRows.addEventListener('dragleave', e => { if (!gRows.contains(e.relatedTarget)) $$('.g-row.over').forEach(x => x.classList.remove('over')); });
gRows.addEventListener('drop', e => { const r = e.target.closest('.g-row:not(.old)'); if (!r || !dragging) return; e.preventDefault(); r.classList.remove('over'); const k = dragging; dragging = null; act('tasks', 'PATCH', { ...ref(k), goal: r.dataset.id }); });
$('#goal-add').onclick = () => {
  if ($('.g-new', gRows)) return $('.g-new input', gRows).focus();
  $('.g-empty', gRows)?.remove();
  const row = el('div', 'g-new', `<input maxlength="60" placeholder="${esc(t('pl.goal.hint'))}">`), input = $('input', row);
  gRows.prepend(row); input.focus();
  const close = () => { row.remove(); renderGoals(); };
  input.onkeydown = async e => { if (e.key === 'Escape') close(); if (e.key === 'Enter' && input.value.trim()) { input.onblur = null; const name = input.value.trim(); row.remove(); await act('goals', 'POST', { name, day: S.day }); renderGoals(); } };
  input.onblur = close;
};

/* ---------------- progress ---------------- */
const colsEl = $('#cols'), CREAM = [250, 236, 212], REDC = [226, 44, 30];
const mixc = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));
function column() {
  const c = el('div', 'col'), rx = 12.5, ry = 4.2, top = 7, bot = 64;
  let shell = `<ellipse class="shell" cx="20" cy="${top}" rx="${rx}" ry="${ry}"/><ellipse class="shell" cx="20" cy="${bot}" rx="${rx}" ry="${ry}"/>`;
  for (let k = 0; k <= 8; k++) { const a = (k / 8) * Math.PI, x = 20 - rx * Math.cos(a), dy = ry * Math.sin(a); shell += `<path class="shell" d="M${x.toFixed(2)} ${(top + dy).toFixed(2)}V${(bot + dy).toFixed(2)}"/>`; }
  for (let y = top + 9.5; y < bot; y += 9.5) shell += `<path class="shell" d="M${20 - rx} ${y}A${rx} ${ry} 0 0 0 ${20 + rx} ${y}"/>`;
  c.innerHTML = `<svg viewBox="0 0 40 72"><g>${shell}</g><g class="body"></g></svg><span></span>`;
  c._geo = { rx, ry, top, bot }; return c;
}
for (let i = 0; i < 7; i++) colsEl.append(column());
function fillColumn(c, f, burst) {
  const { rx, ry, top, bot } = c._geo, lvl = bot - (bot - top) * f, col = mixc(REDC, CREAM, Math.pow(f, .85)), rgb = `rgb(${col})`;
  let d = '';
  if (f > 0.001) {
    for (let y = bot; y >= lvl - .01; y -= 2.4) d += `<path class="fill" d="M${20 - rx} ${y.toFixed(2)}A${rx} ${ry} 0 0 0 ${20 + rx} ${y.toFixed(2)}"/>`;
    for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI, x = 20 - rx * Math.cos(a), dy = ry * Math.sin(a); d += `<path class="fill" d="M${x.toFixed(2)} ${(lvl + dy).toFixed(2)}V${(bot + dy).toFixed(2)}"/>`; }
    d += `<ellipse class="fill" cx="20" cy="${lvl.toFixed(2)}" rx="${rx}" ry="${ry}" style="stroke-width:1.1"/>`;
  }
  const body = $('.body', c); body.innerHTML = d;
  $$('.fill', c).forEach(p => { p.style.stroke = rgb; });
  body.style.opacity = f > 0 ? .4 + .6 * f : 0;
  // the fuller, the brighter; at 100% the whole column shines
  $('svg', c).style.filter = f > 0 ? `drop-shadow(0 0 ${(1 + f * f * 9).toFixed(1)}px rgba(${col},${(.15 + .8 * f * f).toFixed(2)}))${f >= 1 ? ' brightness(1.25)' : ''}` : '';
  const was = c.classList.contains('full'); c.classList.toggle('full', f >= 1);
  if (burst && f >= 1 && !was) replay(c, 'burst', 1600);
}
function renderProgress(live) {
  const p = D.progress;
  $('#progress-week').textContent = D.week.days.includes(D.today) ? t('pl.thisweek') : t('pl.week', { n: D.week.number });
  $$('.col', colsEl).forEach((c, i) => {
    const d = p.days[i]; c.classList.toggle('today', d.day === D.today); $('span', c).textContent = DOW[(i + 1) % 7][0];
    c.title = `${dayLabel(d.day)} · ${d.done} / ${d.planned}`; fillColumn(c, d.planned ? d.done / d.planned : 0, live);
  });
  const goals = D.goals.length ? Math.round(100 * D.goals.reduce((a, g) => a + (g.total ? g.done / g.total : 0), 0) / D.goals.length) : 0;
  const set = (id, v) => { const b = $(id); if (b.textContent !== v) { const had = b.textContent; b.textContent = v; if (live && had) replay(b, 'tick', 900); } };
  set('#r-focus', `${Math.floor(p.focus / 60)}h ${pad2(p.focus % 60)}m`); set('#r-goals', D.goals.length ? goals + '%' : '—'); set('#r-tasks', `${p.done} / ${p.total}`);
}

/* ---------------- timer: runs in the browser, survives a reload, and writes the minutes done to the day note ---------------- */
const T = Object.assign({ mode: 'focus', double: false, running: false, fresh: true, left: 0, endsAt: 0, from: 0, carry: 0, cycle: 1, task: null }, store.get('timer') || {});
const RC = 2 * Math.PI * 93; $('#ring-arc').setAttribute('stroke-dasharray', RC);
const keep = () => store.set('timer', T);
const lens = () => { const k = T.double ? 2 : 1; return { focus: (D?.prefs.focus ?? 25) * k, rest: (D?.prefs.rest ?? 5) * k }; };
const total = () => (T.mode === 'focus' ? lens().focus : lens().rest) * 60;
const leftNow = () => (T.running ? Math.max(0, Math.ceil((T.endsAt - Date.now()) / 1000)) : T.fresh ? total() : Math.min(T.left, total()));
function renderTimer() {
  const left = leftNow(), l = lens(), k = T.running && T.mode === 'focus' ? T.task : S.sel && !S.sel.done ? S.sel : null;
  $('#digits').textContent = `${pad2(Math.floor(left / 60))}:${pad2(left % 60)}`;
  $('#ring-arc').setAttribute('stroke-dashoffset', RC * (1 - left / total()));
  $('#timer').classList.toggle('paused', !T.running);
  $('#t-toggle').textContent = T.running ? t('pl.pause') : T.mode === 'focus' ? t('pl.start') : t('pl.start.break');
  $('#focus-label').textContent = T.mode === 'focus' ? t('pl.focus.on') : t('pl.break');
  $('#focus-task').textContent = T.mode === 'focus' ? (k ? k.text : t('pl.focus.free')) : tn('pl.minutes', l.rest);
  $('#cycle').textContent = t('pl.cycle', { n: T.cycle, focus: l.focus, rest: l.rest }); $('#t-len').textContent = `${l.focus} / ${l.rest}`;
}
// the focus time since the last start goes to the day note, in whole minutes; the seconds left over wait for the next stretch
function logFocus(until = Date.now()) {
  if (T.mode !== 'focus' || !T.from) return;
  const secs = T.carry + Math.max(0, until - T.from) / 1000, min = Math.floor(secs / 60);
  T.carry = secs - min * 60; T.from = 0;
  if (min >= 1) act('focus', 'POST', { minutes: min, ...(T.task ? ref(T.task) : {}) });
}
function startTimer() {
  if (T.running) return;
  const left = leftNow();
  Object.assign(T, { running: true, fresh: false, endsAt: Date.now() + left * 1000 });
  if (T.mode === 'focus') {
    T.from = Date.now(); T.task = S.sel && !S.sel.done ? { ...S.sel } : null;
    renderSchedule();
    const b = T.task && D.blocks.find(x => x.task && key(x.task) === T.task.key && x.day === D.today && !x.done), n = b && nodes.get(b.id);
    if (n) replay(n, 'started', 1000);                                      // the Block of the Task lights up as it starts
  }
  keep(); renderTimer();
}
function pause() { if (!T.running) return; T.left = leftNow(); T.running = false; logFocus(); keep(); renderSchedule(); renderTimer(); }
function stop() { if (T.running) logFocus(); Object.assign(T, { running: false, fresh: true, mode: 'focus', from: 0, carry: 0 }); keep(); renderSchedule(); renderTimer(); }
function finish() {                                                         // the cycle ended: nothing starts by itself
  logFocus(T.endsAt); T.running = false; T.fresh = true; T.carry = 0;
  if (T.mode === 'focus') T.mode = 'break'; else { T.mode = 'focus'; T.cycle = (T.cycle % 4) + 1; }
  keep(); replay($('#timer'), 'ended', 1500); renderSchedule(); renderTimer();
}
$('#t-toggle').onclick = () => (T.running ? pause() : startTimer());
$('#t-stop').onclick = stop;
$('#t-len').onclick = () => { if (T.running) logFocus(); Object.assign(T, { double: !T.double, running: false, fresh: true, from: 0 }); keep(); renderSchedule(); renderTimer(); };
setInterval(() => { if (!T.running || !D) return; if (Date.now() >= T.endsAt) finish(); else renderTimer(); }, 500);
$('#prefs-open').onclick = () => openPrefs('planner', () => { seen = ''; load().then(loadWeather); });

/* ---------------- weather ---------------- */
const weather = createWeather($('#w-canvas'), $('#w-points'));
let WX = null, spotNow = null;                                              // spotNow: the place on screen, detected or chosen
const position = () => new Promise(done => {
  if (!navigator.geolocation) return done(null);
  navigator.geolocation.getCurrentPosition(p => done(p.coords), () => done(null), { timeout: 7000, maximumAge: 36e5 });
});
// the city is detected (the browser's location, else the time zone) unless one was chosen in the Preferences
async function locate() {
  if (D.prefs.city) return { city: D.prefs.city, auto: false };
  const p = await position();
  if (p) return { lat: p.latitude, lon: p.longitude, name: nearestCity(p.latitude, p.longitude) || t('pl.city.here'), auto: true };
  return { city: (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC').split('/').pop().replace(/_/g, ' '), auto: true };
}
async function loadWeather() {
  if (!D) return;
  spotNow = await locate();
  try { WX = await api('planner/weather?' + (spotNow.city ? `city=${encodeURIComponent(spotNow.city)}` : `lat=${spotNow.lat}&lon=${spotNow.lon}`)); } catch { WX = null; }
  renderWeather();
}
function renderWeather() {
  if (!D || !spotNow) return;
  const day = WX?.days[S.day], today = S.day === D.today;
  $('#city-name').textContent = spotNow.name || WX?.city || spotNow.city;
  $('#city-mode').textContent = spotNow.auto ? t('pl.city.auto') : t('pl.city.setauto'); $('#city-mode').title = spotNow.auto ? '' : t('pl.city.back');
  $$('#w-metric .more').forEach(b => b.classList.toggle('on', b.dataset.m === S.metric));
  $('#weather').classList.toggle('none', !day);
  if (!day || day.hours.length < 24) { $('#w-now').textContent = t('pl.w.none'); weather.set(null); return; }
  const at = Array.from({ length: 7 }, (_, i) => Math.min(23, Math.round(FROM + i * (TO - FROM) / 6))), pick = k => at.map(h => day.hours[h][k]);
  const sky = skyOf(today && WX.now ? WX.now.code : day.code), wind = today && WX.now ? WX.now.wind : Math.max(...pick('wind'));
  $('#w-now').innerHTML = `${today && WX.now ? `${WX.now.temp}° ` : ''}${t('pl.sky.' + sky)} <i>·</i> ${t('pl.w.windnow', { n: wind })}<br>${t('pl.w.maxmin', { max: day.max, min: day.min })}`;
  weather.set({ hours: at, temp: pick('temp'), rain: pick('rain'), wind: pick('wind'), skies: pick('code').map(skyOf), sky, windNow: wind }, S.metric);
}
$('#w-metric').onclick = e => { const m = e.target.dataset.m; if (!m) return; S.metric = m; store.set('metric', m); renderWeather(); };
const cityBtn = $('#city'), cityIn = $('#city-input');
async function setCity(city) {                                              // '' goes back to the detected place
  try {
    const found = city ? (await api('planner/weather?city=' + encodeURIComponent(city))).city : '';
    await api('preferences', 'PUT', { planner: { city: found } });
    D.prefs.city = found; seen = ''; await loadWeather();
  } catch (e) { toast(e.message); }
}
cityBtn.onclick = e => { if (e.target.closest('#city-mode') && spotNow && !spotNow.auto) return setCity(''); cityBtn.hidden = true; cityIn.hidden = false; cityIn.value = ''; cityIn.focus(); };
const closeCity = ok => { if (cityIn.hidden) return; const v = cityIn.value.trim(); cityIn.hidden = true; cityBtn.hidden = false; if (ok && v) setCity(v); };
cityIn.onkeydown = e => { if (e.key === 'Enter') closeCity(true); if (e.key === 'Escape') closeCity(false); };
cityIn.onblur = () => closeCity(true);
setInterval(loadWeather, 20 * 60 * 1000);

/* ---------------- routines: the settings, the Proposals and the log, on a sheet over the Schedule ---------------- */
const sheet = $('#routines'), rBody = $('#routines-body');
let R = null;
const routineName = id => (has(`rt.${id}.name`) ? t(`rt.${id}.name`) : id);
function nextText(r) {
  if (!r.enabled || r.next === 'off') return t('rt.off');
  const when = r.next === 'now' ? t('rt.next.now') : t(`rt.next.${r.next === 'tomorrow' ? 'tomorrow' : 'today'}`, { time: r.time });
  return t('rt.next', { next: when }) + (r.lastRun ? t('rt.last', { date: stamp(r.lastRun) }) : '');
}
function renderRoutines() {
  if (!R || rBody.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  rBody.innerHTML = `<h3>${t('rt.title')}</h3>` + R.routines.map(r => `<div class="rt${r.enabled ? '' : ' off'}" data-id="${esc(r.id)}"><input class="at" type="time" value="${esc(r.time)}" title="${esc(t('rt.time.tip'))}">
      <span class="nm">${esc(routineName(r.id))}<br><small>${has(`rt.${r.id}.what`) ? t(`rt.${r.id}.what`) : ''}<br>${R.running === r.id ? t('rt.running') : esc(nextText(r))}</small></span>
      <button class="btn" data-a="run"${R.running ? ' disabled' : ''}>${t('rt.run')}</button><span class="sw${r.enabled ? ' on' : ''}" data-a="toggle" title="${esc(t(r.enabled ? 'rt.turnoff' : 'rt.turnon'))}"></span></div>`).join('')
    + `<h3>${t('rt.lab.waiting')}</h3><div id="props"></div><h3>${t('rt.log')}</h3>`
    + (R.log.slice(0, 8).map(e => `<div class="rt"><span class="nm">${esc(routineName(e.routine))} <small>· ${stamp(e.start)} · ${e.result === 'error' ? `<b class="err">${esc(label('result', e.result))}</b>` : esc(label('result', e.result))} · ${e.duration}s · ${cost(e.cost)}</small><br><small>${esc(e.summary || t('rt.nodesc'))}</small></span></div>`).join('') || `<div class="empty">${t('rt.none')}</div>`)
    + `<div class="foot">${t('rt.foot')}</div>`;
  drawProposals($('#props', rBody), R.proposals, list => { R.proposals = list; renderRoutines(); refreshMenu(); });
}
async function loadRoutines() { try { R = await api('routines'); renderRoutines(); } catch (e) { toast(e.message); } }
async function routine(path, method, body) { try { R = await api(path, method, body); renderRoutines(); seen = ''; load(); } catch (e) { toast(e.message); } }
rBody.addEventListener('click', e => {
  const a = e.target.dataset.a, id = e.target.closest('.rt')?.dataset.id; if (!a || !id) return;
  if (a === 'toggle') routine('routines/' + id, 'PATCH', { enabled: !R.routines.find(r => r.id === id).enabled });
  if (a === 'run') routine(`routines/${id}/run`, 'POST');
});
rBody.addEventListener('change', e => { const id = e.target.closest('.rt')?.dataset.id; if (id && e.target.matches('input.at')) { e.target.blur(); routine('routines/' + id, 'PATCH', { time: e.target.value }); } });
$('#routines-open').onclick = () => { sheet.hidden = false; loadRoutines(); };
$('#routines-close').onclick = () => { sheet.hidden = true; };
setInterval(() => { if (!sheet.hidden && R?.running) loadRoutines(); }, 4000);      // while a routine runs, check whether it finished

/* ---------------- chat: the day's Conversation ---------------- */
const msgs = $('#msgs'), chatInput = $('#chat-input'), modelEl = $('#chat-model');
const chat = { busy: false, model: 'sonnet', models: ['sonnet'], abort: null, count: -1 };
const describe = ev => { const a = label('step', ev.action) || ev.action || ''; return ev.target ? `${a}: ${ev.target}` : a; };
function say(who, html, time = clock()) { const m = el('div', `msg ${who}`, `${html}${time ? `<time>${time}</time>` : ''}`); msgs.append(m); msgs.scrollTop = msgs.scrollHeight; return m; }
function setModel(m) { chat.model = chat.models.includes(m) ? m : chat.models[0]; modelEl.textContent = up(chat.model); try { localStorage.setItem('aether-model', chat.model); } catch {} }
modelEl.onclick = () => { if (!chat.busy) setModel(chat.models[(chat.models.indexOf(chat.model) + 1) % chat.models.length]); };
async function loadChat() {
  try {
    const c = await api('conversation');
    if (c.messages.length === chat.count && msgs.children.length) return;   // nothing new: do not redraw
    chat.count = c.messages.length; chat.models = c.models;
    let saved = null; try { saved = localStorage.getItem('aether-model'); } catch {}
    setModel(saved || c.model);
    msgs.innerHTML = '';
    c.messages.forEach(m => say(m.who, m.who === 'me' ? `<p>${esc(m.text).replace(/\n/g, '<br>')}</p>` : md(m.text), m.time));
    msgs.querySelectorAll('.msg').forEach(m => { m.style.animation = 'none'; });
    if (!c.messages.length) say('ai', `<p>${t('pl.chat.greet')}</p>`, '');
  } catch { say('ai', `<p>${t('err.server')}</p>`, ''); }
}
async function ask(text) {
  if (chat.busy) return;
  if (planning.busy) return toast(t('chat.busy.short'));
  say('me', `<p>${esc(text).replace(/\n/g, '<br>')}</p>`);
  const bubble = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
  msgs.append(bubble); msgs.scrollTop = msgs.scrollHeight;
  let reply = '', step = '', error = '', done = null;
  const paint = () => {
    bubble.classList.toggle('typing', !reply);
    if (reply) bubble.innerHTML = md(reply) + (step ? `<small class="step">${esc(step)}…</small>` : '');
    else if (step) bubble.innerHTML = `<small class="step">${esc(step)}…</small>`;
    msgs.scrollTop = msgs.scrollHeight;
  };
  chat.busy = true; chatInput.placeholder = t('chat.busy');
  chat.abort = new AbortController();
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, model: chat.model, planner: { day: S.day } }), signal: chat.abort.signal });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'text') { reply += ev.delta; step = ''; }
      else if (ev.type === 'step') step = describe(ev);
      else if (ev.type === 'done') done = ev;
      else if (ev.type === 'error') error = ev.text;
      paint();
    });
  } catch (e) { error = e.name === 'AbortError' ? t('chat.stopped') : (e.message || t('err.server')); }
  chat.abort = null;
  bubble.classList.remove('typing');
  bubble.innerHTML = (reply ? md(reply) : '') + (error ? `<p class="err">${esc(error)}</p>` : '') + `<time>${done?.time || clock()}</time>`;
  if (done) bubble.title = t('chat.cost', { model: chat.model, cost: Number(done.cost || 0).toFixed(3) });
  chat.count += 2;                                                          // this exchange is already on screen
  chat.busy = false; chatInput.placeholder = t('chat.placeholder');
  msgs.scrollTop = msgs.scrollHeight;
  seen = ''; load();                                                        // the agent may have changed a note
}
$('#chat-form').addEventListener('submit', e => { e.preventDefault(); const text = chatInput.value.trim(); if (!text || chat.busy) return; chatInput.value = ''; ask(text); });
$('#chat-clear').onclick = async () => { if (chat.busy) return; try { await api('conversation/new', 'POST'); } catch {} chat.count = -1; loadChat(); };
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (chat.abort) chat.abort.abort(); sheet.hidden = true; });

/* ---------------- go ---------------- */
await load();
if (D) {
  if (T.running && Date.now() >= T.endsAt) finish();                        // the cycle ended while the page was closed
  loadWeather();
  if (new URLSearchParams(location.search).has('routines')) $('#routines-open').click();
}
loadChat();
onVaultChange(() => { load(); if (!chat.busy) loadChat(); if (!sheet.hidden) loadRoutines(); });
window.aether = { get data() { return D; }, S, T, weather, load, go, select, toggle, startTimer, pause, stop, setCity, replan, accept };
