// Aether — the Interviews screen: on the left the Processes and, behind a tab, the Openings of the watched companies; the open
// Process in the centre (its Steps are the prism layers, its Responses and notes below) and the Dossier on the right.
import { createPrism } from './prism.js';
import { el, esc, pad2, stamp, fitStage, api, md, readStream, onVaultChange } from './common.js';
import { t, tn, label, MON3, cost } from './i18n.js';

import { mount } from './router.js';
import { conn, refreshMenu } from './menu.js';

const stage = mount('interviews');
const $ = (s, root = stage) => root.querySelector(s);          // this screen's own elements, also while another screen is shown
const url = id => 'processes/' + encodeURIComponent(id);

let list = [], cur = null, opts = { outcomes: [], modes: [], defaults: [] };
let working = false;                                            // the agent is building a Dossier

// the datalist of countries follows the language
$('#countries').innerHTML = t('countries').map(c => `<option value="${esc(c)}">`).join('');

/* ---------------- prism: one layer per Step, the first at the bottom ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [506, 356], half: 76, tall: 250, layers: 1, grid: 26, amp: 4.2, spread: 7, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));

/* ---------------- dates ---------------- */
// "2026-11-27 14:00" → "27 NOV · 14:00"
const showDate = q => { if (!q) return ''; const [d, h] = q.split(' '); const [, m, day] = d.split('-'); return `${day} ${MON3[+m - 1]}${h ? ' · ' + h : ''}`; };
// a day of another year says which: a posting may have been up for a long time
const showDay = d => (d ? showDate(d) + (d.slice(0, 4) === String(new Date().getFullYear()) ? '' : ' ' + d.slice(0, 4)) : '');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const daysTo = q => Math.round((new Date(q.slice(0, 10) + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
const near = q => { const n = daysTo(q); return n < 0 ? t('near.past') : n === 0 ? t('near.today') : n === 1 ? t('near.tomorrow') : t('near.days', { n }); };
const stampFull = iso => { const d = new Date(iso); return `${pad2(d.getDate())} ${MON3[d.getMonth()]} ${d.getFullYear()} · ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

/* ---------------- list of Processes ---------------- */
const plist = $('#plist');
function stateOf(p) {
  if (p.outcome) return label('outcome', p.outcome).toUpperCase();
  if (p.current < 0) return t('int.state.done');
  return t('int.state.step', { n: p.current + 1, total: p.steps.length, name: p.steps[p.current].name.toUpperCase() });
}
// The dropdown on a card: pick the Step the Process is at now, or the Outcome that ends it. No need to open the card.
function moveSelect(p) {
  const s = el('select', 'move'); s.title = t('int.move.tip');
  const at = p.outcome ? 'o:' + p.outcome : p.current < 0 ? 's:' + p.steps.length : 's:' + p.current;
  const opt = (v, text) => `<option value="${esc(v)}"${v === at ? ' selected' : ''}>${esc(text)}</option>`;
  s.innerHTML = `<optgroup label="${esc(t('int.move.steps'))}">${p.steps.map((x, i) => opt('s:' + i, `${i + 1}. ${x.name}`)).join('')}${opt('s:' + p.steps.length, t('int.move.done'))}</optgroup>
    <optgroup label="${esc(t('int.outcome'))}">${opts.outcomes.map(o => opt('o:' + o, label('outcome', o))).join('')}</optgroup>`;
  s.addEventListener('click', e => e.stopPropagation());
  s.addEventListener('change', async () => {
    const [kind, v] = s.value.split(':');
    // a Step chosen on a closed Process opens it again
    const change = kind === 'o' ? { outcome: v } : { outcome: '', steps: p.steps.map((x, k) => ({ ...x, done: k < +v })) };
    try {
      const next = await api(url(p.id), 'PATCH', change);
      const i = list.findIndex(x => x.id === p.id); if (i >= 0) list[i] = next;
      if (cur?.id === p.id) { cur = next; drawProcess(); }
      drawList();
    } catch (err) { alert(err.message); drawList(); }
  });
  return s;
}
function drawList() {
  plist.innerHTML = '';
  list.forEach(p => {
    const next = !p.outcome && p.current >= 0 ? p.steps[p.current].when : '';
    const dots = p.steps.map((s, i) => `<i class="${s.done ? 'done' : i === p.current && !p.outcome ? 'now' : ''}"></i>`).join('');
    const c = el('div', `pcard${p.outcome ? ' ended' : ''}${cur && p.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(p.company)}</div><div class="d">${esc(p.role || t('int.norole'))}</div>
       <div class="s">${esc(stateOf(p))}</div><div class="dots">${dots}</div>${next ? `<span class="date">${showDate(next)}<em>${near(next)}</em></span>` : ''}
       ${p.responses.length ? `<div class="r"><b>${showDate(p.responses[0].when)}</b>${esc(p.responses[0].text)}</div>` : ''}`);
    c.addEventListener('click', () => open(p.id));
    c.append(moveSelect(p));
    plist.append(c);
  });
  if (!list.length) plist.append(el('div', 'empty', t('int.empty')));
}

/* ---------------- new Process ---------------- */
const form = $('#form');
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

/* ---------------- the open Process ---------------- */
const stepsEl = $('#steps'), notesEl = $('#p-notes'), savedEl = $('#p-saved');
let rows = [];
async function save(change) {
  try { cur = await api(url(cur.id), 'PATCH', change); const i = list.findIndex(p => p.id === cur.id); if (i >= 0) list[i] = cur; drawList(); return true; }
  catch (err) { alert(err.message); return false; }
}
const saveSteps = async steps => { if (await save({ steps })) drawProcess(); };
// "step i is the current one": everything before it is done, it and the ones after are still to do
const setCurrent = i => saveSteps(cur.steps.map((s, k) => ({ ...s, done: k < i })));

function drawProcess() {
  const p = cur;
  $('#p-company').textContent = p.company.toUpperCase();
  $('#p-role').textContent = p.role ? p.role.toUpperCase() : t('int.norole.caps');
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
  meta.append(field('country', t('int.m.country'), 96, 'countries'), field('currency', t('int.m.currency'), 62, 'currencies'), mode, field('link', t('int.m.link'), 190, null, 'wide'));
  if (p.link) { const a = el('a', 'go', t('int.m.open')); a.href = p.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; meta.append(a); }

  // the Steps: one row per prism layer
  prism.setCount(p.steps.length);
  prism.select(!p.outcome && p.current >= 0 ? [p.current] : []);
  stepsEl.innerHTML = '';
  rows = p.steps.map((s, i) => {
    const now = i === p.current && !p.outcome;
    const r = el('div', `step${s.done ? ' done' : ''}${now ? ' now' : ''}`,
      `<span class="n">${i + 1}</span><span class="t" title="${esc(t('int.step.tip'))}">${esc(s.name)}</span>
       <button class="when${s.when ? ' set' : ''}" title="${esc(t('int.step.when'))}">${s.when ? showDate(s.when) : t('int.step.date')}</button>
       <input type="datetime-local" tabindex="-1" value="${s.when ? (s.when.length > 10 ? s.when.replace(' ', 'T') : s.when + 'T09:00') : ''}">
       <span class="tools"><button data-a="up" title="${esc(t('int.step.up'))}">↑</button><button data-a="down" title="${esc(t('int.step.down'))}">↓</button><button data-a="del" title="${esc(t('int.step.del'))}">×</button></span>`);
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
    r.addEventListener('pointerenter', () => prism.hover(i));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    stepsEl.append(r);
    return r;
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

  if (document.activeElement !== notesEl) notesEl.value = p.notes;
  drawResponses();
  drawDossier();
}
// the Step rows follow the prism layers, which ripple
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(i); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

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

/* ---------------- Openings: what the boards of the watched companies list, and how each fits ---------------- */
const olist = $('#olist'), wForm = $('#w-form');
let O = null, tab = 'procs', showAll = false, showWatches = false, checking = false;
const fresh = o => O.viewedBefore != null && o.seen > O.viewedBefore && o.state === 'new' && (o.fit === 'high' || o.fit === 'medium');
function drawOpenings() {
  if (!O) return;
  olist.innerHTML = '';
  const news = O.openings.filter(fresh).length;
  $('#op-dot').hidden = !news || tab === 'open';
  const active = O.watches.filter(w => w.state === 'active');
  const last = O.watches.map(w => w.read).sort().pop();
  const bar = el('div', 'bar', `<span>${esc(tn('op.watches', O.watches.length))}${last ? esc(t('op.read', { date: stamp(last) })) : ''}</span>
    <button data-a="watches" class="${showWatches ? 'on' : ''}">${t('op.companies')}</button><button data-a="check"${checking || !active.length ? ' disabled' : ''}>${t(checking ? 'op.checking' : 'op.check')}</button>`);
  olist.append(bar);
  if (!O.watches.length) { olist.append(el('div', 'note', t('op.none'))); return; }
  if (showWatches) O.watches.forEach(w => {
    const r = el('div', `wrow${w.state === 'paused' ? ' paused' : ''}`, `<b>${esc(w.company)}</b><small class="${w.error ? 'err' : ''}">${w.error ? t('op.w.error') : esc(tn('op.w.found', w.found))} · ${esc(w.source)}</small>
      ${w.page ? `<a href="${esc(w.page)}" target="_blank" rel="noopener noreferrer" title="${esc(t('op.w.open'))}">↗</a>` : ''}<button data-a="pause" title="${esc(t(w.state === 'paused' ? 'op.w.resume' : 'op.w.pause'))}">${w.state === 'paused' ? '▶' : '❙❙'}</button><button data-a="remove" title="${esc(t('op.w.remove'))}">×</button>`);
    r.addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'remove' && !confirm(t('op.w.confirm', { company: w.company }))) return;
      try { setOpenings(await api('openings/watches/' + encodeURIComponent(w.company), a === 'remove' ? 'DELETE' : 'PATCH', a === 'remove' ? undefined : { state: w.state === 'paused' ? 'active' : 'paused' })); } catch (err) { alert(err.message); }
    });
    olist.append(r);
  });
  if (!O.resume) olist.append(el('div', 'note', t('op.noresume')));
  const shown = O.openings.filter(o => showAll || (o.state === 'new' && o.fit !== 'low'));
  shown.forEach(o => {
    const where = [o.location, o.remote && !/remote/i.test(o.location) ? t('mode.remote') : '', o.team].filter(Boolean).join(' · ');
    const c = el('div', `pcard ocard${fresh(o) ? ' fresh' : ''}${o.state !== 'new' ? ' off' : ''}`,
      `<div class="c">${esc(o.company)}${o.posted ? ' · ' + showDay(o.posted) : ''}</div><span class="fit ${o.fit || 'wait'}">${t('op.fit.' + (o.state === 'new' ? o.fit || 'wait' : o.state))}</span>
       <div class="t">${esc(o.title)}</div>${where ? `<div class="d">${esc(where)}</div>` : ''}${o.why ? `<div class="why">${esc(o.why)}</div>` : ''}
       <div class="acts2"><a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer">${t('op.open')}</a>${o.state === 'applied' ? `<button data-a="process">${t('op.process')}</button>`
         : `<button data-a="apply" class="go" title="${esc(t('op.apply.tip'))}">${t('op.apply')}</button><button data-a="${o.state === 'dismissed' ? 'restore' : 'dismiss'}">${t(o.state === 'dismissed' ? 'op.restore' : 'op.dismiss')}</button>`}</div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return;
      const path = `openings/${encodeURIComponent(o.company)}/${encodeURIComponent(o.id)}`;
      try {
        if (a === 'process') { setTab('procs'); return open(o.process); }
        if (a === 'apply') { const out = await api(path + '/apply', 'POST', {}); setOpenings(out); setTab('procs'); return refresh(out.process.id); }
        setOpenings(await api(path, 'PATCH', { state: a === 'dismiss' ? 'dismissed' : 'new' }));
      } catch (err) { alert(err.message); }
    });
    olist.append(c);
  });
  if (!shown.length) olist.append(el('div', 'note', t(O.waiting ? 'op.waiting' : 'op.empty')));
  const rest = O.openings.length - O.openings.filter(o => o.state === 'new' && o.fit !== 'low').length;
  if (rest || showAll) { const b = el('div', 'bar', `<span>${showAll ? '' : esc(tn('op.rest', rest))}${O.hidden ? esc(tn('op.low', O.hidden)) : ''}</span><button data-a="all" class="${showAll ? 'on' : ''}">${t('op.all')}</button>`); olist.append(b); }
}
olist.addEventListener('click', async e => {
  const a = e.target.closest('.bar button')?.dataset.a; if (!a) return;
  if (a === 'all') { showAll = !showAll; drawOpenings(); }
  if (a === 'watches') { showWatches = !showWatches; drawOpenings(); }
  if (a === 'check') {
    // the routine runs in the background: the list follows it through the vault, and this only says it started
    checking = true; drawOpenings();
    try { await api('routines/openings/run', 'POST'); } catch (err) { alert(err.message); }
    const wait = setInterval(async () => { try { if (!(await api('routines')).running) { clearInterval(wait); checking = false; await loadOpenings(); } } catch { clearInterval(wait); checking = false; drawOpenings(); } }, 2500);
  }
});
// what was new stays marked until the list is left: "viewedBefore" is the mark from before this visit
function setOpenings(out) { O = { ...out, viewedBefore: O ? O.viewedBefore : out.viewed }; drawOpenings(); }
async function loadOpenings() { try { setOpenings(await api('openings')); } catch { conn(false); } }
function setTab(name) {
  if (tab === 'open' && name !== 'open' && O) O.viewedBefore = O.viewed;
  tab = name;
  $('#tabs').querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  plist.hidden = tab !== 'procs'; olist.hidden = tab !== 'open';
  $('#new').hidden = tab !== 'procs'; $('#w-new').hidden = tab !== 'open';
  form.hidden = true; wForm.hidden = true;
  if (tab === 'open') api('openings/viewed', 'POST', {}).then(out => { O = { ...out, viewedBefore: O ? O.viewedBefore : '' }; drawOpenings(); refreshMenu(); }).catch(() => {});
  else drawOpenings();
}
$('#tabs').addEventListener('click', e => { const name = e.target.closest('a')?.dataset.tab; if (name && name !== tab) setTab(name); });
$('#w-new').addEventListener('click', () => { wForm.hidden = !wForm.hidden; if (!wForm.hidden) wForm.company.focus(); });
$('#w-cancel').addEventListener('click', () => { wForm.hidden = true; });
wForm.addEventListener('submit', async e => {
  e.preventDefault();
  const go = $('.solid', wForm); go.disabled = true;
  try { setOpenings(await api('openings/watches', 'POST', Object.fromEntries(new FormData(wForm)))); wForm.reset(); wForm.hidden = true; showWatches = true; drawOpenings(); }
  catch (err) { alert(err.message); }
  go.disabled = false;
});

