// Where the airports are, for the Travel map: the IATA code, the city it serves and its coordinates (longitude, latitude).
// The busiest ones are here, with the name of the city they serve; the rest of the world's airports with a code are in
// airports.txt (from OurAirports, public domain), loaded when the Travel screen opens.
import { lang } from './i18n.js';
import { plain } from './common.js';
import { parse, find } from './airport-search.js';

const AIRPORTS = {
  GRU: ['São Paulo', -46.47, -23.43], CGH: ['São Paulo', -46.66, -23.63], VCP: ['Campinas', -47.13, -23.01], GIG: ['Rio de Janeiro', -43.25, -22.81],
  SDU: ['Rio de Janeiro', -43.16, -22.91], BSB: ['Brasília', -47.92, -15.87], CNF: ['Belo Horizonte', -43.97, -19.62],
  SSA: ['Salvador', -38.32, -12.91], REC: ['Recife', -34.92, -8.13], FOR: ['Fortaleza', -38.53, -3.78], NAT: ['Natal', -35.38, -5.77],
  MCZ: ['Maceió', -35.79, -9.51], POA: ['Porto Alegre', -51.17, -29.99], CWB: ['Curitiba', -49.17, -25.53], FLN: ['Florianópolis', -48.55, -27.67],
  BEL: ['Belém', -48.48, -1.38], MAO: ['Manaus', -60.05, -3.04], GYN: ['Goiânia', -49.22, -16.63], VIX: ['Vitória', -40.29, -20.26],
  CGB: ['Cuiabá', -56.12, -15.65], IGU: ['Foz do Iguaçu', -54.49, -25.6], AJU: ['Aracaju', -37.07, -10.98], JPA: ['João Pessoa', -34.95, -7.15],
  SLZ: ['São Luís', -44.23, -2.59], THE: ['Teresina', -42.82, -5.06], CGR: ['Campo Grande', -54.67, -20.47], BPS: ['Porto Seguro', -39.08, -16.44],
  EZE: ['Buenos Aires', -58.54, -34.82], AEP: ['Buenos Aires', -58.42, -34.56], SCL: ['Santiago', -70.79, -33.39], LIM: ['Lima', -77.11, -12.02],
  BOG: ['Bogotá', -74.15, 4.7], MDE: ['Medellín', -75.42, 6.16], CTG: ['Cartagena', -75.51, 10.44], UIO: ['Quito', -78.36, -0.13],
  MVD: ['Montevideo', -56.03, -34.84], ASU: ['Asunción', -57.52, -25.24], CCS: ['Caracas', -66.99, 10.6], LPB: ['La Paz', -68.19, -16.51],
  CUZ: ['Cusco', -71.94, -13.54], PTY: ['Panama City', -79.38, 9.07], JFK: ['New York', -73.78, 40.64], EWR: ['New York', -74.17, 40.69],
  MIA: ['Miami', -80.29, 25.79], MCO: ['Orlando', -81.31, 28.43], FLL: ['Fort Lauderdale', -80.15, 26.07], ATL: ['Atlanta', -84.43, 33.64],
  ORD: ['Chicago', -87.9, 41.98], DFW: ['Dallas', -97.04, 32.9], IAH: ['Houston', -95.34, 29.98], LAX: ['Los Angeles', -118.41, 33.94],
  SFO: ['San Francisco', -122.38, 37.62], SEA: ['Seattle', -122.31, 47.45], LAS: ['Las Vegas', -115.15, 36.08], BOS: ['Boston', -71.01, 42.36],
  IAD: ['Washington', -77.46, 38.95], DEN: ['Denver', -104.67, 39.86], YYZ: ['Toronto', -79.63, 43.68], YUL: ['Montreal', -73.74, 45.47],
  YVR: ['Vancouver', -123.18, 49.19], MEX: ['Mexico City', -99.07, 19.44], CUN: ['Cancún', -86.88, 21.04], HAV: ['Havana', -82.41, 22.99],
  PUJ: ['Punta Cana', -68.36, 18.57], SJU: ['San Juan', -66, 18.44], HNL: ['Honolulu', -157.92, 21.32], LIS: ['Lisbon', -9.13, 38.77],
  OPO: ['Porto', -8.68, 41.24], FAO: ['Faro', -7.97, 37.01], FNC: ['Funchal', -16.77, 32.69], PDL: ['Ponta Delgada', -25.7, 37.74],
  MAD: ['Madrid', -3.57, 40.47], BCN: ['Barcelona', 2.08, 41.3], AGP: ['Málaga', -4.5, 36.67], SVQ: ['Seville', -5.89, 37.42],
  VLC: ['Valencia', -0.48, 39.49], PMI: ['Palma de Mallorca', 2.74, 39.55], CDG: ['Paris', 2.55, 49.01], ORY: ['Paris', 2.38, 48.72],
  NCE: ['Nice', 7.22, 43.66], LYS: ['Lyon', 5.08, 45.73], LHR: ['London', -0.45, 51.47], LGW: ['London', -0.19, 51.15],
  MAN: ['Manchester', -2.27, 53.35], EDI: ['Edinburgh', -3.37, 55.95], DUB: ['Dublin', -6.27, 53.42], AMS: ['Amsterdam', 4.76, 52.31],
  BRU: ['Brussels', 4.48, 50.9], FRA: ['Frankfurt', 8.57, 50.03], MUC: ['Munich', 11.79, 48.35], BER: ['Berlin', 13.5, 52.36],
  HAM: ['Hamburg', 9.99, 53.63], ZRH: ['Zurich', 8.55, 47.46], GVA: ['Geneva', 6.11, 46.24], VIE: ['Vienna', 16.57, 48.11], FCO: ['Rome', 12.25, 41.8],
  MXP: ['Milan', 8.72, 45.63], VCE: ['Venice', 12.35, 45.51], NAP: ['Naples', 14.29, 40.88], ATH: ['Athens', 23.94, 37.94],
  IST: ['Istanbul', 28.75, 41.26], CPH: ['Copenhagen', 12.65, 55.62], ARN: ['Stockholm', 17.92, 59.65], OSL: ['Oslo', 11.1, 60.19],
  HEL: ['Helsinki', 24.96, 60.32], KEF: ['Reykjavik', -22.61, 63.99], PRG: ['Prague', 14.26, 50.1], BUD: ['Budapest', 19.26, 47.44],
  WAW: ['Warsaw', 20.97, 52.17], SVO: ['Moscow', 37.41, 55.97], CMN: ['Casablanca', -7.59, 33.37], RAK: ['Marrakesh', -8.04, 31.61],
  CAI: ['Cairo', 31.41, 30.12], JNB: ['Johannesburg', 28.24, -26.14], CPT: ['Cape Town', 18.6, -33.97], LAD: ['Luanda', 13.23, -8.86],
  ADD: ['Addis Ababa', 38.8, 8.98], NBO: ['Nairobi', 36.93, -1.32], LOS: ['Lagos', 3.32, 6.58], DXB: ['Dubai', 55.36, 25.25],
  AUH: ['Abu Dhabi', 54.65, 24.43], DOH: ['Doha', 51.61, 25.27], TLV: ['Tel Aviv', 34.89, 32.01], RUH: ['Riyadh', 46.7, 24.96],
  NRT: ['Tokyo', 140.39, 35.77], HND: ['Tokyo', 139.78, 35.55], KIX: ['Osaka', 135.24, 34.43], ICN: ['Seoul', 126.45, 37.46],
  PEK: ['Beijing', 116.6, 40.08], PVG: ['Shanghai', 121.81, 31.14], HKG: ['Hong Kong', 113.91, 22.31], TPE: ['Taipei', 121.23, 25.08],
  BKK: ['Bangkok', 100.75, 13.69], SIN: ['Singapore', 103.99, 1.36], KUL: ['Kuala Lumpur', 101.71, 2.75], CGK: ['Jakarta', 106.66, -6.13],
  DPS: ['Bali', 115.17, -8.75], MNL: ['Manila', 121.02, 14.51], SGN: ['Ho Chi Minh City', 106.65, 10.82], HAN: ['Hanoi', 105.81, 21.22],
  DEL: ['New Delhi', 77.1, 28.57], BOM: ['Mumbai', 72.87, 19.09], MLE: ['Malé', 73.53, 4.19], SYD: ['Sydney', 151.18, -33.94],
  MEL: ['Melbourne', 144.84, -37.67], AKL: ['Auckland', 174.79, -37.01],
};
// the cities whose name changes in Portuguese
const PT = {
  'Lisbon': 'Lisboa', 'London': 'Londres', 'New York': 'Nova York', 'Rome': 'Roma', 'Milan': 'Milão', 'Venice': 'Veneza', 'Naples': 'Nápoles',
  'Athens': 'Atenas', 'Istanbul': 'Istambul', 'Copenhagen': 'Copenhague', 'Stockholm': 'Estocolmo', 'Prague': 'Praga', 'Budapest': 'Budapeste',
  'Warsaw': 'Varsóvia', 'Moscow': 'Moscou', 'Vienna': 'Viena', 'Geneva': 'Genebra', 'Zurich': 'Zurique', 'Munich': 'Munique', 'Berlin': 'Berlim',
  'Hamburg': 'Hamburgo', 'Brussels': 'Bruxelas', 'Amsterdam': 'Amsterdã', 'Tokyo': 'Tóquio', 'Beijing': 'Pequim', 'Shanghai': 'Xangai',
  'Seoul': 'Seul', 'Singapore': 'Singapura', 'Mexico City': 'Cidade do México', 'Johannesburg': 'Joanesburgo', 'Cape Town': 'Cidade do Cabo',
  'Edinburgh': 'Edimburgo', 'Seville': 'Sevilha', 'Marrakesh': 'Marrakech', 'Bangkok': 'Bangcoc', 'New Delhi': 'Nova Délhi',
  'Panama City': 'Cidade do Panamá', 'Montevideo': 'Montevidéu', 'Asunción': 'Assunção', 'San Francisco': 'São Francisco', 'Addis Ababa': 'Adis Abeba',
  'Valencia': 'Valência', 'Reykjavik': 'Reiquiavique', 'Helsinki': 'Helsinque', 'Riyadh': 'Riad', 'Hanoi': 'Hanói', 'Taipei': 'Taipé',
  'Jakarta': 'Jacarta', 'Ho Chi Minh City': 'Ho Chi Minh',
};
const name = city => (lang === 'pt' && PT[city]) || city;

