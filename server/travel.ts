// Travel: flight queries (one note each, in Travel/Queries/) and tracked routes (Travel/Routes.md).
// With no price source connected a query runs in reference mode: a ready Google Flights link plus prices read on public
// pages, always with source and date, never shown as current (docs/adr/0006).
// A query also keeps the two researched parts of the Trip cost (stay and day to day) per destination, each with its own
// mode, source and date (docs/adr/0008), and where its airports are, for the map.
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { VAULT } from './vault.ts';
import { cards, section, writeCard, readDoc, writeDoc, one, isLink, metaStr } from './cards.ts';
import { preferences, asText } from './preferences.ts';
import { Fail, LANGUAGE_NAME, type Lang } from './i18n.ts';

const FOLDER = join(VAULT, 'Travel');
const ROUTES = join(FOLDER, 'Routes.md');
export const PRICE_SOURCE = false;                      // becomes true when the price connection (SerpApi) is turned on

export type Reference = { destination: string; price: number; currency: string; trip: string; when: string; airline: string; stops: string; source: string; link: string; seenOn: string };
export type Overview = { destination: string; range: string; low: number; high: number; currency: string; season: string; note: string; source: string; link: string };
// One researched part of a Trip cost: "stay" is an amount per night, "daily" an amount per day. The flight part is the selected Reference.
export type CostPart = { destination: string; part: 'stay' | 'daily'; amount: number; currency: string; basis: string; mode: string; source: string; link: string; seenOn: string };
export type Place = { code: string; city: string; lat: number; lon: number };
export type Query = {
  id: string; origin: string; destinations: string[]; depart: string; return: string; flexible: string; passengers: string; baggage: string; stops: string;
  cap: string; currency: string; created: string; ranAt: string; mode: string; links: { destination: string; link: string }[]; references: Reference[]; overview: Overview[]; costs: CostPart[]; places: Place[];
};
export type Route = { id: string; origin: string; destination: string; depart: string; return: string; flexible: string; cap: string; currency: string; state: string; source: string; created: string; lastPrice: string; lastNotice: string };

