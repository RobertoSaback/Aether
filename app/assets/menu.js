// The top menu, the same on every screen: the six items, a Notice dot where something is new, and the language switch.
import { t, lang, setLang } from './i18n.js';
import { onVaultChange } from './common.js';

// [href, i18n key, key in /api/notices that lights the dot]
const ITEMS = [['./', 'nav.home', null], ['interviews', 'nav.interviews', null], ['opportunities', 'nav.opportunities', 'opportunities'], ['travel', 'nav.travel', 'travel'], ['routines', 'nav.routines', 'routines'], ['skills', 'nav.skills', null]];
const nav = document.querySelector('.nav');
const here = location.pathname.replace(/\.html$/, '').split('/').pop() || './';
const isHere = href => (href === './' ? here === './' || here === 'index' : here === href);

function draw(notices = {}) {
  nav.innerHTML = ITEMS.map(([href, key, notice]) => `<a href="${href}"${isHere(href) ? ' class="on"' : ''}>${t(key)}${notice && notices[notice] ? `<i title="${t('nav.dot')}"></i>` : ''}</a>`).join('');
}
export async function refreshMenu() {
  try { const n = await (await fetch('/api/notices')).json(); draw(n); return n; } catch { draw(); return {}; }
}

// EN | PT, next to the connection light
const top = document.querySelector('.top');
if (top && !top.querySelector('.lang')) {
  const box = document.createElement('div');
  box.className = 'lang'; box.title = t('lang.title');
  box.innerHTML = ['en', 'pt'].map(l => `<a data-lang="${l}"${l === lang ? ' class="on"' : ''}>${l.toUpperCase()}</a>`).join('<i></i>');
  box.addEventListener('click', e => { const l = e.target.dataset.lang; if (l) setLang(l); });
  top.append(box);
}

draw();
refreshMenu();
onVaultChange(refreshMenu, 800);
