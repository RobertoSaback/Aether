// Aether's layered prism: every note is a mesh that ripples like the sea.
// Three.js, isometric orthographic camera. The glow is drawn on a second (2D) canvas and blurred in CSS.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const ELEV = Math.asin(0.457);   // measured on the reference image: half-height / half-width of the rhombus
const AZIM = Math.PI / 4;

const VERT = /* glsl */`
  uniform float uTime, uPhase, uAmp, uHill, uMouseAmp;
  uniform vec2 uMouse;
  uniform float uHalf;
  varying float vH, vEdge;
  void main() {
    vec3 p = position;
    float t = uTime;
    float w = sin((p.x - p.z) * 0.058 - t * 0.85 + uPhase) * 0.46
            + sin((p.x + p.z) * 0.064 - t * 0.55 + uPhase * 1.7) * 0.36
            + sin(p.x * 0.088 - p.z * 0.027 - t * 1.25 + uPhase * 0.6) * 0.18;
    vEdge = step(uHalf - 0.5, max(abs(p.x), abs(p.z)));
    float r = length(p.xz);
    w += uHill * exp(-r * r / 9000.0);
    float d = distance(p.xz, uMouse);
    w += uMouseAmp * sin(d * 0.085 - t * 5.0) * exp(-d * d / 5200.0);
    p.y += w * uAmp;
    vH = w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

const FRAG = /* glsl */`
  uniform vec3 uColor, uBright;
  uniform float uAlpha, uGlow, uFill;
  varying float vH, vEdge;
  void main() {
    if (uFill > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, uAlpha > 0.0 ? 0.93 * min(1.0, uAlpha * 2.0) : 0.0); return; }
    vec3 c = min(vec3(1.0), uColor * (0.70 + 0.30 * vH) * (1.0 + 0.35 * vEdge));
    c = mix(c, uBright, uGlow);
    gl_FragColor = vec4(c, min(1.0, mix(uAlpha, 1.0, uGlow) * (1.0 + 1.0 * vEdge)));
  }`;

function gridGeometry(half, n) {
  const pts = [];
  const step = (2 * half) / n;
  for (let i = 0; i <= n; i++) {
    const a = -half + i * step;
    for (let j = 0; j < n; j++) {
      const b0 = -half + j * step, b1 = b0 + step;
      pts.push(a, 0, b0, a, 0, b1);   // lines along z
      pts.push(b0, 0, a, b1, 0, a);   // lines along x
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return g;
}

const srgb = hex => new THREE.Color(hex).convertLinearToSRGB(); // raw material: the colour goes out exactly as the hex says
const RAMP = [[0, '#d3231a'], [0.35, '#dc4733'], [0.6, '#e88a68'], [0.8, '#f0b48c'], [1, '#f3d2a8']];
function ramp(f) {
  for (let i = 1; i < RAMP.length; i++) {
    if (f <= RAMP[i][0]) {
      const [f0, c0] = RAMP[i - 1], [f1, c1] = RAMP[i];
      return srgb(c0).lerp(srgb(c1), (f - f0) / (f1 - f0));
    }
  }
  return srgb(RAMP[RAMP.length - 1][1]);
}

export function createPrism(opts) {
  const {
    canvas, glowCanvas, width, height, center,
    half = 150, tall = 472, layers: count = 24, grid = 46,
    amp = 7, alpha = 0.5, glowCanvas2 = null, spread = 12,
    pad = [16, 30], outer = true, weak = 0.16, strong = 0.62, hill = 1.5, frame = true, speed = 1,
  } = opts;
  const [cx, cy] = center;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: false });
  renderer.setClearColor(0x000000, 0);
  const glowCtx = glowCanvas ? glowCanvas.getContext('2d') : null;
  const haloCtx = glowCanvas2 ? glowCanvas2.getContext('2d') : null;

  const camera = new THREE.OrthographicCamera(-cx, width - cx, cy, cy - height, 1, 6000);
  const dir = new THREE.Vector3(Math.cos(ELEV) * Math.sin(AZIM), Math.sin(ELEV), Math.cos(ELEV) * Math.cos(AZIM));
  camera.position.copy(dir.multiplyScalar(3000));
  camera.lookAt(0, 0, 0);

  const scene = new THREE.Scene();
  const geo = gridGeometry(half, grid);
  const fillGeo = new THREE.PlaneGeometry(2 * half, 2 * half, grid, grid).rotateX(-Math.PI / 2);
  const bright = srgb('#ffe9d0');
  const state = { layers: [], selected: new Set(), hover: -1, mouse: null, time: 0, speaking: false, speak: 0 };

  function makeLayer(i, y) {
    const u = {
      uTime: { value: 0 }, uPhase: { value: i * 1.37 + 0.4 }, uAmp: { value: amp }, uHill: { value: 0 },
      uMouse: { value: new THREE.Vector2(9999, 9999) }, uMouseAmp: { value: 0 },
      uColor: { value: new THREE.Color() }, uBright: { value: bright }, uAlpha: { value: alpha }, uGlow: { value: 0 },
    };
    u.uHalf = { value: half }; u.uFill = { value: 0 };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false });
    const lines = new THREE.LineSegments(geo, mat);
    // the black sheet under the lines: each layer hides the ones behind it
    const fu = { ...u, uFill: { value: 1 } };
    const fill = new THREE.Mesh(fillGeo, new THREE.ShaderMaterial({ uniforms: fu, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, side: THREE.DoubleSide }));
    const mesh = new THREE.Group();
    mesh.add(fill, lines);
    fill.frustumCulled = lines.frustumCulled = false;
    fill.layers.enable(1);
    mesh.position.y = y;
    scene.add(mesh);
    return { mesh, lines, fill, u, y, targetY: y, glow: 0, appear: 1 };
  }

  const yOf = (i, n) => -tall / 2 + (n === 1 ? tall / 2 : (i * tall) / (n - 1));
  function restyle() {
    const n = state.layers.length;
    state.layers.forEach((L, i) => {
      L.targetY = yOf(i, n);
      L.u.uColor.value.copy(ramp(n === 1 ? 1 : i / (n - 1)));
      L.u.uHill.value = i === n - 1 ? hill : 0;
      L.fill.renderOrder = i * 2; L.lines.renderOrder = i * 2 + 1;
    });
  }
  for (let i = 0; i < count; i++) state.layers.push(makeLayer(i, yOf(i, count)));
  restyle();

  // the box: strong front edges, faint back edges, and the dotted outline outside
  if (frame) {
    const y0 = -tall / 2 - pad[0], y1 = tall / 2 + pad[1], h = half;
    const c = { front: [h, h], right: [h, -h], left: [-h, h], back: [-h, -h] };
    const seg = (a, ya, b, yb) => [a[0], ya, a[1], b[0], yb, b[1]];
    const strongSeg = [
      ...seg(c.front, y0, c.front, y1), ...seg(c.left, y0, c.left, y1), ...seg(c.right, y0, c.right, y1),
      ...seg(c.left, y1, c.front, y1), ...seg(c.front, y1, c.right, y1), ...seg(c.left, y1, c.back, y1), ...seg(c.back, y1, c.right, y1),
      ...seg(c.left, y0, c.front, y0), ...seg(c.front, y0, c.right, y0),
    ];
    const weakSeg = [...seg(c.back, y0, c.back, y1), ...seg(c.left, y0, c.back, y0), ...seg(c.back, y0, c.right, y0)];
    const line = (arr, opacity, dashed) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const m = dashed
        ? new THREE.LineDashedMaterial({ color: srgb('#e9dcc3'), transparent: true, opacity, dashSize: 2, gapSize: 4, depthTest: false })
        : new THREE.LineBasicMaterial({ color: srgb('#efe3cc'), transparent: true, opacity, depthTest: false });
      const l = new THREE.LineSegments(g, m);
      if (dashed) l.computeLineDistances();
      l.renderOrder = dashed ? -2 : 9999;
      l.frustumCulled = false;
      scene.add(l);
      return l;
    };
    line(weakSeg, weak);
    line(strongSeg, strong);
    if (outer) {
    const k = 1.1, o = { front: [h * k, h * k], right: [h * k, -h * k], left: [-h * k, h * k], back: [-h * k, -h * k] };
    const a0 = y0 - 26, a1 = y1 + 26;
    line([
      ...seg(o.left, a1, o.front, a1), ...seg(o.front, a1, o.right, a1), ...seg(o.left, a1, o.back, a1), ...seg(o.back, a1, o.right, a1),
      ...seg(o.left, a0, o.front, a0), ...seg(o.front, a0, o.right, a0),
      ...seg(o.left, a0, o.left, a1), ...seg(o.right, a0, o.right, a1),
    ], 0.3, true);
    }
  }

  function resize(scale = 1) {
    const dpr = Math.min(2.5, (window.devicePixelRatio || 1) * Math.max(1, scale));
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    for (const c of [glowCanvas, glowCanvas2]) if (c) { c.width = Math.round(width * dpr); c.height = Math.round(height * dpr); }
  }
  resize();

  // screen position (stage px) of a world point
  const v = new THREE.Vector3();
  function toScreen(x, y, z) {
    v.set(x, y, z).project(camera);
    return [(v.x + 1) / 2 * width, (1 - v.y) / 2 * height];
  }
  const W = half * Math.SQRT2, H = W * Math.sin(ELEV);          // half-width and half-height of the rhombus
  const anchor = (i, side = 'right') => {
    const L = state.layers[i]; if (!L) return null;
    return side === 'right' ? toScreen(half, L.mesh.position.y, -half) : toScreen(-half, L.mesh.position.y, half);
  };
  // the layer under the cursor: the topmost one whose rhombus contains the point
  function pick(px, py) {
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const [sx, sy] = toScreen(0, state.layers[i].mesh.position.y, 0);
      if (Math.abs(px - sx) / W + Math.abs(py - sy) / H <= 1) return i;
    }
    return -1;
  }
  // the point on the layer's plane under the cursor (inverse projection)
  function unproject(px, py, y) {
    const [sx, sy] = toScreen(0, y, 0);
    const a = (px - sx) / Math.SQRT1_2, b = (py - sy) / (Math.SQRT1_2 * Math.sin(ELEV));
    return [(a + b) / 2, (b - a) / 2];
  }

  let last = performance.now();
  function frameTick(now) {
    if (!canvas.isConnected) { raf = requestAnimationFrame(frameTick); return; }   // its screen is not on show
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    state.time += dt * speed;
    const k = 1 - Math.pow(0.001, dt);          // smoothing that does not depend on the frame rate
    state.speak += ((state.speaking ? 1 : 0) - state.speak) * k * 0.8;
    state.layers.forEach((L, i) => {
      const sel = state.selected.has(i);
      const target = sel ? 1 : (state.hover === i ? 0.42 : 0);
      L.glow += (target - L.glow) * k * 1.6;
      const breath = sel ? 0.9 + 0.1 * Math.sin(state.time * 1.6) : 1;
      // the agent speaking: a wave of light climbs the whole prism, underneath the glow of the lit layers
      const wave = state.speak * (0.2 + 0.16 * Math.sin(state.time * 3.4 - i * 0.6));
      L.u.uGlow.value = Math.max(L.glow * breath, wave) * L.appear;
      L.u.uAlpha.value = alpha * L.appear;
      L.u.uAmp.value = amp * (1 + 0.45 * L.glow);
      L.u.uTime.value = state.time;
      let open = 0;                                 // a lit layer makes room: the ones above rise, the ones below sink
      state.layers.forEach((S, j) => { if (j !== i && S.glow > 0.01) open += (i > j ? spread : -spread * 0.45) * S.glow; });
      open /= Math.max(1, state.selected.size * 0.6);   // with several layers lit, each opens less, so the prism still fits its box
      L.mesh.position.y += (L.targetY + open - L.mesh.position.y) * k;
      L.appear += (1 - L.appear) * k * 0.7;
      if (state.mouse) {
        const [mx, mz] = unproject(state.mouse[0], state.mouse[1], L.mesh.position.y);
        L.u.uMouse.value.set(mx, mz);
        const want = state.hover === i ? 0.55 : 0;
        L.u.uMouseAmp.value += (want - L.u.uMouseAmp.value) * k;
      } else L.u.uMouseAmp.value += (0 - L.u.uMouseAmp.value) * k;
      L.lines.layers.set(0);
      if (L.glow > 0.02 || state.speak > 0.02) L.lines.layers.enable(1);
    });
    if (glowCtx) {
      camera.layers.set(1);
      renderer.render(scene, camera);
      glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
      glowCtx.drawImage(renderer.domElement, 0, 0, glowCanvas.width, glowCanvas.height);
      if (haloCtx) {                                 // the wide reddish halo: the same image, tinted
        const w = glowCanvas2.width, h = glowCanvas2.height;
        haloCtx.globalCompositeOperation = 'source-over';
        haloCtx.clearRect(0, 0, w, h);
        haloCtx.drawImage(glowCanvas, 0, 0);
        haloCtx.globalCompositeOperation = 'multiply';
        haloCtx.fillStyle = '#ff5a3c'; haloCtx.fillRect(0, 0, w, h);
        haloCtx.globalCompositeOperation = 'destination-in';
        haloCtx.drawImage(glowCanvas, 0, 0);
      }
    }
    camera.layers.set(0);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frameTick);
  }
  let raf = requestAnimationFrame(frameTick);

  return {
    get count() { return state.layers.length; },
    get selected() { return [...state.selected]; },
    select(list) { state.selected = new Set([].concat(list).filter(i => i >= 0 && i < state.layers.length)); },
    hover(i) { state.hover = i; },
    speak(on) { state.speaking = !!on; },
    pointer(px, py) { state.mouse = px == null ? null : [px, py]; return px == null ? -1 : pick(px, py); },
    pick, anchor, toScreen, resize,
    // where the cursor is on the prism: the layer and the (x, z) point on it, from -1 to 1
    locate(px, py) {
      const i = pick(px, py); if (i < 0) return null;
      const [x, z] = unproject(px, py, state.layers[i].mesh.position.y);
      return { i, x: x / half, z: z / half };
    },
    addLayer() {
      const n = state.layers.length;
      const L = makeLayer(n, tall / 2 + 70);
      L.appear = 0;
      state.layers.push(L);
      restyle();
      return n;
    },
    // sets the number of layers in one go (the vault changed); the existing ones stay where they are
    setCount(n) {
      n = Math.max(1, n);
      while (state.layers.length > n) {
        const L = state.layers.pop();
        scene.remove(L.mesh); L.lines.material.dispose(); L.fill.material.dispose();
      }
      while (state.layers.length < n) { const L = makeLayer(state.layers.length, tall / 2 + 70); L.appear = 0; state.layers.push(L); }
      state.selected = new Set([...state.selected].filter(i => i < n));
      if (state.hover >= n) state.hover = -1;
      restyle();
    },
    stop() { cancelAnimationFrame(raf); },
  };
}
