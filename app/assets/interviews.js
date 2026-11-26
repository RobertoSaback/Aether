// Aether — the Interviews screen. On the left the companies watched, the résumé and the Openings that fit it. In the
// centre the board: one column per Step, from "Applied", and a card dragged to the right as the Process moves on; under
// it the research on the selected card (its Dossier). On the right the selected Process: Steps, Responses and notes.
import { el, esc, pad2, stamp, fitStage, api, md, readStream, onVaultChange } from './common.js';
import { t, tn, label, MON3, cost } from './i18n.js';

import { mount } from './router.js';
import { conn, refreshMenu } from './menu.js';
import { columnOf, columnCount, dropChange, byFit, sections } from './board.js';

const stage = mount('interviews');
stage.classList.add('iv', 'open');
fitStage(stage, () => {});
const $ = (s, root = stage) => root.querySelector(s);          // this screen's own elements, also while another screen is shown
const url = id => 'processes/' + encodeURIComponent(id);

let list = [], cur = null, opts = { outcomes: [], modes: [], defaults: [] };
let working = false;                                            // the agent is building a Dossier

// the datalist of countries follows the language
$('#countries').innerHTML = t('countries').map(c => `<option value="${esc(c)}">`).join('');

/* ---------------- dates ---------------- */
// "2026-11-27 14:00" → "27 NOV · 14:00"
const showDate = q => { if (!q) return ''; const [d, h] = q.split(' '); const [, m, day] = d.split('-'); return `${day} ${MON3[+m - 1]}${h ? ' · ' + h : ''}`; };
// a day of another year says which: a posting may have been up for a long time
const showDay = d => (d ? showDate(d) + (d.slice(0, 4) === String(new Date().getFullYear()) ? '' : ' ' + d.slice(0, 4)) : '');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const daysTo = q => Math.round((new Date(q.slice(0, 10) + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
const near = q => { const n = daysTo(q); return n < 0 ? t('near.past') : n === 0 ? t('near.today') : n === 1 ? t('near.tomorrow') : t('near.days', { n }); };
const stampFull = iso => { const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} ${d.getFullYear()} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

function stateOf(p) {
  if (p.outcome) return label('outcome', p.outcome).toUpperCase();
  if (p.current < 0) return t('int.state.done');
  return t('int.state.step', { n: p.current + 1, total: p.steps.length, name: p.steps[p.current].name.toUpperCase() });
}

/* ---------------- the board: one column per Step, the first is "Applied" ---------------- */
// The column of a Process is the Step it is at (the first one not done): see board.js.
const colsEl = $('#cols');
const DRAG_P = 'application/x-aether-process', DRAG_O = 'application/x-aether-opening';
function drawBoard() {
  const n = columnCount(list, opts.defaults);
  colsEl.innerHTML = '';
  for (let j = 0; j < n; j++) {
    const here = list.filter(p => columnOf(p) === j);
    const name = opts.defaults[j] || t('bd.col', { n: j + 1 });
    const col = el('div', 'pcol', `<div class="lh"><b>${esc(name.toUpperCase())}</b><span>${here.length || ''}</span></div><div class="lb"></div>`);
    col.dataset.lane = j;
    const body = $('.lb', col);
    here.forEach(p => {
      const s = p.steps[j], when = !p.outcome && p.current >= 0 ? p.steps[p.current].when : '';
      const own = s && s.name.toLowerCase() !== name.toLowerCase() ? s.name : '';
      const tag = p.outcome ? label('outcome', p.outcome) : p.current < 0 ? t('bd.done') : '';
      const c = el('div', `bcard${p.outcome ? ' ended' + (p.outcome === 'hired' ? ' win' : '') : ''}${cur && p.id === cur.id ? ' on' : ''}`,
        `<div class="t">${esc(p.company)}</div><div class="d">${esc(p.role || t('int.norole'))}</div>
         ${p.salary || p.salaryFound ? `<div class="pay" title="${esc(t(p.salary ? 'bd.pay.posted' : 'bd.pay.found'))}">${esc(p.salary || p.salaryFound)}</div>` : ''}
         ${own ? `<div class="own">${esc(own)}</div>` : ''}${tag ? `<div class="tag">${esc(tag.toUpperCase())}</div>` : ''}
         ${when ? `<div class="w">${showDate(when)}<em>${near(when)}</em></div>` : p.responses.length ? `<div class="r"><b>${showDate(p.responses[0].when)}</b>${esc(p.responses[0].text)}</div>` : ''}`);
      c.draggable = true; c.dataset.id = p.id; c.title = t('bd.drag.tip');
      const del = el('button', 'del', '×'); del.title = t('bd.del'); del.draggable = false;
      del.addEventListener('click', e => { e.stopPropagation(); remove(p); });
      c.append(del);
      c.addEventListener('click', () => open(p.id));
      c.addEventListener('dragstart', e => { e.dataTransfer.setData(DRAG_P, p.id); e.dataTransfer.setData('text/plain', p.company); e.dataTransfer.effectAllowed = 'move'; c.classList.add('drag'); stage.classList.add('dragging'); });
      c.addEventListener('dragend', endDrag);
      body.append(c);
    });
    colsEl.append(col);
  }
  if (!list.length) colsEl.append(el('div', 'hint', t('bd.empty')));
}
function endDrag() { stage.classList.remove('dragging'); stage.querySelectorAll('.pcol.aim, .bcard.drag, .ocard.drag').forEach(n => n.classList.remove('aim', 'drag')); }
const carries = (e, type) => [...(e.dataTransfer?.types || [])].includes(type);
colsEl.addEventListener('dragover', e => {
  const col = e.target.closest('.pcol'); if (!col || !(carries(e, DRAG_P) || carries(e, DRAG_O))) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  colsEl.querySelectorAll('.pcol.aim').forEach(n => n !== col && n.classList.remove('aim'));
  col.classList.add('aim');
});
colsEl.addEventListener('dragleave', e => { const col = e.target.closest('.pcol'); if (col && !col.contains(e.relatedTarget)) col.classList.remove('aim'); });
colsEl.addEventListener('drop', async e => {
  const col = e.target.closest('.pcol'); if (!col) return;
  e.preventDefault();
  const j = +col.dataset.lane, opening = e.dataTransfer.getData(DRAG_O), id = e.dataTransfer.getData(DRAG_P);
  endDrag();
  if (opening) return applyTo(...JSON.parse(opening));          // an Opening dropped on the board is an application
  const p = list.find(x => x.id === id), change = p && dropChange(p, j);
  if (!change) return;
  try {
    const next = await api(url(p.id), 'PATCH', change);
    const i = list.findIndex(x => x.id === p.id); if (i >= 0) list[i] = next;
    if (cur?.id === p.id) { cur = next; drawProcess(); }
    drawBoard();
  } catch (err) { alert(err.message); drawBoard(); }
});

// A Process put there by mistake, or one not worth keeping: it leaves the board and goes to the vault's trash folder.
async function remove(p) {
  if (!confirm(t('bd.del.confirm', { company: p.company, role: p.role || t('int.norole') }))) return;
  try {
    await api(url(p.id), 'DELETE');
    if (cur?.id === p.id) { cur = null; history.replaceState(null, '', location.pathname); }
    await refresh();
    await loadOpenings();                                        // the Opening it came from can be applied to again
  } catch (err) { alert(err.message); }
}

/* ---------------- a new application, typed by hand ---------------- */
const form = $('#form');
// …or from the link of its posting: a known job board answers at once, any other page is read by the agent
const plink = $('#plink');
let linking = false;
plink.addEventListener('submit', async e => {
  e.preventDefault();
  const link = plink.link.value.trim(), go = $('button', plink), sub = $('.sub', $('#board'));
  if (!link || linking) return;
  linking = true; go.disabled = true; plink.classList.add('busy');
  let made = '', error = '';
  try {
    const r = await fetch('/api/processes/link', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ link }) });
    if (!r.ok) throw new Error((await r.json()).error);
    if ((r.headers.get('content-type') || '').includes('application/json')) made = (await r.json()).process.id;
    else await readStream(r, ev => {
      if (ev.type === 'step') { const a = label('step', ev.action); sub.textContent = `${t('bd.link.reading')} · ${ev.target ? `${a}: ${ev.target}` : a}`.toUpperCase(); }
      else if (ev.type === 'text') sub.textContent = t('bd.link.reading');
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') made = ev.process || '';
    });
  } catch (err) { error = err.message || t('err.server'); }
  linking = false; go.disabled = false; plink.classList.remove('busy'); sub.textContent = t('bd.sub');
  if (made) { plink.reset(); await refresh(made); await loadOpenings(); return; }
  // the posting could not be read: the form opens with the link, for the company and the role to be typed
  alert(error || t('err.server'));
  if (form.hidden && !list.some(p => p.link === link)) { form.hidden = false; form.link.value = link; form.country.value ||= t('country.default'); form.company.focus(); }
});
$('#new').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) { form.country.value ||= t('country.default'); form.company.focus(); } });
$('#cancel').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const p = await api('processes', 'POST', Object.fromEntries(new FormData(form)));
    form.reset(); form.hidden = true;
    await refresh(p.id);
  } catch (err) { alert(err.message); }
});

