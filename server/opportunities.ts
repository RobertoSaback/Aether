// Opportunities: each search is a note in Opportunities/, with the criteria and what the agent has found so far.
// The flow is read-only: the agent researches without writing tools and returns data; the server checks it, removes duplicates and writes.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { VAULT } from './vault.ts';
import { cards, section, writeCard, readDoc, writeDoc, one, fileName, linkKey, isLink, yaml, metaStr } from './cards.ts';
import { preferences, asText } from './preferences.ts';
import { Fail, LANGUAGE_NAME, type Lang } from './i18n.ts';

const FOLDER = join(VAULT, 'Opportunities');
export const MAX = 8;
const FITS = ['high', 'medium', 'low'];
const STATES = ['new', 'seen', 'saved', 'process'];
const ORDER = ['fit', 'reason', 'company', 'pay', 'mode', 'location', 'posted', 'sources', 'link', 'missing', 'state', 'found'];
export const SOURCE = 'web search';

export type Opportunity = {
  title: string; company: string; link: string; sources: string; pay: string; mode: string; location: string; posted: string;
  fit: string; reason: string; missing: string; state: string; found: string;
};
export type Search = {
  id: string; name: string; query: string; min: string; currency: string; mode: string;
  ranAt: string; created: string; source: string; opportunities: Opportunity[]; discarded: { link: string; title: string }[];
};

const validId = (id: string) => !!id && id === fileName(id) && !id.includes('..');
const file = (id: string) => join(FOLDER, id + '.md');
const weight = (o: Opportunity) => FITS.indexOf(o.fit);

async function read(id: string): Promise<Search | null> {
  const doc = await readDoc(file(id));
  if (!doc) return null;
  const m = (k: string) => metaStr(doc.meta, k);
  const opportunities = cards(section(doc.body, 'Opportunities')).map(c => ({
    title: c.title, company: c.fields['company'] || '', link: c.fields['link'] || '', sources: c.fields['sources'] || '',
    pay: c.fields['pay'] || '', mode: c.fields['mode'] || '', location: c.fields['location'] || '', posted: c.fields['posted'] || '',
    fit: FITS.includes(c.fields['fit']) ? c.fields['fit'] : 'low', reason: c.fields['reason'] || '', missing: c.fields['missing'] || '',
    state: STATES.includes(c.fields['state']) ? c.fields['state'] : 'seen', found: c.fields['found'] || '',
  })).filter(o => isLink(o.link));
  const discarded = section(doc.body, 'Discarded').split('\n').map(l => l.match(/^\s*[-*]\s+(\S+)(?:\s+\|\s+(.*))?$/)).filter(Boolean).map(x => ({ link: x![1], title: x![2] || '' }));
  return { id, name: m('name') || id, query: m('query'), min: m('min'), currency: m('currency'), mode: m('mode'), ranAt: m('ran'), created: m('created'), source: m('source') || SOURCE, opportunities, discarded };
}

async function write(s: Search) {
  s.opportunities.sort((a, b) => weight(a) - weight(b) || b.found.localeCompare(a.found));
  await writeDoc(file(s.id), `---
type: search
name: ${yaml(s.name)}
query: ${yaml(s.query)}
min: ${yaml(s.min)}
currency: ${yaml(s.currency)}
mode: ${yaml(s.mode)}
source: ${yaml(s.source)}
ran: ${s.ranAt}
created: ${s.created}
tags: [career]
---

# Search: ${s.name}

${s.query}

## Opportunities

${s.opportunities.map(o => writeCard({ title: o.title, fields: { 'fit': o.fit, 'reason': o.reason, 'company': o.company, 'pay': o.pay, 'mode': o.mode, 'location': o.location, 'posted': o.posted, 'sources': o.sources, 'link': o.link, 'missing': o.missing, 'state': o.state, 'found': o.found } }, ORDER)).join('\n') || 'None yet.\n'}
## Discarded

${s.discarded.map(d => `- ${d.link} | ${one(d.title)}`).join('\n')}
`);
}

export async function searches(): Promise<Search[]> {
  let names: string[] = [];
  try { names = (await readdir(FOLDER)).filter(n => n.toLowerCase().endsWith('.md') && !n.startsWith('.')).map(n => n.slice(0, -3)); } catch {}
  const all = (await Promise.all(names.map(read))).filter(Boolean) as Search[];
  return all.sort((a, b) => (b.ranAt || b.created).localeCompare(a.ranAt || a.created));
}
export const search = (id: string) => (validId(id) ? read(id) : Promise.resolve(null));

function criteria(s: Search, d: any) {
  if ('query' in d) s.query = one(d.query).slice(0, 400);
  if ('min' in d) s.min = one(d.min).slice(0, 40);
  if ('currency' in d) s.currency = one(d.currency).toUpperCase().slice(0, 6);
  if ('mode' in d) s.mode = one(d.mode).toLowerCase().slice(0, 40);
}
export async function createSearch(d: any): Promise<Search> {
  const query = one(d?.query).slice(0, 400);
  if (!query) throw new Fail('error.query_text');
  const base = fileName(one(d?.name) || query.slice(0, 50));
  if (!base) throw new Fail('error.name');
  let id = base;
  for (let k = 2; await read(id); k++) id = `${base} ${k}`;
  const s: Search = { id, name: one(d?.name).slice(0, 60) || id, query, min: '', currency: '', mode: '', ranAt: '', created: new Date().toISOString(), source: SOURCE, opportunities: [], discarded: [] };
  criteria(s, d);
  await write(s);
  return (await read(id))!;
}
export async function changeSearch(id: string, d: any): Promise<Search> {
  const s = await search(id);
  if (!s) throw new Fail('error.search_missing');
  criteria(s, d);
  if ('name' in d && one(d.name)) s.name = one(d.name).slice(0, 60);
  await write(s);
  return (await read(id))!;
}
// Save, mark as seen, turn into a process or discard an opportunity (by its link).
export async function changeOpportunity(id: string, d: any): Promise<Search> {
  const s = await search(id);
  if (!s) throw new Fail('error.search_missing');
  const key = linkKey(one(d?.link));
  const i = s.opportunities.findIndex(o => linkKey(o.link) === key);
  if (i < 0) throw new Fail('error.opportunity_missing');
  const state = one(d?.state);
  if (state === 'discarded') { const [o] = s.opportunities.splice(i, 1); s.discarded.push({ link: o.link, title: o.title }); }
  else if (STATES.includes(state)) s.opportunities[i].state = state;
  else throw new Fail('error.state');
  await write(s);
  return (await read(id))!;
}

