// Aether — the Opportunities screen: Searches on the left, the ranking by Fit as a prism in the centre, the open Opportunity on the right.
// Read-only: nothing is sent to anyone from here. "Turn into process" creates the application on the Interviews screen.
import { createPrism } from './prism.js';
import { $, el, esc, stamp, fitStage, api, readStream, onVaultChange } from './common.js';
import { openPrefs } from './prefs.js';
import { t, tn, label, cost } from './i18n.js';

const stage = $('#stage');
const url = id => 'searches/' + encodeURIComponent(id);

let list = [], cur = null, sel = null, working = false;        // sel: the link of the open Opportunity

/* ---------------- prism: one layer per Opportunity, the best fit on top ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 452], half: 84, tall: 370, layers: 1, grid: 28, amp: 4.2, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
// the list comes best fit first; in the prism, layer 0 is the bottom one
const layerOf = i => cur.opportunities.length - 1 - i;

/* ---------------- Searches ---------------- */
const plist = $('#plist');
function drawList() {
  plist.innerHTML = '';
  list.forEach(s => {
    const fresh = s.opportunities.filter(o => o.state === 'new').length;
    const c = el('div', `pcard${cur && s.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(s.name)}</div><div class="d two">${esc(s.query)}</div>
       <div class="s">${s.ranAt ? `${tn('opp.count', s.opportunities.length)} · ${stamp(s.ranAt)}` : t('opp.never')}</div>${fresh ? `<span class="badge">${tn('opp.new', fresh)}</span>` : ''}`);
    c.addEventListener('click', () => open(s.id));
    plist.append(c);
  });
  if (!list.length) plist.append(el('div', 'empty', t('opp.empty')));
}
const form = $('#form');
$('#new').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.query.focus(); });
$('#cancel').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { const s = await api('searches', 'POST', Object.fromEntries(new FormData(form))); form.reset(); form.hidden = true; await refresh(s.id); run(); }
  catch (err) { alert(err.message); }
});
$('#prefs').addEventListener('click', () => openPrefs('work'));