/* ---------------- the selected Process ---------------- */
const stepsEl = $('#steps'), notesEl = $('#p-notes'), savedEl = $('#p-saved');
async function save(change) {
  try { cur = await api(url(cur.id), 'PATCH', change); const i = list.findIndex(p => p.id === cur.id); if (i >= 0) list[i] = cur; drawBoard(); return true; }
  catch (err) { alert(err.message); return false; }
}
const saveSteps = async steps => { if (await save({ steps })) drawProcess(); };
// "step i is the current one": everything before it is done, it and the ones after are still to do
const setCurrent = i => saveSteps(cur.steps.map((s, k) => ({ ...s, done: k < i })));

function drawProcess() {
  const p = cur;
  $('#pbody').hidden = !p; $('#p-none').hidden = !!p;
  if (!p) { drawDossier(); return; }
  $('#p-company').textContent = p.company;
  $('#p-role').textContent = p.role || t('int.norole');
  const st = $('#p-state'); st.textContent = stateOf(p); st.className = 'state' + (p.outcome ? ' ended' + (p.outcome === 'hired' ? ' win' : '') : '');

  // country, currency, work mode and link: fields that look like text and save on change
  const meta = $('#p-meta'); meta.innerHTML = '';
  const field = (key, ph, width, datalist, cls) => {
    const i = el('input', cls); i.value = p[key]; i.placeholder = ph; i.style.width = width + 'px'; if (datalist) i.setAttribute('list', datalist);
    i.addEventListener('change', () => save({ [key]: i.value }).then(drawProcess));
    return i;
  };
  const mode = el('select'); mode.innerHTML = `<option value="">${t('int.m.mode')}</option>` + opts.modes.map(m => `<option value="${esc(m)}"${m === p.mode ? ' selected' : ''}>${esc(label('mode', m))}</option>`).join('');
  mode.addEventListener('change', () => save({ mode: mode.value }).then(drawProcess));
  meta.append(field('country', t('int.m.country'), 96, 'countries'), field('currency', t('int.m.currency'), 54, 'currencies'), mode, field('link', t('int.m.link'), 190, null, 'wide'));
  if (p.link) { const a = el('a', 'go', t('int.m.open')); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; meta.append(a); }
  // the salary: what the posting says, or what you were told; while it is empty, what the Dossier found shows as a hint
  const sal = field('salary', p.salaryFound ? t('int.m.salary.found', { range: p.salaryFound }) : t('int.m.salary'), 190, null, 'wide'); sal.maxLength = 70;
  meta.append(sal);

  // the Steps, the first on top: a click on a name makes it the current one
  stepsEl.innerHTML = '';
  p.steps.forEach((s, i) => {
    const now = i === p.current && !p.outcome;
    const r = el('div', `step${s.done ? ' done' : ''}${now ? ' now' : ''}`,
      `<span class="n">${i + 1}</span><span class="t" title="${esc(t('int.step.tip'))}">${esc(s.name)}</span>
       <button class="when${s.when ? ' set' : ''}" title="${esc(t('int.step.when'))}">${s.when ? showDate(s.when) : t('int.step.date')}</button>
       <input type="datetime-local" tabindex="-1" value="${s.when ? (s.when.length > 10 ? s.when.replace(' ', 'T') : s.when + 'T09:00') : ''}">
       <span class="tools"><button data-a="down" title="${esc(t('int.step.up'))}">↑</button><button data-a="up" title="${esc(t('int.step.down'))}">↓</button><button data-a="del" title="${esc(t('int.step.del'))}">×</button></span>`);
    const name = $('.t', r), picker = $('input', r);
    name.addEventListener('click', () => { if (!name.isContentEditable) setCurrent(i); });
    name.addEventListener('dblclick', () => { name.contentEditable = 'plaintext-only'; name.focus(); document.getSelection().selectAllChildren(name); });
    name.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); name.blur(); } if (ev.key === 'Escape') { name.textContent = s.name; name.blur(); } });
    name.addEventListener('blur', () => {
      if (!name.isContentEditable) return;
      name.contentEditable = 'false';
      const v = name.textContent.trim();
      if (v && v !== s.name) saveSteps(p.steps.map((x, k) => (k === i ? { ...x, name: v } : x))); else name.textContent = s.name;
    });
    $('.when', r).addEventListener('click', () => { try { picker.showPicker(); } catch { picker.focus(); } });
    picker.addEventListener('change', () => saveSteps(p.steps.map((x, k) => (k === i ? { ...x, when: picker.value.replace('T', ' ') } : x))));
    $('.tools', r).addEventListener('click', ev => {
      const a = ev.target.dataset.a; if (!a) return;
      const steps = p.steps.map(x => ({ ...x }));
      if (a === 'del') steps.splice(i, 1);
      else { const j = a === 'up' ? i + 1 : i - 1; if (j < 0 || j >= steps.length) return; [steps[i], steps[j]] = [steps[j], steps[i]]; }
      saveSteps(steps);
    });
    stepsEl.append(r);
  });

  // actions
  const acts = $('#p-acts'); acts.innerHTML = '';
  if (!p.outcome && p.current >= 0) {
    const b = el('button', 'solid', esc(t('int.complete', { name: p.steps[p.current].name.toUpperCase() })));
    b.addEventListener('click', () => setCurrent(p.current + 1));
    acts.append(b);
  }
  if (!p.outcome) {
    const add = el('input'); add.placeholder = t('int.addstep'); add.maxLength = 60;
    add.addEventListener('keydown', ev => { if (ev.key === 'Enter' && add.value.trim()) saveSteps([...p.steps, { name: add.value.trim(), done: false, when: '' }]); });
    acts.append(add);
  }
  const ends = $('#p-ends'); ends.innerHTML = `<span>${t('int.outcome')}</span>`;
  opts.outcomes.forEach(o => {
    const b = el('button', p.outcome === o ? 'on' : '', esc(label('outcome', o).toUpperCase()));
    b.addEventListener('click', () => save({ outcome: p.outcome === o ? '' : o }).then(drawProcess));   // clicking it again reopens the process
    ends.append(b);
  });
  const del = el('button', 'gone', t('bd.del.caps')); del.addEventListener('click', () => remove(p)); ends.append(del);

  if (document.activeElement !== notesEl) notesEl.value = p.notes;
  drawResponses();
  drawDossier();
}

