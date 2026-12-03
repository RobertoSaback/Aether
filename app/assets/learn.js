// Aether — the Learn screen: Tracks of Cards made from a job posting, a Course or a topic, their Path and Resources, and the
// Lesson the agent writes for a Card.
import { el, esc, pad2, stamp, fitStage, api, md, readStream, onVaultChange } from './common.js';
import { t, tn, label, cost } from './i18n.js';
import { mount } from './router.js';
import { conn } from './menu.js';
import { initRecall, openRecall, recalling } from './recall.js';
import { onLook, accentHex } from './look.js';

const stage = mount('learn');
const $ = (s, root = stage) => root.querySelector(s);          // this screen's own elements, also while another screen is shown
fitStage(stage);

let data = { tracks: [], jobs: [], skills: { lesson: false, video: false }, models: ['sonnet'] };
let cur = null;      // the Track on the board; none means every Track that is switched on
let q = '';          // what the Cards on the board are filtered by
const shelf = new Set();   // the Tracks whose stored Cards are shown
let work = null;      // the job the agent is doing for this screen: { kind: 'breakdown' | 'lesson', track, card, step, said }
let win = null;       // the Card whose window is open: { track, card, tab }
let shows = 'cards';  // what the board of one Track shows: its Cards, or its Path and Resources
let told = null;      // how the last breakdown ended, until the next thing the user does: { track, ok, text }
const ended = {};     // card id → how its last Lesson job ended: { error, said, cost }
const filmed = {};    // card id → how its last video job ended: { error, said, cost }
const MODEL_KEY = 'aether-learn-model';
let model = ''; try { model = localStorage.getItem(MODEL_KEY) || ''; } catch {}

