// Aether — the Learn screen: Tracks of Cards made from a job posting or a topic, and the Lesson the agent writes for a Card.
import { el, esc, pad2, stamp, fitStage, api, md, readStream, onVaultChange } from './common.js';
import { t, tn, label, cost } from './i18n.js';
import { mount } from './router.js';
import { conn } from './menu.js';

const stage = mount('learn');
const $ = (s, root = stage) => root.querySelector(s);          // this screen's own elements, also while another screen is shown
fitStage(stage);

let data = { tracks: [], skills: { lesson: false, video: false }, models: ['sonnet'] }, cur = null;
let work = null;      // the job the agent is doing for this screen: { kind: 'breakdown' | 'lesson', track, card, step, said }
let win = null;       // the Card whose window is open: { card, tab }
let told = null;      // how the last breakdown ended, until the next thing the user does: { track, ok, text }
const ended = {};     // card id → how its last Lesson job ended: { error, said, cost }
const MODEL_KEY = 'aether-learn-model';
let model = ''; try { model = localStorage.getItem(MODEL_KEY) || ''; } catch {}

const HEX = '<svg viewBox="0 0 24 24"><path d="M12 1.5 21.1 6.75V17.25L12 22.5 2.9 17.25V6.75Z" fill="none" stroke="currentColor"/><path d="M12 7.2 16.2 9.6V14.4L12 16.8 7.8 14.4V9.6Z" fill="currentColor" fill-opacity=".6"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor"/><path d="M9.8 7.6 16.6 12 9.8 16.4Z" fill="none" stroke="currentColor" stroke-linejoin="round"/></svg>';
const enc = encodeURIComponent;
const all = tr => tr.sections.flatMap(s => s.cards);
const host = link => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };
const sourceText = tr => (tr.kind === 'link' ? host(tr.source) : tr.kind === 'text' ? t('ln.src.text') : tr.source || t('ln.src.hand'));
const lessonUrl = (tr, c) => `/api/learn/tracks/${enc(tr.id)}/cards/${enc(c.id)}/lesson`;
const busyWith = (kind, id) => !!work && work.kind === kind && (kind === 'lesson' ? work.card === id : work.track === id);

/* ---------------- left: the Tracks ---------------- */
const plist = $('#plist');
function drawList() {
  plist.innerHTML = '';
  data.tracks.forEach(tr => {
    const pct = tr.total ? Math.round((tr.done / tr.total) * 100) : 0, busy = busyWith('breakdown', tr.id);
    const c = el('div', `pcard tcard${cur && tr.id === cur.id ? ' on' : ''}${busy ? ' busy' : ''}`,
      `<div class="t">${esc(tr.title)}</div><div class="d">${esc(sourceText(tr))}</div>
       <div class="s">${busy ? t('ln.breaking') : `${tn('ln.cards', tr.total)} · ${t('ln.pct', { n: pct })}`}</div>
       <i class="bar"><i></i></i><span class="date">${esc(stamp(tr.created).split(' · ')[0])}</span>`);
    $('.bar i', c).style.width = pct + '%';
    c.addEventListener('click', () => open(tr.id));
    plist.append(c);
  });
  if (!data.tracks.length) plist.append(el('div', 'empty', t('ln.tracks.none')));
}
$('#empty').addEventListener('click', async () => {
  try { const tr = await api('learn/tracks', 'POST', { source: t('ln.track.name') }); put(tr); open(tr.id); rename(); }
  catch (err) { alert(err.message); }
});

/* ---------------- top: the bar that turns a posting or a topic into Cards ---------------- */
const seek = $('#seek'), input = $('#seek-input'), dest = $('#dest');
let into = 'new';
function drawSeek() {
  if (!cur && into === 'cur') into = 'new';
  dest.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.to === into); if (b.dataset.to === 'cur') b.disabled = !cur; });
  const go = $('#seek-go');
  go.disabled = !!work; go.innerHTML = work ? t('ln.seek.busy') : t('ln.seek.go');
}
dest.addEventListener('click', e => { const to = e.target.closest('button')?.dataset.to; if (to) { into = to; drawSeek(); input.focus(); } });
seek.addEventListener('submit', async e => {
  e.preventDefault();
  const source = input.value.trim();
  if (!source || work) return;
  try {
    const target = into === 'cur' && cur ? cur : null;
    const tr = target || await api('learn/tracks', 'POST', { source });
    if (!target) { put(tr); open(tr.id); }
    input.value = '';
    await breakdown(tr.id, target ? source : '');
  } catch (err) { alert(err.message); }
});

