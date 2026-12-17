/* ===== PIXEL DRIFT =====
   three.js (low-res render => pixel look), one canvas split into per-player viewports.
   Physics runs on a 2D plane (x, y); in 3D that plane is x / z. 1 unit = 10 cm. */
'use strict';

/* ---------- CONFIG ---------- */
const TAU = Math.PI * 2, ORD = ['1st', '2nd', '3rd'];
const STEP = 12, W = 130, HALF = W / 2, WALL = HALF + 45, SC = 1.5;   // road sample spacing, road width, barrier distance, map scale
const VMAX = 340, ACC = 380, BRAKE = 760, COAST = 0.5, TURN = 2.8, CAR_R = 17;
const BOOST_MULT = 1.5, BOOST_DRAIN = 34, BOOST_REGEN = 7, PAD_GAIN = 40;
const FEEL = { arcade: { grip: 11, slide: 200 }, real: { grip: 6.5, slide: 120 } };
const PIX = { chunky: 4, normal: 3, fine: 2 };            // screen pixels per rendered pixel
const TIMES = { day: { sky: 0x8fb8e0, sun: 0xfff4dc, si: 0.85, hi: 0.8 }, dusk: { sky: 0xd9966a, sun: 0xffb070, si: 0.7, hi: 0.55 } };

const PLAYERS = [
  { name: 'P1 Red',   color: 0xc1272d, css: '#d6393f', keys: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], boost: ['KeyQ', 'KeyE'], hand: ['Space'], cam: ['KeyC'] }, lbl: ['W', 'S', 'A / D', 'Q or E', 'Space', 'C'] },
  { name: 'P2 Blue',  color: 0x1f56a8, css: '#4b87e0', keys: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], boost: ['ShiftRight'], hand: ['ControlRight'], cam: ['Slash'] }, lbl: ['Up', 'Down', 'Left / Right', 'Right Shift', 'R-Ctrl', '/'] }
];

// Maps: control points (smoothed into a closed loop), pads as fractions of the lap
const MAPS = [
  { name: 'Oval', env: 'grass', tag: 'Grass | Easy', w: 1800, h: 1100, pads: [.12, .37, .62, .87],
    pts: [[500,250],[900,230],[1300,250],[1600,400],[1600,700],[1300,850],[900,870],[500,850],[200,700],[200,400]] },
  { name: 'Chicane', env: 'grass', tag: 'Grass | Medium', w: 1800, h: 1100, pads: [.1, .35, .6, .85],
    pts: [[450,250],[800,220],[1100,300],[1400,200],[1650,350],[1600,650],[1350,800],[1000,700],[750,820],[450,850],[200,650],[200,400]] },
  { name: 'Figure 8', env: 'grass', tag: 'Grass | Crossing', w: 1800, h: 1100, pads: [.08, .3, .58, .8],       // the two halves cross in the middle
    pts: Array.from({ length: 20 }, (_, i) => { const t = 1.15 + i * TAU / 20; return [900 + 680 * Math.cos(t), 560 + 860 * Math.sin(t) * Math.cos(t)]; }) },
  { name: 'Alpine', env: 'snow', tag: 'Snow | Slippery', w: 1800, h: 1100, pads: [.1, .33, .58, .84],
    pts: [[450,220],[850,200],[1200,300],[1500,230],[1650,420],[1450,560],[1550,780],[1300,880],[1000,760],[800,900],[500,860],[250,700],[330,480],[220,330]] },
  { name: 'Dune Run', env: 'desert', tag: 'Desert | Fast', w: 1800, h: 1100, pads: [.09, .3, .55, .82],
    pts: [[350,260],[800,230],[1250,260],[1600,330],[1700,520],[1550,640],[1250,560],[950,650],[1100,820],[800,900],[450,850],[250,680],[250,440]] },
  { name: 'Chill Valley', env: 'chill', tag: 'Autumn | Relaxed', w: 1800, h: 1100, pads: [.12, .4, .65, .88],
    pts: [[400,300],[900,260],[1400,320],[1650,520],[1450,720],[1000,640],[650,780],[300,700],[200,500]] }
];

// Look of each world: sky/fog, ground and road colours, kerb + barrier colours, trees, how slippery the road is
const ENVS = {
  grass:  { sky: 0x8fb8e0, hg: 0x4a5a3a, fog: [500, 2600], gnd: [72, 108, 54], road: [68, 70, 74], kerb: ['#c8322e', '#eee'], wall: ['#b8302c', '#d8d8d2'], tree: 'pine', grip: 1, thumb: ['#1f3a28', '#ece8dc'], leaf: r => [.12 + r() * .08, .3 + r() * .14, .12 + r() * .06] },
  snow:   { sky: 0xbcd0e0, hg: 0x9aa7b5, fog: [300, 1700], gnd: [226, 232, 240], road: [84, 88, 98], kerb: ['#2f6fb5', '#eef3f8'], wall: ['#2f6fb5', '#e8f0f8'], tree: 'pine', grip: 0.6, thumb: ['#8aa0b8', '#f4f7fa'], leaf: r => [.78 + r() * .14, .88 + r() * .08, .85 + r() * .1] },
  desert: { sky: 0xe9c28a, hg: 0x8a6a3a, fog: [500, 2400], gnd: [214, 176, 110], road: [92, 84, 78], kerb: ['#c8322e', '#eee'], wall: ['#c28a3a', '#e6d3a8'], tree: 'cactus', grip: 0.92, thumb: ['#9a7a45', '#f3e6c8'], leaf: r => [.2 + r() * .1, .45 + r() * .12, .2 + r() * .08] },
  chill:  { sky: 0xf2b8a0, hg: 0x6a5a3a, fog: [400, 2200], gnd: [128, 118, 62], road: [74, 70, 78], kerb: ['#d98c3a', '#f4ecd8'], wall: ['#7a4a8a', '#e8dcc8'], tree: 'round', grip: 1, thumb: ['#6b5a2e', '#f0c987'],
            leaf: r => { const p = [[.85, .45, .1], [.92, .68, .15], [.72, .25, .1], [.55, .3, .12]][Math.floor(r() * 4)]; return p.map(v => v * (.9 + r() * .2)); } }
};
const TREES = {   // crown/trunk shapes; cy/ty = heights, ox = sideways offset of the crown (cactus arm)
  pine:   { crown: () => new THREE.ConeGeometry(15, 42, 6), cy: 30, trunk: () => new THREE.CylinderGeometry(2.5, 3, 14, 5), ty: 7, ox: 0, tcol: 0x5a3f28 },
  round:  { crown: () => new THREE.IcosahedronGeometry(17, 0), cy: 27, trunk: () => new THREE.CylinderGeometry(2.5, 3, 14, 5), ty: 7, ox: 0, tcol: 0x5a3f28 },
  cactus: { crown: () => new THREE.CylinderGeometry(2.6, 2.6, 16, 6), cy: 25, trunk: () => new THREE.CylinderGeometry(4, 4.5, 34, 6), ty: 17, ox: 7, tcol: 0x3c7a3a }
};
// Car models: top speed, acceleration, grip, off-road speed factor; st = stars shown in the garage (speed, accel, grip)
const MODELS = [
  { name: 'Hatchback', spd: 1, acc: 1, grip: 1, off: 0.4, st: [3, 3, 3], note: 'Balanced all-rounder' },
  { name: 'Muscle', spd: 1.1, acc: 1.05, grip: 0.85, off: 0.4, st: [5, 4, 2], note: 'Fastest, but it slides' },
  { name: 'Rally', spd: 0.96, acc: 1, grip: 1.15, off: 0.6, st: [3, 3, 5], note: 'Grippy, copes with grass' },
  { name: 'Sports', spd: 1.05, acc: 1.12, grip: 1.05, off: 0.35, st: [4, 5, 4], note: 'Quick off the line' }
];

