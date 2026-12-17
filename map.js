/* PIXEL DRIFT - MAP PACK
   7 hand-built circuits, ~2-3x longer and much bigger, with animated scenery.
   Install: put  <script src="pixel-drift-maps.js"></script>  right after the main game <script>, before </body>
   (or paste this whole file inside a second <script> tag there). */
(() => {
'use strict';

/* ---------- MAPS (base units, the game doubles them) ---------- */
const loops = Array.from({ length: 24 }, (_, i) => { const t = 1.15 + i * TAU / 24; return [1700 + 1500 * Math.cos(t), 1150 + 1050 * Math.sin(t) * Math.cos(t)]; });
MAPS.splice(0, MAPS.length,
  { name: 'Meadow Speedway', env: 'grass', tag: 'Grass | Easy | Long', w: 3400, h: 2000, lakes: [[1800, 950, 700, 280]], fx: [['windmill', 7], ['balloon', 3]],
    pts: [[900,300],[1700,260],[2400,380],[2800,300],[3150,520],[3200,950],[2950,1350],[2500,1500],[1900,1700],[1200,1600],[700,1700],[350,1400],[250,950],[400,520]] },
  { name: 'Harbor Run', env: 'grass', tag: 'Coast | Lighthouses', w: 3400, h: 2500, sea: 400, fx: [['lighthouse', 2], ['boat', 8], ['windmill', 3], ['balloon', 2]],
    pts: [[500,630],[1100,580],[1700,680],[2200,580],[2800,660],[3200,930],[3100,1330],[2700,1530],[2900,1880],[3100,2230],[2600,2380],[2100,2180],[1800,1780],[1400,2030],[1000,2330],[500,2230],[250,1830],[550,1530],[250,1180]] },
  { name: 'Twin Loops', env: 'grass', tag: 'Grass | Crossing', w: 3400, h: 2300, fx: [['ferris', 2], ['balloon', 3], ['windmill', 3]], pts: loops },
  { name: 'Alpine Pass', env: 'snow', tag: 'Snow | Slippery', w: 3400, h: 2250, wx: 'snow', fx: [['turbine', 9]],
    pts: [[400,300],[1000,260],[1500,420],[2100,300],[2700,380],[3200,650],[3000,1000],[2400,1050],[1900,880],[1450,1000],[1400,1300],[1900,1500],[2700,1550],[3150,1820],[2800,2100],[2100,2050],[1500,1900],[900,2100],[400,1850],[250,1400],[600,1100],[300,750]] },
  { name: 'Dune Run', env: 'desert', tag: 'Desert | Fast', w: 3400, h: 2400, wx: 'dust', fx: [['pump', 7], ['tumble', 10], ['balloon', 2]],
    pts: [[400,400],[1100,300],[1900,380],[2700,300],[3250,550],[3300,1000],[2900,1250],[2300,1050],[1750,1150],[1750,1550],[2200,1750],[2800,1850],[3150,2100],[2600,2300],[1800,2200],[1100,2000],[500,2200],[250,1700],[600,1400],[300,950]] },
  { name: 'Chill Valley', env: 'chill', tag: 'Autumn | Relaxed', w: 3400, h: 2100, wx: 'leaf', lakes: [[1750, 1050, 420, 300]], fx: [['ferris', 2], ['balloon', 4], ['windmill', 2]],
    pts: [[500,500],[1200,330],[1900,450],[2600,330],[3100,650],[3150,1150],[2800,1550],[2200,1750],[1500,1650],[900,1850],[400,1550],[300,1050]] },
  { name: 'Magma Ridge', env: 'lava', tag: 'Volcano | Hard', w: 3400, h: 2400, wx: 'ember', vol: [1150, 1250], lakes: [[2750, 1380, 300, 170], [1500, 800, 330, 150]],
    pts: [[600,500],[1300,350],[2000,480],[2800,330],[3250,700],[3000,1100],[2300,1000],[1800,1250],[2300,1600],[3100,1750],[3200,2100],[2500,2300],[1700,2050],[900,2250],[350,1950],[500,1450],[250,1000]] }
);
ENVS.lava = { sky: 0x4a2420, hg: 0x4a2a20, fog: [400, 2200], gnd: [44, 38, 40], road: [58, 58, 64], kerb: ['#e8761e', '#2a2a2a'], wall: ['#e8761e', '#3a3a3e'], tree: 'pine', grip: 1,
  thumb: ['#2a1a1a', '#ff8a2a'], leaf: r => [.2 + r() * .08, .16 + r() * .06, .16 + r() * .06] };

/* ---------- SCENERY HELPERS ---------- */
const anim = [], S = { lakes: [], sea: 0, vol: null };
const mat = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
const bxm = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };
const glow = (w, h, d, c, o = 1) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o }));
const place = (g, x, z, s = 2) => { g.position.set(x, 0, z); g.scale.setScalar(s); world.add(g); return g; };
const pick = a => a[(rnd() * a.length) | 0];
const blocked = (x, z, p = 0) => (S.sea && z < S.sea + 60 + p) || S.lakes.some(l => ((x - l[0]) / (l[2] + 70 + p)) ** 2 + ((z - l[1]) / (l[3] + 70 + p)) ** 2 < 1) ||
  (S.vol && (x - S.vol[0]) ** 2 + (z - S.vol[1]) ** 2 < (380 + p) ** 2);