/* ---------------- the agent at work ---------------- */
// Follows one job of the agent to its end and returns how it went. The job goes on when another screen is shown.
async function follow(job, url, body) {
  const mine = work = { ...job, step: '', said: '', error: '', cost: 0, added: 0 };
  stage.classList.add('speaking'); draw();
  try {
    const r = await fetch('/api/' + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'text') mine.said += ev.delta;
      else if (ev.type === 'step') { const a = label('step', ev.action); mine.step = ev.target ? `${a}: ${ev.target}` : a; }
      else if (ev.type === 'error') mine.error = ev.text;
      else if (ev.type === 'done') { mine.cost = ev.cost; mine.added = ev.added || 0; }
      paintWork();
    });
  } catch (e) { mine.error = e.message || t('err.server'); }
  work = null; stage.classList.remove('speaking');
  return mine;
}
async function breakdown(id, source = '') {
  if (work) return;
  told = null;
  const r = await follow({ kind: 'breakdown', track: id }, `learn/tracks/${enc(id)}/breakdown`, { source });
  const mine = told = { track: id, ok: !r.error, text: r.error || `${tn('ln.added', r.added)} · ${t('cost.equiv.caps', { cost: cost(r.cost) })}` };
  await refresh();
  if (mine.ok) setTimeout(() => { if (told === mine) { told = null; paintWork(); } }, 9000);     // good news steps aside; an error stays until clicked
}
async function writeLesson(id) {
  if (work || !cur || !data.skills.lesson) return;
  const track = cur.id;
  delete ended[id];
  const r = await follow({ kind: 'lesson', track, card: id }, `learn/tracks/${enc(track)}/cards/${enc(id)}/lesson`, { model });
  ended[id] = { error: r.error, said: r.said, cost: r.cost };
  await refresh();
  // the agent may answer without having saved the file: say so instead of calling it written
  if (!r.error && !data.tracks.find(x => x.id === track)?.sections.some(s => s.cards.some(c => c.id === id && c.lesson))) { ended[id].error = t('ln.lesson.nofile'); paintWork(); }
}
// what changes while the agent works: the line under the board's title, and the box in the Card's window
function paintWork() {
  const status = $('#b-status'), how = $('#how');
  const breaking = cur && busyWith('breakdown', cur.id), mine = cur && told?.track === cur.id ? told : null;
  status.hidden = !(breaking || mine); how.hidden = !status.hidden;
  status.className = `status${breaking ? '' : mine?.ok ? ' ok' : ' err'}`;
  if (breaking) status.textContent = `${t('ln.breaking')} · ${work.step || t('step.thinking')}…`;
  else if (mine) status.textContent = mine.text;
  const box = $('#w-work'), id = win?.card;
  if (!id) return;
  const writing = busyWith('lesson', id), end = ended[id];
  box.hidden = !(writing || end);
  if (writing) box.innerHTML = `<small>${esc(work.step || t('step.thinking'))}…</small>${work.said ? md(work.said) : ''}`;
  else if (end) box.innerHTML = end.error ? `<p class="err">${esc(end.error)}</p>` : `<small class="ok">${t('ln.lesson.done', { cost: t('cost.equiv.caps', { cost: cost(end.cost) }) })}</small>${md(end.said)}`;
}
$('#b-status').addEventListener('click', () => { if (!work) { told = null; paintWork(); } });

