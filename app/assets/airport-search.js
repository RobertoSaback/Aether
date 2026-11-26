// Aether — finding an airport by what a person types: its code, its city, its own name, its region or its country.
// Plain functions over the table in airports.txt, so they can be tested. The table has one airport per line: the ones
// of airports.js first, in its order, then large, medium and small airports with scheduled flights.
const plain = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// "CWB|Afonso Pena International Airport|Curitiba|Paraná|BR|-49.18|-25.53" → one row per line
export function parse(text) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    const [code, name, city, region, cc, lon, lat] = line.split('|');
    if (!/^[A-Z]{3}$/.test(code || '') || !Number.isFinite(Number(lon)) || !Number.isFinite(Number(lat)) || lat === undefined) continue;
    rows.push({ code, name, city, region, cc, lon: Number(lon), lat: Number(lat), k: [plain(city), plain(name), plain(region)] });
  }
  return rows;
}

// The best matches first: the code itself, up to three codes that start with the text, a city that starts with it, a word of the
// city or of the airport's name, the region or the country, and last the text anywhere. Inside each group the table's
// order stands, which is the busiest airports first. `names(cc)` gives the names of a country, in any language.
export function find(rows, query, limit = 6, names = cc => [cc]) {
  const q = plain(query).trim();
  if (!q) return [];
  const groups = [[], [], [], [], [], []], country = new Map();
  const starts = (text, at = 0) => text.startsWith(q, at);
  const word = text => { for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + 1)) if (i === 0 || /[^a-z0-9]/.test(text[i - 1])) return true; return false; };
  for (const r of rows) {
    const [city, name, region] = r.k, code = r.code.toLowerCase();
    if (!country.has(r.cc)) country.set(r.cc, names(r.cc).map(plain));
    const cs = country.get(r.cc);
    const g = code === q ? 0 : q.length < 3 && starts(code) && groups[1].length < 3 ? 1 : starts(city) ? 2 : word(city) || word(name) ? 3
      : starts(region) || cs.some(c => c.startsWith(q)) || (q.length === 2 && r.cc.toLowerCase() === q) ? 4 : q.length > 3 && (city.includes(q) || name.includes(q)) ? 5 : -1;
    if (g >= 0 && groups[g].length < limit) groups[g].push(r);
  }
  return groups.flat().slice(0, limit);
}