const date = (v: unknown) => (/^\d{4}-\d\d-\d\d$/.test(one(v)) ? one(v) : '');
const place = (v: unknown) => one(v).replace(/[^\p{L}\p{N} .'()-]/gu, '').trim().slice(0, 40);
const places = (v: unknown) => (Array.isArray(v) ? v : one(v).split(/[,;]/)).map(place).filter(Boolean).slice(0, 5);
const upper = (s: string) => (/^[a-z]{3}$/i.test(s) ? s.toUpperCase() : s);
const amount = (v: unknown) => one(v).replace(/[^\d.,]/g, '').slice(0, 12);
const validId = (id: string) => /^[0-9a-z-]{6,40}$/.test(id);
const newId = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);

// The Google Flights link with the search already written; passengers, baggage and stops are adjusted there.
export function googleLink(q: { origin: string; depart: string; return: string; currency: string }, destination: string, lang: Lang = 'en'): string {
  let text = `Flights from ${q.origin} to ${destination}`;
  if (q.depart) text += ` on ${q.depart}` + (q.return ? ` through ${q.return}` : ' one way');
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(text)}&hl=${lang === 'pt' ? 'pt-BR' : 'en'}${q.currency ? '&curr=' + encodeURIComponent(q.currency) : ''}`;
}

/* ---------------- queries ---------------- */
const file = (id: string) => join(FOLDER, 'Queries', id + '.md');
const validPlace = (p: Place) => !!p.code && (p.lat !== 0 || p.lon !== 0) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
const REF_ORDER = ['destination', 'price', 'currency', 'trip', 'when', 'airline', 'stops', 'source', 'link', 'seen on'];
const OVER_ORDER = ['range', 'low', 'high', 'currency', 'season', 'note', 'source', 'link'];
const COST_ORDER = ['destination', 'part', 'amount', 'currency', 'basis', 'mode', 'source', 'link', 'seen on'];
const PLACE_ORDER = ['city', 'lat', 'lon'];
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function read(id: string): Promise<Query | null> {
  const doc = await readDoc(file(id));
  if (!doc) return null;
  const m = (k: string) => metaStr(doc.meta, k);
  const q: Query = {
    id, origin: m('origin'), destinations: Array.isArray(doc.meta.destinations) ? (doc.meta.destinations as string[]) : m('destinations').split(',').map(s => s.trim()).filter(Boolean),
    depart: m('depart'), return: m('return'), flexible: m('flexible'), passengers: m('passengers') || '1', baggage: m('baggage'), stops: m('stops'),
    cap: m('cap'), currency: m('currency'), created: m('created'), ranAt: m('ran'), mode: m('mode') || 'reference', links: [], references: [], overview: [], costs: [], places: [],
  };
  q.references = cards(section(doc.body, 'References')).map(c => ({
    destination: c.fields['destination'] || '', price: Number(c.fields['price']) || 0, currency: c.fields['currency'] || '', trip: c.fields['trip'] || '', when: c.fields['when'] || '',
    airline: c.fields['airline'] || '', stops: c.fields['stops'] || '', source: c.fields['source'] || '', link: c.fields['link'] || '', seenOn: c.fields['seen on'] || '',
  })).filter(r => r.price > 0 && isLink(r.link)).sort((a, b) => a.price - b.price);
  q.overview = cards(section(doc.body, 'Overview')).map(c => ({ destination: c.title, range: c.fields['range'] || '', low: num(c.fields['low']), high: num(c.fields['high']), currency: c.fields['currency'] || '', season: c.fields['season'] || '', note: c.fields['note'] || '', source: c.fields['source'] || '', link: c.fields['link'] || '' }));
  q.costs = cards(section(doc.body, 'Trip cost')).map(c => ({
    destination: c.fields['destination'] || '', part: (c.fields['part'] === 'daily' ? 'daily' : 'stay') as CostPart['part'], amount: num(c.fields['amount']), currency: c.fields['currency'] || '', basis: c.fields['basis'] || '',
    mode: c.fields['mode'] || 'reference', source: c.fields['source'] || '', link: c.fields['link'] || '', seenOn: c.fields['seen on'] || '',
  })).filter(c => c.destination && c.amount > 0);
  q.places = cards(section(doc.body, 'Places')).map(c => ({ code: c.title, city: c.fields['city'] || '', lat: num(c.fields['lat']), lon: num(c.fields['lon']) })).filter(validPlace);
  return q;
}
const withLinks = (q: Query, lang: Lang): Query => ({ ...q, links: q.destinations.map(d => ({ destination: d, link: googleLink(q, d, lang) })) });

async function write(q: Query) {
  const when = q.depart ? `${q.depart}${q.return ? ' to ' + q.return : ' (one way)'}` : (q.flexible || 'open dates');
  await writeDoc(file(q.id), `---
type: query
origin: ${q.origin}
destinations: [${q.destinations.join(', ')}]
depart: ${q.depart}
return: ${q.return}
flexible: ${q.flexible}
passengers: ${q.passengers}
baggage: ${q.baggage}
stops: ${q.stops}
cap: ${q.cap}
currency: ${q.currency}
mode: ${q.mode}
created: ${q.created}
ran: ${q.ranAt}
tags: [travel]
---

# Flights ${q.origin} → ${q.destinations.join(', ')}

Query for ${when}, ${q.passengers} passenger(s). Reference mode: the prices below were read on public pages and **are not current prices**. To see the price right now, open the Google Flights link.

## Links

${q.destinations.map(d => `- [${q.origin} → ${d} on Google Flights](${googleLink(q, d)})`).join('\n')}

## Overview

${q.overview.map(o => writeCard({ title: o.destination, fields: { 'range': o.range, 'low': o.low ? String(o.low) : '', 'high': o.high ? String(o.high) : '', 'currency': o.currency, 'season': o.season, 'note': o.note, 'source': o.source, 'link': o.link } }, OVER_ORDER)).join('\n')}
## References

${q.references.map(r => writeCard({ title: `${r.destination} · ${r.currency} ${r.price}`, fields: { 'destination': r.destination, 'price': String(r.price), 'currency': r.currency, 'trip': r.trip, 'when': r.when, 'airline': r.airline, 'stops': r.stops, 'source': r.source, 'link': r.link, 'seen on': r.seenOn } }, REF_ORDER)).join('\n')}
## Trip cost

What the rest of the trip costs, per destination: the stay is an amount per night and the day to day an amount per day. Each one says where it came from; the flight part is the reference you pick on the screen.

${q.costs.map(c => writeCard({ title: `${c.destination} · ${c.part}`, fields: { 'destination': c.destination, 'part': c.part, 'amount': String(c.amount), 'currency': c.currency, 'basis': c.basis, 'mode': c.mode, 'source': c.source, 'link': c.link, 'seen on': c.seenOn } }, COST_ORDER)).join('\n')}
## Places

${q.places.map(p => writeCard({ title: p.code, fields: { 'city': p.city, 'lat': String(p.lat), 'lon': String(p.lon) } }, PLACE_ORDER)).join('\n')}
`);
}
export async function queries(lang: Lang): Promise<Query[]> {
  let names: string[] = [];
  try { names = (await readdir(join(FOLDER, 'Queries'))).filter(n => n.endsWith('.md')).map(n => n.slice(0, -3)); } catch {}
  return ((await Promise.all(names.sort().reverse().slice(0, 15).map(read))).filter(Boolean) as Query[]).map(q => withLinks(q, lang));
}
export const query = async (id: string, lang: Lang = 'en') => { const q = validId(id) ? await read(id) : null; return q && withLinks(q, lang); };

export async function createQuery(d: any, lang: Lang): Promise<Query> {
  const p = (await preferences()).travel;
  const origin = upper(place(d?.origin) || place(p.origin));
  const destinations = places(d?.destinations).map(upper);
  if (!origin) throw new Fail('error.origin_missing');
  if (!destinations.length) throw new Fail('error.destination_missing');
  const depart = date(d?.depart), ret = date(d?.return);
  if (depart && ret && ret < depart) throw new Fail('error.return_before');
  const q: Query = {
    id: newId(), origin, destinations, depart, return: depart ? ret : '', flexible: depart ? '' : one(d?.flexible).slice(0, 80),
    passengers: String(Math.min(9, Math.max(1, parseInt(one(d?.passengers) || p.passengers || '1') || 1))),
    baggage: one(d?.baggage ?? p.baggage).slice(0, 40), stops: one(d?.stops ?? p.max_stops).slice(0, 20),
    cap: amount(d?.cap), currency: (one(d?.currency) || p.currency || 'BRL').toUpperCase().slice(0, 6),
    created: new Date().toISOString(), ranAt: '', mode: 'reference', links: [], references: [], overview: [], costs: [], places: [],
  };
  await write(q);
  return (await query(q.id, lang))!;
}

export async function queryPrompt(q: Query, lang: Lang): Promise<string> {
  const p = await preferences();
  return `Collect REFERENCE prices of flights for the user. You are in read-only mode: do not write files; return only the data.

Important: you have no access to current prices. What you can do is read amounts published on pages (aggregators, route pages of airlines and of search sites, articles, deals). Those amounts are references, with a source and a date. Never present an amount as today's price.

Query:
- Origin: ${q.origin}
- Destinations: ${q.destinations.join(', ')}
- Dates: ${q.depart ? `${q.depart}${q.return ? ' to ' + q.return : ' (one way)'}` : (q.flexible || 'open')}
- Passengers: ${q.passengers}
- Baggage: ${q.baggage || '(not given)'}
- Stops: ${q.stops || '(any)'}
- Cap: ${q.cap ? `${q.currency} ${q.cap}` : '(no cap)'}
- Wanted currency: ${q.currency}

The user's travel preferences:
${asText(p.travel)}

Today is ${new Date().toISOString().slice(0, 10)}.

How to do it: for each destination, run 2 to 4 web searches and open the pages that show amounts for that route. Write down every amount you READ, with the page where you read it.

Answer ONLY with a \`\`\`json block holding an object:
{
  "references": [
    {
      "destination": "the destination as written in the query",
      "price": 4200,
      "currency": "BRL",
      "trip": "round trip or one way",
      "when": "the period the amount refers to, as the page says (e.g. March 2027), or \\"\\"",
      "airline": "airline, or \\"\\"",
      "stops": "nonstop, 1 stop…, or \\"\\"",
      "source": "site name",
      "link": "URL of the page where you read the amount",
      "seen_on": "date the page published or updated the amount (YYYY-MM-DD or YYYY-MM), or \\"\\" if the page does not say"
    }
  ],
  "overview": [
    {
      "destination": "the destination",
      "range": "what this route usually costs, with currency and whether it is a round trip, or say that you did not find it",
      "low": 3800,
      "high": 6200,
      "currency": "BRL",
      "season": "cheapest and most expensive months, if a source says, or \\"\\"",
      "note": "one useful sentence: alternative airports, usual stops, whether the requested period is high season…",
      "source": "name of the site the range came from",
      "link": "URL"
    }
  ],
  "places": [
    { "code": "the origin or a destination, exactly as written in the query", "city": "only the name of the city it serves (e.g. São Paulo)", "lat": -23.43, "lon": -46.47 }
  ],
  "trip_cost": ${COST_SHAPE}
}
Rules: "price" is a number, no symbol, in the currency the page shows (do not convert). Up to 6 references per destination. One overview item per destination, even when you do not find the range; "low" and "high" are the two ends of that range as numbers, with their "currency", or 0 when no source gives a range. "places" has one item for the origin and one for each destination, with the coordinates of the airport or city (this is general knowledge, no source needed). Never invent an amount, a link or a date: no source, no entry. Write the free-text fields ("trip", "when", "stops", "range", "season", "note", "city", "basis") in ${LANGUAGE_NAME[lang]}.

"trip_cost" is researched for ONE destination only: the one with the cheapest reference you found. ${costRules(p.travel, q.currency)}`;
}