const cfg = { map: 0, players: 2, laps: 3, view: 'cockpit', time: 'day', feel: 'real', px: 'normal', snd: true };
const SET = [
  { k: 'map', label: 'Map', o: MAPS.map((m, i) => [m.name, i]) },
  { k: 'laps', label: 'Laps', o: [['1', 1], ['3', 3], ['5', 5]] },
  { k: 'view', label: 'Camera', o: [['Cockpit', 'cockpit'], ['Chase', 'chase']] },
  { k: 'time', label: 'Time', o: [['Day', 'day'], ['Dusk', 'dusk']] },
  { k: 'feel', label: 'Handling', o: [['Arcade', 'arcade'], ['Realistic', 'real']] },
  { k: 'px', label: 'Pixels', o: [['Chunky', 'chunky'], ['Normal', 'normal'], ['Fine', 'fine']] },
  { k: 'snd', label: 'Sound', o: [['On', true], ['Off', false]] }
];

/* ---------- HELPERS / STATE ---------- */
const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angd = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };
let state = 'menu';                 // menu | starting | countdown | race | done
let M, road = [], N = 0, near = [], active = [], vps = [], cdTok = 0, mini = null;

/* ---------- THREE.JS SETUP ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false });
renderer.setPixelRatio(1); renderer.setScissorTest(true);
const scene = new THREE.Scene(), world = new THREE.Group(); scene.add(world);
const hemi = new THREE.HemisphereLight(0xffffff, 0x4a5a3a, 0.8), sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(500, 900, 300); scene.add(hemi, sun);

// Procedural pixel textures (no image files)
const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
function tex(w, h, fn, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); return t;
}
const noise = (b, v) => (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.round((rnd() - .5) * v); g.fillStyle = `rgb(${b[0] + d},${b[1] + d},${b[2] + d})`; g.fillRect(x, y, 1, 1); } };
const T = {
  ground: b => tex(32, 32, noise(b, 30), 125, 125),
  asphalt: b => tex(32, 32, noise(b, 14)),
  kerb: (a, b) => tex(2, 2, g => { g.fillStyle = a; g.fillRect(0, 0, 2, 1); g.fillStyle = b; g.fillRect(0, 1, 2, 1); }),
  dash: () => tex(1, 2, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); }),
  wall: (a, b) => tex(4, 4, g => { g.fillStyle = a; g.fillRect(0, 0, 4, 2); g.fillStyle = b; g.fillRect(0, 2, 4, 2); }),
  pad: () => tex(8, 8, g => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ((x + y) >> 2) & 1 ? '#f2b134' : '#2a2200'; g.fillRect(x, y, 1, 1); } }),
  check: (rx, ry) => tex(2, 2, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); g.fillStyle = '#111'; g.fillRect(0, 0, 1, 1); g.fillRect(1, 1, 1, 1); }, rx, ry)
};

/* ---------- ROAD (centre line from a Catmull-Rom spline) ---------- */
function buildRoad(pts) {
  const raw = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let s = 0; s < 20; s++) {
      const t = s / 20, t2 = t * t, t3 = t2 * t;
      raw.push([0, 1].map(k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  const m = raw.length, cum = [0]; let L = 0;
  for (let i = 1; i <= m; i++) { const a = raw[i - 1], b = raw[i % m]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(L); }
  const cnt = Math.round(L / STEP), out = []; let j = 0;
  for (let i = 0; i < cnt; i++) {
    const d = i * L / cnt; while (cum[j + 1] < d) j++;
    const a = raw[j], b = raw[(j + 1) % m], f = (d - cum[j]) / (cum[j + 1] - cum[j]);
    out.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  out.forEach((p, i) => { const a = out[(i + cnt - 1) % cnt], b = out[(i + 1) % cnt], l = Math.hypot(b.x - a.x, b.y - a.y); p.tx = (b.x - a.x) / l; p.ty = (b.y - a.y) / l; });
  return out;
}
const padPos = () => M.pads.map(f => road[Math.floor(f * N)]);

// A ribbon along the road between two lateral offsets / heights. `skip` hides parts (where roads cross).
function strip(o1, y1, o2, y2, t, rep, mat, skip) {
  const P = [], U = [], I = [];
  for (let i = 0; i <= N; i++) {
    const p = road[i % N], nx = -p.ty, nz = p.tx, v = i * STEP / rep;
    P.push(p.x + nx * o1, y1, p.y + nz * o1, p.x + nx * o2, y2, p.y + nz * o2); U.push(0, v, 1, v);
    if (i < N && !(skip && (skip[i] || skip[(i + 1) % N]))) { const k = i * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide, ...mat })); world.add(m); return m;
}

function buildWorld() {
  while (world.children.length) { const o = world.children.pop(); o.traverse(n => n.geometry && n.geometry.dispose()); }
  // Where does the track pass close to another part of itself? (figure-eight crossing) -> no walls/kerbs there
  near = road.map((p, i) => road.some((q, j) => { const d = Math.abs(i - j); return Math.min(d, N - d) > 60 && Math.hypot(p.x - q.x, p.y - q.y) < WALL + HALF + 12; }));
  const env = ENVS[M.env];
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshLambertMaterial({ map: T.ground(env.gnd) }));
  gnd.rotation.x = -Math.PI / 2; gnd.position.set(M.w / 2, 0, M.h / 2); world.add(gnd);
  const po = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  strip(-HALF, 0.4, HALF, 0.4, T.asphalt(env.road), W, po);
  strip(HALF, 0.9, HALF + 8, 0.9, T.kerb(...env.kerb), 28, po, near); strip(-HALF - 8, 0.9, -HALF, 0.9, T.kerb(...env.kerb), 28, po, near);
  strip(-1.2, 0.9, 1.2, 0.9, T.dash(), 40, { transparent: true, alphaTest: 0.5, ...po }, near);
  strip(WALL, 0, WALL, 9, T.wall(...env.wall), 24, {}, near); strip(-WALL, 0, -WALL, 9, T.wall(...env.wall), 24, {}, near);
  // boost pads
  padPos().forEach(p => { const m = new THREE.Mesh(new THREE.BoxGeometry(50, 0.5, 60), new THREE.MeshLambertMaterial({ map: T.pad() })); m.position.set(p.x, 0.8, p.y); m.rotation.y = -Math.atan2(p.ty, p.tx); world.add(m); });
  // start line + gantry
  const s = road[0], a0 = Math.atan2(s.ty, s.tx), gr = new THREE.Group();
  gr.position.set(s.x, 0, s.y); gr.rotation.y = -a0;
  const line = new THREE.Mesh(new THREE.BoxGeometry(8, 0.5, W), new THREE.MeshLambertMaterial({ map: T.check(1, 14) })); line.position.y = 0.8; gr.add(line);
  const post = new THREE.BoxGeometry(5, 46, 5), pm = new THREE.MeshLambertMaterial({ color: 0x777b82 });
  [-1, 1].forEach(k => { const p = new THREE.Mesh(post, pm); p.position.set(0, 23, k * (HALF + 12)); gr.add(p); });
  const beam = new THREE.Mesh(new THREE.BoxGeometry(7, 9, W + 30), new THREE.MeshLambertMaterial({ map: T.check(1, 16) })); beam.position.y = 46; gr.add(beam);
  world.add(gr);
  // scenery (instanced), kept away from the road: pines, autumn trees or cacti depending on the map
  const tt = TREES[env.tree];
  const crown = new THREE.InstancedMesh(tt.crown(), new THREE.MeshLambertMaterial({ flatShading: true }), 260);
  const trunk = new THREE.InstancedMesh(tt.trunk(), new THREE.MeshLambertMaterial({ color: tt.tcol }), 260);
  const d = new THREE.Object3D(), col = new THREE.Color(); let n = 0;
  for (let tries = 0; tries < 900 && n < 260; tries++) {
    const x = -500 + rnd() * (M.w + 1000), z = -500 + rnd() * (M.h + 1000);
    if (road.some(p => Math.hypot(p.x - x, p.y - z) < WALL + 55)) continue;
    const sc = 0.7 + rnd() * 0.9;
    d.position.set(x, tt.ty * sc, z); d.scale.setScalar(sc); d.updateMatrix(); trunk.setMatrixAt(n, d.matrix);
    d.position.set(x + tt.ox * sc, tt.cy * sc, z); d.updateMatrix(); crown.setMatrixAt(n, d.matrix);
    crown.setColorAt(n, col.setRGB(...env.leaf(rnd))); n++;
  }
  crown.count = trunk.count = n; world.add(trunk, crown);
  // minimap base image
  mini = document.createElement('canvas'); mini.width = mini.height = 84;
  const g = mini.getContext('2d'), k = 78 / Math.max(M.w, M.h); g.strokeStyle = '#8d9097'; g.lineWidth = 4; g.beginPath();
  road.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](3 + p.x * k, 3 + p.y * k)); g.closePath(); g.stroke(); mini.k = k;
}