// notes: they save themselves a moment after you stop typing
let noteTimer = null;
const flushNotes = async () => {
  clearTimeout(noteTimer); noteTimer = null;
  if (!cur || notesEl.value === cur.notes) return;
  savedEl.textContent = t('saved.busy');
  savedEl.textContent = (await save({ notes: notesEl.value })) ? t('saved.ok') : t('saved.failed');
};
notesEl.addEventListener('input', () => { savedEl.textContent = ''; clearTimeout(noteTimer); noteTimer = setTimeout(flushNotes, 900); });
notesEl.addEventListener('blur', flushNotes);

/* ---------------- Responses: what the company answered, one dated line each ---------------- */
const respIn = $('#p-resp-in'), respList = $('#p-resp-list');
function drawResponses() {
  respList.innerHTML = '';
  cur.responses.forEach((r, i) => {
    const line = el('div', 'rline', `<b>${showDate(r.when)}</b><span>${esc(r.text)}</span><button title="${esc(t('int.resp.del'))}">×</button>`);
    $('button', line).addEventListener('click', () => save({ responses: cur.responses.filter((_, k) => k !== i) }).then(ok => ok && drawResponses()));
    respList.append(line);
  });
  if (!cur.responses.length) respList.append(el('div', 'empty', t('int.resp.empty')));
}
respIn.addEventListener('keydown', async e => {
  if (e.key !== 'Enter' || !respIn.value.trim() || !cur) return;
  const text = respIn.value; respIn.value = '';
  if (await save({ response: text })) drawResponses(); else respIn.value = text;
});
// the box under the Steps shows the Responses or the notes
$('#p-tabs').addEventListener('click', e => {
  const tab = e.target.closest('a')?.dataset.tab; if (!tab) return;
  $('#p-tabs').querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  $('#p-resp').hidden = tab !== 'resp'; notesEl.hidden = tab !== 'notes';
  (tab === 'resp' ? respIn : notesEl).focus();
});