// What a researched part of a Trip cost looks like, and how to research it: shared by the query and by the estimate of one more destination.
const COST_SHAPE = `[
    {
      "destination": "the destination as written in the query",
      "part": "stay",
      "amount": 85,
      "currency": "USD",
      "basis": "what the amount is, in a few words (e.g. mid-range hotel, average per night)",
      "source": "site name",
      "link": "URL of the page where you read the amount",
      "seen_on": "date the page published or updated the amount (YYYY-MM-DD or YYYY-MM), or \\"\\""
    },
    {
      "destination": "the same destination",
      "part": "daily",
      "amount": 50,
      "currency": "USD",
      "basis": "what it covers, in a few words (e.g. meals, local transport and small expenses, moderate)",
      "source": "site name",
      "link": "URL",
      "seen_on": "\\"\\""
    }
  ]`;
const costRules = (travel: Record<string, string>, currency: string) => `Run 1 or 2 web searches for each part. "stay" is the amount for ONE NIGHT for one room${travel.stay_type ? ` of this kind: ${travel.stay_type}` : ' in a mid-range hotel'}, read on a page that publishes average accommodation prices for the city. "daily" is what ONE PERSON spends in ONE DAY there on meals, local transport and small expenses${travel.spending_level ? `, at this level: ${travel.spending_level}` : ', at a moderate level'}, read on a cost-of-living or travel-budget page; it does not include the stay. When the page lists meals and local transport per day separately, add those two and say so in "basis". Prefer amounts in ${currency}; when the page only shows another currency, keep the page's currency and do not convert. A part with no source is left out: never estimate an amount yourself.`;

