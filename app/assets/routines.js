// Aether — the Routines screen: what the agent does on its own, when it ran, what it produced and how much it weighed. And the Proposals.
import { createPrism } from './prism.js';
import { $, el, esc, stamp, fitStage, api, onVaultChange } from './common.js';
import { drawProposals } from './proposals.js';
import { t, tn, label, has, cost } from './i18n.js';

const stage = $('#stage');
stage.classList.add('open');
const routineName = id => (has(`rt.${id}.name`) ? t(`rt.${id}.name`) : id);

let data = { running: '', routines: [], log: [], proposals: [] }, sel = 0;

/* ---------------- prism: one layer per run, the most recent on top ---------------- */
const prism = createPrism({
  canvas: $('#prism'), glowCanvas: $('#glow'), glowCanvas2: $('#halo'),
  width: 1536, height: 864, center: [512, 452], half: 84, tall: 370, layers: 1, grid: 28, amp: 4.2, spread: 6, hill: 0.9, pad: [10, 20],
});
fitStage(stage, k => prism.resize(k));
const shown = () => data.log.slice(0, 10);
const layerOf = i => shown().length - 1 - i;

/* ---------------- left: the Routines ---------------- */
const plist = $('#plist');
function nextText(r) {
  if (!r.enabled || r.next === 'off') return t('rt.off');
  const when = r.next === 'now' ? t('rt.next.now') : t(`rt.next.${r.next === 'tomorrow' ? 'tomorrow' : 'today'}`, { time: r.time });
  return t('rt.next', { next: when }) + (r.lastRun ? t('rt.last', { date: stamp(r.lastRun) }) : '');
}
function drawList() {
  if (plist.contains(document.activeElement)) return;              // do not redraw over a time being edited
  plist.innerHTML = '';
  data.routines.forEach(r => {
    const running = data.running === r.id;
    const c = el('div', `pcard rcard${r.enabled ? '' : ' off'}${running ? ' run' : ''}`,
      `<div class="t">${esc(routineName(r.id))}</div><input class="time" type="time" value="${esc(r.time)}" title="${esc(t('rt.time.tip'))}">
       <div class="d">${has(`rt.${r.id}.what`) ? t(`rt.${r.id}.what`) : ''}</div>
       <div class="s">${running ? t('rt.running') : esc(nextText(r))}</div>
       <div class="acts2"><button data-a="run"${data.running ? ' disabled' : ''}>${t('rt.run')}</button><button data-a="toggle">${r.enabled ? t('rt.turnoff') : t('rt.turnon')}</button></div>`);
    c.addEventListener('click', async e => {
      const a = e.target.dataset.a; if (!a) return;
      try {
        if (a === 'toggle') data = await api('routines/' + r.id, 'PATCH', { enabled: !r.enabled });
        if (a === 'run') data = await api(`routines/${r.id}/run`, 'POST');
        draw();
      } catch (err) { alert(err.message); }
    });
    $('.time', c).addEventListener('change', async e => { try { data = await api('routines/' + r.id, 'PATCH', { time: e.target.value }); e.target.blur(); draw(); } catch (err) { alert(err.message); } });
    plist.append(c);
  });
}

