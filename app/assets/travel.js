// Aether — the Travel screen: tracked Routes and Queries on the left, "check now" in the centre (the price References are
// the prism layers, the cheapest on top) and the details on the right.
// With no price source connected, everything here is a Reference: prices read on pages, with source and date. The live price is behind the Google Flights link.
import { createPrism } from './prism.js';
import { $, el, esc, stamp, fitStage, api, readStream, onVaultChange } from './common.js';
import { openPrefs, loadPrefs } from './prefs.js';
import { t, tn, label, MON3, money, cost, parseNum } from './i18n.js';

const stage = $('#stage');
stage.classList.add('open');                                    // this screen is never blank: the query form is always there
const day = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${dd} ${MON3[+m - 1]}${y !== String(new Date().getFullYear()) ? ' ' + y : ''}`; };
const dates = c => (c.depart ? `${day(c.depart)}${c.return ? ' → ' + day(c.return) : ' · ' + t('trv.oneway')}` : (c.flexible || t('trv.opendates')));

let data = { queries: [], routes: [], priceSource: false }, cur = null, sel = -1, working = false, prefs = {};

/* ---------------- prism: one layer per Reference, the cheapest on top ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 540], half: 80, tall: 290, layers: 1, grid: 28, amp: 4, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
const shown = () => (cur ? cur.references.slice(0, 8) : []);    // they already come cheapest first
const layerOf = i => shown().length - 1 - i;

/* ---------------- left: Routes and Queries ---------------- */
const plist = $('#plist');
const showRoute = r => { cur = null; sel = -1; drawMain(); drawRoute(r); };
function drawList() {
  plist.innerHTML = '';
  plist.append(el('h4', '', t('trv.h.routes')));
  data.routes.forEach(r => {
    const paused = r.state === 'paused';
    const c = el('div', `pcard${paused ? ' paused' : ''}`,
      `<div class="t">${esc(r.origin)} → ${esc(r.destination)}</div><div class="d">${esc(r.depart ? dates(r) : r.flexible || t('trv.anydate'))} · ${esc(t('trv.cap', { money: money(parseNum(r.cap), r.currency) }))}</div>
       <div class="s">${paused ? t('trv.paused') : esc(label('source', r.source).toUpperCase())}</div>
       <div class="acts2"><a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${t('trv.see')}</a><button data-a="pause">${paused ? t('trv.resume') : t('trv.pause')}</button><button data-a="how">${t('trv.alert')}</button></div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a;
      if (a === 'pause') { try { data.routes = await api('travel/routes/' + r.id, 'PATCH', { state: paused ? 'active' : 'paused' }); drawList(); } catch (err) { alert(err.message); } }
      if (a === 'how') showRoute(r);
    });
    plist.append(c);
  });
  if (!data.routes.length) plist.append(el('div', 'empty', t('trv.routes.empty')));
  plist.append(el('h4', '', t('trv.h.queries')));
  data.queries.forEach(q => {
    const best = q.references[0];
    const card = el('div', `pcard${cur && q.id === cur.id ? ' on' : ''}`,
      `<div class="t">${esc(q.origin)} → ${esc(q.destinations.join(', '))}</div><div class="d">${esc(dates(q))} · ${t('trv.pax', { n: q.passengers })}</div>
       <div class="s">${q.ranAt ? (best ? esc(t('trv.from', { money: money(best.price, best.currency) })) : t('trv.norefs')) + ' · ' + stamp(q.ranAt) : t('trv.never')}</div>`);
    card.addEventListener('click', () => open(q.id));
    plist.append(card);
  });
  if (!data.queries.length) plist.append(el('div', 'empty', t('trv.queries.empty')));
}
const form = $('#form');
$('#new').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) { form.origin.value ||= prefs.origin || ''; form.currency.value ||= prefs.currency || 'BRL'; form.destination.focus(); } });
$('#cancel').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { data.routes = await api('travel/routes', 'POST', Object.fromEntries(new FormData(form))); form.reset(); form.hidden = true; drawList(); showRoute(data.routes[0]); }
  catch (err) { alert(err.message); }
});
$('#prefs').addEventListener('click', () => openPrefs('travel', v => { prefs = v.travel; fillDefaults(true); }));

