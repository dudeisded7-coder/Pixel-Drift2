#!/usr/bin/env python3
"""Usage: python "pixel patch.py" [index.html [out.html]]
Adds random, visible boost pads + a redesigned steering wheel to Pixel Drift.
Defaults to the index.html beside this script and updates it in place.
Every edit is checked first; if anything doesn't match, nothing is written."""
import re, sys
from pathlib import Path

if len(sys.argv) > 3:
    sys.exit('Usage: python "pixel patch.py" [index.html [out.html]]')

src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().with_name('index.html')
out = Path(sys.argv[2]) if len(sys.argv) > 2 else src
html = src.read_text(encoding='utf-8')

if '/* ---------- BOOST PADS: new random layout every race' in html:
    print(f'Already patched: {src}')
    sys.exit(0)

def rep(old, new):
    global html
    if html.count(old) != 1:
        sys.exit(f'Patch aborted, expected 1 match but found {html.count(old)} for: {old[:80]!r}')
    html = html.replace(old, new)

def rx(pat, new, n=1, flags=0):
    global html
    html, c = re.subn(pat, lambda m: new, html, flags=flags)
    if c != n:
        sys.exit(f'Patch aborted, expected {n} match(es) but found {c} for: {pat[:80]!r}')

NEW_CSS = '''.wheel{position:absolute;left:50%;bottom:-18cqh;width:46cqh;height:46cqh;margin-left:-23cqh;z-index:2;filter:drop-shadow(0 -3px 0 #000a)}
.wheel svg{display:block;width:100%;height:100%}
'''

NEW_JS = r'''/* ---------- STEERING WHEEL (3-spoke sport wheel, stitched leather rim, checker-flag hub) ---------- */
const GRIPS = 'M19.3 137.6A89 89 0 0 1 19.3 62.4M180.7 62.4A89 89 0 0 1 180.7 137.6';
const WHEEL = '<svg viewBox="0 0 200 200">' +
  '<circle cx="100" cy="100" r="89" fill="none" stroke="#0b0b0d" stroke-width="22"/>' +
  '<circle cx="100" cy="100" r="99" fill="none" stroke="#3a3e46" stroke-width="2"/>' +
  '<circle cx="100" cy="100" r="79.5" fill="none" stroke="#2a2d33" stroke-width="1.5"/>' +
  '<path d="' + GRIPS + '" fill="none" stroke="#23262c" stroke-width="22"/>' +
  '<path d="' + GRIPS + '" fill="none" stroke="#3b3f47" stroke-width="22" stroke-dasharray="1.6 4.4"/>' +
  '<circle cx="100" cy="100" r="89" fill="none" stroke="#d9c89a" stroke-width="1.4" stroke-dasharray="3 4.5" opacity=".8"/>' +
  '<path d="M33.5 33.5A94 94 0 0 1 67.9 11.7" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="4" stroke-linecap="round"/>' +
  '<rect x="94" y="1" width="12" height="20" fill="#d6393f"/><rect x="94" y="1" width="12" height="3" fill="#ff8f94"/>' +
  '<g fill="#17191d" stroke="#3a3e46" stroke-width="2" stroke-linejoin="round">' +
  '<path d="M21 94L80 89L80 111L21 106Z"/><path d="M179 94L120 89L120 111L179 106Z"/><path d="M91 112L109 112L112 181L88 181Z"/></g>' +
  '<path d="M30 100H74M126 100H170M100 124V172" stroke="#7b828d" stroke-width="2"/>' +
  '<rect x="140" y="97" width="6" height="6" fill="#4cd964"/><rect x="152" y="97" width="6" height="6" fill="#f2b134"/>' +
  '<rect x="54" y="97" width="6" height="6" fill="#4b87e0"/><rect x="42" y="97" width="6" height="6" fill="#ece8dc"/>' +
  '<circle cx="100" cy="100" r="27" fill="#101216" stroke="#4a4f58" stroke-width="3"/>' +
  '<circle cx="100" cy="100" r="19" fill="#1d2026" stroke="#c1272d" stroke-width="3"/>' +
  '<path d="M93 93h7v7h-7zM100 100h7v7h-7z" fill="#ece8dc"/><path d="M100 93h7v7h-7zM93 100h7v7h-7z" fill="#0b0b0d"/></svg>';

/* ---------- BOOST PADS: new random layout every race, anywhere across the road ---------- */
const PAD_L = 66, PAD_W = 44, pads = [], padLayer = new THREE.Group(); scene.add(padLayer);
const padBaseTex = tex(16, 12, (g, w, h) => {
  g.fillStyle = '#f08a00'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < w; i++) { g.fillStyle = (i >> 1) & 1 ? '#17120a' : '#ffd23a'; g.fillRect(i, 0, 1, 2); g.fillRect(i, h - 2, 1, 2); }
  for (let j = 2; j < h - 2; j++) { g.fillStyle = (j >> 1) & 1 ? '#17120a' : '#ffd23a'; g.fillRect(0, j, 2, 1); g.fillRect(w - 2, j, 2, 1); }
});
const padArrowTex = tex(16, 16, g => {                       // pixel chevrons that scroll forward along the pad
  for (let y = 0; y < 16; y++) {
    const x = 13 - Math.floor(Math.abs(y - 7.5) - 0.5);
    g.fillStyle = '#7a3a00'; g.fillRect(x - 4, y, 1, 1); g.fillRect(x + 1, y, 1, 1);
    g.fillStyle = '#fff3a0'; g.fillRect(x - 3, y, 4, 1);
  }
}, 2, 1);
const padBox = new THREE.BoxGeometry(PAD_L, 1.4, PAD_W), padFlat = new THREE.PlaneGeometry(48, 24).rotateX(-Math.PI / 2);
const padBaseMat = new THREE.MeshBasicMaterial({ map: padBaseTex });
const padArrowMat = new THREE.MeshBasicMaterial({ map: padArrowTex, transparent: true, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const padConeMat = [0, 1, 2].map(() => new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x7a4a00 }));
const padCone = new THREE.ConeGeometry(10, 26, 4).toNonIndexed(); padCone.computeVertexNormals(); padCone.rotateZ(-Math.PI / 2);

function spawnPads() {
  padLayer.clear(); pads.length = 0;
  const want = clamp(Math.round(N / 70), 6, 12), gap = Math.max(22, Math.floor(N / (want * 1.8))), maxOff = HALF - PAD_W / 2 - 4;
  for (let tries = 0; pads.length < want && tries < 500; tries++) {
    const i = 14 + Math.floor(Math.random() * (N - 48));      // keeps clear of the start grid
    if (near[i] || pads.some(p => Math.min(Math.abs(p.i - i), N - Math.abs(p.i - i)) < gap)) continue;
    const r = road[i], off = (Math.random() * 2 - 1) * maxOff, g = new THREE.Group();
    g.position.set(r.x - r.ty * off, 0, r.y + r.tx * off); g.rotation.y = -Math.atan2(r.ty, r.tx);
    const base = new THREE.Mesh(padBox, padBaseMat); base.position.y = 1.1;
    const top = new THREE.Mesh(padFlat, padArrowMat); top.position.y = 1.95;
    g.add(base, top);
    const cones = [-26, 0, 26].map((x, k) => { const c = new THREE.Mesh(padCone, padConeMat[k]); c.position.x = x; g.add(c); return c; });
    padLayer.add(g); pads.push({ i, x: g.position.x, y: g.position.z, tx: r.tx, ty: r.ty, cones });
  }
}
function padHit(c) {
  c.boost = Math.min(100, c.boost + PAD_GAIN); c.padT = 1.3;                          // 1.3 s of free boost
  c.vx += Math.cos(c.a) * 110; c.vy += Math.sin(c.a) * 110;                           // instant kick
  for (let k = 0; k < 14; k++) puff(c.x, 6, c.y, jit(180), 40 + Math.random() * 70, jit(180), 0.5, 3, 0xffd34d, 0);
  pulse(c, true);
}
function animatePads(now) {
  padBaseMat.color.setScalar(0.85 + 0.15 * Math.sin(now / 160));
  padArrowTex.offset.x = -((now / 550) % 1);
  padConeMat.forEach((m, k) => { const s = 0.5 + 0.5 * Math.sin(now / 160 - k * 1.1); m.emissive.setRGB(0.7 * s, 0.45 * s, 0); });
  pads.forEach((p, i) => p.cones.forEach((c, k) => c.position.y = 40 + Math.sin(now / 280 + i * 1.7 + k * 0.8) * 3));
}

'''