/* ---------------- centre: the log ---------------- */
const rowsEl = $('#rows'), noneEl = $('#r-none');
let rows = [];
function drawLog() {
  const list = shown();
  if (sel >= list.length) sel = 0;
  prism.setCount(Math.max(1, list.length));
  prism.select(list.length ? [layerOf(sel)] : []);
  rowsEl.innerHTML = '';
  rows = list.map((e, i) => {
    const result = e.result === 'error' ? `<b class="err">${esc(label('result', e.result))}</b>` : `<b>${esc(label('result', e.result))}</b>`;
    const r = el('div', `row${i === sel ? ' on' : ''}${e.result === 'nothing' ? ' dim' : ''}`,
      `<span class="t">${esc(routineName(e.routine))}</span><span class="m">${result} · ${stamp(e.start)} · ${e.duration}s · ${cost(e.cost)}</span>`);
    r.addEventListener('click', () => { sel = i; drawLog(); });
    r.addEventListener('pointerenter', () => prism.hover(layerOf(i)));
    r.addEventListener('pointerleave', () => prism.hover(-1));
    rowsEl.append(r);
    return r;
  });
  stage.classList.toggle('no-rows', !list.length);
  noneEl.hidden = !!list.length;
  noneEl.innerHTML = `<b>${t('rt.none.title')}</b>${t('rt.none')}`;
  // how much it weighed in the last 7 days
  const week = data.log.filter(e => Date.now() - new Date(e.start).getTime() < 7 * 864e5);
  $('#r-total').textContent = tn('rt.week', week.length, { cost: cost(week.reduce((s, e) => s + (Number(e.cost) || 0), 0)) });
  $('#r-sub').textContent = t(data.running ? 'rt.sub.busy' : 'rt.sub.idle');
  drawSide();
}
(function place() {
  rows.forEach((r, i) => { const a = prism.anchor(layerOf(i)); if (a) r.style.transform = `translate(${a[0]}px, ${a[1]}px)`; });
  requestAnimationFrame(place);
})();

/* ---------------- right: Proposals and the selected run ---------------- */
const detail = $('#detail');
// where a run's result can be seen, from the vault path it wrote to
function resultLink(note) {
  if (/^opportunities/i.test(note)) return `<a href="opportunities">${t('rt.open.opp')}</a>`;
  if (/^interviews\//i.test(note)) return `<a href="interviews">${t('rt.open.int')}</a>`;
  return `<a href="./">${t('rt.open.home')}</a>`;
}
function drawSide() {
  const e = shown()[sel];
  const pending = data.proposals.filter(p => p.state === 'pending').length;
  $('#s-title').textContent = pending ? tn('rt.side', pending) : t('rt.side');
  detail.innerHTML = `<div class="lab first">${t('rt.lab.waiting')}</div><div id="props"></div><div class="lab">${t('rt.lab.run')}</div><div id="run"></div><div class="lab">${t('rt.lab.decided')}</div><div id="old"></div>`;
  drawProposals($('#props', detail), data.proposals, list => { data.proposals = list; drawSide(); });
  $('#run', detail).innerHTML = e ? `
    <div class="big sm">${esc(routineName(e.routine))}</div>
    <p class="small">${esc(t('rt.run.meta', { date: stamp(e.start), secs: e.duration, cost: cost(e.cost), result: label('result', e.result).toUpperCase() }))}</p>
    <div class="box${e.result === 'error' ? ' warn' : ''}">${esc(e.summary || t('rt.nodesc'))}</div>
    ${e.note ? `<p class="small">${esc(t('rt.inv', { note: e.note.replace(/\.md$/, '') }))} · ${resultLink(e.note)}</p>` : ''}` : `<div class="empty">${t('rt.noselect')}</div>`;
  const old = data.proposals.filter(p => p.state !== 'pending').slice(0, 6);
  $('#old', detail).innerHTML = old.length ? old.map(p => `<p>${esc(p.title)} <span class="small">· ${esc(label('pstate', p.state))} · ${esc(p.target.replace(/\.md$/, ''))}</span></p>`).join('') : `<div class="empty">${t('rt.nodecided')}</div>`;
}

/* ---------------- loading ---------------- */
function draw() { drawList(); drawLog(); prism.speak(!!data.running); stage.classList.toggle('speaking', !!data.running); }
async function refresh() {
  try { data = await api('routines'); $('#conn').textContent = t('conn.ok'); draw(); } catch { $('#conn').textContent = t('conn.down'); }
}
await refresh();
onVaultChange(refresh, 400);
setInterval(() => { if (data.running) refresh(); }, 4000);      // while a routine runs, check whether it finished
window.aether = { prism, refresh, get data() { return data; } };
