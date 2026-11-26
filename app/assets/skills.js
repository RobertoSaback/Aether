// Aether — the Skills screen: the agent's instruction files, the Connections each may use, and the recent uses.
import { createPrism } from './prism.js';
import { el, esc, stamp, fitStage, api, onVaultChange } from './common.js';
import { t, tn, has } from './i18n.js';

import { mount } from './router.js';
import { conn } from './menu.js';

const stage = mount('skills');
const $ = (s, root = stage) => root.querySelector(s);          // this screen's own elements, also while another screen is shown
let data = { skills: [], connections: [], uses: [], routines: [] }, cur = null, minis = [], scale = 1;
fitStage(stage, k => { scale = k; minis.forEach(m => m.resize(k)); });
const connName = id => (has(`conn.${id}.name`) ? t(`conn.${id}.name`) : id);
const usesText = n => tn('sk.uses', n);

/* ---------------- left ---------------- */
const plist = $('#plist');
function drawList() {
  minis.forEach(m => m.stop()); minis = [];
  plist.innerHTML = '';
  data.skills.forEach((s, i) => {
    const c = el('div', `pcard kcard${cur && s.id === cur.id ? ' on' : ''}`,
      `${i < 8 ? '<canvas></canvas>' : ''}<div class="t">${esc(s.name)}</div><div class="d">${esc(s.description || t('sk.nodesc'))}</div>
       <div class="s">${s.uses ? usesText(s.uses) + t('sk.last', { date: stamp(s.lastUse) }) : t('sk.unused')}${i < 3 ? t('sk.onhome') : ''}${s.routine ? `<span class="auto">${t('sk.auto.tag')}</span>` : ''}</div>`);
    c.addEventListener('click', () => open(s.id));
    plist.append(c);
    if (i < 8) {                                                   // the same small prism as on the home screen
      const m = createPrism({ canvas: $('canvas', c), width: 72, height: 72, center: [36, 36], half: 17, tall: 46, layers: 1, grid: 11, amp: 4, alpha: 0.4, pad: [0, 0], outer: false, weak: 0.5, strong: 0.8, hill: 0.9, speed: 0.8 });
      m.resize(scale); m.select(cur && s.id === cur.id ? [0] : []);
      minis.push(m);
    }
  });
  if (!data.skills.length) plist.append(el('div', 'empty', t('sk.empty')));
}
const form = $('#form');
$('#new').addEventListener('click', () => { form.hidden = !form.hidden; if (!form.hidden) form.name.focus(); });
$('#cancel').addEventListener('click', () => { form.hidden = true; });
form.addEventListener('submit', async e => {
  e.preventDefault();
  try { const { id } = await api('skills', 'POST', Object.fromEntries(new FormData(form))); form.reset(); form.hidden = true; await refresh(id); sform.instructions.focus(); }
  catch (err) { alert(err.message); }
});

/* ---------------- centre: the open Skill ---------------- */
const sform = $('#sform'), savedEl = $('#k-saved');
let timer = null, picked = new Set();
function drawMain() {
  const s = cur;
  $('#k-name').textContent = s.name.toUpperCase();
  $('#k-uses').textContent = s.uses ? usesText(s.uses) : t('sk.unused');
  $('#k-foot').innerHTML = t('sk.foot', { file: esc(`Aether/Skills/${s.id}`) });
  if (!sform.contains(document.activeElement)) { sform.description.value = s.description; sform.verbs.value = s.verbs.join(', '); sform.instructions.value = s.instructions; }
  picked = new Set(s.connections);
  const box = $('#k-conn'); box.innerHTML = '';
  data.connections.forEach(c => {
    const b = el('button', picked.has(c.id) ? 'on' : '', esc(connName(c.id).toUpperCase())); b.type = 'button';
    b.addEventListener('click', () => { picked.has(c.id) ? picked.delete(c.id) : picked.add(c.id); b.classList.toggle('on'); save(); });
    box.append(b);
  });
  drawSide();
}
async function save() {
  clearTimeout(timer); timer = null;
  if (!cur) return;
  savedEl.textContent = t('saved.busy');
  try { await api('skills/' + encodeURIComponent(cur.id), 'PUT', { description: sform.description.value, verbs: sform.verbs.value, connections: [...picked], instructions: sform.instructions.value }); savedEl.textContent = t('saved.ok'); }
  catch (err) { savedEl.textContent = `${t('saved.failed')}: ${err.message.toUpperCase()}`; }
}
sform.addEventListener('input', () => { savedEl.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 900); });
sform.addEventListener('focusout', () => { if (timer) save(); });
sform.addEventListener('submit', e => e.preventDefault());