/* ---------------- centre: check now ---------------- */
const query = $('#query'), rowsEl = $('#rows'), statusEl = $('#q-status'), noneEl = $('#q-none'), runBtn = $('#q-run');
const QUERY_FIELDS = ['origin', 'depart', 'return', 'flexible', 'passengers', 'baggage', 'stops', 'cap', 'currency'];
let rows = [];
function fillDefaults(force) {
  const set = (k, v) => { if (force || !query[k].value) query[k].value = v || ''; };
  set('origin', prefs.origin); set('passengers', prefs.passengers || '1'); set('baggage', prefs.baggage); set('stops', prefs.max_stops); set('currency', prefs.currency || 'BRL');
}
function fillFrom(q) {
  for (const k of QUERY_FIELDS) query[k].value = q[k] || '';
  query.destinations.value = q.destinations.join(', ');
}
function drawMain() {
  const refs = shown();
  runBtn.textContent = working ? t('trv.running') : t('trv.run');
  runBtn.disabled = working;
  if (sel >= refs.length) sel = refs.length ? 0 : -1;
  prism.setCount(Math.max(1, refs.length));
  prism.select(sel >= 0 ? [layerOf(sel)] : []);
  rowsEl.innerHTML = '';
  const cap = cur ? parseNum(cur.cap) : 0;
  rows = refs.map((r, i) => {
    const under = cap && r.currency === cur.currency && r.price <= cap;
    const row = el('div', `row${i === sel ? ' on' : ''}`,
      `<span class="t">${esc(money(r.price, r.currency))} &nbsp;·&nbsp; ${esc(r.destination)}${r.airline ? ' · ' + esc(r.airline) : ''}</span>
       <span class="m">${under ? `<span class="new">${t('trv.under')}</span>` : ''}${esc(r.source)} · ${r.seenOn ? esc(t('trv.seen', { date: r.seenOn })) : t('trv.nodate')}</span>`);
    row.addEventListener('click', () => { sel = i; drawMain(); });
    row.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    row.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(row);
    return row;
  });
  stage.classList.toggle('no-rows', !refs.length);
  noneEl.hidden = !!refs.length;
  if (!refs.length) {
    const k = cur ? (cur.ranAt ? 'ran' : 'new') : 'idle';
    noneEl.innerHTML = `<b>${t(`trv.none.${k}.title`)}</b>${t(`trv.none.${k}`)}`;
  }
  $('#q-foot').innerHTML = data.priceSource ? '' : t('trv.foot');
  if (cur) drawDetail(); else if (!detail.dataset.route) drawIntro();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();
query.addEventListener('submit', async e => {
  e.preventDefault();
  if (working) return;
  try { const q = await api('travel/queries', 'POST', Object.fromEntries(new FormData(query))); await refresh(q.id); run(); }
  catch (err) { alert(err.message); }
});
async function run() {
  if (working || !cur) return;
  const id = cur.id;
  working = true; prism.speak(true); stage.classList.add('speaking');
  statusEl.hidden = false; statusEl.className = 'status below-form'; statusEl.textContent = t('step.starting');
  drawMain();
  let error = '', done = null;
  try {
    const r = await fetch(`/api/travel/queries/${encodeURIComponent(id)}/run`, { method: 'POST' });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => {
      if (ev.type === 'step') { const a = label('step', ev.action); statusEl.textContent = (ev.target ? `${a}: ${ev.target}` : a) + '…'; }
      else if (ev.type === 'error') error = ev.text;
      else if (ev.type === 'done') done = ev;
    });
  } catch (e) { error = e.message || t('err.server'); }
  working = false; prism.speak(false); stage.classList.remove('speaking');
  await refresh(id);
  statusEl.className = error ? 'status below-form' : 'status below-form ok';
  statusEl.textContent = error || (done ? tn('trv.status', done.references ?? 0, { time: done.time, cost: t('cost.equiv', { cost: cost(done.cost) }) }) : t('trv.status.none'));
}