/* ---------------- the résumé: dropped on its box (or picked with a click), kept as a note in the vault ---------------- */
const cv = $('#cv'), cvFile = $('#cv-file');
let cvBusy = false, cvSaid = '';
function drawCv() {
  cv.classList.toggle('have', !!O?.resume); cv.classList.toggle('busy', cvBusy);
  $('#cv-title').textContent = t(cvBusy ? 'cv.saving' : O?.resume ? 'cv.have' : 'cv.drop');
  $('#cv-sub').textContent = cvSaid || t(O?.resume ? 'cv.have.sub' : 'cv.drop.sub');
}
const base64 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
async function sendResume(file) {
  if (!file || cvBusy) return;
  cvBusy = true; cvSaid = file.name; drawCv();
  try {
    const pdf = /\.pdf$/i.test(file.name);
    if (file.size > 5 * 1024 * 1024) throw new Error(t('cv.big'));
    const out = await api('openings/resume', 'PUT', pdf ? { name: file.name, data: base64(await file.arrayBuffer()) } : { name: file.name, text: await file.text() });
    cvSaid = '';
    setOpenings(out);
    // a new résumé is judged at once against everything the watched companies list
    if (out.waiting && out.watches.some(w => w.state === 'active')) check();
  } catch (err) { cvSaid = err.message || t('err.server'); }
  cvBusy = false; drawCv();
}
cvFile.addEventListener('change', () => { sendResume(cvFile.files[0]); cvFile.value = ''; });
cv.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cvFile.click(); } });
// a file dragged anywhere over the screen lights the box; dropped outside it, the browser must not open the file
stage.addEventListener('dragover', e => { if (!carries(e, 'Files')) return; e.preventDefault(); const on = !!e.target.closest?.('#cv'); cv.classList.toggle('aim', on); cv.classList.add('ask'); e.dataTransfer.dropEffect = on ? 'copy' : 'none'; });
stage.addEventListener('dragleave', e => { if (!e.relatedTarget) cv.classList.remove('aim', 'ask'); });
stage.addEventListener('drop', e => { if (!carries(e, 'Files')) return; e.preventDefault(); const on = !!e.target.closest?.('#cv'); cv.classList.remove('aim', 'ask'); if (on) sendResume(e.dataTransfer.files[0]); });