function applyTime() {
  const e = ENVS[M.env], t = TIMES[cfg.time], c = new THREE.Color(e.sky);
  if (cfg.time === 'dusk') c.lerp(new THREE.Color(0xd9966a), 0.55);
  scene.background = c; scene.fog = new THREE.Fog(c, e.fog[0], e.fog[1]);
  sun.color.setHex(t.sun); sun.intensity = t.si; hemi.color.copy(c); hemi.groundColor.setHex(e.hg); hemi.intensity = t.hi;
}

/* ---------- CARS (3D models built from boxes) ---------- */
function makeCar(color, k = 0) {
  const g = new THREE.Group(); g.rotation.order = 'YXZ';                 // roll about the car's own forward axis
  const L = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), B = (a, b, c) => new THREE.BoxGeometry(a, b, c);
  const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const body = L(color), glass = L(0x1c2630), trim = L(0xe8e4d8), dark = L(0x15161a);
  // per model: length, body height, width, cabin length, cabin x, cabin height, wheel radius, wheel x
  const [len, bh, wd, cl, cx, ch, wr, wx] = [[44, 7, 20, 22, -5, 6, 5, 14], [52, 7, 22, 18, -8, 5.5, 5.5, 17], [42, 8.5, 20, 20, -3, 7, 6, 13.5], [50, 5, 23, 14, -3, 4.5, 5, 16]][k];
  const by = wr - 1.5 + bh / 2, top = by + bh / 2;
  add(B(len, bh, wd), body, 0, by, 0);
  add(B(cl, ch, wd - 3), glass, cx, top + ch / 2, 0);                    // glass cabin
  add(B(cl - 4, 1.2, wd - 3.5), body, cx, top + ch + 0.6, 0);            // roof
  const wg = new THREE.CylinderGeometry(wr, wr, 4.5, 10), wm = L(0x111111);
  [[-wx, -1], [-wx, 1], [wx, -1], [wx, 1]].forEach(([x, s]) => add(wg, wm, x, wr, s * (wd / 2 + 0.5)).rotation.x = Math.PI / 2);
  const tail = new THREE.MeshBasicMaterial({ color: 0x6a1010 }), head = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  [-1, 1].forEach(s => { add(B(1, 2.4, 5), tail, -len / 2, by + 1, s * (wd / 2 - 3.5)); add(B(1, 2, 4), head, len / 2, by + 1, s * (wd / 2 - 3.5)); });
  if (k > 0) add(B(len * 0.9, 0.3, 4), trim, 0, top + 0.2, 0);          // racing stripe
  if (k === 1) {                                                         // muscle: hood scoop + spoiler
    add(B(10, 2.5, 8), dark, len / 2 - 12, top + 1.2, 0);
    [-1, 1].forEach(s => add(B(2, 4, 2), dark, -len / 2 + 2, top + 2, s * (wd / 2 - 3))); add(B(6, 1, wd), body, -len / 2 + 1, top + 4.5, 0);
  }
  if (k === 2) {                                                         // rally: roof lights + scoop
    for (let i = -1; i <= 1; i++) add(B(3, 2, 3), L(0xffd34d), cx + cl / 2 - 3, top + ch + 2, i * 5);
    add(B(8, 2, 8), dark, cx - 2, top + ch + 2, 0);
  }
  if (k === 3) {                                                         // sports: splitter + rear wing
    add(B(5, 1, wd + 3), dark, len / 2 - 1, wr - 3.5, 0);
    [-1, 1].forEach(s => add(B(2, 6, 2), dark, -len / 2 + 3, top + 3, s * (wd / 2 - 4))); add(B(9, 1, wd + 2), body, -len / 2 + 3, top + 6.5, 0);
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(len + 8, wd + 8), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35 }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.7; g.add(sh);
  g.userData.tail = tail; return g;
}
const cars = PLAYERS.map(p => { const c = { ...p, model: 0, mesh: makeCar(p.color, 0) }; scene.add(c.mesh); return c; });
function setModel(c, k) { scene.remove(c.mesh); c.model = k; c.mesh = makeCar(c.color, k); scene.add(c.mesh); }

