// The top menu, the same on every screen: the six items, a Notice dot where something is new, and the language switch.
import { t, lang, setLang } from './i18n.js';
import { onVaultChange } from './common.js';
import { getLook, setLook, onLook, THEMES, SIZES, ACCENTS } from './look.js';

// [href, i18n key, key in /api/notices that lights the dot]
const ITEMS = [['./', 'nav.home', null], ['interviews', 'nav.interviews', 'openings'], ['learn', 'nav.learn', 'corrections'], ['planner', 'nav.planner', 'routines'], ['skills', 'nav.skills', null]];
export const header = document.querySelector('.top');
const nav = header.querySelector('.nav');
let here = './', last = {};
const isHere = href => here === href;
// the router says which screen is on show
export function setHere(href) { here = href; draw(); }
// the light at the right of the header: whether the last request to the server worked
export function conn(ok) { header.querySelector('#conn').textContent = t(ok ? 'conn.ok' : 'conn.down'); }

function draw(notices = last) {
  last = notices;
  nav.innerHTML = ITEMS.map(([href, key, notice]) => `<a href="${href}"${isHere(href) ? ' class="on"' : ''}>${t(key)}${notice && notices[notice] ? `<i title="${t('nav.dot')}"></i>` : ''}</a>`).join('');
}
export async function refreshMenu() {
  try { const n = await (await fetch('/api/notices')).json(); draw(n); return n; } catch { draw({}); return {}; }
}

// EN | PT, next to the connection light
const top = header;
if (top && !top.querySelector('.lang')) {
  const box = document.createElement('div');
  box.className = 'lang'; box.title = t('lang.title');
  box.innerHTML = ['en', 'pt'].map(l => `<a data-lang="${l}"${l === lang ? ' class="on"' : ''}>${l.toUpperCase()}</a>`).join('<i></i>');
  box.addEventListener('click', e => { const l = e.target.dataset.lang; if (l) setLang(l); });
  top.append(box);
}

// the accent swatches: one click in the header, and the same row inside the Aa box
const swatches = now => Object.entries(ACCENTS).map(([k, c]) => `<button data-accent="${k}" class="${now.accent === k ? 'on' : ''}" style="--c:${c}" title="${t('look.accent.' + k)}" aria-label="${t('look.accent.' + k)}"></button>`).join('');
if (top && !top.querySelector('.accents')) {
  const row = document.createElement('div');
  row.className = 'accents';
  const paint = () => { row.innerHTML = swatches(getLook()); };
  row.addEventListener('click', e => { const k = e.target.closest('button')?.dataset.accent; if (k) setLook({ accent: k }); });
  onLook(paint); paint();
  top.append(row);
}

// Aa, between the language and the connection light: the theme and the text size of this device
if (top && !top.querySelector('.look-btn')) {
  const btn = document.createElement('button'), box = document.createElement('div');
  btn.className = 'look-btn'; btn.textContent = 'Aa'; btn.title = t('look.title'); btn.setAttribute('aria-label', t('look.title'));
  box.className = 'look'; box.hidden = true;
  const paint = () => {
    const now = getLook();
    box.innerHTML = `<small>${t('look.theme')}</small><div class="seg">${THEMES.map(v => `<button data-theme="${v}" class="${now.theme === v ? 'on' : ''}">${t('look.' + v)}</button>`).join('')}</div>
      <small>${t('look.accent')} · ${t('look.accent.' + now.accent)}</small><div class="acc">${swatches(now)}</div>
      <small>${t('look.size')} · ${t('look.size.' + SIZES.indexOf(now.size))}</small><div class="seg sizes">${SIZES.map((v, i) => `<button data-size="${v}" class="${now.size === v ? 'on' : ''}" title="${t('look.size.' + i)}">A</button>`).join('')}</div><p>${t('look.note')}</p>`;
  };
  btn.addEventListener('click', () => { box.hidden = !box.hidden; btn.classList.toggle('on', !box.hidden); if (!box.hidden) paint(); });
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setLook(b.dataset.theme ? { theme: b.dataset.theme } : b.dataset.accent ? { accent: b.dataset.accent } : { size: Number(b.dataset.size) }); paint(); });
  document.addEventListener('pointerdown', e => { if (!box.hidden && !box.contains(e.target) && e.target !== btn) { box.hidden = true; btn.classList.remove('on'); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) { box.hidden = true; btn.classList.remove('on'); } });
  top.append(btn, box);
}

draw();
refreshMenu();
onVaultChange(refreshMenu, 800);