/* ---------------- Openings: what the boards of the watched companies list, and how each fits the résumé ---------------- */
const olist = $('#olist'), wForm = $('#w-form');
let O = null, showAll = false, checking = false;
let listOpen = false;                                           // the list of every watched company is open, where the Tags are
let selCo = '';                                                 // a watched company whose research is on show, instead of a Dossier
let selOp = null;                                               // an Opening picked from the list: its own Dossier is on show, before any application
const isSel = o => !!selOp && selOp.company === o.company && selOp.id === o.id;
const opSel = () => (selOp && O?.openings.find(isSel)) || null;
// A click on an Opening shows its Dossier, or the button that builds one: nothing is researched until that is pressed.
function pick(o) {
  selOp = { company: o.company, id: o.id };
  if (selCo || coCard) { selCo = coCard = ''; drawTags(); }
  if (!working) { work.hidden = true; work.innerHTML = ''; }
  drawOpenings();
}
const tagOf = company => O?.watches.find(w => w.company === company)?.tag || '';
const fresh = o => O.viewedBefore != null && o.seen > O.viewedBefore && o.state === 'new' && (o.fit === 'high' || o.fit === 'medium');
async function applyTo(company, id) {
  try { const out = await api(`openings/${encodeURIComponent(company)}/${encodeURIComponent(id)}/apply`, 'POST', {}); selOp = null; setOpenings(out); await refresh(out.process.id); }
  catch (err) { alert(err.message); }
}
function drawOpenings() {
  if (!O) return;
  drawCv(); drawTags();
  if (selCo || selOp) drawDossier();
  olist.innerHTML = '';
  const active = O.watches.filter(w => w.state === 'active');
  const last = O.watches.map(w => w.read).sort().pop();
  const bar = el('div', 'bar', `<span>${esc(tn('op.watches', O.watches.length))}${last ? esc(t('op.read', { date: stamp(last) })) : ''}</span>
    <button data-a="watches" class="${listOpen ? 'on' : ''}">${t('op.companies')}</button><button data-a="check"${checking || !active.length ? ' disabled' : ''}>${t(checking ? 'op.checking' : 'op.check')}</button>`);
  olist.append(bar);
  if (!O.watches.length) { olist.append(el('div', 'note', t('op.none'))); return; }
  if (O.waiting) olist.append(el('div', 'note', esc(tn('op.towait', O.waiting))));
  const shown = O.openings.filter(o => (showAll || (o.state === 'new' && o.fit !== 'low')) && (tagFilter === null || tagOf(o.company) === tagFilter)).sort(byFit);
  if (tagFilter !== null) olist.append(el('div', 'bar', `<span>${esc(t('tg.filter.on', { tag: t('tg.' + (tagFilter || 'none')) }))}</span>`));
  shown.forEach(o => {
    const where = [o.location, o.remote && !/remote/i.test(o.location) ? t('mode.remote') : '', o.team].filter(Boolean).join(' · ');
    const c = el('div', `pcard ocard${fresh(o) ? ' fresh' : ''}${o.state !== 'new' ? ' off' : ''}${tagOf(o.company) ? ' tg-' + tagOf(o.company) : ''}${isSel(o) ? ' on' : ''}`,
      `<div class="c">${esc(o.company)}${o.posted ? ' · ' + showDay(o.posted) : ''}${o.dossierAt ? ' · ' + t('op.dossier') : ''}</div><span class="fit ${o.fit || 'wait'}">${t('op.fit.' + (o.state === 'new' ? o.fit || 'wait' : o.state))}</span>
       <div class="t">${esc(o.title)}</div>${where ? `<div class="d">${esc(where)}</div>` : ''}${o.salary ? `<div class="pay">${esc(o.salary)}</div>` : ''}${o.why ? `<div class="why">${esc(o.why)}</div>` : ''}
       <div class="acts2"><a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer" draggable="false">${t('op.open')}</a>${o.state === 'applied' ? `<button data-a="process">${t('op.process')}</button>`
         : `<button data-a="apply" class="go" title="${esc(t('op.apply.tip'))}">${t('op.apply')}</button><button data-a="${o.state === 'dismissed' ? 'restore' : 'dismiss'}">${t(o.state === 'dismissed' ? 'op.restore' : 'op.dismiss')}</button>`}</div>`);
    if (o.state !== 'applied') {                                 // dragged onto the board, an Opening becomes an application
      c.draggable = true;
      c.addEventListener('dragstart', e => { e.dataTransfer.setData(DRAG_O, JSON.stringify([o.company, o.id])); e.dataTransfer.setData('text/plain', o.title); e.dataTransfer.effectAllowed = 'move'; c.classList.add('drag'); stage.classList.add('dragging'); });
      c.addEventListener('dragend', endDrag);
    }
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a;
      if (!a) { if (o.state !== 'applied' && !e.target.closest('a')) pick(o); return; }
      try {
        if (a === 'process') return open(o.process);
        if (a === 'apply') return applyTo(o.company, o.id);
        setOpenings(await api(`openings/${encodeURIComponent(o.company)}/${encodeURIComponent(o.id)}`, 'PATCH', { state: a === 'dismiss' ? 'dismissed' : 'new' }));
      } catch (err) { alert(err.message); }
    });
    olist.append(c);
  });
  if (!shown.length) olist.append(el('div', 'note', t(O.waiting ? 'op.waiting' : 'op.empty')));
  const rest = O.openings.length - O.openings.filter(o => o.state === 'new' && o.fit !== 'low').length;
  if (rest || showAll) { const b = el('div', 'bar', `<span>${showAll ? '' : esc(tn('op.rest', rest))}${O.hidden ? esc(tn('op.low', O.hidden)) : ''}</span><button data-a="all" class="${showAll ? 'on' : ''}">${t('op.all')}</button>`); olist.append(b); }
}
// the routine reads the boards and has the agent judge what waits. It runs in the background: the list follows it
// through the vault, and this only says it started
async function check() {
  if (checking) return;
  checking = true; drawOpenings();
  try { await api('routines/openings/run', 'POST'); } catch (err) { alert(err.message); }
  const wait = setInterval(async () => { try { if (!(await api('routines')).running) { clearInterval(wait); checking = false; await loadOpenings(); } } catch { clearInterval(wait); checking = false; drawOpenings(); } }, 2500);
}
olist.addEventListener('click', e => {
  const a = e.target.closest('.bar button')?.dataset.a; if (!a) return;
  if (a === 'all') { showAll = !showAll; drawOpenings(); }
  if (a === 'watches') { listOpen = !listOpen; coCard = tagEdit = ''; drawOpenings(); }
  if (a === 'check') check();
});
// what was new stays marked until the screen is left: "viewedBefore" is the mark from before this visit
function setOpenings(out) { O = { ...out, viewedBefore: O ? O.viewedBefore : out.viewed }; drawOpenings(); }
async function loadOpenings() { try { setOpenings(await api('openings')); } catch { conn(false); } }
$('#w-new').addEventListener('click', () => { wForm.hidden = !wForm.hidden; if (!wForm.hidden) wForm.company.focus(); });
$('#w-cancel').addEventListener('click', () => { wForm.hidden = true; });
wForm.addEventListener('submit', async e => {
  e.preventDefault();
  const go = $('.solid', wForm); go.disabled = true;
  try { setOpenings(await api('openings/watches', 'POST', { company: wForm.company.value, board: wForm.board.value, tag: wForm.tag.value, noboard: wForm.noboard.checked })); wForm.reset(); wForm.hidden = true; drawOpenings(); }
  catch (err) { alert(err.message); }
  go.disabled = false;
});