/* ---------------- right: Connections and uses ---------------- */
const detail = $('#detail');
const noteName = id => id.replace(/\.md$/, '').split('/').pop();
function drawSide() {
  const mine = data.uses.filter(u => u.skill === cur.id).slice(0, 6);
  // a Skill that guides a Routine: when it runs next, and a button to run it now
  const r = cur.routine && (data.routines || []).find(x => x.id === cur.routine);
  const name = r && (has(`rt.${r.id}.name`) ? t(`rt.${r.id}.name`) : r.id);
  const auto = r ? `<div class="lab first">${t('sk.auto')}</div><div class="box"><div class="con"><b>${esc(name)}</b><span class="seal${r.enabled ? '' : ' warn'}">${esc(r.enabled ? `${r.time}${r.every > 1 ? ' · ' + r.every + 'D' : ''}` : t('rt.off'))}</span></div>
      <p class="tight">${has(`rt.${r.id}.what`) ? t(`rt.${r.id}.what`) : ''}</p><p class="small">${r.lastRun ? esc(t('rt.last', { date: stamp(r.lastRun) }).replace(/^ · /, '')) : ''}</p><p class="flush">${t('sk.auto.text', { name: esc(name) })}</p>
      <a class="linkbtn auto" id="k-run">${t(running ? 'sk.auto.running' : 'sk.auto.run')}<span>→</span></a></div>` : '';
  detail.innerHTML = auto + `<div class="lab${r ? '' : ' first'}">${esc(t('sk.recent', { name: cur.name }))}</div>` +
    (mine.length ? mine.map(u => `<div class="box"><span class="small">${stamp(u.when)}</span><p class="after">${u.notes.length ? u.notes.map(n => esc(noteName(n))).join(' · ') : t('sk.nonotes')}</p></div>`).join('')
      : `<div class="empty">${t('sk.nouses')}</div>`) +
    `<div class="lab">${t('sk.conn')}</div><p>${t('sk.conn.intro')}</p>` +
    data.connections.map(c => {
      const users = data.skills.filter(s => s.connections.includes(c.id)).map(s => s.name);
      const on = c.state === 'on', ready = c.state === 'ready';
      const needs = on ? t('sk.readonly') + ' ' : ready ? t('sk.ready') + ' ' : has(`conn.${c.id}.needs`) ? t('sk.requires', { what: t(`conn.${c.id}.needs`).toUpperCase() }) : '';
      return `<div class="box"><div class="con"><b>${esc(connName(c.id))}</b><span class="seal${on ? '' : ' warn'}">${t(on ? 'cstate.on' : ready ? 'cstate.ready' : 'cstate.off')}</span></div>
        <p class="tight">${has(`conn.${c.id}.for`) ? t(`conn.${c.id}.for`) : ''}</p><p class="small flush">${esc(needs)}${users.length ? esc(t('sk.usedby', { who: users.join(', ').toUpperCase() })) : ''}</p></div>`;
    }).join('');
}

let running = false;
detail.addEventListener('click', async e => {
  if (!e.target.closest('#k-run') || running || !cur?.routine) return;
  running = true; drawSide();
  try { await api(`routines/${cur.routine}/run`, 'POST'); } catch (err) { alert(err.message); }
  const wait = setInterval(async () => { try { if (!(await api('routines')).running) { clearInterval(wait); running = false; refresh(); } } catch { clearInterval(wait); running = false; drawSide(); } }, 2500);
});

/* ---------------- loading ---------------- */
function open(id) {
  if (timer) save();
  cur = data.skills.find(s => s.id === id) || data.skills[0] || null;
  savedEl.textContent = '';
  stage.classList.toggle('open', !!cur);
  drawList();
  if (cur) { document.activeElement?.blur?.(); history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id)); drawMain(); }
}
async function refresh(id) {
  try {
    data = await api('skills');
    conn(true);
    const want = id || cur?.id || decodeURIComponent(location.hash.slice(1));
    cur = data.skills.find(s => s.id === want) || data.skills[0] || null;
    stage.classList.toggle('open', !!cur);
    drawList();
    if (cur) drawMain();
  } catch { conn(false); }
}
await refresh();
onVaultChange(() => { if (!timer && !sform.contains(document.activeElement)) refresh(); }, 600, stage);
// called by the router each time this screen is put on the stage; "skills#id" opens that one
export function show({ hash }) {
  if (hash && hash !== cur?.id) open(hash);
  else if (cur) history.replaceState(null, '', location.pathname + '#' + encodeURIComponent(cur.id));
}
export const aether = { refresh, get data() { return data; } };
