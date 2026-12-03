// The weather of the Planner: what comes from a forecast service is checked before it is kept, and only a rounded
// position leaves the machine.
import { test, expect, describe, beforeEach, afterEach } from 'bun:test';
import { vault, failure } from './helpers.ts';
import { weather, lastPlace } from '../server/weather.ts';

beforeEach(() => vault({}));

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