/* ---------------- right ---------------- */
const detail = $('#detail'), title = $('#s-title');
const ext = 'target="_blank" rel="noopener noreferrer"';
const linkBtn = (l, origin) => `<a class="linkbtn" href="${esc(l.link)}" ${ext}><span>${esc(t('trv.gf', { origin, destination: l.destination }))}</span><span>↗</span></a>`;
const missing = () => `<div class="lab">${t('trv.missing.title')}</div>
  <ul class="miss">${[1, 2, 3, 4].map(i => `<li>${t('trv.missing.' + i)}</li>`).join('')}</ul>
  <p class="small gap">${t('trv.missing.note')}</p>`;
function drawIntro() {
  title.textContent = t('trv.how.title');
  delete detail.dataset.route;
  detail.innerHTML = `
    <div class="box warn">${t('trv.how.box')}</div>
    <div class="lab">${t('trv.how.query.title')}</div><p>${t('trv.how.query')}</p>
    <div class="lab">${t('trv.how.route.title')}</div><p>${t('trv.how.route')}</p>
    ${missing()}`;
}
// a tracked Route: what it is waiting for and how to turn on the Google Flights alert meanwhile
function drawRoute(r) {
  title.textContent = t('trv.route.title');
  detail.dataset.route = '1';
  const cap = money(parseNum(r.cap), r.currency), d = r.depart ? 'dates' : 'nodates';
  detail.innerHTML = `
    <div class="big">${esc(r.origin)} → ${esc(r.destination)}</div>
    <div class="who">${esc(r.depart ? dates(r) : r.flexible || t('trv.anydate'))} · ${esc(t('trv.route.cap', { money: cap }))}</div>
    <div class="box warn">${t('trv.route.box')}</div>
    <div class="lab">${t('trv.route.alert')}</div>
    <ol><li>${t('trv.route.s1.' + d)}</li><li>${t('trv.route.s2')}</li><li>${t('trv.route.s3.' + d)}</li><li>${t('trv.route.s4', { money: esc(cap) })}</li></ol>
    <a class="linkbtn" href="${esc(r.link)}" ${ext}><span>${esc(t('trv.route.open', { origin: r.origin, destination: r.destination }))}</span><span>↗</span></a>
    <p class="small gap">${t('trv.route.note')}</p>
    <div class="lab">${t('trv.route.auto.title')}</div><p>${t('trv.route.auto')}</p>`;
}
function drawDetail() {
  const q = cur, r = shown()[sel];
  delete detail.dataset.route;
  title.textContent = `${q.origin} → ${q.destinations.join(', ')}`.toUpperCase();
  const cap = parseNum(q.cap);
  const head = [dates(q).toUpperCase(), tn('trv.d.pax', Number(q.passengers) || 1), q.baggage && t('trv.d.baggage', { v: q.baggage.toUpperCase() }), q.stops && t('trv.d.stops', { v: q.stops.toUpperCase() }), q.ranAt && t('trv.d.ran', { date: stamp(q.ranAt) })].filter(Boolean);
  let html = `<p class="small">${head.map(esc).join(' · ')}</p>
    <div class="lab">${t('trv.d.live')}</div>${q.links.map(l => linkBtn(l, q.origin)).join('')}
    <p class="small">${t('trv.d.adjust')}</p>`;
  if (r) {
    const compare = !cap ? '' : r.currency !== q.currency ? `<p>${esc(t('trv.d.diffcur', { a: q.currency, b: r.currency }))}</p>`
      : r.price <= cap ? `<p>${t('trv.d.under', { diff: esc(money(cap - r.price, r.currency)), cap: esc(money(cap, q.currency)) })}</p>`
        : `<p>${esc(t('trv.d.over', { diff: money(r.price - cap, r.currency), cap: money(cap, q.currency) }))}</p>`;
    html += `<div class="lab">${t('trv.d.ref')}</div>
      <div class="box warn"><div class="num">${esc(money(r.price, r.currency))}<small>${esc(r.trip || t('trv.d.notrip'))} · ${t('trv.d.notlive')}</small></div>${compare}
      <p>${[r.destination, r.airline, r.stops].filter(Boolean).map(esc).join(' · ')}</p>
      <p>${r.when ? esc(t('trv.d.when', { when: r.when })) : t('trv.d.nowhen')}</p>
      <p class="small">${t('trv.d.source')} <a href="${esc(r.link)}" ${ext}>${esc(r.source.toUpperCase())}</a> · ${r.seenOn ? esc(t('trv.d.seen', { date: r.seenOn })) : t('trv.d.noseen')}</p></div>`;
  }
  if (q.overview.length) html += `<div class="lab">${t('trv.d.good')}</div><p>${t('trv.d.good.intro')}</p>` + q.overview.map(o => `<div class="box"><b>${esc(o.destination)}</b>
      <p class="lead">${esc(o.range || t('trv.d.norange'))}</p>${o.season ? `<p>${esc(o.season)}</p>` : ''}${o.note ? `<p>${esc(o.note)}</p>` : ''}
      ${o.link ? `<p class="small flush">${t('trv.d.source')} <a href="${esc(o.link)}" ${ext}>${esc((o.source || t('trv.link')).toUpperCase())}</a></p>` : ''}</div>`).join('');
  else if (q.ranAt) html += `<div class="lab">${t('trv.d.good')}</div><p>${t('trv.d.good.none')}</p>`;
  html += `<div class="lab">${t('trv.d.track')}</div>` + q.destinations.map(d => `<a class="linkbtn" data-track="${esc(d)}" href="#"><span>${esc(t('trv.d.track.btn', { origin: q.origin, destination: d }) + (cap ? t('trv.d.track.cap', { money: money(cap, q.currency) }) : ''))}</span><span>+</span></a>`).join('') + missing();
  detail.innerHTML = html;
  detail.querySelectorAll('[data-track]').forEach(a => a.addEventListener('click', async e => {
    e.preventDefault();
    if (!cap) { alert(t('trv.d.needcap')); query.cap.focus(); return; }
    try { data.routes = await api('travel/routes', 'POST', { origin: q.origin, destination: a.dataset.track, depart: q.depart, return: q.return, flexible: q.flexible, cap: q.cap, currency: q.currency }); drawList(); showRoute(data.routes[0]); }
    catch (err) { alert(err.message); }
  }));
}