// "LIS", "lis", "Lisbon" or "Lisboa" → { id, city, lon, lat }, or null when it is not in the table
export function place(text) {
  const raw = String(text || '').trim(), code = raw.toUpperCase();
  let hit = AIRPORTS[code] ? code : null;
  if (!hit && raw.length > 3) { const k = plain(raw); hit = Object.keys(AIRPORTS).find(c => plain(AIRPORTS[c][0]) === k || plain(PT[AIRPORTS[c][0]] || '') === k) || null; }
  if (hit) return { id: raw, city: name(AIRPORTS[hit][0]), lon: AIRPORTS[hit][1], lat: AIRPORTS[hit][2] };
  const w = BY.get(code);
  return w ? { id: raw, city: name(w.city) || code, lon: w.lon, lat: w.lat } : null;
}

/* ---------------- every airport with a code ---------------- */
let WORLD = [], loading = null;
const BY = new Map();
export function loadWorld() {
  loading ??= fetch('/assets/airports.txt').then(r => (r.ok ? r.text() : '')).then(text => { WORLD = parse(text); for (const a of WORLD) BY.set(a.code, a); }).catch(() => {});
  return loading;
}
const NAMES = {};
const country = (cc, l = lang) => { try { NAMES[l] ??= new Intl.DisplayNames([l], { type: 'region' }); return NAMES[l].of(cc) || cc; } catch { return cc; } };
// what shows under a code: the city, then its region and country
const shown = a => { const city = name(AIRPORTS[a.code]?.[0] || a.city || a.name), nation = country(a.cc); return { code: a.code, airport: a.name, city, region: plain(a.region) === plain(city) ? '' : a.region, country: nation, where: [a.region, nation].filter((v, i) => v && (i || plain(v) !== plain(city))).join(', ') }; };
export const detail = code => { const a = BY.get(String(code || '').trim().toUpperCase()); return a ? shown(a) : null; };
export const suggest = (text, limit = 6) => find(WORLD, text, limit, cc => [country(cc, 'en'), country(cc, 'pt'), ...(cc === 'US' ? ['usa', 'eua'] : cc === 'GB' ? ['uk', 'england'] : [])]).map(shown);