/* ---------------- the watched companies by Tag, and how each Tag is followed ---------------- */
const tagsEl = $('#tags');
let tagEdit = '', researching = false;
let coCard = '';                                                // the company whose options are open
let tagFilter = null;                                           // show only the Openings of one Tag ('' = the ones with no Tag)
const NEXT_TAG = { '': 'primary', primary: 'secondary', secondary: '' };
function drawTags() {
  if (!O) return;
  tagsEl.classList.toggle('edit', !!tagEdit || !!coCard || listOpen);
  if (tagEdit) return;
  if (coCard) return drawCoCard();
  if (listOpen) return drawCoList();                                           // its form is open: do not draw over what is being typed
  const how = r => tn(r.per === 'week' ? 'tg.week' : 'tg.month', r.times) + (r.research ? ' · ' + t('tg.research.on') : '');
  const chip = w => `<span class="chip ${w.tag || 'untagged'}${w.state === 'paused' ? ' paused' : ''}${selCo === w.company ? ' on' : ''}${w.reviewed ? ' rev' : ''}" data-co="${esc(w.company)}" title="${esc(t(w.state === 'paused' ? 'co.s.paused' : w.reviewed ? 'co.s.reviewed' : 'co.s.notreviewed'))}"><button class="dot" data-a="tag" title="${esc(t('tg.cycle'))}"></button><button class="nm" data-a="see">${esc(w.company)}</button>${w.reviewed ? '<em>⟳</em>' : ''}</span>`;
  const group = k => {
    const ws = O.watches.filter(w => (w.tag || '') === k), r = O.tags.find(x => x.tag === k);
    return `<div class="tg ${k || 'untagged'}"><div class="th"><button class="tf${tagFilter === k ? ' on' : ''}" data-f="${k || 'none'}" title="${esc(t('tg.filter'))}">${t('tg.' + (k || 'none'))}</button><span>${r ? esc(how(r)) : t('tg.none.how')}</span>${r ? `<button data-set="${k}">${t('tg.set')}</button>` : ''}</div><div class="chips">${ws.map(chip).join('') || `<i>${t('tg.empty')}</i>`}</div></div>`;
  };
  const any = O.watches.some(w => w.tag && w.state === 'active');
  const revs = O.watches.filter(w => w.reviewed).length;
  tagsEl.innerHTML = `<div class="tt"><b>${t('tg.title')}</b><button data-a="add">${t('co.add')}</button><button data-a="list" title="${esc(t('co.list.tip'))}">${esc(t('co.active', { n: O.watches.filter(w => w.state === 'active').length }))}</button><button data-a="run" title="${esc(t('tg.run.tip'))}"${researching || !any ? ' disabled' : ''}>${t(researching ? 'tg.running' : 'tg.run')}</button></div>${O.watches.length ? `<div class="trev">${esc(t('co.count', { n: revs, total: O.watches.length }))}</div>` + ['primary', 'secondary', ''].map(group).join('') : `<div class="tnote">${t('tg.nowatch')}</div>`}`;
}
// Every company on the list, by name: which are on, which are paused, and the way to take one off or add another.
function drawCoList() {
  const on = O.watches.filter(w => w.state === 'active').length;
  const row = w => `<div class="lrow${w.state === 'paused' ? ' paused' : ''}" data-co="${esc(w.company)}"><i class="${w.tag || 'untagged'}"></i><button class="nm" data-a="card" title="${esc(t('co.list.open'))}">${esc(w.company)}${w.reviewed ? ' <em>⟳</em>' : ''}</button>
    <small>${w.source ? esc(tn('op.w.found', w.found)) : t('co.list.research')}</small><button class="sw${w.state === 'active' ? ' on' : ''}" data-a="toggle" title="${esc(t(w.state === 'active' ? 'co.do.pause' : 'co.do.resume'))}">${t(w.state === 'active' ? 'co.on' : 'co.off')}</button><button class="x" data-a="drop" title="${esc(t('co.do.remove'))}">×</button></div>`;
  tagsEl.innerHTML = `<div class="tt"><b>${esc(t('co.list.title', { n: on, total: O.watches.length }))}</b><button data-a="add">${t('co.add')}</button><button data-a="close-list">${t('common.close')}</button></div>
    <div class="lrows">${[...O.watches].sort((a, b) => Number(a.state !== 'active') - Number(b.state !== 'active') || a.company.localeCompare(b.company)).map(row).join('') || `<div class="tnote">${t('tg.nowatch')}</div>`}</div>`;
}
// One company: where it stands and everything that can be done with it.
function drawCoCard() {
  const w = O.watches.find(x => x.company === coCard);
  if (!w) { coCard = ''; return drawTags(); }
  tagsEl.classList.add('edit');
  const seg = (name, now, opts) => `<div class="seg" data-seg="${name}">${opts.map(([v, text]) => `<button data-v="${v}" class="${now === v ? 'on' : ''}">${text}</button>`).join('')}</div>`;
  const rule = O.tags.find(r => r.tag === w.tag);
  const lines = [
    w.source ? `${esc(w.source)} · ${esc(tn('op.w.found', w.found))}${w.error ? ` · <span class="err">${t('op.w.error')}</span>` : ''}${w.page ? ` · <a href="${esc(w.page)}" target="_blank" rel="noopener noreferrer">${t('co.board')} ↗</a>` : ''}` : t('co.noboard'),
    w.source ? `${t('co.read', { date: w.read ? stamp(w.read) : '—' })}${w.nextRead ? ' · ' + t('co.next', { date: showDay(w.nextRead.slice(0, 10)) }) : ''}` : '',
    `${t(w.researched ? 'co.researched' : 'co.researched.never', { date: w.researched ? stamp(w.researched) : '' })}${w.nextResearch ? ' · ' + t('co.next', { date: showDay(w.nextResearch.slice(0, 10)) }) : ''}`,
  ].filter(Boolean);
  tagsEl.innerHTML = `<div class="cocard ${w.tag}"><div class="tt"><b>${esc(w.company.toUpperCase())}</b><button data-a="close">${t('common.close')}</button></div>
    <div class="cl">${lines.join('<br>')}</div>
    <small>${t('co.tag')}</small>${seg('tag', w.tag, [['primary', t('tg.primary')], ['secondary', t('tg.secondary')], ['', t('tg.none')]])}
    <small>${t('co.review')} · ${t(w.reviewed ? 'co.review.yes' : 'co.review.no')}</small>${seg('review', w.review, [['', t(rule?.research ? 'co.review.tag.on' : 'co.review.tag.off')], ['on', t('co.review.on')], ['off', t('co.review.off')]])}
    <div class="acts3"><button data-a="co-research"${working ? ' disabled' : ''}>${t('co.do.research')}</button>${w.source ? `<button data-a="co-read">${t('co.do.read')}</button>` : ''}<button data-a="co-pause">${t(w.state === 'paused' ? 'co.do.resume' : 'co.do.pause')}</button><button data-a="co-remove" class="bad">${t('co.do.remove')}</button></div></div>`;
}
function drawTagForm() {
  const r = O.tags.find(x => x.tag === tagEdit);
  tagsEl.classList.add('edit');
  tagsEl.innerHTML = `<form class="tagset ${tagEdit}" autocomplete="off"><div class="tt"><b>${t('tg.' + tagEdit)} · ${t('tg.set.title')}</b></div>
    <div class="trow"><span>${t('tg.look')}</span><input name="times" type="number" min="1" max="7" value="${r.times}"><span>${t('tg.times')}</span><select name="per"><option value="week"${r.per === 'week' ? ' selected' : ''}>${t('tg.per.week')}</option><option value="month"${r.per === 'month' ? ' selected' : ''}>${t('tg.per.month')}</option></select></div>
    <label class="ck"><input type="checkbox" name="research"${r.research ? ' checked' : ''}><span>${t('tg.research')}</span></label>
    <small>${t('tg.brings')}</small>
    <div class="chips">${O.sections.map(k => `<label class="sx"><input type="checkbox" name="s" value="${k}"${r.skip.includes(k) ? '' : ' checked'}><span>${t('tg.s.' + k)}</span></label>`).join('')}</div>
    <input name="focus" maxlength="200" placeholder="${esc(t('tg.focus'))}" value="${esc(r.focus)}">
    <div class="duo"><button type="button" class="ghost" data-a="cancel">${t('common.cancel')}</button><button class="solid">${t('common.save')}</button></div></form>`;
}
// the agent researches the tagged companies now, in the background: the chips and the list follow it through the vault
async function researchAll() {
  const n = O.watches.filter(w => w.state === 'active' && (w.tag === 'primary' || O.tags.find(r => r.tag === w.tag)?.research)).length;
  if (researching || !confirm(tn('tg.run.confirm', n))) return;
  researching = true; drawTags();
  try { await api('routines/research/run', 'POST'); } catch (err) { alert(err.message); }
  const wait = setInterval(async () => { try { if (!(await api('routines')).running) { clearInterval(wait); researching = false; await loadOpenings(); } } catch { clearInterval(wait); researching = false; drawTags(); } }, 3000);
}
tagsEl.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.set) { tagEdit = b.dataset.set; return drawTagForm(); }
  if (b.dataset.a === 'cancel') { tagEdit = ''; return drawTags(); }
  if (b.dataset.a === 'run') return researchAll();
  if (b.dataset.a === 'add') { wForm.hidden = false; return wForm.company.focus(); }
  if (b.dataset.a === 'list') { listOpen = true; return drawOpenings(); }
  if (b.dataset.a === 'close-list') { listOpen = false; return drawOpenings(); }
  if (listOpen && !coCard) {
    const company = b.closest('.lrow')?.dataset.co, w = O.watches.find(x => x.company === company); if (!w) return;
    const path = 'openings/watches/' + encodeURIComponent(company);
    try {
      if (b.dataset.a === 'card') { selCo = coCard = company; drawTags(); return drawDossier(); }
      if (b.dataset.a === 'toggle') return setOpenings(await api(path, 'PATCH', { state: w.state === 'paused' ? 'active' : 'paused' }));
      if (b.dataset.a === 'drop') { if (!confirm(t('op.w.confirm', { company }))) return; if (selCo === company) selCo = ''; setOpenings(await api(path, 'DELETE')); return drawDossier(); }
    } catch (err) { alert(err.message); }
    return;
  }
  if (b.dataset.f) { const k = b.dataset.f === 'none' ? '' : b.dataset.f; tagFilter = tagFilter === k ? null : k; return drawOpenings(); }
  if (coCard) {
    const company = coCard, path = 'openings/watches/' + encodeURIComponent(company), a = b.dataset.a, seg = b.closest('.seg')?.dataset.seg;
    try {
      if (a === 'close') { coCard = ''; return drawTags(); }
      if (seg) return setOpenings(await api(path, 'PATCH', { [seg]: b.dataset.v }));
      if (a === 'co-pause') return setOpenings(await api(path, 'PATCH', { state: O.watches.find(w => w.company === company)?.state === 'paused' ? 'active' : 'paused' }));
      if (a === 'co-read') { b.disabled = true; return setOpenings(await api(path + '/read', 'POST', {})); }
      if (a === 'co-remove') { if (!confirm(t('op.w.confirm', { company }))) return; coCard = ''; if (selCo === company) selCo = ''; setOpenings(await api(path, 'DELETE')); return drawDossier(); }
      if (a === 'co-research') { selCo = company; drawDossier(); return goBtn.click(); }
    } catch (err) { alert(err.message); }
    return;
  }
  const company = b.closest('.chip')?.dataset.co; if (!company) return;
  if (b.dataset.a === 'see') { selCo = coCard = company; if (!working) { work.hidden = true; work.innerHTML = ''; } drawTags(); return drawDossier(); }
  if (b.dataset.a === 'tag') { try { setOpenings(await api('openings/watches/' + encodeURIComponent(company), 'PATCH', { tag: NEXT_TAG[tagOf(company)] })); } catch (err) { alert(err.message); } }
});
tagsEl.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, tag = tagEdit;
  const skip = [...f.querySelectorAll('input[name=s]')].filter(i => !i.checked).map(i => i.value);
  try { const out = await api('openings/tags/' + tag, 'PUT', { times: Number(f.times.value), per: f.per.value, research: f.research.checked, skip, focus: f.focus.value }); tagEdit = ''; setOpenings(out); }
  catch (err) { alert(err.message); }
});