const offRoad = (x, z, c) => !road.some(p => (p.x - x) ** 2 + (p.y - z) ** 2 < c * c);
const spot = c => { for (let k = 0; k < 300; k++) { const x = -300 + rnd() * (M.w + 600), z = -300 + rnd() * (M.h + 600); if (!blocked(x, z, 60) && offRoad(x, z, WALL + c)) return [x, z]; } };

/* ---------- ANIMATED PROPS ---------- */
const B = {
  windmill(x, z) { const g = new THREE.Group(), r = new THREE.Group(), sp = .8 + rnd();
    g.add(bxm(16, 64, 16, 0xe8e0d0, 0, 32, 0), bxm(22, 8, 22, 0xb8302c, 0, 68, 0)); r.position.set(0, 62, 14);
    for (let i = 0; i < 4; i++) { const a = new THREE.Group(); a.rotation.z = i * Math.PI / 2; a.add(bxm(7, 50, 1.5, 0xf4ecd8, 0, 27, 0)); r.add(a); }
    g.add(r); g.rotation.y = rnd() * TAU; place(g, x, z); anim.push(t => r.rotation.z = t * sp); },
  turbine(x, z) { const g = new THREE.Group(), r = new THREE.Group(), sp = 1 + rnd() * .6;
    g.add(bxm(6, 110, 6, 0xeef2f6, 0, 55, 0), bxm(9, 8, 20, 0xd8dee6, 0, 112, 0)); r.position.set(0, 112, 12);
    for (let i = 0; i < 3; i++) { const a = new THREE.Group(); a.rotation.z = i * TAU / 3; a.add(bxm(4, 56, 1, 0xffffff, 0, 29, 0)); r.add(a); }
    g.add(r); g.rotation.y = rnd() * TAU; place(g, x, z, 2.2); anim.push(t => r.rotation.z = t * sp); },
  pump(x, z) { const g = new THREE.Group(), b = new THREE.Group(), sp = 1.2 + rnd();
    g.add(bxm(34, 5, 14, 0x555a60, 0, 2, 0), bxm(5, 30, 5, 0x8a8f96, -6, 18, 0)); b.position.set(-6, 33, 0);
    b.add(bxm(46, 4, 5, 0xc8322e), bxm(7, 14, 6, 0x333333, -21, -6, 0), bxm(12, 12, 7, 0x444444, 19, -3, 0));
    g.add(b); g.rotation.y = rnd() * TAU; place(g, x, z, 2.2); anim.push(t => b.rotation.z = Math.sin(t * sp) * .22); },
  ferris(x, z) { const g = new THREE.Group(), w = new THREE.Group(), R = 56, ps = [];
    w.position.y = R + 12; w.add(new THREE.Mesh(new THREE.TorusGeometry(R, 1.6, 4, 24), mat(0xece8dc)));
    for (let i = 0; i < 6; i++) { const s = bxm(R * 2, 1.2, 1.2, 0xb8b8c0); s.rotation.z = i * Math.PI / 6; w.add(s); }
    for (let i = 0; i < 12; i++) { const p = new THREE.Group(), a = i * TAU / 12; p.position.set(Math.cos(a) * R, Math.sin(a) * R, 0); p.add(bxm(10, 8, 9, [0xc8322e, 0xf2b134, 0x4b87e0, 0x4cd964][i % 4], 0, -6, 0)); w.add(p); ps.push(p); }
    [-1, 1].forEach(s => [-8, 8].forEach(zz => { const l = bxm(3, 80, 3, 0x777b82, s * 16, 38, zz); l.rotation.z = s * .4; g.add(l); }));
    g.add(w); g.rotation.y = rnd() * TAU; place(g, x, z, 2.2); anim.push(t => { w.rotation.z = t * .25; ps.forEach(p => p.rotation.z = -w.rotation.z); }); },
  lighthouse(x, z) { const g = new THREE.Group(), l = new THREE.Group(), bm = glow(160, 5, 12, 0xfff2a0, .55); bm.position.x = 85;
    g.add(bxm(18, 30, 18, 0xe8e4d8, 0, 15, 0), bxm(14, 26, 14, 0xc8322e, 0, 43, 0), bxm(10, 24, 10, 0xe8e4d8, 0, 68, 0), bxm(14, 5, 14, 0x333333, 0, 83, 0));
    l.position.y = 90; l.add(bm, glow(10, 8, 10, 0xfff2a0)); g.add(l); place(g, x, z); anim.push(t => l.rotation.y = t * .9); },
  boat(x, z) { const g = new THREE.Group(), sp = 6 + rnd() * 8;
    g.add(bxm(30, 6, 12, pick([0xc8322e, 0xece8dc, 0xf2b134, 0x4b87e0]), 0, 3, 0), bxm(2, 34, 2, 0x5a3f28, 0, 22, 0), bxm(1, 26, 18, 0xf4ecd8, 0, 24, 5));
    place(g, x, z, 2.2); anim.push((t, dt) => { g.position.x += sp * dt; if (g.position.x > M.w + 1500) g.position.x = -1500; g.position.y = .5 + Math.sin(t * 1.5 + x) * 1.2; g.rotation.z = Math.sin(t * 1.2 + x) * .05; }); },
  balloon(x, z) { const g = new THREE.Group(), e = new THREE.Mesh(new THREE.SphereGeometry(26, 8, 6), mat(pick([0xc8322e, 0xf2b134, 0x4b87e0, 0x4cd964, 0xb06ad0]))), y0 = 150 + rnd() * 150;
    e.position.y = 52; e.scale.y = 1.2; g.add(e, bxm(10, 8, 10, 0x8a6a3a, 0, 6, 0), bxm(1, 20, 1, 0x333333, -5, 20, 0), bxm(1, 20, 1, 0x333333, 5, 20, 0));
    place(g, x, z); anim.push((t, dt) => { g.position.y = y0 + Math.sin(t * .4 + x) * 35; g.position.x += 5 * dt; if (g.position.x > M.w + 900) g.position.x = -900; }); },
  tumble(x, z) { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 0), mat(0x8a6a3a)), sp = 70 + rnd() * 60; m.position.set(x, 9, z); world.add(m);
    anim.push((t, dt) => { m.position.x += sp * dt; if (m.position.x > M.w + 800) m.position.x = -800; m.position.y = 9 + Math.abs(Math.sin(t * 3 + z)) * 12; m.rotation.z -= sp * dt / 9; m.rotation.x += dt * 2; }); },
  volcano(x, z) { const g = new THREE.Group(), lv = new THREE.MeshBasicMaterial({ color: 0xff7a1a }), cone = new THREE.Mesh(new THREE.CylinderGeometry(80, 330, 340, 12), mat(0x3a2e2c)), cr = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 4, 12), lv);
    cone.position.y = 170; cr.position.y = 341; g.add(cone, cr); g.position.set(x, 0, z); world.add(g); let acc = 0;
    anim.push((t, dt) => { lv.color.setRGB(1, .35 + .25 * Math.sin(t * 3), .05); acc += dt;
      if (acc > .25) { acc = 0; puff(x + jit(50), 345, z + jit(50), jit(14), 70, jit(14), 4, 30, 0x4a4448, 1); if (Math.random() < .5) puff(x, 345, z, jit(120), 200 + Math.random() * 90, jit(120), 1.5, 5, 0xff8a2a, 0); } }); }
};

