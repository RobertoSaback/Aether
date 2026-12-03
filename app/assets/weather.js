// The weather strip of the Planner: a ribbon of wireframe mesh whose height follows the chosen measure of the day
// (temperature, chance of rain or wind) and whose motion follows the sky.
import { onLook, accentHex } from './look.js';
const CREAM = [250, 236, 212];
// the cold end of the mesh is the accent of the look, and the middle a paler step of it
const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
let RED = rgbOf(accentHex()), TAN = RED.map((v, i) => Math.round(v * .55 + CREAM[i] * .45));
onLook(() => { RED = rgbOf(accentHex()); TAN = RED.map((v, i) => Math.round(v * .55 + CREAM[i] * .45)); });
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const XS = [208, 291, 377, 468, 557, 644, 732], W = 780, H = 110, COLS = 96, ROWS = 7, BASE = 107, LOW = 95, HIGH = 46;
// how the mesh moves under each sky: flow speed, ripple, brightness, the light that runs along the ridge
const SKIES = {
  clear: { flow: 1, ripple: 1, light: 1, sweep: true },
  cloudy: { flow: .45, ripple: .7, light: .68, sweep: false },
  rain: { flow: 1, ripple: 1.9, light: .85, sweep: false, rain: true },
  storm: { flow: 1.3, ripple: 2.3, light: .8, sweep: false, rain: true, flash: true },
  fog: { flow: .1, ripple: .25, light: .6, sweep: false, fog: true },
  snow: { flow: .3, ripple: .5, light: .9, sweep: false, snow: true },
};
// a WMO weather code as one of the skies above
export const skyOf = code => (code >= 95 ? 'storm' : code >= 71 && code <= 77 || code === 85 || code === 86 ? 'snow' : code >= 51 ? 'rain' : code === 45 || code === 48 ? 'fog' : code >= 2 ? 'cloudy' : 'clear');
// where a value sits between the bottom and the top of the strip, 0 to 1
const SCALES = {
  temp: v => { const lo = Math.min(...v), hi = Math.max(...v); return v.map(x => .12 + .88 * (x - lo) / Math.max(4, hi - lo)); },
  rain: v => v.map(x => Math.min(1, x / 100)),
  wind: v => { const top = Math.max(40, ...v); return v.map(x => Math.min(1, x / top)); },
};
const UNIT = { temp: '°', rain: '%', wind: '<small> km/h</small>' };
const rnd = k => { const x = Math.sin(k * 127.1) * 43758.5453; return x - Math.floor(x); };

