// The map of a Query: land as a wireframe mesh that moves like a calm sea, the route arcs, the plane and the city labels.
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'https://cdn.jsdelivr.net/npm/d3-geo@3.1.1/+esm';
import { feature } from 'https://cdn.jsdelivr.net/npm/topojson-client@3.1.0/+esm';

const LAND_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json';
const SVGNS = 'http://www.w3.org/2000/svg';
const CREAM = [244, 234, 214], RED = [255, 62, 44];
const SY = 1.12;            // the reference map is taller than a true Natural Earth projection
const STEP = 5.2, ROW = 3.7; // mesh lattice, in stage pixels
const WARM = 6, SHADE = 4;   // colour bins: distance to the route × relief shading

const el = (tag, attrs = {}, parent) => { const n = document.createElementNS(SVGNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; };

export async function createMap({ host, box, origin, destinations, selected }) {
  const { w, h } = box;
  host.style.cssText += `;position:absolute;left:${box.x}px;top:${box.y}px;width:${w}px;height:${h}px;`;
  host.innerHTML = `<canvas class="map-bg"></canvas><canvas class="map-glow"></canvas><canvas class="map-mesh"></canvas>
    <svg class="map-routes" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"></svg><div class="map-labels"></div>`;
  const [bg, glow, mesh] = host.querySelectorAll('canvas');
  const svg = host.querySelector('svg'), labels = host.querySelector('.map-labels');
  const listeners = { select: [] };

  // ---- projection
  const proj = geoNaturalEarth1().rotate([-10, 0]).fitWidth(w * 1.07, { type: 'Sphere' });
  const natural = geoPath(proj).bounds({ type: 'Sphere' });
  const oy = (h - (natural[1][1] - natural[0][1]) * SY) / 2 - natural[0][1] * SY;
  proj.translate([proj.translate()[0] - w * .035, proj.translate()[1]]);
  const project = ([lon, lat]) => { const p = proj([lon, lat]); return [p[0], p[1] * SY + oy]; };

  // ---- land: mask and outline
  const topo = await (await fetch(LAND_URL)).json();
  const land = feature(topo, topo.objects.land);
  const maskC = Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) });
  const mctx = maskC.getContext('2d', { willReadFrequently: true });
  mctx.translate(0, oy); mctx.scale(1, SY);
  mctx.beginPath(); geoPath(proj, mctx)(land); mctx.fill();
  const mask = mctx.getImageData(0, 0, maskC.width, maskC.height).data;
  const inside = (x, y) => x >= 0 && y >= 0 && x < maskC.width && y < maskC.height && mask[((y | 0) * maskC.width + (x | 0)) * 4 + 3] > 90;
  const outline = new Path2D(); geoPath(proj, outline)(land);

  // ---- lattice
  const rows = Math.ceil(h / ROW), cols = Math.ceil(w / STEP) + 1;
  const idx = new Int32Array(rows * cols).fill(-1);
  const px = [], py = [], relief = [];
  const noise = (x, y) => Math.sin(x * .043 + y * .021) * 2.6 + Math.sin(x * .017 - y * .052 + 1.3) * 3 + Math.sin(x * .093 + y * .071 + 4) * 1.7 + Math.sin(x * .011 + y * .013) * 3.2 + Math.sin(x * .16 - y * .13) * .8;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = c * STEP + (r % 2 ? STEP / 2 : 0), y = r * ROW;
    if (!inside(x, y)) continue;
    idx[r * cols + c] = px.length; px.push(x); py.push(y); relief.push(noise(x, y));
  }
  const N = px.length, edges = [];
  for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
    const a = idx[r * cols + c]; if (a < 0) continue;
    const dl = r % 2 ? c : c - 1, dr = r % 2 ? c + 1 : c;
    for (const cc of [dl, dr]) { if (cc < 0 || cc >= cols) continue; const b = idx[(r + 1) * cols + cc]; if (b >= 0) edges.push(a, b); }
  }
  for (let r = 0; r < rows; r += 2) for (let c = 0; c < cols - 1; c++) { const a = idx[r * cols + c], b = idx[r * cols + c + 1]; if (a >= 0 && b >= 0) edges.push(a, b); }
  const E = new Int32Array(edges), X = new Float32Array(N), Y = new Float32Array(N), H = new Float32Array(N), warm = new Float32Array(N);

  // ---- state
  const state = { origin, destinations: destinations.slice(), selected: selected ?? null, pointer: null, pAmp: 0, pulse: -1, t0: performance.now(), run: -1 };
  const pos = c => project([c.lon, c.lat]);
  const dest = id => state.destinations.find(d => d.id === id);

  function computeWarmth() {
    const [ax, ay] = pos(state.origin), target = dest(state.selected);
    if (!target) { warm.fill(0); return; }
    const [bx, by] = pos(target);
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
    for (let i = 0; i < N; i++) {
      let u = ((px[i] - ax) * vx + (py[i] - ay) * vy) / L2; u = Math.max(-.15, Math.min(1.15, u));
      const d = Math.hypot(px[i] - (ax + vx * u), py[i] - (ay + vy * u));
      warm[i] = Math.max(0, 1 - d / 300) ** 1.1;
    }
  }

  // ---- routes (SVG)
  const defs = el('defs', {}, svg);
  defs.innerHTML = `<filter id="mapglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="mapglow2" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="6"/></filter>`;
  const gArcs = el('g', {}, svg), gDots = el('g', {}, svg);
  const plane = el('g', { class: 'map-plane' }, svg);
  el('path', { d: 'M9 0 2.4 -1.5 -1.2 -7.6 -3 -7.6 -1.4 -1.7 -5.8 -1.8 -7.4 -4.2 -8.8 -4.2 -7.9 0 -8.8 4.2 -7.4 4.2 -5.8 1.8 -1.4 1.7 -3 7.6 -1.2 7.6 2.4 1.5Z', fill: '#fff' }, plane);
  let arcs = {}, pills = {};

  function arcPath(a, b, bulge) {
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    let nx = dy / len, ny = -dx / len; if (ny > 0 || (ny === 0 && nx > 0)) { nx = -nx; ny = -ny; }
    const cx = (a[0] + b[0]) / 2 + nx * len * bulge, cy = (a[1] + b[1]) / 2 + ny * len * bulge;
    return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
  }

  function build() {
    gArcs.innerHTML = ''; gDots.innerHTML = ''; labels.innerHTML = ''; arcs = {}; pills = {};
    const o = pos(state.origin);
    state.destinations.forEach((d, i) => {
      if (d.id !== state.selected) return;   // a route is drawn only for the selected destination
      const dpath = arcPath(o, pos(d), .2);
      const g = el('g', { class: 'map-arc is-on' }, gArcs);
      const halo = el('path', { d: dpath, class: 'halo', filter: 'url(#mapglow2)' }, g);
      const line = el('path', { d: dpath, class: 'line', filter: 'url(#mapglow)' }, g);
      const pulse = el('path', { d: dpath, class: 'pulse', filter: 'url(#mapglow)' }, g);
      arcs[d.id] = { line, pulse, halo, len: line.getTotalLength() };
      pulse.style.strokeDasharray = `46 ${arcs[d.id].len + 60}`;
    });
    const dot = (c, p, cls) => { const g = el('g', { class: 'map-dot ' + cls, transform: `translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})` }, gDots); el('circle', { r: 11, class: 'hit' }, g); el('circle', { r: 9, class: 'ring' }, g); el('circle', { r: 3.6, class: 'core' }, g); el('title', {}, g).textContent = `${c.city} · ${c.id}`; return g; };
    // dots mark the two cities of the selected route, at their real coordinates; with nothing selected the map is bare
    const chosen = dest(state.selected);
    if (chosen) {
      dot(state.origin, o, 'is-origin');
      dot(chosen, pos(chosen), 'is-on').addEventListener('click', () => select(null));
    }

    // pills: origin to the right of its dot; destinations stacked so they never overlap
    const name = c => (c.city.toLowerCase() === String(c.id).toLowerCase() ? c.city : `${c.city} <i>·</i> ${c.id}`);   // a place given by name has no code to show
    const pill = (c, text, cls, x, y, onClick) => {
      const b = document.createElement('button'); b.className = 'map-pill ' + cls; b.innerHTML = text; b.style.left = x + 'px'; b.style.top = y + 'px';
      if (onClick) b.addEventListener('click', onClick); labels.appendChild(b); pills[c.id] = b; return b;
    };
    // labels exist only for the two ends of the selected route
    const sd = dest(state.selected);
    if (sd) {
      const p = pos(sd);
      pill(state.origin, name(state.origin), 'is-origin', o[0] + 12, o[1] + 3);
      pill(sd, `${name(sd)}${sd.note ? ` <i>·</i> <em>${sd.note}</em>` : ''}`, 'is-on', p[0] + 14, p[1]);
    }
    computeWarmth();
  }

  function select(id) {
    if (id === state.selected || (id != null && !dest(id))) return;
    state.selected = id; state.t0 = performance.now(); build(); state.pulse = performance.now();
    listeners.select.forEach(f => f(id));
  }

  // ---- canvases
  let dpr = 1;
  function resize(scale = 1) {
    dpr = Math.min(3, (window.devicePixelRatio || 1) * scale);
    for (const c of [bg, glow, mesh]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.width = w + 'px'; c.style.height = h + 'px'; }
    const g = bg.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.save(); g.translate(0, oy); g.scale(1, SY);
    g.strokeStyle = 'rgba(226,207,168,.22)'; g.lineWidth = .9; g.setLineDash([1, 4.5]);
    g.beginPath(); geoPath(proj, g)(geoGraticule10()); g.stroke();
    g.restore();
  }

  const bins = Array.from({ length: WARM * SHADE }, () => []);
  const styles = [];
  for (let wI = 0; wI < WARM; wI++) for (let s = 0; s < SHADE; s++) {
    const k = wI / (WARM - 1), a = (.62 + .3 * k) * (.45 + .8 * s / (SHADE - 1));
    const mid = [255, 132, 96], kk = k * k * (3 - 2 * k);
    const col = kk < .5 ? RED.map((c, i) => c + (mid[i] - c) * kk * 2) : mid.map((c, i) => c + (CREAM[i] - c) * (kk - .5) * 2);
    styles.push(`rgba(${col.map(Math.round).join(',')},${Math.min(1, a).toFixed(3)})`);
  }

  function frame(now) {
    if (!host.isConnected) { requestAnimationFrame(frame); return; }               // its screen is not on show
    const t = now / 1000;
    const ptr = state.pointer; state.pAmp += ((ptr ? 1 : 0) - state.pAmp) * .08;
    const pulseAge = state.pulse < 0 ? -1 : (now - state.pulse) / 1000, o = pos(state.origin);
    for (let i = 0; i < N; i++) {
      const x = px[i], y = py[i];
      let hgt = relief[i] + Math.sin(x * .034 + t * .9) * .9 + Math.sin(y * .05 - t * .7 + x * .012) * .8 * (.5 + warm[i]);
      if (state.pAmp > .01 && state.last) { const d = Math.hypot(x - state.last[0], y - state.last[1]); hgt += state.pAmp * 5 * Math.exp(-d * d / 2600) * Math.cos(d * .16 - t * 5); }
      if (pulseAge >= 0 && pulseAge < 2.6) { const d = Math.hypot(x - o[0], y - o[1]) - pulseAge * 260; hgt += 5 * Math.exp(-d * d / 900) * (1 - pulseAge / 2.6); }
      H[i] = hgt; X[i] = x + hgt * .35; Y[i] = y - hgt * 1.25;
    }
    if (pulseAge >= 2.6) state.pulse = -1;
    for (const b of bins) b.length = 0;
    for (let e = 0; e < E.length; e += 2) {
      const a = E[e], b = E[e + 1];
      const wv = (warm[a] + warm[b]) / 2, sh = Math.max(0, Math.min(1, .5 + (H[a] - H[b]) * .42 + (H[a] + H[b]) * .03));
      bins[Math.min(WARM - 1, (wv * WARM) | 0) * SHADE + Math.min(SHADE - 1, (sh * SHADE) | 0)].push(a, b);
    }
    const g = mesh.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); g.lineWidth = .75;
    bins.forEach((b, k) => { if (!b.length) return; g.strokeStyle = styles[k]; g.beginPath(); for (let i = 0; i < b.length; i += 2) { g.moveTo(X[b[i]], Y[b[i]]); g.lineTo(X[b[i + 1]], Y[b[i + 1]]); } g.stroke(); });
    // coastline, cream near the route and red away from it
    const a = pos(state.origin), d = dest(state.selected) ? pos(dest(state.selected)) : a;
    const grad = g.createRadialGradient((a[0] + d[0]) / 2, (a[1] + d[1]) / 2, 60, (a[0] + d[0]) / 2, (a[1] + d[1]) / 2, 330);
    grad.addColorStop(0, 'rgba(250,242,226,1)'); grad.addColorStop(.6, 'rgba(255,140,104,.95)'); grad.addColorStop(1, 'rgba(255,52,36,.95)');
    g.save(); g.strokeStyle = dest(state.selected) ? grad : 'rgba(255,52,36,.95)'; g.lineWidth = .85; g.translate(0, oy); g.scale(1, SY); g.stroke(outline); g.restore();
    const gg = glow.getContext('2d'); gg.setTransform(1, 0, 0, 1, 0, 0); gg.clearRect(0, 0, glow.width, glow.height); gg.drawImage(mesh, 0, 0);

    // the plane and the light behind it
    const arc = arcs[state.selected];
    if (arc) {
      const period = 9, runAge = state.run < 0 ? 99 : (now - state.run) / 1000;
      const drawn = Math.min(1, runAge / 2.4);
      arc.line.style.strokeDasharray = drawn < 1 ? `${arc.len * drawn} ${arc.len}` : ''; arc.halo.style.strokeDasharray = arc.line.style.strokeDasharray;
      let p = (((now - state.t0) / 1000) % period) / period; p = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      const at = arc.len * Math.min(p, drawn), pt = arc.line.getPointAtLength(at), p2 = arc.line.getPointAtLength(Math.min(arc.len, at + 1.5));
      const ang = Math.atan2(p2.y - pt.y, p2.x - pt.x) * 180 / Math.PI;
      const fade = Math.min(1, p * 14, (1 - p) * 9) * (drawn < 1 ? .0 + drawn : 1);
      plane.setAttribute('transform', `translate(${pt.x.toFixed(2)} ${pt.y.toFixed(2)}) rotate(${ang.toFixed(1)}) scale(${(.72 + .28 * Math.sin(Math.PI * p)).toFixed(3)})`);
      plane.style.opacity = fade.toFixed(3);
      arc.pulse.style.strokeDashoffset = (46 - at + 10).toFixed(1); arc.pulse.style.opacity = (fade * .9).toFixed(3);
    } else plane.style.opacity = 0;
    requestAnimationFrame(frame);
  }

  build(); resize(1); requestAnimationFrame(frame);

  return {
    resize, select, project,
    get selected() { return state.selected; },
    on(name, f) { listeners[name].push(f); },
    pointer(x, y) { if (x == null) { state.pointer = null; return; } const lx = x - box.x, ly = y - box.y; if (lx < 0 || ly < 0 || lx > w || ly > h) { state.pointer = null; return; } state.pointer = state.last = [lx, ly]; },
    pulse() { state.pulse = performance.now(); },
    run() { state.run = state.t0 = performance.now(); state.pulse = performance.now(); },
    clear() { select(null); },
    set({ origin, destinations, selected }) { if (origin) state.origin = origin; if (destinations) state.destinations = destinations.slice(); if (selected !== undefined) state.selected = selected; if (!dest(state.selected)) state.selected = null; state.t0 = performance.now(); build(); },
  };
}