// Suggestions under a field while a place is typed. With `several`, only the part after the last comma is looked up.
export function pickAirports(input, several = false) {
  const box = document.createElement('div');
  box.className = 'ap-list'; box.hidden = true;
  input.after(box);
  let list = [], at = 0;
  const part = () => { if (!several) return { before: '', text: input.value.trim() }; const i = Math.max(input.value.lastIndexOf(','), input.value.lastIndexOf(';')) + 1; return { before: input.value.slice(0, i).trim() ? input.value.slice(0, i).trimEnd() + ' ' : '', text: input.value.slice(i).trim() }; };
  const close = () => { box.hidden = true; list = []; };
  const mark = () => [...box.children].forEach((c, i) => c.classList.toggle('on', i === at));
  const take = a => { input.value = part().before + a.code; close(); input.dispatchEvent(new Event('change', { bubbles: true })); };
  async function draw() {
    const { text } = part();
    if (text.length < 2) return close();
    await loadWorld();
    if (text !== part().text) return;
    list = suggest(text); at = 0;
    if (!list.length) return close();
    box.replaceChildren(...list.map((a, i) => {
      const row = document.createElement('button');
      row.type = 'button'; row.tabIndex = -1; row.title = a.airport;
      for (const [tag, value] of [['b', a.code], ['span', a.city], ['small', a.where], ['i', a.airport]]) { const e = document.createElement(tag); e.textContent = value; row.append(e); }
      row.addEventListener('mousedown', e => { e.preventDefault(); take(a); });
      row.addEventListener('mousemove', () => { if (at !== i) { at = i; mark(); } });
      return row;
    }));
    box.hidden = false; mark();
  }
  input.addEventListener('input', draw);
  input.addEventListener('focus', () => { if (!/^[A-Za-z]{3}$/.test(part().text)) draw(); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', e => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length; mark(); }
    else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); take(list[at]); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
}
// the city of the closest airport in the table: the Planner uses it to name the place the browser detected
export function nearestCity(lat, lon) {
  let best = null, dist = Infinity;
  for (const [city, lo, la] of Object.values(AIRPORTS)) {
    const d = (la - lat) ** 2 + ((lo - lon) * Math.cos(lat * Math.PI / 180)) ** 2;
    if (d < dist) { dist = d; best = city; }
  }
  return dist < 4 ? name(best) : '';                              // within about 200 km, else no name
}