/* ---------------- the research on the selected card: its Dossier, one column per section ---------------- */
const doc = $('#d-doc'), work = $('#d-work'), goBtn = $('#d-go');
function drawDossier() {
  const w = selCo && O?.watches.find(x => x.company === selCo);
  if (selCo && !w) selCo = '';
  if (w && selOp) { selOp = null; return drawOpenings(); }       // the company takes the panel: the Opening is let go, and the list drawn without its mark
  if (w) {                                                       // a watched company: what the agent found about it, with no Process
    goBtn.hidden = false; goBtn.disabled = working;
    goBtn.textContent = working ? t('dos.building') : w.research ? t('dos.update') : t('rs.co.build');
    $('#d-when').textContent = `${w.company.toUpperCase()} · ${t('rs.co')} · ${w.researched ? t('dos.updated', { date: stampFull(w.researched) }) : t('dos.never')}`;
    const parts = w.research ? sections(w.research) : [];
    doc.innerHTML = parts.length ? parts.map(s => `<div class="sec"><p class="h">${esc(s.title || t('rs.summary'))}</p><div class="st">${md(s.text)}</div></div>`).join('') : `<div class="empty">${t('rs.co.empty')}</div>`;
    return;
  }
  const o = opSel();
  if (selOp && (!o || o.state === 'applied')) selOp = null;        // it left the board, or became a Process: its Dossier is that one's now
  else if (o) {                                                  // an Opening not applied to: its Dossier, built only when asked for
    goBtn.hidden = false; goBtn.disabled = working;
    goBtn.textContent = working ? t('dos.building') : o.dossier ? t('dos.update') : t('rs.op.build');
    $('#d-when').textContent = `${o.company.toUpperCase()} · ${o.title.toUpperCase()} · ${t('rs.op')} · ${o.dossierAt ? t('dos.updated', { date: stampFull(o.dossierAt) }) : t('dos.never')}`;
    const parts = o.dossier ? sections(o.dossier) : [];
    doc.innerHTML = parts.length ? parts.map(s => `<div class="sec"><p class="h">${esc(s.title || t('rs.summary'))}</p><div class="st">${md(s.text)}</div></div>`).join('') : `<div class="empty">${t('rs.op.empty')}</div>`;
    return;
  }
  const p = cur;
  goBtn.hidden = !p;
  if (!p) { $('#d-when').textContent = ''; doc.innerHTML = `<div class="empty">${t('rs.none')}</div>`; return; }
  goBtn.textContent = working ? t('dos.building') : p.dossier ? t('dos.update') : t('rs.build');
  goBtn.disabled = working;
  $('#d-when').textContent = `${p.company.toUpperCase()}${p.role ? ' · ' + p.role.toUpperCase() : ''} · ${p.dossierAt ? t('dos.updated', { date: stampFull(p.dossierAt) }) : t('dos.never')}`;
  const parts = p.dossier ? sections(p.dossier) : [];
  doc.innerHTML = parts.length ? parts.map(s => `<div class="sec"><p class="h">${esc(s.title || t('rs.summary'))}</p><div class="st">${md(s.text)}</div></div>`).join('') : `<div class="empty">${t('rs.empty')}</div>`;
}
goBtn.addEventListener('click', async () => {
  const co = selCo, op = co ? null : opSel();
  if (working || (!cur && !co && !op)) return;
  await flushNotes();
  const id = co || op ? '' : cur.id;
  const still = () => (co ? selCo === co : op ? !!selOp && isSel(op) : !selOp && cur?.id === id);       // the same thing is still on the panel
  working = true; stage.classList.add('speaking');
  work.hidden = false; work.innerHTML = `<small>${t('step.starting')}</small>`;
  drawDossier();
  let said = '', step = '', error = '', spent = 0;
  const paint = () => { work.innerHTML = `<small>${esc(step || t('step.thinking'))}…</small>${said ? md(said) : ''}`; };
  try {
    const r = await fetch('/api/' + (co ? `openings/watches/${encodeURIComponent(co)}/research` : op ? `openings/${encodeURIComponent(op.company)}/${encodeURIComponent(op.id)}/dossier` : url(id) + '/dossier'), { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'text') said += ev.delta;
      else if (ev.type === 'step') { const a = label('step', ev.action); step = ev.target ? `${a}: ${ev.target}` : ev.note ? `${a} ${ev.note.split('/').pop().replace(/\.md$/, '')}` : a; }
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') spent = ev.cost;
      paint();
    });
  } catch (e) { error = e.message || t('err.server'); }
  working = false; stage.classList.remove('speaking');
  await refresh(cur?.id);
  if (co || op) await loadOpenings();
  if (still()) {
    work.innerHTML = error ? `<p class="err">${esc(error)}</p>` : `<small class="ok">${t('dos.done', { cost: t('cost.equiv.caps', { cost: cost(spent) }) })}</small>${md(said)}`;
    if (!error && !co && !(op ? opSel()?.dossier : cur.dossier)) work.innerHTML += `<p class="err">${t('dos.nofile')}</p>`;
    work.title = t('rs.close'); work.onclick = () => { if (!working) { work.hidden = true; work.innerHTML = ''; } };
  }
});