// The request to the agent for running a search.
export async function searchPrompt(s: Search, lang: Lang): Promise<string> {
  const p = await preferences();
  const known = [...s.opportunities.map(o => o.link), ...s.discarded.map(d => d.link)];
  return `Look for work opportunities on the web for the user. You are in read-only mode: do not write files; return only the data.

What to look for: ${s.query}
Adjustments of this search: ${[s.min && `minimum pay ${s.min}`, s.currency && `currency ${s.currency}`, s.mode && `work mode ${s.mode}`].filter(Boolean).join('; ') || '(none beyond the preferences)'}

The user's work preferences (the adjustments of this search win over them):
${asText(p.work)}

Today is ${new Date().toISOString().slice(0, 10)}.

How to do it:
1. Run 3 to 6 well-chosen web searches (job boards, company career pages, freelance platforms, aggregators). Prefer recent postings.
2. Open the most promising postings to check they exist and to read pay, work mode, location and date. Only postings with a direct link to one specific posting enter the list (a search-results page does not count).
3. Never open a page of upwork.com (the tool refuses it) and do not try another route to its content. A posting there that a search result shows may enter the list with what the result itself says, with everything else under "missing".
4. Pick at most ${MAX}, the ones that match best. If the same job shows up on two sites it is one: list both under "sources". Fewer than ${MAX} good ones is better than ${MAX} forced ones.
5. The user has already seen these, do not repeat them: ${known.length ? known.join(' , ') : '(none)'}

Answer ONLY with a \`\`\`json block holding a list. Each item:
{
  "title": "title of the posting",
  "company": "company or client, or \\"\\" if it does not show",
  "link": "direct URL of the posting, copied from a page you opened or from a search result",
  "sources": "site name; if found on more than one: \\"Site A, Site B\\"",
  "pay": "amount with currency and period, as the posting states it, or \\"\\" if it does not say",
  "mode": "remote, hybrid, onsite or \\"\\"",
  "location": "country or city, or \\"\\"",
  "posted": "YYYY-MM-DD if the posting says it, or \\"\\"",
  "fit": "high, medium or low",
  "reason": "one or two sentences: what matches the preferences and what does not",
  "missing": "what you could not confirm, comma-separated (e.g. pay, posting date), or \\"\\""
}
Rules: never invent a link, an amount or a date; what you did not find stays "" and goes into "missing". Fit is high only when it matches known skills, work mode and pay; with no stated pay, medium at most. Keep "mode" and "fit" as the English codes above. Write "reason" and "missing" in ${LANGUAGE_NAME[lang]}. If you find nothing worth listing, return [].`;
}

// Checks what the agent returned, drops duplicates and discarded ones, and writes the search.
export async function receiveSearch(id: string, data: any): Promise<{ added: number; total: number }> {
  const s = await search(id);
  if (!s) throw new Fail('error.search_missing');
  if (!Array.isArray(data)) throw new Fail('error.not_a_list');
  const seen = new Set([...s.opportunities.map(o => linkKey(o.link)), ...s.discarded.map(d => linkKey(d.link))]);
  const titles = new Set(s.opportunities.map(o => (o.title + '|' + o.company).toLowerCase()));
  const now = new Date().toISOString();
  let added = 0;
  // What was "new" and never opened stays on the list but stops being news.
  s.opportunities.forEach(o => { if (o.state === 'new') o.state = 'seen'; });
  for (const d of data.slice(0, MAX)) {
    if (!d || !isLink(d.link) || !one(d.title)) continue;
    const key = linkKey(one(d.link)), tk = (one(d.title) + '|' + one(d.company)).toLowerCase();
    if (seen.has(key) || titles.has(tk)) continue;
    seen.add(key); titles.add(tk);
    const fit = one(d.fit).toLowerCase(), mode = one(d.mode).toLowerCase(), pay = one(d.pay).slice(0, 120);
    const missing = new Set(one(d.missing).split(',').map(x => x.trim()).filter(Boolean));
    // The server marks the gaps it can see by itself, as codes the screen translates.
    if (!pay) missing.add('pay');
    if (!one(d.posted)) missing.add('posting date');
    if (!mode) missing.add('work mode');
    s.opportunities.push({
      title: one(d.title).slice(0, 140), company: one(d.company).slice(0, 80), link: one(d.link), sources: one(d.sources).slice(0, 120) || new URL(one(d.link)).hostname.replace(/^www\./, ''),
      pay, mode: ['remote', 'hybrid', 'onsite'].includes(mode) ? mode : mode.slice(0, 30), location: one(d.location).slice(0, 60), posted: /^\d{4}-\d\d-\d\d$/.test(one(d.posted)) ? one(d.posted) : '',
      fit: FITS.includes(fit) ? fit : 'low', reason: one(d.reason).slice(0, 400), missing: [...missing].join(', '), state: 'new', found: now,
    });
    added++;
  }
  s.ranAt = now;
  await write(s);
  return { added, total: s.opportunities.length };
}
