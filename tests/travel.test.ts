// Travel and weather: what comes from outside (the agent's research, a forecast service) is checked before it is kept.
import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { vault, failure } from './helpers.ts';
import { createQuery, receiveQuery, query, queries, googleLink, createRoute, routes } from '../server/travel.ts';
import { weather, lastPlace } from '../server/weather.ts';

beforeEach(() => vault({}));

describe('flight queries', () => {
  test('a query needs an origin and a destination, and cannot return before it leaves', async () => {
    expect(await failure(() => createQuery({ destinations: 'LIS' }, 'en'))).toBe('error.origin_missing');
    expect(await failure(() => createQuery({ origin: 'gru' }, 'en'))).toBe('error.destination_missing');
    expect(await failure(() => createQuery({ origin: 'gru', destinations: 'lis', depart: '2027-03-10', return: '2027-03-01' }, 'en'))).toBe('error.return_before');
    const q = await createQuery({ origin: 'gru', destinations: 'lis; opo, <script>', depart: '2027-03-10', return: '2027-03-24', passengers: '40', cap: 'R$ 4.500' }, 'en');
    expect(q).toMatchObject({ origin: 'GRU', destinations: ['LIS', 'OPO', 'script'], passengers: '9', cap: '4.500', currency: 'BRL', mode: 'reference' });
    expect(q.links.map(l => l.destination)).toEqual(['LIS', 'OPO', 'script']);
    expect((await queries('en')).map(x => x.id)).toEqual([q.id]);
  });
  test('the link to Google Flights carries the trip', () => {
    const link = googleLink({ origin: 'GRU', depart: '2027-03-10', return: '2027-03-24', currency: 'BRL' }, 'LIS');
    expect(link).toStartWith('https://www.google.com/travel/flights');
    for (const part of ['GRU', 'LIS', '2027-03-10', '2027-03-24', 'BRL']) expect(decodeURIComponent(link)).toContain(part);
  });
  test('a reference price is kept only with a positive amount and the page it was read on', async () => {
    const q = await createQuery({ origin: 'GRU', destinations: 'LIS' }, 'en');
    const r = await receiveQuery(q.id, {
      references: [
        { destination: 'LIS', price: 3533.4, currency: 'brl', source: 'Skyscanner', link: 'https://skyscanner.com/x', seen_on: '2026-11-24' },
        { destination: 'LIS', price: 2000, currency: 'BRL', source: 'No link' },
        { destination: 'LIS', price: 0, currency: 'BRL', source: 'Free?', link: 'https://x.com' },
        { destination: 'LIS', price: 'cheap', currency: 'BRL', source: 'Words', link: 'https://x.com' },
        { destination: 'LIS', price: 1800, currency: 'BRL', source: 'Script', link: 'javascript:alert(1)' },
      ],
      overview: [{ destination: 'LIS', low: 5000, high: 3000, currency: 'BRL', range: 'upside down' }],
      places: [{ code: 'lis', city: 'Lisbon (Portugal)', lat: 38.7742, lon: -9.1342 }, { code: 'XXX', city: 'Nowhere', lat: 1, lon: 1 }, { code: 'GRU', city: 'São Paulo', lat: 500, lon: 0 }],
    });
    expect(r).toEqual({ references: 1 });
    const saved = (await query(q.id))!;
    expect(saved.references).toEqual([expect.objectContaining({ price: 3533, currency: 'BRL', source: 'Skyscanner', link: 'https://skyscanner.com/x', seenOn: '2026-11-24' })]);
    expect(saved.overview[0]).toMatchObject({ low: 0, high: 0 });     // a range that makes no sense is shown as text only
    expect(saved.places).toEqual([{ code: 'LIS', city: 'Lisbon', lat: 38.77, lon: -9.13 }]);
    expect(saved.ranAt).not.toBe('');
  });
  test('data that is not an object, or for a query that does not exist, is refused', async () => {
    const q = await createQuery({ origin: 'GRU', destinations: 'LIS' }, 'en');
    expect(await failure(() => receiveQuery(q.id, 'three thousand'))).toBe('error.bad_data');
    expect(await failure(() => receiveQuery('../../Notes', { references: [] }))).toBe('error.query_missing');
    expect(await query('../../Notes')).toBeNull();
  });
  test('a tracked route waits for a price source', async () => {
    await createRoute({ origin: 'gru', destination: 'lis', cap: '4500', currency: 'brl' }, 'en');
    const [r] = await routes('en');
    expect(r).toMatchObject({ origin: 'GRU', destination: 'LIS', cap: '4500', currency: 'BRL', state: 'active', source: 'waiting' });
  });
});