export function createWeather(canvas, points) {
  const ctx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let dpr = 1, t = 0, flow = 0, last = 0, raf = 0, sky = SKIES.clear, wind = 8, wet = XS.map(() => false), empty = true;
  const cur = XS.map(() => LOW), want = XS.map(() => LOW);
  const labels = XS.map(() => { const d = document.createElement('div'); d.className = 'w-pt'; points.append(d); return d; });
  function size() { dpr = Math.min(3, (devicePixelRatio || 1) * Math.max(1, canvas.getBoundingClientRect().width / W)); canvas.width = W * dpr; canvas.height = H * dpr; }
  // a smooth line through the hours, with a low tail on each side
  function curve(x) {
    const px = [0, 150, ...XS, W], py = [103, 99, ...cur, cur[6] + 3];
    let i = 1; while (i < px.length - 2 && x > px[i + 1]) i++;
    if (x <= px[1]) i = 0;
    const p0 = py[Math.max(0, i - 1)], p1 = py[i], p2 = py[i + 1], p3 = py[Math.min(py.length - 1, i + 2)], u = (x - px[i]) / (px[i + 1] - px[i]);
    return .5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const lo = Math.max(...cur), hi = Math.min(...cur), live = !still;
    // the net flows to the right under a ridge that stays on the readings; the wind sets how fast
    const cell = W / COLS, drift = live ? flow % (cell * 2) : 0, sweep = live && sky.sweep ? ((t * .16) % 1.5) - .25 : -1;
    const flash = live && sky.flash ? Math.max(0, 1 - ((t % 5.3) / .16)) + .6 * Math.max(0, 1 - (((t + 4.9) % 5.3) / .1)) : 0;
    const X = [], Yc = [], heat = [], glow = [];
    for (let c = -2; c <= COLS; c++) {
      const x = Math.min(W, Math.max(0, c * cell + drift)), y = Math.min(curve(x), BASE - 1.5);
      X.push(x); Yc.push(y); heat.push(Math.max(0, Math.min(1, (lo + 6 - y) / Math.max(8, lo + 6 - hi))));
      glow.push(Math.min(1, Math.exp(-(((x / W - sweep) / .09) ** 2)) + flash));
    }
    const n = X.length - 1, rip = live ? sky.ripple : 0;
    const at = (c, r) => {
      const k = r / ROWS, body = BASE - Yc[c];
      const wave = Math.sin(X[c] * .034 - t * 1.5 * rip + r * .8) * .5 + Math.sin(X[c] * .071 + t * .9 * rip - r * 1.3) * .28;
      return Yc[c] + body * k + wave * Math.min(5.5, body * .16) * Math.sin(Math.PI * k);
    };
    ctx.lineWidth = .6; ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < n; c++) {
      const h = heat[c], g = glow[c], col = h > .55 ? mix(TAN, CREAM, (h - .55) / .45) : mix(RED, TAN, h / .55);
      ctx.strokeStyle = `rgba(${mix(col, CREAM, g * .5)},${(.38 + .3 * h + .3 * g) * sky.light})`; ctx.beginPath();
      for (let r = 0; r < ROWS; r++) {
        ctx.moveTo(X[c], at(c, r)); ctx.lineTo(X[c + 1], at(c + 1, r + 1)); ctx.moveTo(X[c + 1], at(c + 1, r)); ctx.lineTo(X[c], at(c, r + 1));
        if (r) { ctx.moveTo(X[c], at(c, r)); ctx.lineTo(X[c + 1], at(c + 1, r)); }
      }
      ctx.stroke();
      ctx.strokeStyle = `rgba(${mix(col, [255, 255, 255], Math.min(1, h * .8 + g))},${Math.min(1, (.75 + .25 * h) * sky.light + g)})`; ctx.lineWidth = .9 + h * .7 + g * 1.4;
      if (g > .15) { ctx.shadowColor = 'rgba(250,236,212,.9)'; ctx.shadowBlur = 8 * g * dpr; }
      ctx.beginPath(); ctx.moveTo(X[c], Yc[c]); ctx.lineTo(X[c + 1], Yc[c + 1]); ctx.stroke(); ctx.shadowBlur = 0; ctx.lineWidth = .6;
    }
    ctx.globalCompositeOperation = 'source-over';
    if (sky.fog) {                                               // fog: the mesh fades out from below
      const g = ctx.createLinearGradient(0, hi, 0, BASE); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.85)');
      ctx.fillStyle = g; ctx.fillRect(0, hi, W, BASE - hi + 2);
    }
    if (flash > 0) { ctx.fillStyle = `rgba(250,236,212,${.1 * flash})`; ctx.fillRect(150, 0, W - 150, H); }
    if (sky.rain && !empty) {                                    // fine streaks, only above the hours when it rains
      ctx.strokeStyle = 'rgba(241,231,211,.42)'; ctx.lineWidth = .7; ctx.beginPath();
      XS.forEach((x0, i) => {
        if (!wet[i]) return;
        for (let k = 0; k < 9; k++) {
          const x = x0 - 36 + rnd(i * 31 + k) * 72, floor = curve(x) - 5, fall = live ? t * (70 + 40 * rnd(k + 9)) : 0, y = 3 + ((rnd(k * 7 + i) * 90 + fall) % Math.max(10, floor - 3));
          if (y + 6 < floor) { ctx.moveTo(x, y); ctx.lineTo(x - 1.6, y + 6); }
        }
      });
      ctx.stroke();
    }
    if (sky.snow && !empty) {                                    // snow: slow dots drifting down
      ctx.fillStyle = 'rgba(250,236,212,.7)';
      for (let k = 0; k < 46; k++) {
        const x = 160 + ((rnd(k) * 620 + (live ? Math.sin(t * .6 + k) * 5 + t * 3 : 0)) % 620), floor = curve(x) - 3, y = 3 + ((rnd(k + 50) * 90 + (live ? t * (7 + 5 * rnd(k + 3)) : 0)) % Math.max(10, floor - 3));
        if (y < floor) ctx.fillRect(x, y, 1.2, 1.2);
      }
    }
    XS.forEach((x, i) => {
      const y = cur[i], top = y - 36;
      labels[i].style.left = x + 'px'; labels[i].style.top = top + 'px';
      if (empty) return;
      ctx.strokeStyle = 'rgba(241,231,211,.55)'; ctx.lineWidth = .8; ctx.setLineDash([1.5, 2.5]);
      ctx.beginPath(); ctx.moveTo(x, top + 25); ctx.lineTo(x, y - 3.5); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#000'; ctx.strokeStyle = y - hi < 14 ? '#fff' : 'rgba(255,170,150,.95)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; t += dt;
    flow += dt * Math.min(26, 3 + wind * .55) * sky.flow;
    for (let i = 0; i < cur.length; i++) cur[i] += (want[i] - cur[i]) * .09;
    draw();
  }
  function start() { cancelAnimationFrame(raf); if (still || document.hidden) { for (let i = 0; i < cur.length; i++) cur[i] = want[i]; draw(); return; } last = performance.now(); raf = requestAnimationFrame(frame); }
  document.addEventListener('visibilitychange', start); addEventListener('resize', () => { size(); draw(); });
  size(); start();
  return {
    // d: { hours: [7 hours of the day], temp, rain, wind: [7 values each], sky, wind now }, or null when there is no forecast; metric: which one lifts the line
    set(d, metric = 'temp') {
      empty = !d;
      if (d) {
        const f = SCALES[metric](d[metric]);
        f.forEach((v, i) => { want[i] = LOW - v * (LOW - HIGH); labels[i].innerHTML = `<div class="h">${String(d.hours[i]).padStart(2, '0')}h</div><div class="t">${d[metric][i]}${UNIT[metric]}</div>`; });
        sky = SKIES[d.sky] || SKIES.clear; wind = d.windNow ?? 8; wet = d.rain.map((r, i) => r >= 40 || ['rain', 'storm'].includes(d.skies?.[i]));
      } else { want.fill(LOW + 4); labels.forEach(l => { l.innerHTML = ''; }); sky = SKIES.fog; wind = 0; }
      if (still || document.hidden) start();
    },
    settle() { for (let i = 0; i < cur.length; i++) cur[i] = want[i]; draw(); },
  };
}