/* ---------- WEATHER: snow / leaves / embers / dust that wraps around each camera ---------- */
const WX = { snow: { c: [0xffffff, 0xdfe9f5], n: 650, s: 3.4, v: [0, -70, 0], sw: 25 }, leaf: { c: [0xe0802a, 0xd9a21e, 0xb8421a, 0x8a5a1a], n: 320, s: 5, v: [14, -34, 0], sw: 50 },
  ember: { c: [0xff8a2a, 0xffc83a], n: 320, s: 3, v: [0, 60, 0], sw: 30 }, dust: { c: [0xe6c890, 0xd4b078], n: 420, s: 3, v: [-190, -3, 25], sw: 14 } };
const WR = 650, WH = 380, wr = (v, m) => ((v % m) + m) % m;
function weather(kind) {
  const w = WX[kind]; if (!w) return;
  const pts = [0, 1, 2].map(() => {
    const g = new THREE.BufferGeometry(), col = new Float32Array(w.n * 3), c = new THREE.Color(), b = [];
    for (let i = 0; i < w.n; i++) { b.push([rnd() * 2 * WR, rnd() * WH, rnd() * 2 * WR]); c.setHex(w.c[i % w.c.length]); col.set([c.r, c.g, c.b], i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w.n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size: w.s, vertexColors: true })); p.frustumCulled = false; p.userData.b = b; world.add(p); return p;
  });
  anim.push(t => pts.forEach((p, k) => {
    p.visible = k < vps.length; if (!p.visible) return;
    const b = p.userData.b, a = p.geometry.attributes.position.array, cp = vps[k].cam.position;
    for (let i = 0; i < b.length; i++) { const q = b[i];
      a[i * 3] = cp.x + wr(q[0] + w.v[0] * t + Math.sin(t * .8 + i) * w.sw - cp.x + WR, 2 * WR) - WR;
      a[i * 3 + 1] = wr(q[1] + w.v[1] * t, WH);
      a[i * 3 + 2] = cp.z + wr(q[2] + w.v[2] * t + Math.cos(t * .7 + i) * w.sw - cp.z + WR, 2 * WR) - WR; }
    p.geometry.attributes.position.needsUpdate = true;
  }));
}