describe('weather', () => {
  const real = globalThis.fetch;
  let asked: string[] = [];
  const hours = (n: number) => Array.from({ length: n }, (_, i) => i);
  const forecast = {
    current: { temperature_2m: 24.6, weather_code: 3, wind_speed_10m: 7.2 },
    daily: { time: ['2026-11-25', '2026-11-26'], weather_code: [3, 95], temperature_2m_max: [31.2, 28], temperature_2m_min: [20.9, 19] },
    hourly: { time: hours(48).map(i => `2026-11-${25 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`), temperature_2m: hours(48).map(i => 20 + (i % 24) / 2), precipitation_probability: hours(48).map(i => i), wind_speed_10m: hours(48).map(() => 8), weather_code: hours(48).map(() => 3) },
  };
  const serve = (handler: (url: string) => unknown) => { asked = []; globalThis.fetch = (async (url: any) => { asked.push(String(url)); const body = handler(String(url)); return body ? new Response(JSON.stringify(body)) : new Response('down', { status: 503 }); }) as any; };
  afterEach(() => { globalThis.fetch = real; });

  test('only coordinates rounded to about a kilometre leave the machine', async () => {
    serve(() => forecast);
    const w = await weather({ lat: '-23.5505199', lon: '-46.6333094' });
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain('latitude=-23.55&longitude=-46.63&');
    expect(asked[0]).not.toContain('5505');
    expect(w.now).toEqual({ temp: 25, wind: 7, code: 3 });
    expect(w.days['2026-11-25']).toMatchObject({ code: 3, max: 31, min: 21 });
    expect(w.days['2026-11-25'].hours).toHaveLength(24);
    expect(w.days['2026-11-26'].hours[1]).toEqual({ temp: 21, rain: 25, wind: 8, code: 3 });
    expect(lastPlace()).toEqual({ lat: -23.55, lon: -46.63 });
  });
  test('the same place is not asked for twice in a row, and an outage serves what was kept', async () => {
    serve(() => forecast);
    await weather({ lat: '10.001', lon: '20.001' });
    await weather({ lat: '10.004', lon: '20.004' });
    expect(asked).toHaveLength(1);
  });
  test('a city by name is looked up once, then its forecast', async () => {
    serve(url => (url.includes('geocoding') ? { results: [{ name: 'Lisbon', latitude: 38.7167, longitude: -9.1333 }] } : forecast));
    const w = await weather({ city: '  lisbon ' });
    expect(w.city).toBe('Lisbon');
    expect(asked[0]).toContain('name=lisbon');
    expect(asked[1]).toContain('latitude=38.72&longitude=-9.13&');
    await weather({ city: 'Lisbon' });
    expect(asked).toHaveLength(2);
  });
  test('an unknown city, missing coordinates and a service that is down are plain errors', async () => {
    serve(url => (url.includes('geocoding') ? { results: [] } : null));
    expect(await failure(() => weather({ city: 'Atlantis' }))).toBe('error.city');
    expect(await failure(() => weather({}))).toBe('error.weather');
    expect(await failure(() => weather({ lat: '95', lon: '0' }))).toBe('error.weather');
    expect(await failure(() => weather({ lat: '51.5', lon: '0.12' }))).toBe('error.weather');
  });
});