/* ---------------- centre: the board ---------------- */
const lanes = $('#lanes');
// a name edited where it stands: Enter or leaving saves, Esc gives up
function edit(node, save) {
  if (!node || node.isContentEditable) return;
  const was = node.textContent;
  node.contentEditable = 'plaintext-only'; node.focus();
  getSelection().selectAllChildren(node);
  let over = false;
  const finish = keep => {
    if (over) return; over = true;
    node.removeEventListener('keydown', key); node.removeEventListener('blur', blur);
    const v = node.textContent.replace(/\s+/g, ' ').trim();
    node.contentEditable = 'false'; node.textContent = was;
    if (keep && v && v !== was) save(v); else draw();
  };
  const key = e => { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') { e.stopPropagation(); finish(false); } };
  const blur = () => finish(true);
  node.addEventListener('keydown', key); node.addEventListener('blur', blur);
}
const editing = () => !!$('[contenteditable="plaintext-only"]') || !!$('.addcard input') || !$('#sheet').hidden;

function cardHtml(c) {
  const writing = busyWith('lesson', c.id);
  return `<span class="tick" role="checkbox" aria-checked="${c.done}" title="${esc(t(c.done ? 'ln.card.undo' : 'ln.card.tick'))}"></span>
    <div class="t">${esc(c.title)}</div>${c.about ? `<div class="d">${esc(c.about)}</div>` : ''}${c.practice ? `<div class="p">${esc(c.practice)}</div>` : ''}
    ${c.link ? `<a class="ext" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${esc(host(c.link))} ↗</a>` : ''}
    <div class="foot"><button class="go${writing ? ' busy' : c.lesson ? ' ready' : ''}"><i></i>${t(writing ? 'ln.card.writing' : c.lesson ? 'ln.card.open' : 'ln.card.write')}</button>
    <span class="tools"><button data-a="edit" title="${esc(t('ln.card.edit'))}">✎</button><button data-a="del" title="${esc(t('ln.card.del.tip'))}">×</button></span></div>`;
}
function drawBoard() {
  const tr = cur, top = lanes.scrollTop;
  const title = $('#b-title');
  if (!title.isContentEditable) title.textContent = tr.title.toUpperCase();
  const pct = tr.total ? Math.round((tr.done / tr.total) * 100) : 0;
  $('#b-sub').innerHTML = [tr.kind === 'link' ? `<a href="${esc(tr.source)}" target="_blank" rel="noopener noreferrer">${esc(host(tr.source))} ↗</a>` : esc(sourceText(tr)), esc(tr.summary)].filter(Boolean).join(' &nbsp;·&nbsp; ');
  $('#b-count').textContent = t('ln.count', { done: tr.done, total: tr.total });
  $('#b-meter').style.width = pct + '%';
  lanes.innerHTML = '';
  tr.sections.forEach((s, i) => {
    const lane = el('div', 'lane', `<div class="lhead">${HEX}<span class="n">${pad2(i + 1)}</span><span class="name" title="${esc(t('ln.rename.tip'))}">${esc(s.name)}</span>
      <span class="c">${s.cards.filter(c => c.done).length} / ${s.cards.length}</span><i></i>
      <span class="tools"><button data-a="up" title="${esc(t('ln.section.up'))}">↑</button><button data-a="down" title="${esc(t('ln.section.down'))}">↓</button><button data-a="del" title="${esc(t('ln.section.del'))}">×</button></span></div><div class="grid"></div>`);
    lane.dataset.section = s.name;
    const grid = $('.grid', lane);
    s.cards.forEach(c => {
      const card = el('div', `lcard${c.done ? ' done' : ''}${win?.card === c.id ? ' on' : ''}`, cardHtml(c));
      card.dataset.card = c.id; card.draggable = true;
      grid.append(card);
    });
    grid.append(el('div', 'addcard', t('ln.card.new')));
    lanes.append(lane);
  });
  if (!tr.sections.length) {
    const none = el('div', 'none', `<b>${t('ln.none.title')}</b>${t(busyWith('breakdown', tr.id) ? 'ln.none.busy' : 'ln.none.text')}`);
    lanes.append(none);
  }
  lanes.append(el('div', 'addlane', t('ln.section.add')));
  lanes.scrollTop = top;
  paintWork();
}

// One change to the open Track; the server answers with the Track as it now is.
async function change(op, id = cur?.id) {
  if (!id) return null;
  told = null;
  try { const tr = await api('learn/tracks/' + enc(id), 'PATCH', op); conn(true); put(tr); return tr; }
  catch (err) { alert(err.message); await refresh(); return null; }
}
function put(tr) {
  const i = data.tracks.findIndex(x => x.id === tr.id);
  if (i >= 0) data.tracks[i] = tr; else data.tracks.unshift(tr);
  if (cur?.id === tr.id) cur = tr;
  draw();
}
const sectionOf = id => cur.sections.find(s => s.cards.some(c => c.id === id));
const cardOf = id => (cur ? all(cur).find(c => c.id === id) : null);
async function removeCard(id) {
  const c = cardOf(id);
  if (!c || (c.lesson && !confirm(t('ln.confirm.card', { name: c.title })))) return;
  if (win?.card === id) win = null;
  await change({ op: 'card.remove', card: id });
}
function addSection() {
  const row = $('.addlane', lanes);
  if (!row || row.isContentEditable) return;
  row.textContent = t('ln.section.name');
  edit(row, v => change({ op: 'section.add', name: v }));
  row.addEventListener('blur', () => { row.textContent = t('ln.section.add'); }, { once: true });
}
function addCard(tile) {
  if ($('input', tile)) return;
  const section = tile.closest('.lane').dataset.section, box = el('input');
  box.maxLength = 90; box.placeholder = t('ln.card.name');
  tile.textContent = ''; tile.append(box); box.focus();
  let sent = false;
  const done = async ok => {
    if (sent) return; sent = true;
    const title = box.value.trim(), before = new Set(all(cur).map(c => c.id));
    if (!ok || !title) { draw(); return; }
    const tr = await change({ op: 'card.add', section, title });
    const made = tr && all(tr).find(c => !before.has(c.id));
    if (made) openSheet(made.id);                              // straight to the rest of its fields
  };
  box.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
  box.addEventListener('blur', () => done(true));
}

lanes.addEventListener('click', e => {
  const at = s => e.target.closest(s);
  if (at('a.ext') || at('[contenteditable="plaintext-only"]') || at('input')) return;
  const card = at('.lcard'), lane = at('.lane'), a = at('[data-a]')?.dataset.a;
  if (card) {
    const id = card.dataset.card;
    if (at('.tick')) change({ op: 'card.change', card: id, done: !card.classList.contains('done') });
    else if (a === 'edit') openSheet(id);
    else if (a === 'del') removeCard(id);
    else openWin(id);
  } else if (at('.addcard')) addCard(at('.addcard'));
  else if (at('.addlane')) addSection();
  else if (lane && at('.lhead')) {
    const name = lane.dataset.section, i = cur.sections.findIndex(s => s.name === name), s = cur.sections[i];
    if (a === 'up' && i > 0) change({ op: 'section.move', section: name, to: i - 1 });
    else if (a === 'down' && i < cur.sections.length - 1) change({ op: 'section.move', section: name, to: i + 1 });
    else if (a === 'del') { if (!s.cards.length || confirm(t('ln.confirm.section', { name, n: s.cards.length }))) change({ op: 'section.remove', section: name }); }
    else if (at('.name')) edit(at('.name'), v => change({ op: 'section.change', section: name, name: v }));
  }
});

// a Card is moved by dragging it: onto another Card (before or after it) or into a section
let drag = null;
const clearMarks = () => lanes.querySelectorAll('.before, .after, .into, .drag').forEach(n => n.classList.remove('before', 'after', 'into', 'drag'));
const firstHalf = (e, node) => { const r = node.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; };
lanes.addEventListener('dragstart', e => {
  const c = e.target.closest?.('.lcard');
  if (!c) return;
  drag = c.dataset.card; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag);
  requestAnimationFrame(() => c.classList.add('drag'));
});
lanes.addEventListener('dragend', () => { drag = null; clearMarks(); });
lanes.addEventListener('dragover', e => {
  const lane = drag && e.target.closest?.('.lane');
  if (!lane) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const over = e.target.closest('.lcard'), dragged = lanes.querySelector('.drag');
  clearMarks(); dragged?.classList.add('drag');
  if (over && over.dataset.card !== drag) over.classList.add(firstHalf(e, over) ? 'before' : 'after');
  else if (!over) $('.grid', lane).classList.add('into');
});
lanes.addEventListener('drop', e => {
  const lane = drag && e.target.closest?.('.lane');
  if (!lane) return;
  e.preventDefault();
  const ids = [...lane.querySelectorAll('.lcard')].map(x => x.dataset.card).filter(id => id !== drag);
  const over = e.target.closest('.lcard');
  const to = over && over.dataset.card !== drag ? ids.indexOf(over.dataset.card) + (firstHalf(e, over) ? 0 : 1) : ids.length;
  const card = drag; drag = null; clearMarks();
  change({ op: 'card.move', card, section: lane.dataset.section, to });
});