/* ---------- FOREST: groves + open meadows, never in water or lava ---------- */
function forest() {
  const env = ENVS[M.env], tt = TREES[env.tree], nT = Math.round(M.w * M.h / 26000);
  const cr = new THREE.InstancedMesh(tt.crown(), new THREE.MeshLambertMaterial({ flatShading: true }), nT), tr = new THREE.InstancedMesh(tt.trunk(), new THREE.MeshLambertMaterial({ color: tt.tcol }), nT);
  const d = new THREE.Object3D(), col = new THREE.Color(), gv = Array.from({ length: 48 }, () => [-300 + rnd() * (M.w + 600), -300 + rnd() * (M.h + 600)]); let n = 0;
  for (let k = 0; k < nT * 6 && n < nT; k++) {
    const g = gv[(rnd() * 48) | 0], far = rnd() < .18, x = far ? -900 + rnd() * (M.w + 1800) : g[0] + (rnd() + rnd() - 1) * 380, z = far ? -900 + rnd() * (M.h + 1800) : g[1] + (rnd() + rnd() - 1) * 380;
    if (blocked(x, z) || !offRoad(x, z, WALL + 55)) continue;
    const sc = .7 + rnd() * .9;
    d.position.set(x, tt.ty * sc, z); d.scale.setScalar(sc); d.updateMatrix(); tr.setMatrixAt(n, d.matrix);
    d.position.set(x + tt.ox * sc, tt.cy * sc, z); d.updateMatrix(); cr.setMatrixAt(n, d.matrix); cr.setColorAt(n, col.setRGB(...env.leaf(rnd))); n++;
  }
  cr.count = tr.count = n; world.add(tr, cr);
}

