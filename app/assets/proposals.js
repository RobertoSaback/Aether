// Proposals: changes to your notes that the agent suggested during a Routine. They only apply once accepted.
import { el, esc, api } from './common.js';
import { t, has } from './i18n.js';

const originName = o => (has(`rt.${o}.name`) ? t(`rt.${o}.name`) : o || t('prop.origin.default'));
// draws the pending Proposals as cards in box; onChange runs after an accept or a reject. Returns how many are pending.
export function drawProposals(box, list, onChange) {
  box.innerHTML = '';
  const pending = list.filter(p => p.state === 'pending');
  pending.forEach(p => {
    const c = el('div', 'prop', `<div class="t">${esc(p.title)}</div><div class="a">${esc(t('prop.appends', { target: p.target.replace(/\.md$/, ''), origin: originName(p.origin) }))}</div>
      <div>${esc(p.reason)}</div><pre>${esc(p.text)}</pre><div class="b"><button data-a="reject">${t('prop.reject')}</button><button class="yes" data-a="accept">${t('prop.accept')}</button></div>`);
    c.addEventListener('click', async e => {
      const action = e.target.dataset.a; if (!action) return;
      try { const out = await api('proposals/' + encodeURIComponent(p.id), 'POST', { action }); onChange?.(out.proposals); }
      catch (err) { alert(err.message); }
    });
    box.append(c);
  });
  if (!pending.length) box.append(el('div', 'empty', t('prop.empty')));
  return pending.length;
}
// on the home screen: the list laid over the page
export async function openProposals(onClose) {
  const stage = document.querySelector('#stage');
  const over = el('div', 'over', `<div class="box"><button class="close">${t('common.close')}</button><h2>${t('prop.over.title')}</h2><p class="lead">${t('prop.over.lead')}</p><div class="prop-list"></div></div>`);
  stage.append(over);
  const close = () => { over.remove(); onClose?.(); };
  over.addEventListener('pointerdown', e => { if (e.target === over) close(); });
  over.querySelector('.close').addEventListener('click', close);
  const list = over.querySelector(".prop-list");
  const paint = items => { if (!drawProposals(list, items, paint)) setTimeout(close, 900); };
  try { paint((await api('routines')).proposals); } catch { close(); }
}