/* ---------------- the open Search ---------------- */
const rowsEl = $('#rows'), statusEl = $('#s-status'), noneEl = $('#s-none'), runBtn = $('#s-run');
let rows = [];
const TAGS = { new: 'opp.tag.new', saved: 'opp.tag.saved', process: 'opp.tag.process' };
function drawSearch() {
  const s = cur, ops = s.opportunities;
  $('#s-name').textContent = s.name.toUpperCase();
  $('#s-query').textContent = s.query;
  runBtn.textContent = working ? t('opp.running') : s.ranAt ? t('opp.rerun') : t('opp.run');
  runBtn.disabled = working;
  $('#s-foot').innerHTML = t('opp.foot', { source: esc(label('source', s.source)) });
  if (!ops.some(o => o.link === sel)) sel = ops[0]?.link || null;
  prism.setCount(Math.max(1, ops.length));
  rowsEl.innerHTML = '';
  rows = ops.map((o, i) => {
    const tag = TAGS[o.state] ? `<span class="new">${t(TAGS[o.state])}</span>` : '';
    const r = el('div', `row${o.link === sel ? ' on' : ''}${o.fit === 'low' ? ' dim' : ''}`,
      `<span class="t">${esc(o.title)}</span><span class="m">${tag}<b class="${esc(o.fit)}">${esc(label('fit', o.fit))}</b> · ${o.pay ? esc(o.pay) : `<span class="low">${t('opp.nopay')}</span>`}</span>`);
    r.addEventListener('click', () => pick(o.link));
    r.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(r);
    return r;
  });
  prism.select(ops.length && sel ? [layerOf(ops.findIndex(o => o.link === sel))] : []);
  noneEl.hidden = !!ops.length;
  stage.classList.toggle('no-rows', !ops.length);
  if (!ops.length) noneEl.innerHTML = s.ranAt ? `<b>${t('opp.none.ran.title')}</b>${t('opp.none.ran')}` : `<b>${t('opp.none.new.title')}</b>${t('opp.none.new')}`;
  drawDetail();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

/* ---------------- the open Opportunity ---------------- */
const detail = $('#detail'), does = $('#does');
function drawDetail() {
  const o = cur.opportunities.find(k => k.link === sel);
  does.innerHTML = '';
  if (!o) { detail.innerHTML = `<div class="empty">${t('opp.pick')}</div>`; return; }
  const host = (() => { try { return new URL(o.link).hostname.replace(/^www\./, ''); } catch { return ''; } })();
  const missing = o.missing.split(',').map(s => s.trim()).filter(Boolean);
  const posted = o.posted && t('opp.posted', { date: o.posted.split('-').reverse().join('/') });
  const chips = [label('mode', o.mode), o.location, posted].filter(Boolean).map(c => `<span class="seal">${esc(c.toUpperCase())}</span>`).join('');
  const fit = ['high', 'medium', 'low'].includes(o.fit) ? o.fit : 'low';
  detail.innerHTML = `
    <div class="big">${esc(o.title)}</div>
    <div class="who">${esc(o.company || t('opp.nocompany'))}</div>
    <div class="chips">${chips}</div>
    <div class="lab">${t('opp.lab.fit')}</div>
    <div class="fit ${fit}"><i></i><i></i><i></i></div>
    <p><span class="fitname">${esc(label('fit', fit))}</span> &nbsp;${t('opp.why.' + fit)}</p>
    <p>${esc(o.reason || t('opp.noreason'))}</p>
    <div class="lab">${t('opp.lab.pay')}</div>
    ${o.pay ? `<p class="num pay">${esc(o.pay)}</p>` : `<div class="box warn">${t('opp.pay.missing')}</div>`}
    ${missing.length ? `<div class="lab">${t('opp.lab.missing')}</div><ul class="miss">${missing.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
    <div class="lab">${t('opp.lab.source')}</div>
    <p>${esc(o.sources || host)} &nbsp;·&nbsp; <a href="${esc(o.link)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a></p>
    <p class="small">${esc(t('opp.found', { date: stamp(o.found), source: label('source', cur.source).toUpperCase() }))}</p>`;
  const act = (text, cls, fn) => { const b = el('button', cls, text); b.addEventListener('click', fn); does.append(b); return b; };
  act(t('opp.discard'), '', () => setState(o, 'discarded'));
  act(o.state === 'saved' ? t('opp.saved') : t('opp.save'), o.state === 'saved' ? 'on' : '', () => setState(o, o.state === 'saved' ? 'seen' : 'saved'));
  const a = el('a', '', t('opp.open')); a.href = o.link; a.target = '_blank'; a.rel = 'noopener noreferrer'; does.append(a);
  if (o.state === 'process') act(t('opp.seeprocess'), 'go', () => { location.href = 'interviews'; });
  else act(t('opp.toprocess'), 'go', () => toProcess(o));
}
const sync = () => { const i = list.findIndex(s => s.id === cur.id); if (i >= 0) list[i] = cur; };
async function setState(o, state) {
  try { cur = await api(url(cur.id) + '/opportunities', 'PATCH', { link: o.link, state }); sync(); drawList(); drawSearch(); }
  catch (err) { alert(err.message); }
}
async function pick(link) {
  sel = link;
  const o = cur.opportunities.find(k => k.link === link);
  if (o?.state === 'new') { try { cur = await api(url(cur.id) + '/opportunities', 'PATCH', { link, state: 'seen' }); sync(); drawList(); } catch {} }
  drawSearch();
}
// the Opportunity becomes an application on the Interviews screen, with what is already known filled in
async function toProcess(o) {
  try {
    const currency = (/US\$|USD/i.test(o.pay) && 'USD') || (/R\$|BRL/i.test(o.pay) && 'BRL') || (/€|EUR/i.test(o.pay) && 'EUR') || (/£|GBP/i.test(o.pay) && 'GBP') || cur.currency || '';
    const mode = ['remote', 'hybrid', 'onsite'].includes(o.mode) ? o.mode : '';
    const p = await api('processes', 'POST', { company: o.company || o.sources || t('opp.nocompany'), role: o.title.slice(0, 80), country: o.location, currency, mode, link: o.link });
    await api(url(cur.id) + '/opportunities', 'PATCH', { link: o.link, state: 'process' });
    location.href = 'interviews#' + encodeURIComponent(p.id);
  } catch (err) { alert(err.message); }
}

/* ---------------- running the Search ---------------- */
async function run() {
  if (working || !cur) return;
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('speaking');
  statusEl.hidden = false; statusEl.className = 'status at-top'; statusEl.textContent = t('step.starting');
  drawSearch();
  let error = '', done = null;
  try {
    const r = await fetch('/api/' + url(id) + '/run', { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'step') { const a = label('step', ev.action); statusEl.textContent = (ev.target ? `${a}: ${ev.target}` : a) + '…'; }
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') done = ev;
    });
  } catch (e) { error = e.message || t('err.server'); }
  working = false; prism.speak(false); stage.classList.remove('speaking');
  await refresh(id);
  statusEl.className = error ? 'status at-top' : 'status at-top ok';
  statusEl.textContent = error || (done ? t('opp.status', { added: done.added ?? 0, total: done.total ?? 0, cost: t('cost.equiv', { cost: cost(done.cost) }) }) : t('opp.status.none'));
}
runBtn.addEventListener('click', run);

/* ---------------- loading ---------------- */
function open(id) {
  cur = list.find(s => s.id === id) || list[0] || null;
  sel = null;
  if (!working) statusEl.hidden = true;
  stage.classList.toggle('open', !!cur);
  drawList();
  if (cur) { history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id)); drawSearch(); }
}
async function refresh(id) {
  try {
    list = (await api('searches')).searches;
    $('#conn').textContent = t('conn.ok');
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    cur = list.find(s => s.id === want) || list[0] || null;
    stage.classList.toggle('open', !!cur);
    drawList();
    if (cur) drawSearch(); else { rows = []; rowsEl.innerHTML = ''; }
  } catch { $('#conn').textContent = t('conn.down'); }
}
await refresh();
// came from the chat: "opportunities?new=text" creates the Search and runs it straight away
const fromChat = new URLSearchParams(location.search).get('new');
if (fromChat) {
  history.replaceState(null, '', location.pathname);
  try { const s = await api('searches', 'POST', { query: fromChat }); await refresh(s.id); run(); } catch (err) { alert(err.message); }
}
onVaultChange(() => { if (!working) refresh(); });
window.aether = { prism, refresh, run, get cur() { return cur; } };