/* ---------- SCENE REBUILD (map / players / camera mode changed) ---------- */
function rebuild() {
  document.body.classList.toggle('inrace', state !== 'menu');
  M = { ...MAPS[cfg.map] }; M.w *= SC; M.h *= SC; M.pts = M.pts.map(p => [p[0] * SC, p[1] * SC]);
  road = buildRoad(M.pts); N = road.length; buildWorld(); applyTime();
  active = cars.filter((c, i) => i < cfg.players);
  cars.forEach(c => c.mesh.visible = active.includes(c));
  const views = $('#views'); views.innerHTML = ''; vps = [];
  const n = state === 'menu' ? 1 : active.length;
  for (let i = 0; i < n; i++) {
    const p = state === 'menu' ? null : active[i], el = document.createElement('div');
    el.className = 'vp'; el.style.cssText = `left:${i / n * 100}%;width:${100 / n}%`;
    if (p) {
      el.style.setProperty('--c', p.css);
      el.innerHTML = `<div class="vig"></div><div class="dash"><div class="wheel"><i></i></div></div><div class="card"><span class="nm">${p.name}</span><span class="pos">1st</span><div class="lap"></div></div><div class="spd"><b>0</b>km/h</div><div class="bar"><i></i></div><div class="keyhint"><b>${p.name}</b><br>Gas ${p.lbl[0]} | Brake ${p.lbl[1]} | Steer ${p.lbl[2]}<br>Boost ${p.lbl[3]} | Hand brake ${p.lbl[4]} | Camera ${p.lbl[5]}</div><canvas class="mini" width="84" height="84"></canvas>`;
    }
    views.appendChild(el);
    const q = s => el.querySelector(s);
    vps.push({ i, n, el, p, cam: new THREE.PerspectiveCamera(70, 1, 2, 4000), mode: cfg.view, yaw: 0, fx: { kick: 0 },
      vig: q('.vig'), dash: q('.dash'), wheel: q('.wheel'), card: q('.card'), pos: q('.pos'), lap: q('.lap'), spd: q('.spd b'), bar: q('.bar i'), mc: q('.mini') });
  }
  resize(); resetRace();
}
function resize() {
  const ps = PIX[cfg.px];
  renderer.setSize(Math.ceil(innerWidth / ps), Math.ceil(innerHeight / ps), false);
  vps.forEach(v => { v.cam.aspect = (innerWidth / v.n) / innerHeight; v.cam.updateProjectionMatrix(); });
}
addEventListener('resize', resize);

// Cars line up abreast just behind the start line
function resetRace() {
  const idx0 = N - 4, p = road[idx0], nx = -p.ty, ny = p.tx;
  active.forEach((c, i) => {
    const off = (i - (active.length - 1) / 2) * 44;
    c.x = p.x + nx * off; c.y = p.y + ny * off; c.a = Math.atan2(p.ty, p.tx);
    c.vx = c.vy = 0; c.st = 0; c.roll = 0; c.boost = 100; c.boosting = false; c.br = false; c.off = false;
    c.idx = idx0; c.prog = idx0 - N; c.laps = 0; c.hit = padPos().map(() => false);
  });
  vps.forEach(v => { if (v.p) { v.yaw = v.p.a; v.mode = cfg.view; } });
}

