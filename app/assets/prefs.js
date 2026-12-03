// The Preferences sheet: shows one section of the note Aether/Preferences.md as a form.
import { $, el, esc, api } from './common.js';
import { t } from './i18n.js';

export const loadPrefs = () => api('preferences');
// opens the sheet for 'work' or 'planner'; onSave receives the new values
export async function openPrefs(section, onSave) {
  const { values, fields } = await loadPrefs();
  const back = el('div', 'sheet-back');
  const form = el('form', 'sheet', `<h2>${t(`prefs.${section}.title`)}</h2><p>${t(`prefs.${section}.help`)} ${t('prefs.where')}</p>`);
  form.autocomplete = 'off';
  fields[section].forEach(k => {
    form.append(el('label', 'f', `<span>${esc(t('pf.' + k))}</span><input name="${esc(k)}" value="${esc(values[section][k] || '')}" placeholder="${esc(t(`pf.${k}.hint`))}" maxlength="300">`));
  });
  form.append(el('div', 'duo', `<button type="button" class="ghost">${t('common.cancel')}</button><button class="solid">${t('common.save')}</button>`));
  back.append(form);
  $('#stage').append(back);
  const close = () => back.remove();
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  $('.ghost', form).addEventListener('click', close);
  form.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    try { const out = await api('preferences', 'PUT', { [section]: Object.fromEntries(new FormData(form)) }); close(); onSave?.(out.values); }
    catch (err) { alert(err.message); }
  });
  $('input', form).focus();
}