# --- steering wheel ---
rx(r'^\.wheel[^\n]*\n', '', n=5, flags=re.M)
rep('.dash.off{display:none}\n', '.dash.off{display:none}\n' + NEW_CSS)
rep('<div class="wheel"><i></i><b></b></div>', '<div class="wheel">${WHEEL}</div>')

# --- boost pads ---
rep('/* ---------- SCENE REBUILD ---------- */', NEW_JS + '/* ---------- SCENE REBUILD ---------- */')
rx(r'\n  padPos\(\)\.forEach\(p => \{[^\n]*', '')                                  # old centre-line pads
rep('const idx0 = N - 4, p = road[idx0], nx = -p.ty, ny = p.tx;', 'spawnPads();\n  const idx0 = N - 4, p = road[idx0], nx = -p.ty, ny = p.tx;')
rep('c.hit = padPos().map(() => false);', 'c.hit = pads.map(() => false); c.padT = 0;')
rep("const boosting = !!held('boost') && c.boost > 0;",
    "const driven = !!held('boost') && c.boost > 0;\n  c.padT = Math.max(0, (c.padT || 0) - dt);\n  const boosting = driven || c.padT > 0;")
rep('if (boosting) { c.boost = Math.max(0, c.boost - BOOST_DRAIN * dt); if (!c.boosting) pulse(c); }',
    'if (driven) { c.boost = Math.max(0, c.boost - BOOST_DRAIN * dt); if (!c.boosting) pulse(c); }')
rep('padPos().forEach((p, i) => {', 'pads.forEach((p, i) => {')
rep('const hit = Math.hypot(c.x - p.x, c.y - p.y) < 36;',
    'const dx = c.x - p.x, dy = c.y - p.y, hit = Math.abs(dx * p.tx + dy * p.ty) < PAD_L / 2 + 4 && Math.abs(dy * p.tx - dx * p.ty) < PAD_W / 2 + 4;')
rep('if (hit && !c.hit[i]) { c.boost = Math.min(100, c.boost + PAD_GAIN); pulse(c, true); }', 'if (hit && !c.hit[i]) padHit(c);')
rep('g.drawImage(mini, 0, 0);',
    "g.drawImage(mini, 0, 0); g.fillStyle = '#ffd23a'; pads.forEach(p => g.fillRect(Math.round(3 + p.x * mini.k) - 2, Math.round(3 + p.y * mini.k) - 2, 4, 4));")
rx(r'  padMs\.forEach\([^\n]*', '  animatePads(now);')

# --- help text ---
rep('yellow pads and long drifts refill it.', 'amber pads (new random spots every race) give an instant speed burst and refill it, and so do long drifts.')
rep("'Yellow pads and long drifts refill your boost meter.'", "'Amber pads sit in new spots every race. Hit one for a free speed burst.'")

out.write_text(html, encoding='utf-8')
print('Updated', out)