/* ---------- WORLD BUILD: wraps the original buildWorld ---------- */
const ob = buildWorld;
buildWorld = function () {
  anim.length = 0; ob();
  world.children.slice(-2).forEach(o => { if (o.isInstancedMesh) o.count = 0; });                         // drop the old sparse trees
  world.children.filter(o => o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters.width === 9000).forEach(o => world.remove(o));
  S.lakes = (M.lakes || []).map(l => l.map(v => v * SC)); S.sea = (M.sea || 0) * SC; S.vol = M.vol ? M.vol.map(v => v * SC) : null;
  const env = ENVS[M.env], GS = Math.max(M.w, M.h) + 9000, lava = M.env === 'lava', lq = lava ? ['#b82a08', '#ffb02a'] : ['#2b6aa0', '#6fb0dc'], liqs = [];
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex(32, 32, noise(env.gnd, 30), GS / 72, GS / 72) }));
  gnd.position.set(M.w / 2, 0, M.h / 2); world.add(gnd);
  forest();

  const wtex = (rx, rz) => tex(32, 32, (g, w, h) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = Math.sin(x * .3927 + y * .19635) + Math.sin(y * .7854 - x * .19635) + Math.sin((x + y) * .589); g.fillStyle = v > 1.05 ? lq[1] : lq[0]; g.fillRect(x, y, 1, 1); } }, rx, rz);
  S.lakes.forEach(l => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wtex(l[2] / 24, l[3] / 24) }));
    m.scale.set(l[2], 1, l[3]); m.position.set(l[0], .25, l[1]); world.add(m); liqs.push(m.material); });
  if (S.sea) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(GS, GS).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: wtex(GS / 48, GS / 48) }));
    sea.position.set(M.w / 2, .25, S.sea - GS / 2); world.add(sea); liqs.push(sea.material);
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(GS, 160).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex(32, 32, noise([226, 206, 150], 24), GS / 72, 2) }));
    sand.position.set(M.w / 2, .12, S.sea + 80); world.add(sand);
  }
  anim.push(t => liqs.forEach((m, i) => { m.map.offset.set((t * .025 + i * .3) % 1, (t * .015) % 1); if (lava) m.color.setScalar(.82 + .18 * Math.sin(t * 2.2 + i)); }));

  for (let i = 0; i < 16; i++) {                                                                          // drifting clouds
    const g = new THREE.Group(), sp = 6 + rnd() * 10, cm = new THREE.MeshBasicMaterial({ color: lava ? 0x6e5c5a : 0xffffff, transparent: true, opacity: .88 });
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(110 + rnd() * 90, 26, 70 + rnd() * 50), cm); b.position.set((k - 1.5) * 90, rnd() * 20, rnd() * 50 - 25); g.add(b); }
    g.position.set(-1500 + rnd() * (M.w + 3000), 480 + rnd() * 220, -1500 + rnd() * (M.h + 3000)); world.add(g);
    anim.push((t, dt) => { g.position.x += sp * dt; if (g.position.x > M.w + 1600) g.position.x = -1600; });
  }
  (M.fx || []).forEach(([k, n]) => { for (let i = 0; i < n; i++) {
    const p = k === 'boat' ? [-800 + rnd() * (M.w + 1600), S.sea - 200 - rnd() * 1300] : k === 'lighthouse' ? [M.w * (.25 + .5 * i), S.sea + 14] : spot(k === 'balloon' ? 40 : 230);
    if (p) B[k](p[0], p[1]); } });
  if (S.vol) B.volcano(S.vol[0], S.vol[1]);
  weather(M.wx);
};