const HEX = '<svg viewBox="0 0 24 24"><path d="M12 1.5 21.1 6.75V17.25L12 22.5 2.9 17.25V6.75Z" fill="none" stroke="currentColor"/><path d="M12 7.2 16.2 9.6V14.4L12 16.8 7.8 14.4V9.6Z" fill="currentColor" fill-opacity=".6"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor"/><path d="M9.8 7.6 16.6 12 9.8 16.4Z" fill="none" stroke="currentColor" stroke-linejoin="round"/></svg>';
const enc = encodeURIComponent;
const all = tr => tr.sections.flatMap(s => s.cards);
const host = link => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };
const sourceText = tr => (tr.kind === 'link' ? host(tr.source) : tr.kind === 'text' ? t('ln.src.text') : tr.source || t('ln.src.hand')) + (tr.course ? ` · ${t('ln.src.course')}` : '');
const lessonUrl = (tr, c) => `/api/learn/tracks/${enc(tr.id)}/cards/${enc(c.id)}/lesson`;
const plain = v => String(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const byId = id => data.tracks.find(x => x.id === id) || null;
const visible = () => (cur ? [cur] : data.tracks.filter(x => x.shown));       // the Tracks whose Cards are on the board
const busyWith = (kind, id) => !!work && work.kind === kind && (kind === 'lesson' || kind === 'video' || kind === 'cover' ? work.card === id : work.track === id);
const TRACK_JOBS = { breakdown: 'ln.breaking', posting: 'ln.toint.busy', path: 'ln.path.busy', resources: 'ln.res.busy' };   // jobs about a whole Track, said under the board's title
const cardFileUrl = (tr, c, name) => `/api/learn/tracks/${enc(tr.id)}/cards/${enc(c.id)}/${name}`;

/* ---------------- left: the Tracks ---------------- */
const plist = $('#plist');
function trackCard(tr, job) {
  const pct = tr.total ? Math.round((tr.done / tr.total) * 100) : 0, busy = busyWith('breakdown', tr.id);
  const c = el('div', `pcard tcard${cur && tr.id === cur.id ? ' on' : ''}${busy ? ' busy' : ''}${tr.shown ? '' : ' off'}`,
    `<div class="t">${esc(tr.title)}</div><div class="d">${esc(job ? job.company : sourceText(tr))}</div>
     <div class="s">${busy ? t('ln.breaking') : `${tn('ln.cards', tr.total)} · ${t('ln.pct', { n: pct })}`}</div>
     <i class="bar"><i></i></i><button class="sw${tr.shown ? ' on' : ''}" role="switch" aria-checked="${tr.shown}" title="${esc(t(tr.shown ? 'ln.sw.off' : 'ln.sw.on'))}"><i></i></button>`);
  $('.bar i', c).style.width = pct + '%';
  c.addEventListener('click', e => { if (e.target.closest('.sw')) toggle(tr); else open(tr.id); });
  return c;
}
function drawList() {
  plist.innerHTML = '';
  const on = data.tracks.filter(x => x.shown);
  const allTotal = on.reduce((n, x) => n + x.total, 0), allDone = on.reduce((n, x) => n + x.done, 0);
  const every = el('div', `pcard allrow${cur ? '' : ' on'}`, `<div class="t">${t('ln.all')}</div><div class="s">${tn('ln.all.tracks', on.length)} · ${tn('ln.cards', allTotal)}</div><i class="bar"><i style="width:${allTotal ? Math.round((allDone / allTotal) * 100) : 0}%"></i></i>`);
  every.addEventListener('click', () => open(null));
  if (data.tracks.length) plist.append(every);
  // the jobs on the Interviews board come first: a switch turns one into a Track, and takes its Cards off again
  if (data.jobs.length) plist.append(el('h4', '', t('ln.jobs')));
  data.jobs.forEach(j => {
    const tr = j.track && byId(j.track);
    if (tr) { plist.append(trackCard(tr, j)); return; }
    const c = el('div', 'pcard tcard jcard off', `<div class="t">${esc(j.role)}</div><div class="d">${esc(j.company)}</div><div class="s">${t(j.link ? 'ln.job.link' : 'ln.job.nolink')}</div>
      <button class="sw" role="switch" aria-checked="false" title="${esc(t('ln.sw.job'))}"><i></i></button>`);
    c.addEventListener('click', () => activate(j));
    plist.append(c);
  });
  const linked = new Set(data.jobs.map(j => j.track).filter(Boolean)), rest = data.tracks.filter(x => !linked.has(x.id));
  if (rest.length && data.jobs.length) plist.append(el('h4', '', t('ln.others')));
  rest.forEach(tr => plist.append(trackCard(tr)));
  if (!data.tracks.length && !data.jobs.length) plist.append(el('div', 'empty', t('ln.tracks.none')));
}
// the switch of a Track: off keeps the note as it is and takes its Cards off the board
async function toggle(tr) {
  const was = cur?.id;
  await change({ op: 'track', shown: !tr.shown }, tr.id);
  if (was === tr.id && tr.shown) open(null);
}
// the switch of a job that has no Track yet: the Track is made, and the agent breaks the job down into Cards
let starting = false;
async function activate(j) {
  if (starting) return;
  starting = true;
  try {
    const tr = await api('learn/tracks', 'POST', { process: j.id });
    await refresh();
    if (!tr.total && !work) await breakdown(tr.id);
  } catch (err) { alert(err.message); }
  starting = false;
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
    const ok = await breakdown(tr.id, target ? source : '');
    // a posting that starts a Track may also go onto the Interviews board: asked every time, never assumed.
    // The agent has read the page by then: a Course is never asked about.
    const made = byId(tr.id);
    if (ok && !target && /^https?:\/\/\S+$/.test(source) && made && !made.course && !made.process && confirm(t('ln.toint.ask'))) await toInterviews(tr.id, source);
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
    if ((r.headers.get('content-type') || '').includes('application/json')) mine.process = (await r.json()).process?.id || '';     // answered at once, with no agent
    else await readStream(r, ev => {
      if (ev.type === 'text') mine.said += ev.delta;
      else if (ev.type === 'step') { const a = label('step', ev.action); mine.step = ev.target ? `${a}: ${ev.target}` : a; }
      else if (ev.type === 'phase') { mine.phase = ev; mine.said = ''; mine.step = ''; }      // a video is made in steps; each starts a clean page
      else if (ev.type === 'error') mine.error = ev.text;
      else if (ev.type === 'done') { mine.cost = ev.cost; mine.added = ev.added || 0; mine.process = ev.process || ''; mine.done = ev; }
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
  const found = r.done?.resources ? ` · ${tn('ln.added.res', r.done.resources)}` : '';
  const mine = told = { track: id, ok: !r.error, text: r.error || `${tn('ln.added', r.added)}${found} · ${t('cost.equiv.caps', { cost: cost(r.cost) })}` };
  await refresh();
  if (mine.ok) setTimeout(() => { if (told === mine) { told = null; paintWork(); } }, 9000);     // good news steps aside; an error stays until clicked
  return mine.ok;
}
// The Path, or the Resources, of a Track made before them: a job of the agent that only reads, the server writes
async function trackJob(kind, id = cur?.id) {
  if (work || !id) return;
  told = null;
  const r = await follow({ kind, track: id }, `learn/tracks/${enc(id)}/${kind}`, {});
  const said = kind === 'path' ? tn('ln.path.done', r.done?.arrows || 0) : `${tn('ln.added.res', r.done?.resources || 0)} · ${tn('ln.res.links', r.done?.links || 0)}`;
  const mine = told = { track: id, ok: !r.error, text: r.error || `${said} · ${t('cost.equiv.caps', { cost: cost(r.cost) })}` };
  await refresh();
  if (mine.ok) setTimeout(() => { if (told === mine) { told = null; paintWork(); } }, 9000);
}
// The posting a Track was made from goes onto the Interviews board as a Process, and the Track becomes that Process's.
async function toInterviews(id, link) {
  if (work) return;
  const before = told;
  const r = await follow({ kind: 'posting', track: id }, 'processes/link', { link, track: id });
  const mine = told = { track: id, ok: !r.error && !!r.process, text: r.error || (r.process ? t('ln.toint.done', { name: r.process }) : t('err.server')) };
  await refresh();
  if (mine.ok) setTimeout(() => { if (told === mine) { told = before?.ok === false ? before : null; paintWork(); } }, 9000);
}
async function writeLesson(track, id) {
  if (work || !byId(track) || !data.skills.lesson) return;
  delete ended[id];
  const r = await follow({ kind: 'lesson', track, card: id }, `learn/tracks/${enc(track)}/cards/${enc(id)}/lesson`, { model });
  ended[id] = { error: r.error, said: r.said, cost: r.cost };
  await refresh();
  // the agent may answer without having saved the file: say so instead of calling it written
  if (!r.error && !data.tracks.find(x => x.id === track)?.sections.some(s => s.cards.some(c => c.id === id && c.lesson))) { ended[id].error = t('ln.lesson.nofile'); paintWork(); }
}
// The Cover of a Card: a drawing of an object that stands for the concept, by the "anatomy" skill
async function drawCover(track, id) {
  if (work || !byId(track) || !data.skills.cover) return;
  delete ended[id];
  const r = await follow({ kind: 'cover', track, card: id }, `learn/tracks/${enc(track)}/cards/${enc(id)}/cover`, { model });
  ended[id] = { error: r.error, said: r.said, cost: r.cost, cover: true };
  await refresh();
  if (!r.error && !cardOf(byId(track), id)?.cover) ended[id].error = t('ln.cover.nofile');
  // the window of the Card may be closed: the line under the board's title says how it ended
  told = { track, ok: !ended[id].error, text: ended[id].error || `${t('ln.cover.done', { cost: t('cost.equiv.caps', { cost: cost(r.cost) }) })} · ${cardOf(byId(track), id)?.title || ''}` };
  paintWork();
}
const coverUrl = (tr, c) => `/api/learn/tracks/${enc(tr.id)}/cards/${enc(c.id)}/cover?accent=${accentHex().slice(1)}&v=${encodeURIComponent(c.cover)}`;
// The video of a Card: about half an hour of the agent and of the skill's programs, in six steps the window names.
async function makeVideo(track, id, fresh) {
  if (work || !byId(track) || !data.skills.videoSetup) return;
  delete filmed[id];
  const r = await follow({ kind: 'video', track, card: id }, `learn/tracks/${enc(track)}/cards/${enc(id)}/video`, { model, fresh });
  filmed[id] = { error: r.error, said: r.said, cost: r.cost };
  await refresh();
}
// what changes while the agent works: the line under the board's title, and the box in the Card's window
function paintWork() {
  const status = $('#b-status'), how = $('#how');
  const breaking = !!TRACK_JOBS[work?.kind] && (!cur || cur.id === work.track), mine = told && (!cur || told.track === cur.id) ? told : null;
  status.hidden = !(breaking || mine); how.hidden = !status.hidden;
  status.className = `status${breaking ? '' : mine?.ok ? ' ok' : ' err'}`;
  if (breaking) status.textContent = `${t(TRACK_JOBS[work.kind])}${cur ? '' : ' · ' + (byId(work.track)?.title || '')} · ${work.step || t('step.thinking')}…`;
  else if (mine) status.textContent = mine.text;
  const box = $('#w-work'), id = win?.card;
  if (!id) return;
  if (win.tab === 'video') {
    const filming = busyWith('video', id), was = filmed[id];
    box.hidden = !(filming || was);
    if (filming) { const p = work.phase; box.innerHTML = `<small>${p ? t('ln.video.phase', { n: p.n, of: p.of, name: t('ln.video.p.' + p.key) }) : t('step.starting')}${work.step ? ' · ' + esc(work.step) : ''}…</small>${work.said ? md(work.said) : ''}`; }
    else if (was) box.innerHTML = was.error ? `<p class="err">${esc(was.error)}</p>` : `<small class="ok">${t('ln.video.done', { cost: t('cost.equiv.caps', { cost: cost(was.cost) }) })}</small>${md(was.said)}`;
    return;
  }
  const writing = busyWith('lesson', id) || busyWith('cover', id), end = ended[id];
  box.hidden = !(writing || end);
  if (writing) box.innerHTML = `<small>${esc(work.step || t('step.thinking'))}…</small>${work.said ? md(work.said) : ''}`;
  else if (end) box.innerHTML = end.error ? `<p class="err">${esc(end.error)}</p>` : `<small class="ok">${t(end.cover ? 'ln.cover.done' : 'ln.lesson.done', { cost: t('cost.equiv.caps', { cost: cost(end.cost) }) })}</small>${md(end.said)}`;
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

// a small drawing on each card: three layers, lit from the bottom as the card goes from a lesson to learned
function glyph(c) {
  let h = 0; for (const ch of c.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 4294967296);
  const level = c.done ? 3 : c.lesson ? 1 : 0, W = 27, H = 11, cx = 32;
  let out = '', prev = null;
  for (let k = 0; k < 3; k++) {
    const cy = 46 - k * 15, on = k < level;
    const spots = [0, 1, 2].map(() => { const u = rnd() * 1.3 - 0.65, v = rnd() * 1.3 - 0.65; return [cx + (u - v) * W / 2, cy + (u + v) * H / 2]; });
    if (on && prev) out += `<path class="ln" d="M${prev[0].map(n => n.toFixed(1)).join(' ')} L${spots[0].map(n => n.toFixed(1)).join(' ')}"/>`;
    out += `<path class="${on ? 'ly on' : 'ly'}" d="M${cx} ${cy - H} L${cx + W} ${cy} L${cx} ${cy + H} L${cx - W} ${cy} Z"/><path class="${on ? 'gr on' : 'gr'}" d="M${cx - W / 2} ${cy - H / 2} L${cx + W / 2} ${cy + H / 2} M${cx + W / 2} ${cy - H / 2} L${cx - W / 2} ${cy + H / 2}"/>`
      + spots.map(([x, y], i) => `<circle class="${on ? 'on' : ''}" style="animation-delay:${-(k + i * 0.6).toFixed(1)}s" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${on ? 1.7 : 1.1}"/>`).join('');
    prev = on ? spots : null;
  }
  return `<svg class="glyph" viewBox="0 0 64 60" width="64" height="60" aria-hidden="true">${out}</svg>`;
}
function cardHtml(c, tr) {
  const writing = busyWith('lesson', c.id), drawing = busyWith('cover', c.id);
  // the Cover, once drawn, takes the place of the small drawing of layers; a click opens it large
  const art = c.cover && tr ? `<img class="cover" data-a="zoom" src="${esc(coverUrl(tr, c))}" alt="" title="${esc(t('ln.cover.zoom'))}">` : glyph(c);
  return `${art}<span class="tick" role="checkbox" aria-checked="${c.done}" title="${esc(t(c.done ? 'ln.card.undo' : 'ln.card.tick'))}"></span>
    <div class="t">${esc(c.title)}</div>${c.about ? `<div class="d">${esc(c.about)}</div>` : ''}${c.practice ? `<div class="p">${esc(c.practice)}</div>` : ''}
    ${c.link ? `<a class="ext" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${esc(host(c.link))} ↗</a>` : ''}
    <div class="foot"><button class="go${writing ? ' busy' : c.lesson ? ' ready' : ''}"><i></i>${t(writing ? 'ln.card.writing' : c.lesson ? 'ln.card.open' : 'ln.card.write')}</button>
    <span class="tools">${data.skills.cover ? `<button data-a="cover" class="${drawing ? 'busy' : ''}" title="${esc(t(drawing ? 'ln.cover.busy' : c.cover ? 'ln.cover.again' : 'ln.cover.draw'))}">◈</button>` : ''}<button data-a="edit" title="${esc(t('ln.card.edit'))}">✎</button><button data-a="${c.stored ? 'restore' : 'store'}" title="${esc(t(c.stored ? 'ln.card.restore' : 'ln.card.store'))}">${c.stored ? '↥' : '↧'}</button><button data-a="del" title="${esc(t('ln.card.del.tip'))}">×</button></span></div>`;
}
function drawBoard() {
  const list = visible(), top = lanes.scrollTop, one = !!cur, f = plain(q).trim();
  const title = $('#b-title');
  if (!title.isContentEditable) title.textContent = one ? cur.title.toUpperCase() : t('ln.all');
  title.classList.toggle('fixed', !one);
  const done = list.reduce((n, x) => n + x.done, 0), total = list.reduce((n, x) => n + x.total, 0), pct = total ? Math.round((done / total) * 100) : 0;
  $('#b-sub').innerHTML = one ? [cur.kind === 'link' ? `<a href="${esc(cur.source)}" target="_blank" rel="noopener noreferrer">${esc(host(cur.source))} ↗</a>` : esc(sourceText(cur)), esc(cur.summary)].filter(Boolean).join(' &nbsp;·&nbsp; ')
    : `${tn('ln.all.tracks', list.length)} &nbsp;·&nbsp; ${t('ln.all.sub')}`;
  $('#b-count').textContent = t('ln.count', { done, total });
  $('#b-meter').style.width = pct + '%';
  $('#b-again').hidden = $('#b-section').hidden = $('#b-del').hidden = !one;
  $('#b-toint').hidden = !(one && cur.kind === 'link' && !cur.process && !cur.course);
  const pathOn = one && shows === 'path';
  $('#b-view').hidden = !one;
  $('#b-view').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.view === (pathOn ? 'path' : 'cards')));
  $('#b-filter').hidden = pathOn;
  lanes.hidden = trail.hidden = pathOn; $('#pathview').hidden = !pathOn;
  if (pathOn) { tlinks.innerHTML = ''; drawPath(); paintWork(); return; }
  lanes.innerHTML = '';
  let hits = 0;
  list.forEach(tr => {
    if (one && !tr.shown) { lanes.append(el('div', 'none', `<b>${t('ln.off.title')}</b>${t('ln.off.text')}`)); return; }
    const made = [];
    tr.sections.forEach((s, i) => {
      const live = s.cards.filter(c => !c.stored);
      const cards = f ? live.filter(c => plain(`${c.title} ${c.about} ${c.practice} ${s.name} ${tr.title}`).includes(f)) : live;
      if (f && !cards.length) return;
      const lane = el('div', 'lane', `<div class="lhead">${HEX}<span class="n">${pad2(i + 1)}</span><span class="name" title="${esc(t('ln.rename.tip'))}">${esc(s.name)}</span>${s.weight ? `<span class="w" title="${esc(t('ln.weight.tip'))}">${s.weight}%</span>` : ''}
        <span class="c">${live.filter(c => c.done).length} / ${live.length}</span><i></i>
        <span class="tools"><button data-a="up" title="${esc(t('ln.section.up'))}">↑</button><button data-a="down" title="${esc(t('ln.section.down'))}">↓</button><button data-a="del" title="${esc(t('ln.section.del'))}">×</button></span></div><div class="grid"></div>`);
      lane.dataset.section = s.name; lane.dataset.track = tr.id;
      const grid = $('.grid', lane);
      cards.forEach(c => {
        const card = el('div', `lcard${c.done ? ' done' : ''}${win?.card === c.id && win.track === tr.id ? ' on' : ''}`, cardHtml(c, tr));
        card.dataset.card = c.id; card.draggable = !f;            // a filtered lane has no true positions to drop on
        grid.append(card); hits++;
      });
      if (!f) grid.append(el('div', 'addcard', t('ln.card.new')));
      made.push(lane);
    });
    // what the user put away: kept in the note, shown only when its drawer is opened
    const kept = tr.sections.flatMap(s => s.cards.filter(c => c.stored && (!f || plain(`${c.title} ${c.about} ${c.practice}`).includes(f))));
    if (f && !made.length && !kept.length) return;
    // every Track that is on, one under the other: each starts with its name, which opens it alone
    if (!one) {
      const head = el('div', 'tgroup', `<b>${esc(tr.title)}</b><span>${t('ln.count', { done: tr.done, total: tr.total })}</span><i></i><a class="more">${t('ln.all.open')}</a>`);
      head.dataset.track = tr.id;
      lanes.append(head);
    }
    lanes.append(...made);
    if (kept.length) {
      const open = shelf.has(tr.id) || !!f;
      const box = el('div', `sdrawer${open ? ' open' : ''}`, `<div class="shead">${t('ln.stored', { n: kept.length })}<span>${open ? '▾' : '▸'}</span></div>${open ? '<div class="grid"></div>' : ''}`);
      box.dataset.track = tr.id;
      if (open) kept.forEach(c => { const card = el('div', `lcard kept${c.done ? ' done' : ''}`, cardHtml(c, tr)); card.dataset.card = c.id; $('.grid', box).append(card); hits++; });
      lanes.append(box);
    }
    if (!tr.sections.length) lanes.append(el('div', one ? 'none' : 'none slim', `<b>${t('ln.none.title')}</b>${t(busyWith('breakdown', tr.id) ? 'ln.none.busy' : one ? 'ln.none.text' : 'ln.none.open')}`));
  });
  if (!one && !list.length) lanes.append(el('div', 'none', `<b>${t('ln.all.none.title')}</b>${t('ln.all.none.text')}`));
  else if (f && !hits) lanes.append(el('div', 'none', `<b>${t('ln.filter.none')}</b>${esc(q.trim())}`));
  if (one && cur.shown && !f) lanes.append(el('div', 'addlane', t('ln.section.add')));
  lanes.scrollTop = top;
  drawTrail(list);
  paintWork();
}

// the Cover of a Card, large, over the board; a click anywhere or Escape puts it away
function zoom(tr, c) {
  if (!tr || !c?.cover) return;
  const over = el('div', 'coverbox', `<figure><img src="${esc(coverUrl(tr, c))}" alt=""><figcaption><b>${esc(c.title)}</b><span>${esc(tr.title)}</span></figcaption></figure>`);
  const close = () => { over.remove(); document.removeEventListener('keydown', key, true); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  over.addEventListener('click', close);
  document.addEventListener('keydown', key, true);
  stage.append(over);
}

/* ---------------- the path at the right of the board: one point for each Section, tied to its lane ---------------- */
const trail = $('#trail'), tlinks = $('#tlinks');
function drawTrail(list) {
  const multi = list.length > 1;
  trail.innerHTML = `<h3>${t('ln.trail')}</h3>` + list.filter(tr => tr.shown).map(tr => (multi ? `<h4 title="${esc(tr.title)}">${esc(tr.title)}</h4>` : '') + tr.sections.map((s, i) => {
    const live = s.cards.filter(c => !c.stored), done = live.filter(c => c.done).length;
    const state = live.length && done === live.length ? ' done' : done ? ' part' : '';
    return `<a class="tnode${state}" data-track="${esc(tr.id)}" data-section="${esc(s.name)}"><i></i><small>${pad2(i + 1)}</small><b>${esc(s.name)}</b><span>${done} / ${live.length}</span></a>`;
  }).join('')).join('');
  placeLinks();
}
const laneOf = node => [...lanes.querySelectorAll('.lane')].find(l => l.dataset.track === node.dataset.track && l.dataset.section === node.dataset.section);
// a dashed line from the rule of each lane in view to its point on the path
function placeLinks() {
  const x0 = lanes.offsetLeft + lanes.clientWidth + 2, x1 = trail.offsetLeft + 6, xm = x0 + 8;
  const top = lanes.offsetTop + 6, bottom = lanes.offsetTop + lanes.clientHeight - 6;
  tlinks.innerHTML = [...trail.querySelectorAll('.tnode')].map(node => {
    const lane = laneOf(node), head = lane && lane.querySelector('.lhead');
    if (!head) return '';
    const y0 = lanes.offsetTop + head.offsetTop + head.offsetHeight / 2 - lanes.scrollTop, y1 = trail.offsetTop + node.offsetTop + 8 - trail.scrollTop;
    const seen = y0 > top && y0 < bottom && y1 > top && y1 < bottom;
    node.classList.toggle('seen', seen);
    return seen ? `<path class="${node.classList.contains('hot') ? 'hot' : ''}" data-section="${esc(node.dataset.section)}" data-track="${esc(node.dataset.track)}" d="M${x0} ${y0.toFixed(1)} H${xm} V${y1.toFixed(1)} H${x1}"/>` : '';
  }).join('');
}
lanes.addEventListener('scroll', placeLinks, { passive: true });
trail.addEventListener('scroll', placeLinks, { passive: true });
// the lane under the cursor lights its point and its line; so does the point itself
function heat(track, section) {
  trail.querySelectorAll('.tnode').forEach(n => n.classList.toggle('hot', n.dataset.track === track && n.dataset.section === section));
  tlinks.querySelectorAll('path').forEach(p => p.classList.toggle('hot', p.dataset.track === track && p.dataset.section === section));
}
lanes.addEventListener('pointerover', e => { const l = e.target.closest('.lane'); heat(l?.dataset.track, l?.dataset.section); });
lanes.addEventListener('pointerleave', () => heat());
trail.addEventListener('pointerover', e => { const n = e.target.closest('.tnode'); heat(n?.dataset.track, n?.dataset.section); });
trail.addEventListener('pointerleave', () => heat());
trail.addEventListener('click', e => {
  const n = e.target.closest('.tnode'), lane = n && laneOf(n);
  if (lane) lanes.scrollTo({ top: lane.offsetTop - 4, behavior: 'smooth' });
});
$('#b-filter').addEventListener('input', e => { q = e.target.value; lanes.scrollTop = 0; drawBoard(); });
$('#b-filter').addEventListener('keydown', e => { if (e.key === 'Escape' && q) { e.stopPropagation(); e.target.value = q = ''; drawBoard(); } });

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
const sectionOf = (tr, id) => tr.sections.find(s => s.cards.some(c => c.id === id));
const cardOf = (tr, id) => (tr ? all(tr).find(c => c.id === id) : null) || null;
async function removeCard(track, id) {
  const c = cardOf(byId(track), id);
  if (!c || (c.lesson && !confirm(t('ln.confirm.card', { name: c.title })))) return;
  if (win?.card === id && win.track === track) win = null;
  await change({ op: 'card.remove', card: id }, track);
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
  const { section, track } = tile.closest('.lane').dataset, box = el('input');
  box.maxLength = 90; box.placeholder = t('ln.card.name');
  tile.textContent = ''; tile.append(box); box.focus();
  let sent = false;
  const done = async ok => {
    if (sent) return; sent = true;
    const title = box.value.trim(), before = new Set(all(byId(track)).map(c => c.id));
    if (!ok || !title) { draw(); return; }
    const tr = await change({ op: 'card.add', section, title }, track);
    const made = tr && all(tr).find(c => !before.has(c.id));
    if (made) openSheet(track, made.id);                              // straight to the rest of its fields
  };
  box.addEventListener('keydown', e => { if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); });
  box.addEventListener('blur', () => done(true));
}

lanes.addEventListener('click', e => {
  const at = s => e.target.closest(s);
  if (at('a.ext') || at('[contenteditable="plaintext-only"]') || at('input')) return;
  const card = at('.lcard'), lane = at('.lane'), a = at('[data-a]')?.dataset.a, track = (lane || at('.sdrawer'))?.dataset.track, tr = byId(track);
  if (at('.tgroup')) open(at('.tgroup').dataset.track);
  else if (at('.shead')) { shelf.has(track) ? shelf.delete(track) : shelf.add(track); drawBoard(); }
  else if (card) {
    const id = card.dataset.card;
    if (at('.tick')) change({ op: 'card.change', card: id, done: !card.classList.contains('done') }, track);
    else if (a === 'edit') openSheet(track, id);
    else if (a === 'cover') drawCover(track, id);
    else if (a === 'zoom') zoom(tr, cardOf(tr, id));
    else if (a === 'del') removeCard(track, id);
    else if (a === 'store' || a === 'restore') { if (a === 'store' && win?.card === id) win = null; change({ op: 'card.change', card: id, stored: a === 'store' }, track); }
    else openWin(track, id);
  } else if (at('.addcard')) addCard(at('.addcard'));
  else if (at('.addlane')) addSection();
  else if (lane && tr && at('.lhead')) {
    const name = lane.dataset.section, i = tr.sections.findIndex(s => s.name === name), s = tr.sections[i];
    if (a === 'up' && i > 0) change({ op: 'section.move', section: name, to: i - 1 }, track);
    else if (a === 'down' && i < tr.sections.length - 1) change({ op: 'section.move', section: name, to: i + 1 }, track);
    else if (a === 'del') { if (!s.cards.length || confirm(t('ln.confirm.section', { name, n: s.cards.length }))) change({ op: 'section.remove', section: name }, track); }
    else if (at('.name')) edit(at('.name'), v => change({ op: 'section.change', section: name, name: v }, track));
  }
});

// a Card is moved by dragging it: onto another Card (before or after it) or into a section
let drag = null, dragTrack = null;      // the Card being dragged and the Track it is in: it may land in any Track on the board
const clearMarks = () => lanes.querySelectorAll('.before, .after, .into, .drag').forEach(n => n.classList.remove('before', 'after', 'into', 'drag'));
const firstHalf = (e, node) => { const r = node.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; };
lanes.addEventListener('dragstart', e => {
  const c = e.target.closest?.('.lcard');
  if (!c) return;
  if (!c.closest('.lane')) return;                                  // a stored Card is restored first
  drag = c.dataset.card; dragTrack = c.closest('.lane').dataset.track; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag);
  requestAnimationFrame(() => c.classList.add('drag'));
});
lanes.addEventListener('dragend', () => { drag = null; clearMarks(); });
const home = e => (drag && e.target.closest?.('.lane')) || null;
lanes.addEventListener('dragover', e => {
  const lane = home(e);
  if (!lane) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  const over = e.target.closest('.lcard'), dragged = lanes.querySelector('.drag');
  clearMarks(); dragged?.classList.add('drag');
  if (over && over.dataset.card !== drag) over.classList.add(firstHalf(e, over) ? 'before' : 'after');
  else if (!over) $('.grid', lane).classList.add('into');
});
lanes.addEventListener('drop', e => {
  const lane = home(e);
  if (!lane) return;
  e.preventDefault();
  const ids = [...lane.querySelectorAll('.lcard')].map(x => x.dataset.card).filter(id => id !== drag);
  const over = e.target.closest('.lcard');
  const to = over && over.dataset.card !== drag ? ids.indexOf(over.dataset.card) + (firstHalf(e, over) ? 0 : 1) : ids.length;
  const card = drag; drag = null; clearMarks();
  const from = dragTrack, into = lane.dataset.track;
  if (into === from) change({ op: 'card.move', card, section: lane.dataset.section, to }, from);
  else { if (win?.card === card) win = null; change({ op: 'card.send', card, track: into, section: lane.dataset.section, to }, from).then(() => refresh()); }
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
$('#b-recall').addEventListener('click', () => openRecall(cur?.id || null));
$('#b-toint').addEventListener('click', () => { if (cur && !work && confirm(t('ln.toint.ask'))) toInterviews(cur.id, cur.source); });
$('#b-del').addEventListener('click', async () => {
  if (!cur || busyWith('breakdown', cur.id) || !confirm(t('ln.confirm.track', { name: cur.title }))) return;
  try { const r = await api('learn/tracks/' + enc(cur.id), 'DELETE'); data.tracks = r.tracks; data.jobs = r.jobs; win = null; open(null); }
  catch (err) { alert(err.message); }
});

/* ---------------- a Card, field by field ---------------- */
const sheet = $('#sheet'), cform = $('#cform'), F = cform.elements;
let sheetCard = null;
function openSheet(track, id) {
  const tr = byId(track), c = cardOf(tr, id);
  if (!c) return;
  sheetCard = { track, id };
  F.title.value = c.title; F.about.value = c.about; F.practice.value = c.practice; F.link.value = c.link;
  F.after.innerHTML = all(tr).filter(x => x.id !== id).map(x => `<option value="${esc(x.id)}"${c.after?.includes(x.id) ? ' selected' : ''}>${esc(x.title)}</option>`).join('');
  F.section.innerHTML = tr.sections.map(s => `<option${s === sectionOf(tr, id) ? ' selected' : ''}>${esc(s.name)}</option>`).join('');
  F.track.innerHTML = data.tracks.map(x => `<option value="${esc(x.id)}"${x.id === track ? ' selected' : ''}>${esc(x.title)}</option>`).join('');
  $('#c-store').textContent = t(c.stored ? 'ln.card.restore.btn' : 'ln.card.store.btn');
  sheet.hidden = false; F.title.focus();
}
const closeSheet = () => { sheet.hidden = true; sheetCard = null; };
$('#c-cancel').addEventListener('click', closeSheet);
sheet.addEventListener('mousedown', e => { if (e.target === sheet) closeSheet(); });
$('#c-del').addEventListener('click', () => { const at = sheetCard; closeSheet(); removeCard(at.track, at.id); });
$('#c-store').addEventListener('click', () => { const at = sheetCard, c = cardOf(byId(at.track), at.id); closeSheet(); if (c) change({ op: 'card.change', card: at.id, stored: !c.stored }, at.track); });
cform.addEventListener('submit', async e => {
  e.preventDefault();
  const { track, id } = sheetCard, from = sectionOf(byId(track), id)?.name, to = F.section.value, other = F.track.value;
  const d = { op: 'card.change', card: id, title: F.title.value, about: F.about.value, practice: F.practice.value, link: F.link.value.trim(), after: [...F.after.selectedOptions].map(o => o.value) };
  closeSheet();
  if (!(await change(d, track))) return;
  // another Track was chosen: the Card goes there, into the section of the same name
  if (other && other !== track) { if (win?.card === id) win = null; await change({ op: 'card.send', card: id, track: other, section: to || from }, track); await refresh(); }
  else if (to && to !== from) await change({ op: 'card.move', card: id, section: to }, track);
});

/* ---------------- the window of a Card: its Lesson, and the place kept for the video ---------------- */
const lwin = $('#lwin'), view = $('#w-view');
function openWin(track, id, tab = 'lesson') { win = { track, card: id, tab }; draw(); }
function closeWin() { win = null; draw(); }
function drawWin() {
  const tr = win && byId(win.track), c = tr ? cardOf(tr, win.card) : null;
  if (!c) { win = null; lwin.hidden = true; view.dataset.key = ''; view.innerHTML = ''; return; }
  lwin.hidden = false;
  const list = all(tr).filter(x => !x.stored || x === c), i = list.indexOf(c), writing = busyWith('lesson', c.id), video = win.tab === 'video';
  $('#w-title').textContent = c.title.toUpperCase();
  $('#w-sub').textContent = `${sectionOf(tr, c.id).name} · ${tr.title} · ${i + 1} / ${list.length}`;
  $('#w-tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === win.tab));
  if (!data.models.includes(model)) model = data.models[0];
  $('#w-model').textContent = model;
  const go = $('#w-go');
  go.disabled = writing; go.classList.toggle('off', !writing && (!!work || !data.skills.lesson));
  go.innerHTML = t(writing ? 'ln.lesson.writing' : c.lesson ? 'ln.lesson.again' : 'ln.lesson.write');
  const filming = busyWith('video', c.id), canFilm = data.skills.videoSetup;
  if (video) {
    go.disabled = filming; go.classList.toggle('off', !filming && (!!work || !canFilm));
    go.innerHTML = t(filming ? 'ln.video.making' : c.video ? 'ln.video.again' : 'ln.video.go');
    go.hidden = !c.video && !filming;                             // with no video yet the button is in the middle of the window
  } else go.hidden = false;
  $('#w-model').hidden = video && go.hidden;
  const tab = $('#w-tab'); tab.hidden = video ? !c.video : !c.lesson; tab.href = video ? cardFileUrl(tr, c, 'video.html') : lessonUrl(tr, c);
  $('#w-prev').disabled = i <= 0; $('#w-next').disabled = i >= list.length - 1;
  $('#w-info').innerHTML = `<div class="lab">${t('ln.f.about')}</div><p>${esc(c.about) || `<span class="small">${t('ln.nothing')}</span>`}</p>
    <div class="lab">${t('ln.f.practice')}</div><p>${esc(c.practice) || `<span class="small">${t('ln.nothing')}</span>`}</p>
    ${c.link ? `<div class="lab">${t('ln.f.link.short')}</div><p><a href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">${esc(host(c.link))} ↗</a></p>` : ''}
    <button type="button" class="mark${c.done ? ' on' : ''}" id="w-done"><i></i>${t(c.done ? 'ln.win.learned' : 'ln.win.learn')}</button>
    <p class="small">${c.lesson ? t('ln.lesson.at', { date: stamp(c.lesson) }) : t('ln.lesson.never')}</p>`;
  // the page of the Lesson is rebuilt only when it is another one: a redraw must not reload what is being read
  const key = video ? `video ${c.id} ${c.video} ${filming} ${!!work} ${data.skills.video} ${canFilm}` : c.lesson ? `${tr.id} ${c.id} ${c.lesson}` : `none ${c.id} ${writing} ${!!work} ${data.skills.lesson}`;
  if (view.dataset.key !== key) {
    view.dataset.key = key;
    if (video && c.video && !filming) {
      view.innerHTML = '';
      // the page of the video is a document the skill built from what the agent wrote: sandboxed like a Lesson
      const frame = el('iframe');
      frame.referrerPolicy = 'no-referrer'; frame.title = c.title; frame.allow = 'fullscreen'; frame.src = `${cardFileUrl(tr, c, 'video.html')}?v=${Date.parse(c.video)}`;
      view.append(frame);
    } else if (video) view.innerHTML = `<div class="lnone"><div class="frame">${PLAY}<span class="seal${canFilm ? '' : ' warn'}">${t(canFilm ? 'ln.video.installed' : data.skills.video ? 'ln.video.nosetup' : 'ln.video.missing')}</span></div>
      <b>${t(filming ? 'ln.video.making' : 'ln.video.title')}</b>${t(filming ? 'ln.video.wait' : c.lesson ? 'ln.video.text' : 'ln.video.text.nolesson')}
      ${canFilm ? `<br><button type="button" class="solid" id="w-film"${filming || work ? ' disabled' : ''}>${t(filming ? 'ln.video.making' : work ? 'ln.seek.busy' : 'ln.video.go')}</button>` : `<p class="warn">${t(data.skills.video ? 'ln.video.setup' : 'ln.video.noskill')}</p>`}</div>`;
    else if (c.lesson) {
      view.innerHTML = '';
      // The file the agent wrote runs with an origin of its own and cannot reach Aether: the server sends it with a
      // "sandbox" policy, which also holds when it is opened in a tab (docs/adr/0020).
      const frame = el('iframe');
      frame.referrerPolicy = 'no-referrer'; frame.title = c.title; frame.src = `${lessonUrl(tr, c)}?v=${Date.parse(c.lesson)}`;
      view.append(frame);
    } else view.innerHTML = `<div class="lnone"><b>${t(writing ? 'ln.lesson.writing' : 'ln.lesson.none')}</b>${t(writing ? 'ln.lesson.wait' : 'ln.lesson.what')}
      ${data.skills.lesson ? `<br><button type="button" class="solid" id="w-go2"${writing || work ? ' disabled' : ''}>${t(writing ? 'ln.lesson.writing' : work ? 'ln.seek.busy' : 'ln.lesson.write')}</button>` : `<p class="warn">${t('ln.lesson.noskill')}</p>`}</div>`;
  }
  paintWork();
}
lwin.addEventListener('mousedown', e => { if (e.target === lwin) closeWin(); });
lwin.addEventListener('click', e => {
  const at = s => e.target.closest(s), tr = win && byId(win.track), c = tr && cardOf(tr, win.card);
  if (!c) return;
  if (at('#w-close')) closeWin();
  else if (at('[data-tab]')) { win.tab = at('[data-tab]').dataset.tab; drawWin(); }
  else if (at('#w-film') || (at('#w-go') && win.tab === 'video')) { if (confirm(t(c.video ? 'ln.video.confirm.again' : 'ln.video.confirm'))) makeVideo(tr.id, c.id, !!c.video); }
  else if (at('#w-go') || at('#w-go2')) { if (!c.lesson || confirm(t('ln.confirm.again'))) writeLesson(tr.id, c.id); }
  else if (at('#w-model')) { model = data.models[(data.models.indexOf(model) + 1) % data.models.length]; try { localStorage.setItem(MODEL_KEY, model); } catch {} drawWin(); }
  else if (at('#w-done')) change({ op: 'card.change', card: c.id, done: !c.done }, tr.id);
  else if (at('#w-prev') || at('#w-next')) { const list = all(tr).filter(x => !x.stored || x === c), n = list[list.indexOf(c) + (at('#w-next') ? 1 : -1)]; if (n) openWin(tr.id, n.id, win.tab); }
});
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !stage.isConnected || $('[contenteditable="plaintext-only"]')) return;
  if (!sheet.hidden) closeSheet(); else if (win) closeWin();
});

/* ---------------- the Path of the open Track, and what is worth reading for it (docs/adr/0028) ---------------- */
const pdiag = $('#p-diagram'), pres = $('#p-res');
const KIND_ORDER = ['guide', 'book', 'course', 'practice', 'article', 'docs', 'video'];
let mermaidReady = null, drawn = '';     // the Path on screen, with the look it was drawn in: the same one is not drawn twice
// Mermaid is a copy kept in the repository (assets/vendor), loaded the first time a Path is shown
function loadMermaid() {
  return mermaidReady ||= new Promise((ok, fail) => {
    if (window.mermaid) { ok(window.mermaid); return; }
    const sc = document.createElement('script');
    sc.src = '/assets/vendor/mermaid.min.js';
    sc.onload = () => ok(window.mermaid);
    sc.onerror = () => { mermaidReady = null; fail(new Error('mermaid')); };
    document.head.append(sc);
  });
}
// "r g b" of the theme and an opacity as #rrggbbaa: Mermaid takes no rgb() with commas in a classDef
const hexa = (c, a = 1) => '#' + [...c.split(/\s+/).map(Number), Math.round(a * 255)].map(n => n.toString(16).padStart(2, '0')).join('');
// the colours of the theme in use (dark or light), read when the Path is drawn
function look() {
  const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
  return { bg: v('--bg-2'), cream: v('--cream'), text: v('--text'), dim: v('--dim'), red: v('--red'), redc: v('--red-c'), linec: v('--line-c'), body: v('--body') };
}
function drawPath() {
  const tr = cur, has = tr.total > 0, arrows = all(tr).some(c => c.after?.length);
  $('#p-hint').textContent = has ? t(arrows ? 'ln.path.hint' : 'ln.path.none') : '';
  $('#p-draw').textContent = t(arrows ? 'ln.path.redraw' : 'ln.path.draw');
  for (const b of ['#p-draw', '#p-find']) $(b).classList.toggle('off', !has || !!work);
  drawResources(tr);
  if (!tr.path) { drawn = ''; pdiag.innerHTML = `<div class="pnone">${t('ln.path.empty')}</div>`; return; }
  const k = look(), key = `${tr.id}\n${tr.path}\n${k.cream}`;
  if (key === drawn && $('svg', pdiag)) return;
  const mine = drawn = key;
  if (!$('svg', pdiag)) pdiag.innerHTML = `<div class="pnone">${t('ln.path.loading')}</div>`;
  const code = tr.path.replace(/^\s*classDef learned .*$/m, `  classDef learned fill:${hexa(k.redc, .16)},stroke:${k.red},color:${k.cream}`);
  loadMermaid().then(m => {
    m.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', fontFamily: k.body, flowchart: { curve: 'basis', padding: 12, nodeSpacing: 28, rankSpacing: 38 },
      themeVariables: { background: k.bg, primaryColor: k.bg, primaryTextColor: k.text, primaryBorderColor: hexa(k.linec, .6), lineColor: k.dim,
        clusterBkg: k.bg, clusterBorder: hexa(k.linec, .3), titleColor: k.cream, edgeLabelBackground: k.bg, fontSize: '13px' } });
    return m.render('path-' + Math.random().toString(36).slice(2, 8), code);
  }).then(({ svg }) => {
    if (drawn !== mine) return;
    pdiag.innerHTML = svg;
    // its own size, not shrunk to the width of the panel: a long Path scrolls and stays readable
    const el2 = $('svg', pdiag), w = parseFloat(el2.style.maxWidth);
    if (w) { el2.removeAttribute('width'); el2.style.width = w + 'px'; el2.style.maxWidth = 'none'; }
    // a click on a node opens the window of its Card
    const byNode = new Map(all(tr).map(c => ['n_' + c.id.replace(/-/g, '_'), c.id]));
    pdiag.querySelectorAll('g.node').forEach(g => {
      const m = g.id.match(/(n_[a-z0-9_]+?)-\d+$/), id = m && byNode.get(m[1]);
      if (!id) return;
      g.classList.add('go'); g.addEventListener('click', () => openWin(tr.id, id));
    });
  }).catch(() => { if (drawn === mine) { drawn = ''; pdiag.innerHTML = `<div class="pnone">${t('ln.path.failed')}</div>`; } });
}
function drawResources(tr) {
  const list = (tr.resources || []).map((r, at) => ({ ...r, at })).sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.at - b.at);
  pres.innerHTML = `<h3>${t('ln.res.title')}<span>${list.length}</span></h3>` + (list.length ? list.map(r => `<div class="res">
      <span class="k">${t('ln.res.k.' + r.kind)}</span>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)} ↗</a>` : `<b>${esc(r.title)}</b>`}
      ${r.why ? `<p>${esc(r.why)}</p>` : ''}<button data-at="${r.at}" title="${esc(t('ln.res.del'))}">×</button></div>`).join('') : `<p class="empty">${t('ln.res.none')}</p>`);
}
pres.addEventListener('click', e => { const b = e.target.closest('button[data-at]'); if (b) change({ op: 'resource.remove', at: Number(b.dataset.at) }); });
$('#b-view').addEventListener('click', e => { const b = e.target.closest('button[data-view]'); if (b && cur) { shows = b.dataset.view; drawBoard(); } });
onLook(() => { if (data.tracks.length && !(cur && shows === 'path') && !editing()) drawBoard(); });   // a Cover is served in the accent of the look
onLook(() => { if (cur && shows === 'path' && !$('#pathview').hidden) { drawn = ''; drawPath(); } });     // the colours of the other theme
$('#p-draw').addEventListener('click', () => { if (cur?.total) trackJob('path'); });
$('#p-find').addEventListener('click', () => { if (cur?.total) trackJob('resources'); });

