// The weather of the Planner: the hourly forecast of a place, from Open-Meteo (free, no key). Only coordinates or a city name leave the machine.
import { Fail } from './i18n.ts';

type Hour = { temp: number; rain: number; wind: number; code: number };
export type Forecast = {
  city: string; lat: number; lon: number;
  now: { temp: number; wind: number; code: number } | null;
  days: Record<string, { code: number; max: number; min: number; hours: Hour[] }>;     // by "YYYY-MM-DD", 24 hours each, in the place's own time
};
const KEEP = 20 * 60 * 1000;
const cache = new Map<string, { at: number; data: Forecast }>();
let last: { lat: number; lon: number } | null = null;                 // the last place asked for: the morning routine has no browser to ask
export const lastPlace = () => last;
const places = new Map<string, { name: string; lat: number; lon: number } | null>();

async function get(url: string): Promise<any> {
  const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Fail('error.weather');
  return r.json();
}
async function place(city: string) {
  const key = city.toLowerCase();
  if (!places.has(key)) {
    const d = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en`);
    const p = d?.results?.[0];
    places.set(key, p ? { name: String(p.name), lat: Number(p.latitude), lon: Number(p.longitude) } : null);
  }
  const p = places.get(key);
  if (!p) throw new Fail('error.city', { city });
  return p;
}

// by coordinates (the detected place) or by city name (the one the user chose)
export async function weather(q: { lat?: string | null; lon?: string | null; city?: string | null }): Promise<Forecast> {
  let lat = Number(q.lat), lon = Number(q.lon), city = '';
  const named = (q.city || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (named) ({ name: city, lat, lon } = await place(named));
  else if (q.lat == null || q.lon == null || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) throw new Fail('error.weather');
  lat = Math.round(lat * 100) / 100; lon = Math.round(lon * 100) / 100;       // about a kilometre: enough for a forecast
  last = { lat, lon };
  const key = `${lat},${lon}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < KEEP) return { ...hit.data, city };
  let d: any;
  try {
    d = await get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code&current=temperature_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=8`);
  } catch (e) { if (hit) return { ...hit.data, city }; throw e instanceof Fail ? e : new Fail('error.weather'); }
  const days: Forecast['days'] = {}, h = d.hourly || {}, n = (v: unknown) => Math.round(Number(v) || 0);
  (d.daily?.time || []).forEach((day: string, i: number) => { days[day] = { code: n(d.daily.weather_code?.[i]), max: n(d.daily.temperature_2m_max?.[i]), min: n(d.daily.temperature_2m_min?.[i]), hours: [] }; });
  (h.time || []).forEach((t: string, i: number) => { days[t.slice(0, 10)]?.hours.push({ temp: n(h.temperature_2m?.[i]), rain: n(h.precipitation_probability?.[i]), wind: n(h.wind_speed_10m?.[i]), code: n(h.weather_code?.[i]) }); });
  const data: Forecast = { city: '', lat, lon, now: d.current ? { temp: n(d.current.temperature_2m), wind: n(d.current.wind_speed_10m), code: n(d.current.weather_code) } : null, days };
  cache.set(key, { at: Date.now(), data });
  return { ...data, city };
}