/* ---------- HOOKS: scenery animation + menu camera sized for the big maps ---------- */
const ap = animatePads; let lt = 0;
animatePads = now => { ap(now); const dt = Math.min(.05, (now - lt) / 1000); lt = now; anim.forEach(f => f(now / 1000, dt)); };
const uv = updateView;
updateView = (v, dt) => { uv(v, dt); if (!v.p) { const t = performance.now() / 9000;
  v.cam.position.set(M.w / 2 + Math.cos(t) * M.w * .4, 1100, M.h / 2 + Math.sin(t) * M.h * .4); v.cam.lookAt(M.w / 2, 0, M.h / 2); } };

/* ---------- MENU: rebuild the map cards with the new circuits ---------- */
const thumb = (cv, m) => {
  const r = buildRoad(m.pts.map(p => [p[0] * SC, p[1] * SC])), k = 82 / (m.w * SC), oy = (60 - m.h * SC * k) / 2, g = cv.getContext('2d'), th = ENVS[m.env].thumb, X = v => 4 + v * SC * k, Y = v => oy + v * SC * k;
  g.fillStyle = th[0]; g.fillRect(0, 0, 90, 60); g.fillStyle = m.env === 'lava' ? '#ff8a2a' : '#3f7fc0';
  if (m.sea) g.fillRect(0, 0, 90, Y(m.sea) - 4 + 4 * 0);
  (m.lakes || []).forEach(l => { g.beginPath(); g.ellipse(X(l[0]), Y(l[1]), l[2] * SC * k, l[3] * SC * k, 0, 0, TAU); g.fill(); });
  if (m.vol) { g.fillStyle = '#6a3a2a'; g.beginPath(); g.arc(X(m.vol[0]), Y(m.vol[1]), 7, 0, TAU); g.fill(); }
  g.strokeStyle = th[1]; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath();
  r.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](4 + p.x * k, oy + p.y * k)); g.closePath(); g.stroke();
  g.fillStyle = '#c1272d'; g.fillRect(4 + r[0].x * k - 2, oy + r[0].y * k - 4, 4, 8);
};
const box = document.querySelector('#maps'); box.innerHTML = '';
MAPS.forEach((m, i) => {
  const c = document.createElement('div'); c.className = 'card2' + (cfg.map === i ? ' sel' : ''); c.tabIndex = 0;
  c.innerHTML = `<canvas width="90" height="60"></canvas>${m.name}<small>${m.tag}</small>`; thumb(c.firstChild, m); box.appendChild(c);
  const choose = () => { cfg.map = i; document.querySelectorAll('.card2').forEach(x => x.classList.toggle('sel', x === c)); anime({ targets: c, scale: [1.12, 1], duration: 350, easing: 'easeOutBack' }); rebuild(); };
  c.onclick = choose; c.onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); choose(); } };
  [['mouseenter', 6], ['focus', 6], ['mouseleave', 0], ['blur', 0]].forEach(([ev, x]) => c.addEventListener(ev, () => hop(c, x)));
});
cfg.map = 0; rebuild();
})();