/* ---------------- loading ---------------- */
function open(id) {
  cur = data.queries.find(q => q.id === id) || null;
  sel = cur && cur.references.length ? 0 : -1;
  if (!working) statusEl.hidden = true;
  if (cur) fillFrom(cur);
  drawList(); drawMain();
}
async function refresh(id) {
  try {
    data = await api('travel');
    $('#conn').textContent = t('conn.ok');
    $('#seal').hidden = !!data.priceSource;
    const want = id || cur?.id;
    cur = want ? data.queries.find(q => q.id === want) || null : null;
    if (cur && sel < 0 && cur.references.length) sel = 0;
    drawList(); drawMain();
  } catch { $('#conn').textContent = t('conn.down'); }
}
try { prefs = (await loadPrefs()).values.travel; } catch {}
fillDefaults(false);
await refresh();
// came from the chat: "travel?origin=GRU&destinations=LIS&depart=…" fills the form and checks straight away
const params = new URLSearchParams(location.search);
if (params.get('destinations') || params.get('destination')) {
  for (const k of QUERY_FIELDS) if (params.get(k)) query[k].value = params.get(k);
  query.destinations.value = params.get('destinations') || params.get('destination');
  history.replaceState(null, '', location.pathname);
  query.requestSubmit();
}
onVaultChange(() => { if (!working) refresh(); });
window.aether = { prism, refresh, open, get data() { return data; } };