/* ---------------- loading ---------------- */
async function open(id) {
  if (noteTimer) await flushNotes();
  cur = list.find(p => p.id === id) || list[0] || null;
  if (selOp) { selOp = null; drawOpenings(); }
  if (selCo || coCard) { selCo = coCard = ''; drawTags(); }
  if (!working) { work.hidden = true; work.innerHTML = ''; }
  savedEl.textContent = '';
  drawBoard();
  if (cur) history.replaceState(null, '', '#' + encodeURIComponent(cur.id));
  drawProcess();
}
async function refresh(id) {
  try {
    const out = await api('processes');
    opts = out; list = out.processes;
    conn(true);
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    const editing = document.activeElement?.closest?.('#steps, #p-meta, #p-acts, #p-resp');   // do not redraw over something being typed
    cur = list.find(p => p.id === want) || list[0] || null;
    if (!cur) editing?.blur?.();
    if (!stage.classList.contains('dragging')) drawBoard();
    if (!editing) drawProcess();
  } catch { conn(false); }
}
// the Openings are on show whenever this screen is: seeing it is what clears the dot on the menu
const viewed = () => api('openings/viewed', 'POST', {}).then(out => { O = { ...out, viewedBefore: O ? O.viewedBefore : out.viewed }; drawOpenings(); refreshMenu(); }).catch(() => {});
await refresh();
await loadOpenings();
// the vault changed from outside (Obsidian, the chat, the agent): reload
onVaultChange(() => { if (!noteTimer) refresh(); if (!wForm.contains(document.activeElement) && !stage.classList.contains('dragging')) loadOpenings(); }, 400, stage);
// called by the router each time this screen is put on the stage; "interviews#id" opens that one
export function show({ hash }) {
  if (O) { O.viewedBefore = O.viewed; viewed(); }
  if (hash === 'openings') return history.replaceState(null, '', location.pathname);
  if (hash && hash !== cur?.id) open(hash);
  else if (cur) history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id));
}
export const aether = { refresh, check, sendResume, get cur() { return cur; }, get list() { return list; }, get openings() { return O; } };