/* ---------------- Dossier ---------------- */
const doc = $('#d-doc'), work = $('#d-work'), goBtn = $('#d-go');
function drawDossier() {
  const p = cur;
  goBtn.textContent = working ? t('dos.building') : p.dossier ? t('dos.update') : t('dos.build');
  goBtn.disabled = working;
  $('#d-when').textContent = p.dossierAt ? t('dos.updated', { date: stampFull(p.dossierAt) }) : t('dos.never');
  doc.innerHTML = p.dossier ? md(p.dossier.replace(/^# .*\n+/, '')) : `<div class="empty">${t('dos.empty')}</div>`;
}
goBtn.addEventListener('click', async () => {
  if (working || !cur) return;
  await flushNotes();
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('speaking');
  work.hidden = false; work.innerHTML = `<small>${t('step.starting')}</small>`;
  drawDossier();
  let said = '', step = '', error = '', spent = 0;
  const paint = () => { work.innerHTML = `<small>${esc(step || t('step.thinking'))}…</small>${said ? md(said) : ''}`; };
  try {
    const r = await fetch('/api/' + url(id) + '/dossier', { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'text') said += ev.delta;
      else if (ev.type === 'step') { const a = label('step', ev.action); step = ev.target ? `${a}: ${ev.target}` : ev.note ? `${a} ${ev.note.split('/').pop().replace(/\.md$/, '')}` : a; }
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') spent = ev.cost;
      paint();
    });
  } catch (e) { error = e.message || t('err.server'); }
  working = false; prism.speak(false); stage.classList.remove('speaking');
  await refresh(cur?.id);
  if (cur?.id === id) {
    work.innerHTML = error ? `<p class="err">${esc(error)}</p>` : `<small class="ok">${t('dos.done', { cost: t('cost.equiv.caps', { cost: cost(spent) }) })}</small>${md(said)}`;
    if (!error && !cur.dossier) work.innerHTML += `<p class="err">${t('dos.nofile')}</p>`;
  }
});

/* ---------------- loading ---------------- */
const clearProcess = () => { rows = []; stepsEl.innerHTML = ''; prism.setCount(1); prism.select([]); };
async function open(id) {
  if (noteTimer) await flushNotes();
  cur = list.find(p => p.id === id) || list[0] || null;
  stage.classList.toggle('open', !!cur);
  if (!working) { work.hidden = true; work.innerHTML = ''; }
  savedEl.textContent = '';
  drawList();
  if (cur) { history.replaceState(null, '', '#' + encodeURIComponent(cur.id)); drawProcess(); } else clearProcess();
}
async function refresh(id) {
  try {
    const out = await api('processes');
    opts = out; list = out.processes;
    conn(true);
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    const editing = document.activeElement?.closest?.('#steps, #p-meta, #p-acts, #p-resp');   // do not redraw over something being typed
    cur = list.find(p => p.id === want) || list[0] || null;
    stage.classList.toggle('open', !!cur);
    drawList();
    if (cur && !editing) drawProcess();
    if (!cur) clearProcess();
  } catch { conn(false); }
}
await refresh();
await loadOpenings();
// the vault changed from outside (Obsidian, the chat, the agent): reload
onVaultChange(() => { if (!noteTimer) refresh(); if (!wForm.contains(document.activeElement)) loadOpenings(); }, 400, stage);
// called by the router each time this screen is put on the stage; "interviews#id" opens that one
export function show({ hash }) {
  if (hash === 'openings') { history.replaceState(null, '', location.pathname); return setTab('open'); }
  if (hash && hash !== cur?.id) open(hash);
  else if (cur) history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id));
}
export const aether = { prism, refresh, setTab, get cur() { return cur; }, get openings() { return O; } };