// the title is shown in capitals and edited as it was written
function rename() {
  const node = $('#b-title');
  if (!cur || node.isContentEditable) return;
  node.textContent = cur.title;
  edit(node, v => change({ op: 'track', title: v }));
}
$('#b-title').addEventListener('click', rename);
$('#b-section').addEventListener('click', () => { lanes.scrollTop = lanes.scrollHeight; addSection(); });
$('#b-again').addEventListener('click', () => { if (cur && !work) breakdown(cur.id); });
$('#b-del').addEventListener('click', async () => {
  if (!cur || busyWith('breakdown', cur.id) || !confirm(t('ln.confirm.track', { name: cur.title }))) return;
  try { data.tracks = (await api('learn/tracks/' + enc(cur.id), 'DELETE')).tracks; win = null; cur = null; open(data.tracks[0]?.id); }
  catch (err) { alert(err.message); }
});

/* ---------------- a Card, field by field ---------------- */
const sheet = $('#sheet'), cform = $('#cform'), F = cform.elements;
let sheetCard = null;
function openSheet(id) {
  const c = cardOf(id);
  if (!c) return;
  sheetCard = id;
  F.title.value = c.title; F.about.value = c.about; F.practice.value = c.practice; F.link.value = c.link;
  F.section.innerHTML = cur.sections.map(s => `<option${s === sectionOf(id) ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
  sheet.hidden = false; F.title.focus();
}
const closeSheet = () => { sheet.hidden = true; sheetCard = null; };
$('#c-cancel').addEventListener('click', closeSheet);
sheet.addEventListener('mousedown', e => { if (e.target === sheet) closeSheet(); });
$('#c-del').addEventListener('click', () => { const id = sheetCard; closeSheet(); removeCard(id); });
cform.addEventListener('submit', async e => {
  e.preventDefault();
  const id = sheetCard, from = sectionOf(id)?.name, to = F.section.value;
  const d = { op: 'card.change', card: id, title: F.title.value, about: F.about.value, practice: F.practice.value, link: F.link.value.trim() };
  closeSheet();
  if ((await change(d)) && to && to !== from) await change({ op: 'card.move', card: id, section: to });
});

/* ---------------- the window of a Card: its Lesson, and the place kept for the video ---------------- */
const lwin = $('#lwin'), view = $('#w-view');
function openWin(id, tab = 'lesson') { win = { card: id, tab }; draw(); }
function closeWin() { win = null; draw(); }
function drawWin() {
  const c = win && cur ? cardOf(win.card) : null;
  if (!c) { win = null; lwin.hidden = true; view.dataset.key = ''; view.innerHTML = ''; return; }
  lwin.hidden = false;
  const list = all(cur), i = list.indexOf(c), writing = busyWith('lesson', c.id), video = win.tab === 'video';
  $('#w-title').textContent = c.title.toUpperCase();
  $('#w-sub').textContent = `${sectionOf(c.id).name} · ${cur.title} · ${i + 1} / ${list.length}`;
  $('#w-tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === win.tab));
  if (!data.models.includes(model)) model = data.models[0];
  $('#w-model').textContent = model;
  const go = $('#w-go');
  go.disabled = writing; go.classList.toggle('off', !writing && (!!work || !data.skills.lesson));
  go.innerHTML = t(writing ? 'ln.lesson.writing' : c.lesson ? 'ln.lesson.again' : 'ln.lesson.write');
  go.hidden = $('#w-model').hidden = video;
  const tab = $('#w-tab'); tab.hidden = video || !c.lesson; tab.href = lessonUrl(cur, c);
  $('#w-prev').disabled = i <= 0; $('#w-next').disabled = i >= list.length - 1;
  $('#w-info').innerHTML = `<div class="lab">${t('ln.f.about')}</div><p>${esc(c.about) || `<span class="small">${t('ln.nothing')}</span>`}</p>
    <div class="lab">${t('ln.f.practice')}</div><p>${esc(c.practice) || `<span class="small">${t('ln.nothing')}</span>`}</p>
    ${c.link ? `<div class="lab">${t('ln.f.link.short')}</div><p><a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${esc(host(c.link))} ↗</a></p>` : ''}
    <button type="button" class="mark${c.done ? ' on' : ''}" id="w-done"><i></i>${t(c.done ? 'ln.win.learned' : 'ln.win.learn')}</button>
    <p class="small">${c.lesson ? t('ln.lesson.at', { date: stamp(c.lesson) }) : t('ln.lesson.never')}</p>`;
  // the page of the Lesson is rebuilt only when it is another one: a redraw must not reload what is being read
  const key = video ? `video ${data.skills.video}` : c.lesson ? `${c.id} ${c.lesson}` : `none ${c.id} ${writing} ${!!work} ${data.skills.lesson}`;
  if (view.dataset.key !== key) {
    view.dataset.key = key;
    if (video) view.innerHTML = `<div class="lnone"><div class="frame">${PLAY}<span class="seal${data.skills.video ? '' : ' warn'}">${t(data.skills.video ? 'ln.video.installed' : 'ln.video.missing')}</span></div>
      <b>${t('ln.video.title')}</b>${t('ln.video.text')}<br><button type="button" class="solid off" disabled>${t('ln.video.go')}</button></div>`;
    else if (c.lesson) {
      view.innerHTML = '';
      // The file the agent wrote runs with an origin of its own and cannot reach Aether: the server sends it with a
      // "sandbox" policy, which also holds when it is opened in a tab (docs/adr/0016).
      const frame = el('iframe');
      frame.referrerPolicy = 'no-referrer'; frame.title = c.title; frame.src = `${lessonUrl(cur, c)}?v=${Date.parse(c.lesson)}`;
      view.append(frame);
    } else view.innerHTML = `<div class="lnone"><b>${t(writing ? 'ln.lesson.writing' : 'ln.lesson.none')}</b>${t(writing ? 'ln.lesson.wait' : 'ln.lesson.what')}
      ${data.skills.lesson ? `<br><button type="button" class="solid" id="w-go2"${writing || work ? ' disabled' : ''}>${t(writing ? 'ln.lesson.writing' : work ? 'ln.seek.busy' : 'ln.lesson.write')}</button>` : `<p class="warn">${t('ln.lesson.noskill')}</p>`}</div>`;
  }
  paintWork();
}
lwin.addEventListener('mousedown', e => { if (e.target === lwin) closeWin(); });
lwin.addEventListener('click', e => {
  const at = s => e.target.closest(s), c = win && cardOf(win.card);
  if (!c) return;
  if (at('#w-close')) closeWin();
  else if (at('[data-tab]')) { win.tab = at('[data-tab]').dataset.tab; drawWin(); }
  else if (at('#w-go') || at('#w-go2')) { if (!c.lesson || confirm(t('ln.confirm.again'))) writeLesson(c.id); }
  else if (at('#w-model')) { model = data.models[(data.models.indexOf(model) + 1) % data.models.length]; try { localStorage.setItem(MODEL_KEY, model); } catch {} drawWin(); }
  else if (at('#w-done')) change({ op: 'card.change', card: c.id, done: !c.done });
  else if (at('#w-prev') || at('#w-next')) { const list = all(cur), n = list[list.indexOf(c) + (at('#w-next') ? 1 : -1)]; if (n) openWin(n.id, win.tab); }
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !stage.isConnected || $('[contenteditable="plaintext-only"]')) return;
  if (!sheet.hidden) closeSheet(); else if (win) closeWin();
});

/* ---------------- loading ---------------- */
function draw() {
  stage.classList.toggle('open', !!cur);
  drawList(); drawSeek();
  if (cur) drawBoard();
  drawWin();
}
function open(id) {
  cur = data.tracks.find(x => x.id === id) || data.tracks[0] || null;
  if (win && !(cur && cardOf(win.card))) win = null;
  history.replaceState(null, '', location.pathname + (cur ? '#' + enc(cur.id) : ''));
  lanes.scrollTop = 0;
  draw();
}
async function refresh(id) {
  try {
    data = await api('learn');
    conn(true);
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    cur = data.tracks.find(x => x.id === want) || data.tracks[0] || null;
    draw();
  } catch { conn(false); }
}
await refresh();
onVaultChange(() => { if (!editing()) refresh(); }, 600, stage);
// called by the router each time this screen is put on the stage; "learn#id" opens that Track
export function show({ hash }) {
  if (hash && hash !== cur?.id && data.tracks.some(x => x.id === hash)) open(hash);
  else if (cur) history.replaceState(null, '', location.pathname + '#' + enc(cur.id));
}
export const aether = { refresh, get data() { return data; }, get cur() { return cur; }, get work() { return work; }, get win() { return win; } };