/* ---------------- loading ---------------- */
function draw() {
  stage.classList.toggle('open', !!data.tracks.length);
  drawList(); drawSeek();
  if (data.tracks.length) drawBoard();
  drawWin();
}
// a Track alone on the board, or with no id every Track that is switched on
function open(id) {
  cur = byId(id);
  if (win && !byId(win.track)) win = null;
  history.replaceState(null, '', location.pathname + (cur ? '#' + enc(cur.id) : ''));
  lanes.scrollTop = 0;
  draw();
}
async function refresh(id) {
  try {
    const first = !data.loaded;
    data = { ...(await api('learn')), loaded: true };
    conn(true);
    const want = id || cur?.id || (first ? decodeURIComponent(location.hash.slice(1)) : '');
    cur = byId(want);
    draw();
  } catch { conn(false); }
}
// Recall takes the place of the board; it hands back the Card of a Weak point, to open its Lesson
initRecall(stage, { onClose: () => refresh(), onChange: () => refresh(), openCard: (track, card, tab) => { open(track); if (byId(track)) openWin(track, card, tab === 'video' ? 'video' : 'lesson'); } });
await refresh();
onVaultChange(() => { if (!editing() && !recalling()) refresh(); }, 600, stage);
// called by the router each time this screen is put on the stage; "learn#id" opens that Track
export function show({ hash }) {
  if (hash && hash !== cur?.id && data.tracks.some(x => x.id === hash)) open(hash);
  else history.replaceState(null, '', location.pathname + (cur ? '#' + enc(cur.id) : ''));
}
export const aether = { refresh, recall: openRecall, get data() { return data; }, get cur() { return cur; }, get work() { return work; }, get win() { return win; } };