// The estimate of one more destination of a query that already ran: only the two researched parts.
export async function costPrompt(q: Query, destination: string, lang: Lang): Promise<string> {
  const p = await preferences();
  return `Research what a trip costs beyond the flight, for the user. You are in read-only mode: do not write files; return only the data.

Destination: ${destination}${cityOf(q, destination)}
Period: ${q.depart ? `${q.depart}${q.return ? ' to ' + q.return : ''}` : (q.flexible || 'open')}
Travellers: ${q.passengers}

The user's travel preferences:
${asText(p.travel)}

Today is ${new Date().toISOString().slice(0, 10)}.

${costRules(p.travel, q.currency)}

Answer ONLY with a \`\`\`json block holding an object:
{
  "trip_cost": ${COST_SHAPE}
}
Write "basis" in ${LANGUAGE_NAME[lang]}.`;
}
// only: the one destination that was asked for (whatever name the agent gave it)
const cityOf = (q: Query, code: string) => { const c = q.places.find(x => sameText(x.code, code))?.city.replace(/\s*[(,].*$/, ''); return c && !sameText(c, code) ? ` (${c})` : ''; };
const readCosts = (list: unknown, destinations: string[], only = ''): CostPart[] => (Array.isArray(list) ? list : []).slice(0, 12).map((c: any) => ({
  destination: only || destinations.find(d => sameText(d, place(c?.destination))) || (destinations.length === 1 ? destinations[0] : ''), part: (one(c?.part) === 'daily' ? 'daily' : 'stay') as CostPart['part'], amount: Math.round(num(c?.amount) * 100) / 100,
  currency: one(c?.currency).toUpperCase().slice(0, 6), basis: one(c?.basis).slice(0, 90), mode: 'reference', source: one(c?.source).slice(0, 50), link: one(c?.link), seenOn: one(c?.seen_on).slice(0, 10),
})).filter(c => c.destination && c.amount > 0 && c.currency && isLink(c.link));
// the newest part wins: one stay and one day to day per destination
const mergeCosts = (old: CostPart[], fresh: CostPart[]) => [...fresh.filter((c, i) => fresh.findIndex(x => x.destination === c.destination && x.part === c.part) === i), ...old.filter(o => !fresh.some(c => c.destination === o.destination && c.part === o.part))];

export async function receiveCost(id: string, destination: string, data: any): Promise<{ parts: number }> {
  const q = validId(id) ? await read(id) : null;
  if (!q) throw new Fail('error.query_missing');
  if (!data || typeof data !== 'object') throw new Fail('error.bad_data');
  const fresh = readCosts(Array.isArray(data) ? data : data.trip_cost, q.destinations, destination);
  q.costs = mergeCosts(q.costs, fresh);
  await write(q);
  return { parts: fresh.length };
}

export async function receiveQuery(id: string, data: any): Promise<{ references: number }> {
  const q = validId(id) ? await read(id) : null;
  if (!q) throw new Fail('error.query_missing');
  if (!data || typeof data !== 'object') throw new Fail('error.bad_data');
  q.references = (Array.isArray(data.references) ? data.references : []).slice(0, 30).map((r: any) => ({
    destination: place(r?.destination), price: Math.round(Number(r?.price) || 0), currency: one(r?.currency).toUpperCase().slice(0, 6), trip: one(r?.trip).slice(0, 20), when: one(r?.when).slice(0, 110),
    airline: one(r?.airline).slice(0, 40), stops: one(r?.stops).slice(0, 70), source: one(r?.source).slice(0, 50), link: one(r?.link), seenOn: one(r?.seen_on).slice(0, 10),
  })).filter((r: Reference) => r.price > 0 && isLink(r.link));
  q.overview = (Array.isArray(data.overview) ? data.overview : []).slice(0, 5).map((o: any) => ({
    destination: place(o?.destination), range: one(o?.range).slice(0, 300), low: Math.round(num(o?.low)), high: Math.round(num(o?.high)), currency: one(o?.currency).toUpperCase().slice(0, 6), season: one(o?.season).slice(0, 200), note: one(o?.note).slice(0, 500), source: one(o?.source).slice(0, 50), link: isLink(o?.link) ? one(o.link) : '',
  })).filter((o: Overview) => o.destination).map((o: Overview) => (o.low > 0 && o.high >= o.low ? o : { ...o, low: 0, high: 0 }));
  const ends = [q.origin, ...q.destinations];
  const places = (Array.isArray(data.places) ? data.places : []).slice(0, 8).map((x: any) => ({ code: ends.find(e => sameText(e, place(x?.code))) || '', city: place(x?.city).replace(/\s*[(,].*$/, '').slice(0, 28), lat: Math.round(num(x?.lat) * 100) / 100, lon: Math.round(num(x?.lon) * 100) / 100 })).filter(validPlace);
  if (places.length) q.places = places;
  q.costs = mergeCosts(q.costs, readCosts(data.trip_cost, q.destinations));
  q.ranAt = new Date().toISOString();
  await write(q);
  return { references: q.references.length };
}

/* ---------------- tracked routes ---------------- */
const ROUTE_ORDER = ['id', 'origin', 'destination', 'depart', 'return', 'flexible', 'cap', 'currency', 'state', 'source', 'last price', 'last notice', 'created'];
async function readRoutes(): Promise<Route[]> {
  const doc = await readDoc(ROUTES);
  if (!doc) return [];
  return cards(section(doc.body, 'Routes')).map(c => ({
    id: c.fields['id'] || '', origin: c.fields['origin'] || '', destination: c.fields['destination'] || '', depart: c.fields['depart'] || '', return: c.fields['return'] || '', flexible: c.fields['flexible'] || '',
    cap: c.fields['cap'] || '', currency: c.fields['currency'] || '', state: c.fields['state'] === 'paused' ? 'paused' : 'active', source: c.fields['source'] || 'waiting',
    created: c.fields['created'] || '', lastPrice: c.fields['last price'] || '', lastNotice: c.fields['last notice'] || '',
  })).filter(r => validId(r.id));
}
const routeLink = (r: Route, lang: Lang) => googleLink(r, r.destination, lang);
export const routes = async (lang: Lang = 'en') => (await readRoutes()).map(r => ({ ...r, link: routeLink(r, lang) }));
async function writeRoutes(list: Route[]) {
  await writeDoc(ROUTES, `---
tags: [travel]
---

# Tracked routes

Trips Aether tracks, each with a price cap. Until a price source is connected the routes stay "waiting": the real tracking is the Google Flights alert in your e-mail.

## Routes

${list.map(r => writeCard({ title: `${r.origin} → ${r.destination}`, fields: { 'id': r.id, 'origin': r.origin, 'destination': r.destination, 'depart': r.depart, 'return': r.return, 'flexible': r.flexible, 'cap': r.cap, 'currency': r.currency, 'state': r.state, 'source': r.source, 'last price': r.lastPrice, 'last notice': r.lastNotice, 'created': r.created } }, ROUTE_ORDER)).join('\n')}`);
}
export async function createRoute(d: any, lang: Lang) {
  const p = (await preferences()).travel;
  const origin = upper(place(d?.origin) || place(p.origin)), destination = upper(place(d?.destination));
  if (!origin || !destination) throw new Fail('error.route_ends');
  const cap = amount(d?.cap);
  if (!cap) throw new Fail('error.cap');
  const depart = date(d?.depart);
  const list = await readRoutes();
  list.unshift({ id: newId(), origin, destination, depart, return: depart ? date(d?.return) : '', flexible: depart ? '' : one(d?.flexible).slice(0, 80), cap, currency: (one(d?.currency) || p.currency || 'BRL').toUpperCase().slice(0, 6), state: 'active', source: 'waiting', created: new Date().toISOString(), lastPrice: '', lastNotice: '' });
  await writeRoutes(list);
  return routes(lang);
}
export async function changeRoute(id: string, d: any, lang: Lang) {
  const list = await readRoutes();
  const r = list.find(x => x.id === id);
  if (!r) throw new Fail('error.route_missing');
  if ('state' in d) r.state = one(d.state) === 'paused' ? 'paused' : 'active';
  if ('cap' in d) { const c = amount(d.cap); if (!c) throw new Fail('error.cap_invalid'); r.cap = c; }
  await writeRoutes(list);
  return routes(lang);
}

/* ---------------- the Query the user is looking at, as context for the chat ---------------- */
export async function queryContext(id: string, destination: string): Promise<string> {
  const q = validId(id) ? await read(id) : null;
  if (!q) return '';
  const p = (await preferences()).travel;
  const line = (r: Reference) => `- ${r.destination}: ${r.currency} ${r.price}${r.airline ? ', ' + r.airline : ''}${r.stops ? ', ' + r.stops : ''}, read on ${r.source}${r.seenOn ? ' (' + r.seenOn + ')' : ''}`;
  return `[Context, not written by the user: they are on the Travel screen looking at this Query. Note: Travel/Queries/${q.id}.md
Query: ${q.origin} → ${q.destinations.join(', ')}; ${q.depart ? `${q.depart}${q.return ? ' to ' + q.return : ' one way'}` : (q.flexible || 'open dates')}; ${q.passengers} passenger(s); baggage ${q.baggage || 'not given'}; stops ${q.stops || 'any'}; cap ${q.cap ? `${q.currency} ${q.cap} (flight only)` : 'none'}.
${destination ? `Selected destination: ${destination}.\n` : ''}References (prices read on public pages, NOT live prices)${q.ranAt ? ', collected ' + q.ranAt.slice(0, 10) : ''}:
${q.references.slice(0, 12).map(line).join('\n') || '- none yet'}
${q.overview.map(o => `Typical range ${o.destination}: ${o.range}${o.season ? ' ' + o.season : ''}`).join('\n')}
Trip cost parts researched (stay per night, day to day per day):
${q.costs.map(c => `- ${c.destination} ${c.part}: ${c.currency} ${c.amount} (${c.basis}; ${c.source})`).join('\n') || '- none yet'}
Stay type: ${p.stay_type || 'not set'}; spending level: ${p.spending_level || 'not set'}.
Never present a reference as a current price and never invent an amount.]`;
}
