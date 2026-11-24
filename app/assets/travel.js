// Aether — the Travel screen: the Query and the selected Reference on the left, the map and the References in the centre,
// the Trip cost and the chat on the right. Selecting a Reference is the one thing every panel follows.
// With no price source connected everything here is a Reference: a price read on a page, with source and date. The live
// price is behind the Google Flights link, and the Trip cost is an estimate in three parts (docs/adr/0006, 0008).
import { createMap } from './map.js';
import { place as knownPlace } from './airports.js';
import { $, el, esc, clock, stamp, fitStage, api, readStream, onVaultChange, md as mdBase } from './common.js';
import { openPrefs, loadPrefs } from './prefs.js';
import { t, tn, label, MON3, money, cost, parseNum, fmtNum } from './i18n.js';

const up = s => String(s).toLocaleUpperCase();
const ext = 'target="_blank" rel="noopener noreferrer"';
const icon = id => `<svg><use href="#i-${id}"/></svg>`;

let data = { queries: [], routes: [], priceSource: false }, prefs = {}, seen = '';
// query: the Query on screen (a draft has no id) · ref: index of the selected Reference · days: length of the Trip cost
const S = { query: null, ref: null, days: 7, running: false, estimating: false, note: '' };

/* ---------------- reading a Query ---------------- */
const refs = () => S.query?.references || [];
const sel = () => (S.ref == null ? null : refs()[S.ref] || null);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
// where a place of the Query is: what the agent returned with the references, or the table of busy airports
function where(q, code) {
  const p = q?.places?.find(x => same(x.code, code));
  return p ? { id: code, city: (p.city || code).replace(/\s*[(,].*$/, ''), lon: p.lon, lat: p.lat } : knownPlace(code);
}
const city = (q, code) => where(q, code)?.city || code;
const both = (q, code) => (same(city(q, code), code) ? esc(code) : `${esc(city(q, code))} · ${esc(code)}`);
const cheapest = dest => refs().findIndex(r => !dest || r.destination === dest);        // they come cheapest first
const day = iso => { if (!iso) return '—'; const [y, m, d] = iso.split('-').map(Number); return `${d} ${up(MON3[m - 1])} ${y}`; };
const short = iso => { const [, m, d] = iso.split('-').map(Number); return `${d} ${up(MON3[m - 1])}`; };
const dates = q => (q.depart ? `${short(q.depart)}${q.return ? ' → ' + short(q.return) : ' · ' + t('trv.oneway')}` : (q.flexible || t('trv.opendates')));
const span = q => (q?.depart && q?.return ? Math.max(1, Math.round((Date.parse(q.return) - Date.parse(q.depart)) / 864e5)) : 0);
const capOf = q => parseNum(q?.cap);
// 'under' | 'over' | '' (no cap, or the price is in another currency)
const against = (q, r) => { const cap = capOf(q); return !cap || r.currency !== q.currency ? '' : r.price <= cap ? 'under' : 'over'; };
const tracked = (o, d) => data.routes.find(r => same(r.origin, o) && same(r.destination, d));
const km = (a, b) => { const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r, h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

/* ---------------- the map ---------------- */
const stage = $('#stage');
const map = await createMap({ host: $('#map'), box: { x: 384, y: 104, w: 768, h: 484 }, origin: knownPlace('GRU'), destinations: [], selected: null });
const scale = fitStage(stage, k => map.resize(k));
function syncMap() {
  const q = S.query, home = knownPlace(prefs.origin) || knownPlace('GRU');
  if (!q) return map.set({ origin: home, destinations: [], selected: null });
  const origin = where(q, q.origin);
  const ds = q.destinations.map(d => { const p = where(q, d), c = cheapest(d); return p && { ...p, note: c >= 0 ? esc(t('trv.m.from', { money: money(refs()[c].price, refs()[c].currency) })) : '' }; }).filter(Boolean);
  const r = sel();
  map.set({ origin: origin || home, destinations: ds, selected: r && origin && where(q, r.destination) ? r.destination : null });
}
addEventListener('pointermove', e => { const r = stage.getBoundingClientRect(); map.pointer((e.clientX - r.left) / scale(), (e.clientY - r.top) / scale()); });
document.addEventListener('pointerleave', () => map.pointer(null));
map.on('select', id => { if (id == null && S.ref != null) select(null); });

/* ---------------- left: the Query ---------------- */
const code = v => `<div class="code${/^[A-Za-z]{3}$/.test(v) ? '' : ' long'}" title="${esc(v)}">${esc(up(v))}</div>`;
function renderQuery() {
  const q = S.query, box = $('#q-body');
  if (!q) {
    box.innerHTML = `<div class="empty" style="margin-top:70px;text-align:center;padding:0 30px"><b>${t('trv.none.title')}</b>${t('trv.none')}</div>
      <div class="q-actions" style="grid-template-columns:1fr;margin-top:40px"><button class="btn" id="q-new">${t('trv.new')} ${icon('arrow')}</button></div>`;
    $('#q-new').onclick = () => openForm(null);
    return;
  }
  const one = q.destinations.length === 1, shown = sel()?.destination || q.destinations[0], rest = q.destinations.filter(d => d !== shown);
  const line = [tn('trv.d.pax', Number(q.passengers) || 1), q.baggage && up(q.baggage), q.stops && t('trv.d.stops', { v: up(q.stops) }), capOf(q) ? up(t('trv.cap', { money: money(capOf(q), q.currency) })) : t('trv.nocap')].filter(Boolean).join(' · ');
  const name = c => (same(city(q, c), c) ? '&nbsp;' : esc(city(q, c)));
  box.innerHTML = `
    <div class="q-ends">
      <div class="q-end"><span class="cap">${t('trv.q.origin')}</span>${code(q.origin)}<div class="city">${name(q.origin)}</div></div>
      ${one ? `<button class="q-swap" id="q-swap" title="${t('trv.swap.tip')}">${icon('swap')}</button>` : `<span class="q-swap" title="${t('trv.swap.off')}">${icon('to')}</span>`}
      <div class="q-end"><span class="cap">${t('trv.q.destination')}</span>${code(shown)}<div class="city">${name(shown)}${rest.length ? `<small>+ ${rest.map(esc).join(', ')}</small>` : ''}</div></div>
    </div>
    <div class="q-dates"><div><span class="cap">${t('trv.q.depart')}</span><b>${q.depart ? day(q.depart) : '—'}</b></div>
      <div><span class="cap">${q.depart ? t('trv.q.return') : t('trv.q.when')}</span><b>${q.depart ? (q.return ? day(q.return) : up(t('trv.oneway'))) : esc(up(q.flexible || t('trv.opendates'))).slice(0, 16)}</b></div></div>
    <div class="q-line"><span title="${esc(line)}">${esc(line)}</span>${q.id ? '' : `<span class="draft">${t('trv.draft')}</span>`}</div>
    <div class="q-actions"><button class="btn" id="q-run"${S.running ? ' disabled' : ''}>${S.running ? t('trv.running') : t('trv.run')} ${icon('arrow')}</button><button class="btn ghost" id="q-edit">${t('trv.edit')}</button></div>`;
  $('#q-run').onclick = () => check();
  $('#q-edit').onclick = () => openForm(q);
  if (one) $('#q-swap').onclick = swap;
}
// Origin and destination change places in a draft: nothing is saved or checked until "Check prices".
function swap() {
  const q = S.query;
  S.query = { ...q, id: '', origin: q.destinations[0], destinations: [q.origin], references: [], overview: [], costs: [], links: [], ranAt: '' };
  S.ref = null; S.note = '';
  renderAll();
}

/* ---------------- left: the selected Reference, as a ticket ---------------- */
const end = v => `<b${/^[A-Za-z]{3}$/.test(v) ? '' : ' class="long"'}>${esc(up(v)).slice(0, 9)}</b>`;
function renderTicket() {
  const q = S.query, r = sel(), box = $('#t-body');
  if (!q || !r) { box.innerHTML = `<div class="empty"><b>${t('trv.t.none.title')}</b>${t(q && refs().length ? 'trv.t.none.pick' : q ? 'trv.t.none.check' : 'trv.t.none.idle')}</div>`; return; }
  const cap = capOf(q), side = against(q, r), tr = tracked(q.origin, r.destination);
  const link = q.links?.find(l => l.destination === r.destination)?.link;
  const under = !cap ? t('trv.t.nocap') : !side ? esc(t('trv.d.diffcur', { a: q.currency, b: r.currency }))
    : t('trv.t.' + side, { diff: esc(money(Math.abs(cap - r.price), r.currency)), cap: esc(money(cap, q.currency)) });
  const note = S.note ? `<div class="t-note warn">${esc(up(S.note))}</div>`
    : `<div class="t-note">${tr ? esc(up(t('trv.t.tracked', { money: money(parseNum(tr.cap), tr.currency) }))) + ' · ' + esc(up(label('source', tr.source))) : r.when ? esc(up(t('trv.d.when', { when: r.when }))) : t('trv.t.note')}</div>`;
  box.innerHTML = `
    <div class="ticket">
      <div class="air${r.airline ? '' : ' none'}">${r.airline ? esc(r.airline) : t('trv.t.noairline')}</div><div class="kind">${t('trv.t.kind')}</div>
      <div class="end a"><span>${esc(city(q, q.origin))}</span>${end(q.origin)}</div>
      <div class="mid">${icon('plane')}<small>${esc(r.trip || t('trv.d.notrip'))} · ${r.stops ? esc(r.stops) : t('trv.t.nostops')}</small></div>
      <div class="end b"><span>${esc(city(q, r.destination))}</span>${end(r.destination)}</div>
      <div class="tear"></div>
      <div class="src">${t('trv.t.source')} <a href="${esc(r.link)}" ${ext}>${esc(r.source)}</a></div><div class="price">${esc(money(r.price, r.currency))}</div>
    </div>
    <div class="t-under"><span>${under}</span><span>${r.seenOn ? esc(t('trv.d.seen', { date: r.seenOn })) : t('trv.d.noseen')}</span></div>
    <div class="t-actions">${link ? `<a class="btn small" href="${esc(link)}" ${ext}>${t('trv.t.live')} ${icon('ext')}</a>` : '<span></span>'}<button class="btn small${tr ? ' done' : ''}" id="t-track">${t(tr ? 'trv.t.tracking' : 'trv.t.track')}</button></div>
    ${note}`;
  $('#t-track').onclick = () => track(r.destination);
}
async function track(destination) {
  const q = S.query;
  if (!q || tracked(q.origin, destination)) return;
  if (!capOf(q)) { S.note = t('trv.d.needcap'); renderTicket(); return; }
  try { data.routes = await api('travel/routes', 'POST', { origin: q.origin, destination, depart: q.depart, return: q.return, flexible: q.flexible, cap: q.cap, currency: q.currency }); S.note = ''; }
  catch (err) { S.note = err.message; }
  renderTicket();
}

/* ---------------- centre: the References ---------------- */
const rowsEl = $('#r-rows');
function renderRefs() {
  const q = S.query;
  $('#refs-badge').hidden = !q || data.priceSource;
  if (S.running) return;                                             // the steps of the agent are on screen
  const live = () => (q?.links || []).map(l => `<a href="${esc(l.link)}" ${ext}>${esc(t('trv.gf', { origin: q.origin, destination: l.destination }))} ${icon('ext')}</a>`).join('');
  const none = k => { rowsEl.innerHTML = `<div class="empty"><b>${t(`trv.r.${k}.title`)}</b>${t(`trv.r.${k}`, q ? { route: `${esc(q.origin)} → ${q.destinations.map(esc).join(', ')}` } : {})}<div class="r-links">${live()}</div></div>`; renderRange(); };
  if (!q) return none('idle');
  if (!refs().length) return none(!q.id ? 'draft' : q.ranAt ? 'ran' : 'new');
  const no = `<i>${t('trv.r.none')}</i>`;
  rowsEl.innerHTML = refs().map((r, i) => {
    const side = against(q, r);
    return `<button class="r-row${i === S.ref ? ' on' : ''}" data-i="${i}" style="animation-delay:${i * 40}ms">
      <span>${both(q, r.destination)}</span><span>${r.airline ? esc(r.airline) : no}</span><span>${r.stops ? esc(r.stops) : no}</span>
      <span>${esc(r.source)}${r.seenOn ? ` <i>· ${esc(r.seenOn)}</i>` : ''}</span><span class="p">${esc(money(r.price, r.currency))}<small class="${side ? 'is-' + side : ''}">${side ? t('trv.r.' + side) : ''}</small></span></button>`;
  }).join('');
  rowsEl.querySelectorAll('.r-row').forEach(b => { b.onclick = () => select(+b.dataset.i === S.ref ? null : +b.dataset.i); });
  renderRange();
}
// The strip on the right of the header: where the selected price sits in the range the sources publish (or, when no source
// gives a range, among the references of that destination). A click opens what the agent wrote about the route.
function renderRange() {
  const q = S.query, r = sel(), strip = $('#range'), ov = $('#overview');
  ov.hidden = true;
  if (!r) { strip.hidden = true; return; }
  const o = q.overview?.find(x => x.destination === r.destination);
  const typical = o && o.low > 0 && o.high >= o.low && o.currency === r.currency;
  const mine = refs().filter(x => x.destination === r.destination && x.currency === r.currency).map(x => x.price);
  const low = typical ? o.low : Math.min(...mine), high = typical ? o.high : Math.max(...mine), cap = against(q, r) ? capOf(q) : 0;
  strip.hidden = false;
  const bar = high > low;
  const lo = Math.min(low, r.price) * .9, hi = Math.max(high, cap, r.price) * 1.05, x = v => ((v - lo) / (hi - lo) * 100).toFixed(1) + '%';
  strip.innerHTML = `<span class="cap"><span>${bar ? esc(t(typical ? 'trv.range.typical' : 'trv.range.refs', { destination: up(r.destination) })) : ''}</span><u>${up(t('trv.d.good'))}</u></span>`
    + (bar ? `<small>${esc(money(low, r.currency))}</small><span class="bar"><i style="left:${x(low)};width:${((high - low) / (hi - lo) * 100).toFixed(1)}%"></i>${cap ? `<em style="left:${x(cap)}" title="${t('trv.range.cap')}"></em>` : ''}<b style="left:${x(r.price)}"></b></span><small>${esc(money(high, r.currency))}</small>` : '');
  strip.onclick = () => {
    if (!ov.hidden) { ov.hidden = true; return; }
    const pos = r.price <= low ? 'bottom' : r.price <= (low + high) / 2 ? 'lower' : r.price <= high ? 'upper' : 'above';
    const said = typical ? `<p>${esc(t('trv.good.' + pos, { price: money(r.price, r.currency), low: money(low, r.currency), high: money(high, r.currency) }))} ${t('trv.good.limit')}</p>` : '';
    const body = o ? `${o.range && !typical ? `<p>${esc(o.range)}</p>` : ''}${o.season ? `<p>${esc(o.season)}</p>` : ''}${o.note ? `<p>${esc(o.note)}</p>` : ''}
      ${o.source || o.link ? `<small>${t('trv.d.source')} ${o.link ? `<a href="${esc(o.link)}" ${ext}>${esc(up(o.source || t('trv.link')))}</a>` : esc(up(o.source))}</small>` : ''}` : '';
    ov.innerHTML = `<h4><span>${up(t('trv.d.good'))} · ${esc(up(city(q, r.destination)))}</span><button>${t('common.close')}</button></h4>${said}${body || (said ? '' : `<p>${t('trv.d.good.none')}</p>`)}`;
    ov.hidden = false;
    ov.querySelector('button').onclick = () => { ov.hidden = true; };
  };
}

/* ---------------- right: the Trip cost ---------------- */
// Flight + stay + day to day for the selected destination. The stay and the day to day come with the query for the cheapest
// destination; for any other, the line of a missing part asks the agent to research it. Each part says where it came from; a part in another currency or
// with no source stays out of the total, which then reads "partial". Nothing is converted (docs/adr/0008).
let shownTotal = 0, tween = 0;
function renderCost() {
  const q = S.query, r = sel(), box = $('#c-body');
  $('#cost-title').textContent = r ? `${t('trv.c.title')} · ${tn('trv.c.days', S.days)}` : t('trv.c.title');
  $('#cost-tag').hidden = !r;
  if (!r) { shownTotal = 0; box.innerHTML = `<div class="empty"><b>${t('trv.c.none.title')}</b>${t('trv.c.none')}</div>`; return; }
  const n = S.days, pax = Math.max(1, Number(q.passengers) || 1), times = pax > 1 ? ` × ${pax}` : '';
  const part = k => q.costs?.find(c => c.destination === r.destination && c.part === k);
  const researched = (c, per, people) => {
    if (!c) return { value: null, from: `<em>${t('trv.c.notfound')}</em>${q.id ? `<a data-find>${t(S.estimating ? 'trv.c.finding' : 'trv.c.find')}</a>` : `<span>${t('trv.c.nosource')}</span>`}` };
    const src = `<a href="${esc(c.link)}" ${ext} title="${esc(c.seenOn ? t('trv.d.seen', { date: c.seenOn }) : t('trv.d.noseen'))}">${esc(up(c.source))}</a>`;
    const what = `<span>${esc(up(`${money(c.amount, c.currency)} / ${t(per)}${people}${c.basis ? ' · ' + c.basis : ''}`))}</span>`;
    const value = c.amount * n * (people ? pax : 1);
    return c.currency === r.currency ? { value, from: `<em>${t('trv.c.mode.' + (c.mode === 'live' ? 'live' : 'reference'))}</em>${src}${what}` }
      : { value: null, other: money(value, c.currency), from: `<em>${t('trv.c.othercur')}</em>${src}${what}` };
  };
  const parts = [
    { name: t('trv.c.flight'), value: r.price * pax, from: `<em>${t('trv.t.kind')}</em><a href="${esc(r.link)}" ${ext}>${esc(up(r.source))}</a>${pax > 1 ? `<span>${esc(up(`${money(r.price, r.currency)}${times}`))}</span>` : ''}` },
    { name: t('trv.c.stay'), ...researched(part('stay'), 'trv.c.night', '') },
    { name: t('trv.c.daily'), ...researched(part('daily'), 'trv.c.day', times) },
  ];
  const total = parts.reduce((s, p) => s + (p.value || 0), 0), partial = parts.some(p => p.value == null), top = Math.max(...parts.map(p => p.value || 0)) / .68;
  if (!box.querySelector('.c-total')) {
    box.innerHTML = `<div class="c-total"><span id="c-num"></span><small id="c-partial"></small></div><div class="c-cap" id="c-caption"></div>
      ${parts.map((p, i) => `<div class="c-part"><div class="c-top"><span>${p.name}</span><b data-v="${i}"></b></div><div class="bar"><i data-b="${i}"></i></div><div class="from" data-f="${i}"></div></div>`).join('')}
      <div class="c-step"><button id="c-less" title="${t('trv.c.less')}">${icon('minus')}</button><span id="c-days"></span><button id="c-more" title="${t('trv.c.more')}">${icon('plus')}</button></div><div class="c-note" id="c-note"></div>`;
    $('#c-less').onclick = () => { if (S.days > 1) { S.days--; renderCost(); } };
    $('#c-more').onclick = () => { if (S.days < 90) { S.days++; renderCost(); } };
    box.onclick = e => { if (e.target.closest('[data-find]')) estimate(); };
  }
  parts.forEach((p, i) => {
    const b = box.querySelector(`[data-v="${i}"]`);
    b.textContent = p.value != null ? money(Math.round(p.value), r.currency) : p.other || t('trv.c.notfound'); b.className = p.value == null && !p.other ? 'none' : '';
    box.querySelector(`[data-f="${i}"]`).innerHTML = p.from;
    requestAnimationFrame(() => { const bar = box.querySelector(`[data-b="${i}"]`); if (bar) bar.style.width = (p.value ? p.value / top * 100 : 0).toFixed(1) + '%'; });
  });
  $('#c-partial').textContent = partial ? t('trv.c.partial') : '';
  $('#c-caption').textContent = `${parts.filter(p => p.value != null).map(p => up(p.name)).join(' + ')} · ${up(city(q, r.destination))}`;
  $('#c-days').textContent = tn('trv.c.days', n);
  const own = span(q), note = $('#c-note');
  note.className = 'c-note' + (own && n !== own ? ' warn' : '');
  note.textContent = S.estimating && S.step ? up(S.step) : !own ? t('trv.c.nodates') : n === own ? t('trv.c.match', { dates: up(dates(q)) }) : tn('trv.c.off', own, { dates: up(dates(q)) });
  const from = shownTotal, t0 = performance.now(), id = ++tween;
  (function step(now) { if (id !== tween) return; const k = Math.min(1, (now - t0) / 600), e = 1 - (1 - k) ** 3; shownTotal = from + (total - from) * e; const num = $('#c-num'); if (num) num.textContent = money(Math.round(shownTotal), r.currency); if (k < 1) requestAnimationFrame(step); })(t0);
}
// The agent researches the stay and the day to day of the selected destination (read-only; the server writes the Query note).
async function estimate() {
  const q = S.query, r = sel();
  if (!q?.id || !r || S.estimating || S.running) return;
  S.estimating = true; S.step = t('step.starting'); renderCost();
  const error = await job(`travel/queries/${encodeURIComponent(q.id)}/cost`, { destination: r.destination }, ev => { S.step = describe(ev); renderCost(); });
  S.estimating = false; S.step = '';
  await refresh(q.id, true);
  if (error) { const note = $('#c-note'); if (note) { note.className = 'c-note warn'; note.textContent = up(error); } }
}

/* ---------------- the header of the map ---------------- */
function renderMapHead() {
  const q = S.query, r = sel();
  $('#map-sub').textContent = q ? `${q.origin} → ${q.destinations.join(', ')}` : t('trv.m.none');
  const a = q && where(q, q.origin), b = r && where(q, r.destination), bits = [];
  if (a && b) bits.push(`${t('trv.m.distance')}<b>${fmtNum(Math.round(km(a, b) / 10) * 10)} km</b>`);
  if (q?.ranAt) bits.push(`${t('trv.m.checked')}<b>${stamp(q.ranAt)}</b>`);
  $('#map-meta').innerHTML = bits.join('<i></i>');
}

/* ---------------- selection ---------------- */
function select(i) {
  S.ref = i; S.note = '';
  renderQuery(); renderRefs(); renderTicket(); renderCost(); renderMapHead();
  const r = sel();
  map.select(r && where(S.query, S.query.origin) && where(S.query, r.destination) ? r.destination : null);
  if (i != null) rowsEl.querySelector(`.r-row[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' });
}
function renderAll() { syncMap(); renderQuery(); renderRefs(); renderTicket(); renderCost(); renderMapHead(); }
// Opens a Query with its cheapest Reference selected.
function open(q) {
  S.query = q || null; S.days = span(q) || 7; S.note = '';
  S.ref = q && refs().length ? 0 : null;
  renderAll();
}

/* ---------------- the agent at work: a query, or the estimate of one destination ---------------- */
const describe = ev => { const a = label('step', ev.action) || ev.action || ''; return ev.target ? `${a}: ${ev.target}` : a; };
// Runs a read-only job and returns its error ('' when it went well); done receives the last event.
async function job(path, body, onStep, onDone) {
  let error = '';
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    if (!r.ok) throw new Error((await r.json()).error);
    await readStream(r, ev => { if (ev.type === 'step') onStep(ev); else if (ev.type === 'error') error = ev.text; else if (ev.type === 'done') onDone?.(ev); });
  } catch (e) { error = e.message || t('err.server'); }
  return error;
}
// "Check prices": a draft is saved first; then the agent collects the References (and the Trip cost of the cheapest destination).
async function check() {
  let q = S.query;
  if (!q || S.running || S.estimating) return;
  if (!q.id) {
    try { q = await api('travel/queries', 'POST', { ...q, destinations: q.destinations.join(', ') }); }
    catch (err) { rowsEl.innerHTML = `<div class="empty err"><b>${t('trv.r.error.title')}</b>${esc(err.message)}</div>`; return; }
    await refresh(q.id, true);
  }
  const id = q.id;
  S.running = true; S.ref = null; S.note = '';
  renderQuery(); renderTicket(); renderCost(); renderRange(); renderMapHead(); map.select(null);
  rowsEl.innerHTML = '';
  const line = text => { rowsEl.insertAdjacentHTML('beforeend', `<div class="r-step">${esc(text)}</div>`); while (rowsEl.children.length > 40) rowsEl.firstChild.remove(); rowsEl.scrollTop = 1e6; };
  line(t('step.starting'));
  let done = null;
  const error = await job(`travel/queries/${encodeURIComponent(id)}/run`, null, ev => line(describe(ev)), ev => { done = ev; });
  S.running = false;
  await refresh(id, true);
  if (error) rowsEl.innerHTML = `<div class="empty err"><b>${t('trv.r.error.title')}</b>${esc(error)}</div>`;
  else { $('#map-meta').title = done ? tn('trv.status', done.references ?? 0, { time: done.time, cost: t('cost.equiv', { cost: cost(done.cost) }) }) : ''; map.run(); }
}

/* ---------------- the full form (laid over the left column) ---------------- */
const form = $('#q-form'), FIELDS = ['origin', 'depart', 'return', 'flexible', 'passengers', 'baggage', 'stops', 'cap', 'currency'];
function closeCovers() { $('#form-cover').hidden = true; $('#queries-cover').hidden = true; }
// values: a Query to change, the fields the chat sent, or nothing (a new Query from the Travel preferences)
function openForm(values) {
  const v = { origin: prefs.origin, passengers: prefs.passengers || '1', baggage: prefs.baggage, stops: prefs.max_stops, currency: prefs.currency || 'BRL', ...(values || {}) };
  $('#form-title').textContent = t(values?.id ? 'trv.form.edit' : 'trv.form.new');
  for (const k of FIELDS) form[k].value = v[k] || '';
  form.destinations.value = Array.isArray(v.destinations) ? v.destinations.join(', ') : v.destinations || '';
  $('#form-error').textContent = '';
  closeCovers(); $('#form-cover').hidden = false;
  form.destinations.focus();
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  if (S.running || S.estimating) { $('#form-error').textContent = t('chat.busy.short'); return; }
  try {
    const q = await api('travel/queries', 'POST', Object.fromEntries(new FormData(form)));
    closeCovers();
    await refresh(q.id, true);
    check();
  } catch (err) { $('#form-error').textContent = err.message; }
});

/* ---------------- tracked Routes and recent Queries (laid over the left column) ---------------- */
let alertOf = '';                                                  // the Route whose Google Flights alert steps are open
function openQueries() {
  const list = $('#queries-list');
  const route = r => {
    const paused = r.state === 'paused', capText = money(parseNum(r.cap), r.currency), d = r.depart ? 'dates' : 'nodates';
    return `<div class="item"><b>${esc(r.origin)} → ${esc(r.destination)}</b><span>${esc(r.depart ? dates(r) : r.flexible || t('trv.anydate'))} · ${esc(t('trv.cap', { money: capText }))}</span>
      <small>${paused ? t('trv.paused') : esc(up(label('source', r.source)))}</small>
      ${alertOf === r.id ? `<ol><li>${t('trv.route.s1.' + d)}</li><li>${t('trv.route.s2')}</li><li>${t('trv.route.s3.' + d)}</li><li>${t('trv.route.s4', { money: esc(capText) })}</li></ol>` : ''}
      <div class="row"><a class="btn small" href="${esc(r.link)}" ${ext}>${t('trv.see')}</a><button class="btn small" data-pause="${esc(r.id)}">${t(paused ? 'trv.resume' : 'trv.pause')}</button><button class="btn small" data-alert="${esc(r.id)}">${t('trv.alert')}</button></div></div>`;
  };
  const query = q => {
    const best = q.references[0];
    return `<button class="item${q.id === S.query?.id ? ' on' : ''}" data-q="${esc(q.id)}"><b>${esc(q.origin)} → ${q.destinations.map(esc).join(', ')}</b><span>${esc(dates(q))} · ${t('trv.pax', { n: q.passengers })}</span>
      <small>${q.ranAt ? (best ? esc(t('trv.from', { money: money(best.price, best.currency) })) : t('trv.norefs')) + ' · ' + stamp(q.ranAt) : t('trv.never')}</small></button>`;
  };
  list.innerHTML = `<h3><span>${t('trv.h.routes')}</span></h3>${data.routes.map(route).join('') || `<div class="empty">${t('trv.routes.empty')}</div>`}
    <h3><span>${t('trv.h.queries')}</span><button id="queries-new">${t('trv.new.plus')}</button></h3>${data.queries.map(query).join('') || `<div class="empty">${t('trv.queries.empty')}</div>`}
    <a class="prefs" id="prefs-open">${t('trv.prefs')} ${icon('arrow')}</a>`;
  list.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => { closeCovers(); open(data.queries.find(q => q.id === b.dataset.q)); map.run(); }; });
  list.querySelectorAll('[data-pause]').forEach(b => { b.onclick = async () => {
    const r = data.routes.find(x => x.id === b.dataset.pause);
    try { data.routes = await api('travel/routes/' + r.id, 'PATCH', { state: r.state === 'paused' ? 'active' : 'paused' }); } catch {}
    openQueries();
  }; });
  list.querySelectorAll('[data-alert]').forEach(b => { b.onclick = () => { alertOf = alertOf === b.dataset.alert ? '' : b.dataset.alert; openQueries(); }; });
  $('#queries-new').onclick = () => openForm(null);
  $('#prefs-open').onclick = () => openPrefs('travel', v => { prefs = v.travel; renderAll(); });
  closeCovers(); $('#queries-cover').hidden = false;
}
$('#queries-open').onclick = openQueries;
document.querySelectorAll('[data-close]').forEach(b => { b.onclick = closeCovers; });

/* ---------------- chat: the day's Conversation, with the Query on screen as context ---------------- */
const msgs = $('#msgs'), chatInput = $('#chat-input'), modelEl = $('#chat-model');
const chat = { busy: false, model: 'sonnet', models: ['sonnet'], abort: null, count: -1 };
// a reply may end with a marker for another screen; a travel one opens the form here, already filled in
function jumps(text) {
  const links = [];
  const rest = text.replace(/@@\s*(opportunities|travel)\s*:\s*([^@]+)@@/g, (_, kind, body) => {
    if (kind === 'opportunities') links.push(`<a class="jump" href="opportunities?new=${encodeURIComponent(body.trim())}">${t('chat.jump.opportunities')}</a>`);
    else {
      const q = new URLSearchParams();
      body.split(';').forEach(kv => { const [k, ...v] = kv.split('='); if (k.trim() && v.length) q.set(k.trim().toLowerCase(), v.join('=').trim()); });
      links.push(`<a class="jump" data-fill="${esc(q.toString())}">${t('trv.chat.fill')}</a>`);
    }
    return '';
  });
  return [rest, links.join('')];
}
const md = text => { const [rest, links] = jumps(text); return mdBase(rest) + links; };
function fill(m, html, time) {
  m.innerHTML = `${html}${time ? `<time>${time}</time>` : ''}`;
  m.querySelectorAll('[data-fill]').forEach(a => { a.onclick = () => { const p = new URLSearchParams(a.dataset.fill); openForm({ ...Object.fromEntries(p), destinations: p.get('destinations') || p.get('destination') || '' }); }; });
}
function say(who, html, time = clock()) {
  const m = el('div', `msg ${who}`);
  fill(m, html, time);
  msgs.append(m); msgs.scrollTop = msgs.scrollHeight;
  return m;
}
function setModel(m) {
  chat.model = chat.models.includes(m) ? m : chat.models[0];
  modelEl.textContent = up(chat.model);
  try { localStorage.setItem('aether-model', chat.model); } catch {}
}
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
    if (!c.messages.length) say('ai', `<p>${t('trv.chat.greet')}</p>`, '');
  } catch { say('ai', `<p>${t('err.server')}</p>`, ''); }
}
async function ask(text) {
  if (chat.busy) return;
  say('me', `<p>${esc(text).replace(/\n/g, '<br>')}</p>`);
  const bubble = el('div', 'msg ai typing', '<span>•</span><span>•</span><span>•</span>');
  msgs.append(bubble); msgs.scrollTop = msgs.scrollHeight;
  let reply = '', step = '', error = '', done = null;
  const paint = () => {
    bubble.classList.toggle('typing', !reply);
    if (reply) fill(bubble, md(reply) + (step ? `<small class="step">${esc(step)}…</small>` : ''));
    else if (step) bubble.innerHTML = `<small class="step">${esc(step)}…</small>`;
    msgs.scrollTop = msgs.scrollHeight;
  };
  chat.busy = true; chatInput.placeholder = t('chat.busy');
  chat.abort = new AbortController();
  try {
    const travel = S.query?.id ? { query: S.query.id, destination: sel()?.destination || '' } : undefined;
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, model: chat.model, travel }), signal: chat.abort.signal });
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
  fill(bubble, (reply ? md(reply) : '') + (error ? `<p class="err">${esc(error)}</p>` : ''), done?.time || clock());
  if (done) bubble.title = t('chat.cost', { model: chat.model, cost: Number(done.cost || 0).toFixed(3) });
  chat.count += 2;                                                   // this exchange is already on screen
  chat.busy = false; chatInput.placeholder = t('chat.placeholder');
  msgs.scrollTop = msgs.scrollHeight;
  chatInput.focus();
  refresh();                                                         // the agent may have tracked a route or changed a note
}
$('#chat-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || chat.busy) return;
  chatInput.value = '';
  ask(text);
});
$('#chat-clear').onclick = async () => {
  if (chat.busy) return;
  try { await api('conversation/new', 'POST'); } catch {}
  chat.count = -1;
  loadChat();
};
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (chat.abort) chat.abort.abort();
  closeCovers(); $('#overview').hidden = true;
});

/* ---------------- loading ---------------- */
// Reads the vault again. Keeps the Query on screen and its selected Reference; force redraws even when nothing changed.
async function refresh(id, force) {
  let next;
  try { next = await api('travel'); $('#conn').textContent = t('conn.ok'); }
  catch { $('#conn').textContent = t('conn.down'); return; }
  const text = JSON.stringify(next);
  if (text === seen && !force) return;
  seen = text; data = next;
  const want = id || S.query?.id, was = sel();
  if (!want && S.query) { renderAll(); return; }                       // a draft stays as it is
  const q = (want && data.queries.find(x => x.id === want)) || (id ? null : data.queries[0]) || null;
  if (q && q.id === S.query?.id) {
    S.query = q;
    const i = was ? q.references.findIndex(r => r.link === was.link && r.price === was.price && r.destination === was.destination) : -1;
    S.ref = i >= 0 ? i : S.running || (was == null && !id) ? null : (q.references.length ? 0 : null);
    renderAll();
  } else open(q);
  if (!$('#queries-cover').hidden) openQueries();
}
try { prefs = (await loadPrefs()).values.travel; } catch {}
await refresh(null, true);
loadChat();
// came from the chat on the home screen: "travel?origin=GRU&destinations=LIS&depart=…" creates the Query and checks straight away
const params = new URLSearchParams(location.search);
if (params.get('destinations') || params.get('destination')) {
  openForm({ ...Object.fromEntries(params), destinations: params.get('destinations') || params.get('destination') });
  history.replaceState(null, '', location.pathname);
  form.requestSubmit();
}
onVaultChange(() => { if (!S.running && !S.estimating) refresh(); if (!chat.busy) loadChat(); });
window.aether = { S, map, select, open, check, openForm, openQueries, refresh, get data() { return data; } };
document.documentElement.dataset.ready = '1';