/* ---------- INPUT ---------- */
const keys = {};
const GAME_KEYS = new Set(PLAYERS.flatMap(p => Object.values(p.keys).flat()));
addEventListener('keydown', e => {
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Enter' && state === 'done') { e.preventDefault(); playAgain(); }
  if (e.code === 'Escape') {
    if (state === 'race') pauseGame(); else if (state === 'paused') resumeGame();
    else if (state === 'menu') show('main'); else if (state !== 'starting') toMenu();
  }
  navKeys(e);
  if (!e.repeat && state === 'race') vps.forEach(v => { if (v.p && v.p.keys.cam.includes(e.code)) {
    v.mode = v.mode === 'cockpit' ? 'chase' : 'cockpit';
    anime.remove(v.el); anime({ targets: v.el, opacity: [0.2, 1], duration: 300, easing: 'easeOutQuad' }); } });   // camera toggle
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* ---------- PHYSICS ---------- */
function step(c, dt) {
  const held = n => c.keys[n].some(k => keys[k]), fl = FEEL[cfg.feel], mo = MODELS[c.model], gk = ENVS[M.env].grip * mo.grip;   // gk: surface x car grip
  const hx = Math.cos(c.a), hy = Math.sin(c.a), hand = held('hand');
  let f = c.vx * hx + c.vy * hy;                                         // forward speed

  let gi = 0, gd = 1e12;                                                 // nearest road sample = distance from centre line
  for (let i = 0; i < N; i++) { const q = road[i], d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2; if (d < gd) { gd = d; gi = i; } }
  const dist = Math.sqrt(gd), onRoad = dist <= HALF + 8; c.off = !onRoad;

  const boosting = !!held('boost') && c.boost > 0;                       // boost drains while held, refills only when released
  if (boosting) { c.boost = Math.max(0, c.boost - BOOST_DRAIN * dt); if (!c.boosting) pulse(c); }
  else if (!held('boost')) c.boost = Math.min(100, c.boost + BOOST_REGEN * dt);
  c.boosting = boosting;

  const vmax = VMAX * mo.spd * (boosting ? BOOST_MULT : 1) * (onRoad ? 1 : mo.off), power = ACC * mo.acc * (boosting ? BOOST_MULT : 1);
  let acc = (held('up') || boosting) ? power * (1 - f / vmax) : (f > vmax ? power * (1 - f / vmax) : 0);
  c.br = !!held('down') && f > 15;
  if (held('down')) acc = f > 15 ? -BRAKE : -ACC * 0.45 * (1 + f / 110);
  if (hand && f > 0) acc -= 180;
  c.vx += hx * acc * dt; c.vy += hy * acc * dt;
  const coast = Math.exp(-COAST * dt); c.vx *= coast; c.vy *= coast;

  const nx = -hy, ny = hx, vl = c.vx * nx + c.vy * ny;                   // tyres: bleed sideways speed; hand brake / big slip = less grip
  const g = Math.min(1, fl.grip * gk * (Math.abs(vl) > fl.slide * gk ? 0.5 : 1) * (hand ? 0.2 : 1) * dt);
  c.vx -= nx * vl * g; c.vy -= ny * vl * g;

  c.st += ((held('right') ? 1 : 0) - (held('left') ? 1 : 0) - c.st) * Math.min(1, 9 * dt);   // smoothed steering
  f = c.vx * hx + c.vy * hy;
  c.a += c.st * TURN * (hand ? 1.35 : 1) * clamp(f / 80, -1, 1) / (1 + (f / 380) ** 2) * dt;
  c.roll += (-c.st * clamp(f / 300, 0, 1) * 0.1 - c.roll) * Math.min(1, 6 * dt);

  c.x += c.vx * dt; c.y += c.vy * dt;

  if (dist > WALL) {                                                     // barrier: push back and bounce
    const p = road[gi], bx = (c.x - p.x) / dist, by = (c.y - p.y) / dist;
    c.x = p.x + bx * WALL; c.y = p.y + by * WALL;
    const vn = c.vx * bx + c.vy * by;
    if (vn > 0) { c.vx -= 1.3 * vn * bx; c.vy -= 1.3 * vn * by; c.vx *= 0.85; c.vy *= 0.85; if (vn > 140) shake(c, vn); }
  }
  padPos().forEach((p, i) => {                                           // boost pads, once per touch
    const hit = Math.hypot(c.x - p.x, c.y - p.y) < 36;
    if (hit && !c.hit[i]) { c.boost = Math.min(100, c.boost + PAD_GAIN); pulse(c, true); }
    c.hit[i] = hit;
  });

  let bi = c.idx, bd = 1e12;                                             // lap progress: nearest sample near the last one
  for (let k = -25; k <= 25; k++) { const j = (c.idx + k + N) % N, q = road[j], d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2; if (d < bd) { bd = d; bi = j; } }
  let di = bi - c.idx; if (di > N / 2) di -= N; if (di < -N / 2) di += N;
  c.prog += di; c.idx = bi;
  const laps = Math.max(0, Math.floor(c.prog / N));
  if (laps > c.laps) { c.laps = laps; laps >= cfg.laps ? finishRace(c) : lapDone(c); }
}

function collide() {                                                     // bump: separate, then trade momentum along the contact normal
  for (let i = 0; i < active.length; i++) for (let k = i + 1; k < active.length; k++) {
    const a = active[i], b = active[k], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
    if (d >= CAR_R * 2 || d === 0) continue;
    const nx = dx / d, ny = dy / d, push = (CAR_R * 2 - d) / 2;
    a.x += nx * push; a.y += ny * push; b.x -= nx * push; b.y -= ny * push;
    const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (vn < 0) { const j = -1.6 * vn / 2; a.vx += nx * j; a.vy += ny * j; b.vx -= nx * j; b.vy -= ny * j; if (vn < -120) { shake(a, -vn); shake(b, -vn); } }
  }
}

/* ---------- CAMERAS, HUD, RENDER ---------- */
function updateView(v, dt) {
  const c = v.p, cam = v.cam;
  if (!c) {                                                              // menu: slow orbit over the track
    const t = performance.now() / 9000;
    cam.position.set(M.w / 2 + Math.cos(t) * 1300, 520, M.h / 2 + Math.sin(t) * 950); cam.lookAt(M.w / 2, 0, M.h / 2); cam.fov = 60; cam.updateProjectionMatrix(); return;
  }
  const sp = Math.hypot(c.vx, c.vy), fr = sp / VMAX, cp = v.mode === 'cockpit';
  v.yaw = cp ? c.a : v.yaw + angd(c.a, v.yaw) * Math.min(1, 4 * dt);     // cockpit is rigid; chase cam lags a little
  const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw), shake = (c.off ? 1 : 0.2) * fr * (Math.random() - 0.5) * 1.4;
  if (cp) { cam.position.set(c.x + cs * 3, 11.5 + shake, c.y + sn * 3); cam.lookAt(c.x + cs * 120, 10.5, c.y + sn * 120); }
  else { cam.position.set(c.x - cs * 74, 28 + shake, c.y - sn * 74); cam.lookAt(c.x + cs * 40, 8, c.y + sn * 40); }
  cam.rotateZ(-c.st * 0.04 * fr);                                        // lean into the corner
  cam.fov = (cp ? 72 : 64) + fr * 8 + v.fx.kick; cam.updateProjectionMatrix();
  v.dash.classList.toggle('off', !cp);
  v.wheel.style.transform = `rotate(${c.st * 85}deg)`;
  v.spd.textContent = Math.round(sp * 0.36);
  v.bar.style.width = c.boost + '%';
  const g = v.mc.getContext('2d'); g.clearRect(0, 0, 84, 84); g.drawImage(mini, 0, 0);   // minimap with every car
  active.forEach(o => { g.fillStyle = o.css; g.fillRect(Math.round(3 + o.x * mini.k) - 3, Math.round(3 + o.y * mini.k) - 3, o === c ? 7 : 5, o === c ? 7 : 5); });
}

function render() {
  const bw = renderer.domElement.width, bh = renderer.domElement.height;
  vps.forEach(v => {
    const x = v.i / v.n * bw, w = bw / v.n;
    renderer.setViewport(x, 0, w, bh); renderer.setScissor(x, 0, w, bh);
    if (v.p) v.p.mesh.visible = v.mode === 'chase';                      // hide your own car in the cockpit
    renderer.render(scene, v.cam);
  });
  active.forEach(c => c.mesh.visible = true);
  renderGarage(bw, bh);
}

function updateHud() {
  const order = [...active].sort((a, b) => b.prog - a.prog);
  vps.forEach(v => { if (v.p) { const t = ORD[order.indexOf(v.p)]; if (v.pos.textContent !== t) { v.pos.textContent = t; anime.remove(v.pos); anime({ targets: v.pos, scale: [1.8, 1], duration: 450, easing: 'easeOutBack' }); } v.lap.textContent = `LAP ${Math.min(cfg.laps, v.p.laps + 1)}/${cfg.laps}`; } });
}

/* ---------- SOUND (simple engine tone per car, filtered saw wave) ---------- */
let ac = null;
function startAudio() {
  if (ac) { ac.resume(); return; } if (!cfg.snd) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  cars.forEach(c => {
    const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; f.frequency.value = 500; g.gain.value = 0; o.connect(f); f.connect(g); g.connect(ac.destination); o.start(); c.snd = { o, g };
  });
}
function audio() {
  if (!ac) return;
  cars.forEach(c => { const on = cfg.snd && state === 'race' && active.includes(c), sp = on ? Math.hypot(c.vx, c.vy) : 0;
    c.snd.o.frequency.value = 45 + sp * 0.45 * (c.boosting ? 1.2 : 1); c.snd.g.gain.value = on ? 0.03 : 0; });
}

/* ---------- ANIME.JS UI ANIMATIONS ---------- */
// Boost start / pad pickup: FOV punch + amber screen-edge glow
function pulse(c, pad) {
  const v = vps.find(x => x.p === c); if (!v) return;
  anime.remove([v.fx, v.vig]);
  anime({ targets: v.fx, kick: [pad ? 6 : 12, 0], duration: 500, easing: 'easeOutQuad' });
  anime({ targets: v.vig, opacity: [0.7, 0], duration: pad ? 600 : 500, easing: 'easeOutQuad' });
}
// Lap complete: screen flash, banner, HUD card pop
function lapDone(c) {
  const fl = $('#flash'), bn = $('#banner'), v = vps.find(x => x.p === c);
  anime.remove([fl, bn, v.card]);
  fl.style.background = c.css;
  anime({ targets: fl, opacity: [0.28, 0], duration: 600, easing: 'easeOutQuad' });
  bn.textContent = c.laps === cfg.laps - 1 ? `${c.name} - final lap` : `${c.name} - lap ${c.laps + 1}`; bn.style.color = c.css;
  anime({ targets: bn, translateY: [14, 0], opacity: [{ value: 1, duration: 150 }, { value: 0, duration: 500, delay: 900 }], easing: 'easeOutCubic' });
  anime({ targets: v.card, scale: [1.2, 1], duration: 500, easing: 'easeOutBack' });
}
// "3, 2, 1, GO!"; the race starts on GO!
function countdown() {
  state = 'countdown'; resetRace(); introHud();
  const el = $('#count'), seq = ['3', '2', '1', 'GO!'], tok = ++cdTok;
  (function next(i) {
    if (tok !== cdTok || i === seq.length) return;
    el.textContent = seq[i]; el.style.color = i === 3 ? '#7dff9a' : '#fff';
    if (i === 3) { state = 'race'; flashScreen('#fff', 0.45); hideHints(); }
    anime.remove(el);
    anime({ targets: el, scale: [2.6, 1], duration: 900, easing: 'easeOutExpo',
            opacity: [{ value: 1, duration: 160 }, { value: 0, duration: 300, delay: 400 }], complete: () => next(i + 1) });
  })(0);
}
// Winner screen entrance
function finishRace(w) {
  if (state !== 'race') return;
  state = 'done';
  const order = [...active].sort((a, b) => a === w ? -1 : b === w ? 1 : b.prog - a.prog);
  const ov = $('#winner'), panel = $('#winPanel');
  $('#winTitle').style.setProperty('--c', w.css); $('#winTitle').textContent = `${w.name} wins!`;
  $('#results').innerHTML = order.map((c, i) => `<div class="row" style="--c:${c.css}"><span>${ORD[i]}</span><b>${c.name}</b><span>${c.laps >= cfg.laps ? 'finished' : 'lap ' + (c.laps + 1)}</span></div>`).join('');
  ov.style.display = 'flex'; panel.style.opacity = 0; confetti(w);
  anime.timeline({ easing: 'easeOutExpo' })
    .add({ targets: ov, opacity: [0, 1], duration: 350 })
    .add({ targets: panel, scale: [0.7, 1], translateY: [50, 0], opacity: [0, 1], duration: 700, easing: 'easeOutBack' }, '-=100')
    .add({ targets: '#results .row', translateX: [-40, 0], opacity: [0, 1], delay: anime.stagger(120), duration: 500 }, '-=300');
}

/* ---------- EFFECTS (Anime.js) ---------- */
const flashScreen = (col, a) => { const fl = $('#flash'); anime.remove(fl); fl.style.background = col; anime({ targets: fl, opacity: [a, 0], duration: 600, easing: 'easeOutQuad' }); };
// HUD pieces slide in when a race starts; key reminders show during the countdown
function introHud() {
  anime({ targets: '.vp .card', translateX: [-60, 0], opacity: [0, 1], duration: 600, delay: anime.stagger(100), easing: 'easeOutCubic' });
  anime({ targets: '.mini', translateX: [60, 0], opacity: [0, 1], duration: 600, easing: 'easeOutCubic' });
  anime({ targets: ['.spd', '.bar'], translateY: [40, 0], opacity: [0, 1], duration: 600, easing: 'easeOutCubic' });
  anime({ targets: '.dash', translateY: [80, 0], duration: 700, easing: 'easeOutCubic' });
  anime({ targets: '.keyhint', opacity: [0, 1], translateY: [10, 0], duration: 500, delay: 300, easing: 'easeOutQuad' });
}
const hideHints = () => anime({ targets: '.keyhint', opacity: 0, duration: 600, delay: 1200, easing: 'linear' });
// Short camera shake on hard hits
function shake(c, mag) {
  const v = vps.find(x => x.p === c), t = performance.now(); if (!v || t - (c.shk || 0) < 250) return; c.shk = t;
  const a = Math.min(12, mag / 30);
  anime.remove(v.el);
  anime({ targets: v.el, translateX: [{ value: -a, duration: 40 }, { value: a, duration: 60 }, { value: -a / 2, duration: 50 }, { value: 0, duration: 60 }],
          translateY: [{ value: a / 2, duration: 50 }, { value: -a / 3, duration: 70 }, { value: 0, duration: 90 }], easing: 'linear' });
}
// Pixel confetti for the winner
function confetti(w) {
  const box = $('#confetti'), cols = [w.css, '#f2b134', '#ece8dc', '#8d9097'];
  box.innerHTML = ''; for (let i = 0; i < 60; i++) { const p = document.createElement('i'); p.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 4]}`; box.appendChild(p); }
  anime({ targets: '#confetti i', translateY: [-30, innerHeight + 30], translateX: () => anime.random(-140, 140), rotate: () => anime.random(-540, 540),
          duration: () => anime.random(1800, 3400), delay: () => anime.random(0, 900), easing: 'easeInQuad' });
}
const clearConfetti = () => { anime.remove('#confetti i'); $('#confetti').innerHTML = ''; };

/* ---------- FLOW ---------- */
function startFromMenu() {
  if (state !== 'menu') return;
  state = 'starting'; if (document.activeElement) document.activeElement.blur();
  startAudio();
  anime({ targets: '#menu', opacity: 0, scale: 1.04, duration: 400, easing: 'easeOutQuad', complete: () => {
    $('#menu').style.display = 'none'; $('#menu').style.transform = ''; rebuild(); countdown();    // race mode: one viewport per player
  } });
}
function playAgain() {
  if (state !== 'done') return;
  state = 'starting'; clearConfetti();
  anime({ targets: '#winner', opacity: 0, duration: 250, easing: 'linear', complete: () => { $('#winner').style.display = 'none'; countdown(); } });
}
function toMenu() {
  cdTok++; anime.remove(['#count', '#flash', '#banner', '#winner', '#menu', '#pause', '#bye']); clearConfetti();
  ['#count', '#flash', '#banner'].forEach(s => $(s).style.opacity = 0);
  ['#winner', '#pause', '#bye'].forEach(s => $(s).style.display = 'none'); xb.style.display = '';
  PANELS.forEach(id => { $('#p-' + id).hidden = id !== 'main'; $('#p-' + id).style.opacity = 1; }); panel = 'main';
  state = 'menu'; rebuild(); if (ac) ac.resume();
  const m = $('#menu'); m.style.display = 'flex'; m.style.transform = ''; m.style.backgroundColor = '';
  anime({ targets: m, opacity: [0, 1], duration: 350, easing: 'easeOutQuad' });
  intro(); $('#p-main button').focus();
}
function pauseGame() {
  state = 'paused'; const p = $('#pause'); p.style.display = 'flex';
  anime({ targets: p, opacity: [0, 1], duration: 200, easing: 'linear' });
  anime({ targets: '#pause .box', scale: [0.8, 1], duration: 350, easing: 'easeOutBack' });
  anime({ targets: '#pause button', translateX: [-30, 0], opacity: [0, 1], delay: anime.stagger(70), duration: 350, easing: 'easeOutCubic' });
  p.querySelector('button').focus();
}
function hidePause(cb) { anime({ targets: '#pause', opacity: 0, duration: 160, easing: 'linear', complete: () => { $('#pause').style.display = 'none'; cb && cb(); } }); }
function resumeGame() { if (state === 'paused') { state = 'race'; hidePause(); } }
function restartGame() { state = 'starting'; hidePause(countdown); }
// Exit: try to close the tab (browsers only allow this for script-opened tabs), otherwise show a goodbye screen
function exitGame() {
  try { window.close(); } catch (e) { /* ignored */ }
  cdTok++; state = 'bye'; if (ac) ac.suspend(); clearConfetti(); xb.style.display = 'none';
  ['#menu', '#pause', '#winner'].forEach(s => { const e = $(s); anime({ targets: e, opacity: 0, duration: 250, easing: 'linear', complete: () => e.style.display = 'none' }); });
  const b = $('#bye'); b.style.display = 'flex';
  anime({ targets: b, opacity: [0, 1], duration: 400, delay: 200, easing: 'linear' });
  anime({ targets: '#bye .box', scale: [0.7, 1], rotate: [-4, 0], duration: 600, delay: 200, easing: 'easeOutBack' });
  $('#byeBack').focus();
}

// Persistent Exit button at the bottom: first click asks to confirm, second click exits
let exitArm = null; const xb = $('#exitBtn');
xb.addEventListener('mousedown', e => e.preventDefault());          // never takes keyboard focus (Space is the hand brake)
xb.onclick = () => {
  if (exitArm) { clearTimeout(exitArm); exitArm = null; xb.textContent = 'Exit'; exitGame(); return; }
  xb.textContent = 'Sure? Click again'; anime({ targets: xb, scale: [1.2, 1], duration: 300, easing: 'easeOutBack' });
  exitArm = setTimeout(() => { exitArm = null; xb.textContent = 'Exit'; }, 2500);
};

/* ---------- MENU ---------- */
const PANELS = ['main', 'setup', 'cars', 'settings', 'help'];
let panel = 'main';
function show(id) {                                      // animated switch between menu panels
  if (id === panel || state !== 'menu') return;
  const out = $('#p-' + panel), inn = $('#p-' + id);
  anime.remove(out);
  anime({ targets: out, opacity: 0, translateX: -24, duration: 160, easing: 'easeInQuad', complete: () => {
    out.hidden = true; out.style.transform = ''; inn.hidden = false; panel = id;
    anime({ targets: '#menu', backgroundColor: id === 'cars' ? 'rgba(16,18,20,0)' : 'rgba(16,18,20,0.9)', duration: 300, easing: 'linear' });   // garage lets the 3D previews show through
    anime({ targets: inn, opacity: [0, 1], translateX: [24, 0], duration: 260, easing: 'easeOutCubic' });
    anime({ targets: [...inn.children], opacity: [0, 1], translateY: [12, 0], delay: anime.stagger(50), duration: 320, easing: 'easeOutQuad' });
    const f = inn.querySelector('button'); if (f) f.focus();
  } });
}
// Arrow keys / WASD move between buttons while a menu is open (Enter or Space presses the focused one)
function navKeys(e) {
  const ov = { menu: '#menu', paused: '#pause', done: '#winner', bye: '#bye' }[state]; if (!ov) return;
  const dir = ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(e.code) ? -1 : ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(e.code) ? 1 : 0;
  const list = [...$(ov).querySelectorAll('button,.card2')].filter(b => b.offsetParent);
  if (!dir || !list.length) return;
  list[(list.indexOf(document.activeElement) + dir + list.length) % list.length].focus();
}
const hop = (b, x) => { if (b._h) b._h.pause(); b._h = anime({ targets: b, left: x + 'px', duration: 140, easing: 'easeOutQuad' }); };   // little pixel hop on hover/focus
function wireHover() {
  document.querySelectorAll('button:not(#exitBtn),.card2').forEach(b => {
    b.addEventListener('mouseenter', () => hop(b, 6)); b.addEventListener('focus', () => hop(b, 6));
    b.addEventListener('mouseleave', () => hop(b, 0)); b.addEventListener('blur', () => hop(b, 0));
  });
}

// Settings rows (generated from SET)
function buildRows(box, ks) {
  SET.filter(s => ks.includes(s.k)).forEach(s => {
    const row = document.createElement('div'); row.className = 'srow'; row.innerHTML = `<span>${s.label}</span>`; box.appendChild(row);
    s.o.forEach(([t, v]) => {
      const b = document.createElement('button'); b.textContent = t; b.className = cfg[s.k] === v ? 'sel' : '';
      b.onclick = () => {
        cfg[s.k] = v; row.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
        anime({ targets: b, scale: [1.15, 1], duration: 300, easing: 'easeOutBack' });
        if (s.k === 'time') applyTime(); else if (s.k === 'px') resize();
      };
      row.appendChild(b);
    });
  });
}
buildRows($('#setupRows'), ['laps']);
buildRows($('#settings'), ['view', 'time', 'feel', 'px', 'snd']);

// Track cards with a little map preview
function drawThumb(cv, m) {
  const r = buildRoad(m.pts.map(p => [p[0] * SC, p[1] * SC])), k = 82 / (m.w * SC), oy = (60 - m.h * SC * k) / 2, g = cv.getContext('2d');
  const th = ENVS[m.env].thumb; g.fillStyle = th[0]; g.fillRect(0, 0, 90, 60); g.strokeStyle = th[1]; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
  r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](4 + p.x * k, oy + p.y * k)); g.closePath(); g.stroke();
  g.fillStyle = '#c1272d'; g.fillRect(4 + r[0].x * k - 2, oy + r[0].y * k - 4, 4, 8);        // start marker
}
MAPS.forEach((m, i) => {
  const c = document.createElement('div'); c.className = 'card2' + (cfg.map === i ? ' sel' : ''); c.tabIndex = 0;
  c.innerHTML = `<canvas width="90" height="60"></canvas>${m.name}<small>${m.tag}</small>`; drawThumb(c.firstChild, m); $('#maps').appendChild(c);
  const pick = () => { cfg.map = i; document.querySelectorAll('.card2').forEach(x => x.classList.toggle('sel', x === c)); anime({ targets: c, scale: [1.12, 1], duration: 350, easing: 'easeOutBack' }); rebuild(); };
  c.onclick = pick; c.onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); pick(); } };
});

// Controls table
$('#ctl').innerHTML = '<tr><th></th><th>Gas</th><th>Brake</th><th>Steer</th><th>Boost</th><th>Hand brake</th><th>Camera</th></tr>' +
  PLAYERS.map(p => `<tr style="--c:${p.css}"><td>${p.name}</td>${p.lbl.map(l => `<td><kbd>${l}</kbd></td>`).join('')}</tr>`).join('');

document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const g = b.dataset.go; g === 'quick' ? startFromMenu() : g === 'exit' ? exitGame() : show(g); });
document.querySelectorAll('[data-act]').forEach(b => b.onclick = () => ({ resume: resumeGame, restart: restartGame, menu: toMenu, exit: exitGame })[b.dataset.act]());
$('#go').onclick = startFromMenu; $('#again').onclick = playAgain; $('#back').onclick = toMenu; $('#quit').onclick = exitGame; $('#byeBack').onclick = toMenu;

// Rotating tips on the main menu
const TIPS = ['Brake before corners: at high speed the car slides.', 'Yellow pads refill your boost meter.', 'The hand brake kicks the tail out for drifts.',
  'Press your camera key to switch between cockpit and chase view.', 'Grass slows you down and barriers bounce you back.', 'Boost is 1.5x speed but drains fast. Save it for straights.'];
let tipI = 0; $('#tip').textContent = TIPS[0];
setInterval(() => {
  if (state !== 'menu' || panel !== 'main') return;
  const t = $('#tip'); anime({ targets: t, opacity: 0, duration: 250, easing: 'linear', complete: () => { t.textContent = TIPS[++tipI % TIPS.length]; anime({ targets: t, opacity: 1, duration: 250, easing: 'linear' }); } });
}, 4500);

// Title drop-in, subtitle, buttons slide in, and a little car cruising along the bottom
let cruising = false;
function intro() {
  $('#title').innerHTML = 'PIXEL DRIFT'.split('').map(c => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('');
  anime({ targets: '#title span', translateY: [-70, 0], opacity: [0, 1], delay: anime.stagger(55), duration: 900, easing: 'easeOutElastic(1, .6)' });
  anime({ targets: '.sub', opacity: [0, 1], delay: 600, duration: 800, easing: 'easeOutQuad' });
  anime({ targets: '#p-main > button', translateX: [-40, 0], opacity: [0, 1], delay: anime.stagger(80, { start: 500 }), duration: 450, easing: 'easeOutCubic' });
  if (!cruising) { cruising = true; anime({ targets: '#cruise', translateX: [-80, innerWidth + 80], duration: 5200, easing: 'linear', loop: true }); }
}

/* ---------- GARAGE: pick a car model per player, with a rotating 3D preview ---------- */
const pvScene = new THREE.Scene(), pvCam = new THREE.PerspectiveCamera(30, 1.6, 1, 600), pvCars = [];
pvScene.background = new THREE.Color(0x2a2d31);
pvScene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.9));
const pvSun = new THREE.DirectionalLight(0xffffff, 0.8); pvSun.position.set(60, 90, 50); pvScene.add(pvSun);
const pvFloor = new THREE.Mesh(new THREE.CircleGeometry(52, 24), new THREE.MeshLambertMaterial({ color: 0x1c1d29 })); pvFloor.rotation.x = -Math.PI / 2; pvScene.add(pvFloor);
pvCam.position.set(70, 34, 82); pvCam.lookAt(0, 7, 0);
function buildGarage() {
  PLAYERS.forEach((p, i) => {
    const col = document.createElement('div'); col.className = 'gcol'; col.style.setProperty('--c', p.css);
    col.innerHTML = `<b>${p.name}</b><div class="pv"></div><div class="mname"></div><div class="mst"></div><div class="arrows"><button>&lt;</button><button>&gt;</button></div>`;
    $('#garage').appendChild(col);
    const bar = n => '\u25A0'.repeat(n) + '\u25A1'.repeat(5 - n);
    const show = () => {
      const m = MODELS[cars[i].model];
      col.querySelector('.mname').textContent = m.name;
      col.querySelector('.mst').innerHTML = `Speed ${bar(m.st[0])}<br>Accel ${bar(m.st[1])}<br>Grip&nbsp; ${bar(m.st[2])}<br><small>${m.note}</small>`;
    };
    const pick = d => {
      const k = (cars[i].model + d + MODELS.length) % MODELS.length; setModel(cars[i], k);
      pvScene.remove(pvCars[i]); pvCars[i] = makeCar(p.color, k); pvScene.add(pvCars[i]); show();
      anime({ targets: col.querySelector('.mname'), scale: [1.25, 1], duration: 350, easing: 'easeOutBack' });
    };
    const [bl, br] = col.querySelectorAll('button'); bl.onclick = () => pick(-1); br.onclick = () => pick(1);
    pvCars[i] = makeCar(p.color, cars[i].model); pvScene.add(pvCars[i]); show();
  });
}
buildGarage();
function renderGarage(bw, bh) {                      // draw each preview into the placeholder box on screen
  if (state !== 'menu' || panel !== 'cars') return;
  const t = performance.now() / 1100, sx = bw / innerWidth, sy = bh / innerHeight;
  document.querySelectorAll('.pv').forEach((el, i) => {
    const r = el.getBoundingClientRect(); if (r.width < 10) return;
    const x = r.left * sx, y = (innerHeight - r.bottom) * sy, w = r.width * sx, h = r.height * sy;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    pvCars.forEach((c, j) => c.visible = j === i);              // each box shows only its own player's car
    pvCars[i].rotation.y = t; pvCam.aspect = r.width / r.height; pvCam.updateProjectionMatrix();
    renderer.render(pvScene, pvCam);
  });
}

/* ---------- MAIN LOOP ---------- */
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state === 'race') { active.forEach(c => step(c, dt)); collide(); updateHud(); }
  active.forEach(c => { c.mesh.position.set(c.x, 0.4, c.y); c.mesh.rotation.set(c.roll, -c.a, 0); c.mesh.userData.tail.color.setHex(c.br ? 0xff2a2a : 0x6a1010); });
  vps.forEach(v => updateView(v, dt));
  render(); audio();
  requestAnimationFrame(frame);
}
rebuild();
wireHover();
intro();
$('#p-main button').focus();
requestAnimationFrame(frame);