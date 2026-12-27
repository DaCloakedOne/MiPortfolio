// The landing: flat vector mountains, spiky pines, birds, and the rider in silhouette.
// Every layer is drawn in screen-like units: y runs from -1 (bottom of the screen) to 1 (top),
// x uses the same unit, so 0 is the middle. Each layer is then scaled to sit at its own depth.
import * as THREE from 'three';
import { clamp, lerp, smooth, random, noise, fbm } from './noise.js';

export const SKY = 0xfddcc8;
const TONE = { cloud: 0xffede0, far: 0xff8546, farShade: 0xfb7439, mid: 0xff5d36, midShade: 0xf04e34, crimson: 0xcd2a3e, wood: 0xa8163a, maroon: 0x800433, wine: 0x530a34, ink: 0x2a1029 };
const TAN = Math.tan(21 * Math.PI / 180), EYE = 1.5, SPAN = 4.2;

// a mountain: straight flanks, slightly concave, with a crisp top
const peak = (x, at, h, w) => { const d = Math.abs(x - at) / w; return d >= 1 ? 0 : h * (1 - d) ** 1.12; };
const crag = (x, seed, size) => (noise(x * 26 + seed, seed) - .5) * size + (noise(x * 70 + seed, seed * 2) - .5) * size * .45;
const PEAKS = [[-2.75, .13, .6], [-1.98, .17, .55], [-1.2, .15, .5], [-.3, .1, .42], [.34, .27, .85], [1.12, .13, .5], [1.75, .11, .6], [2.5, .15, .6], [3.4, .13, .6]];
const HILLS = [[-3.1, .12, .7], [-2.35, .11, .55], [-1.62, .16, .62], [-.72, .09, .5], [.02, .06, .4], [.86, .12, .5], [1.45, .1, .5], [2.15, .13, .6], [2.95, .1, .6]];
const farY = x => -.15 + Math.max(...PEAKS.map(p => peak(x, ...p))) + crag(x, 3, .012);
const midY = x => -.22 + Math.max(...HILLS.map(p => peak(x, ...p))) + crag(x, 9, .016);
const crimsonY = x => -.33 + fbm(x * 1.9 + 4, 2, 3) * .24 + crag(x, 14, .012);
// the hill the rider travels along: rolling, never rough
export const trailY = x => -.37 + Math.sin(x * 2.5 + .5) * .055 + Math.sin(x * 4.6 + 2) * .022 + Math.sin(x * 1.1) * .03;
const wineY = x => -.72 + smooth(.35, 1.9, Math.abs(x + .1)) * .2 + fbm(x * 2.4 + 8, 5, 3) * .17 + crag(x, 21, .014);
const inkY = x => -.98 + smooth(.3, 1.75, Math.abs(x - .05)) * .36 + fbm(x * 1.7 + 2, 7, 3) * .22 + crag(x, 30, .012);

const flat = c => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
const geo = a => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
function hill(fy, step = .008) {
  const a = [];
  for (let x = -SPAN; x < SPAN; x += step) { const y = fy(x), z = fy(x + step); a.push(x, y, 0, x, -4, 0, x + step, z, 0, x + step, z, 0, x, -4, 0, x + step, -4, 0); }
  return geo(a);
}
// the darker side of each mountain, with a torn edge like cut lino
function flank(fy, list, seed) {
  const a = [], rnd = random(seed);
  for (const [at, h, w] of list) {
    const n = 22, l = []; for (let i = 0; i <= n; i++) { const t = i / n; l.push([at + w * (.13 * t + .87 * t ** 4) + (i ? ((rnd() - .5) * .05 + Math.sin(t * 9 + at) * .018) * t * (1 - t) * 2 : 0), t]); }
    for (let i = 0; i < n; i++) {
      const y0 = fy(at) - l[i][1] * h, y1 = fy(at) - l[i + 1][1] * h, r0 = at + w * (l[i][1]), r1 = at + w * (l[i + 1][1]);
      const e = (x, y) => [x, Math.min(y, fy(x) - .001), .002];
      a.push(...e(l[i][0], y0), ...e(l[i + 1][0], y1), ...e(r1, y1), ...e(l[i][0], y0), ...e(r1, y1), ...e(r0, y0));
    }
  }
  return geo(a);
}
// a spruce: a thin trunk and ragged, drooping branches
function pine(a, x, y, h, rnd) {
  const n = 9 + Math.floor(h * 34), w = h * (.17 + rnd() * .07), full = rnd() < .45, lean = (rnd() - .5) * h * .02;
  a.push(x - h * .012, y - .03, 0, x + h * .012, y - .03, 0, x + lean, y + h, 0);
  for (let i = 0; i < n; i++) {
    const t = i / n, by = y + h * (.1 + t * .86), size = w * (1 - t) ** .82 + h * .012, tall = h / n;
    for (const s of [-1, 1]) {
      const len = size * (full ? .85 + rnd() * .25 : .55 + rnd() * .6), cx = x + lean * t;
      a.push(cx, by + tall * 1.25, 0, cx, by - tall * .35, 0, cx + s * len, by - tall * (.55 + rnd() * .5), 0);
      if (h > .2) a.push(cx + s * len * .25, by + tall * .2, 0, cx + s * len * .5, by - tall * .9, 0, cx + s * len * .72, by - tall * .2, 0);
    }
  }
}
function forest(fy, count, [x0, x1], [h0, h1], seed, gapAt = .4, sink = 0) {
  const a = [], rnd = random(seed);
  for (let i = 0, tries = 0; i < count && tries < count * 8; tries++) {
    const x = lerp(x0, x1, rnd()); if (noise(x * 3.1 + seed, seed) < gapAt) continue;
    pine(a, x, fy(x) - rnd() * sink - .01, lerp(h0, h1, rnd() ** 1.5), rnd); i++;
  }
  return geo(a);
}
function streaks(seed) {
  const a = [], rnd = random(seed);
  for (const [cx, cy, w, n] of [[-.72, .045, .62, 9], [.98, .055, .7, 10], [.3, .1, .75, 4], [-2.2, .06, .5, 6], [2.5, .05, .6, 7]]) for (let i = 0; i < n; i++) {
    const l = w * (.35 + rnd() * .65), x = cx + (rnd() - .5) * w * .7, y = cy + (i / n - .5) * .1, h = .0035 + rnd() * .005;
    a.push(x - l / 2, y, 0, x - l * .2, y + h, 0, x - l * .15, y - h, 0, x - l * .2, y + h, 0, x + l * .25, y + h * .8, 0, x - l * .15, y - h, 0, x + l * .25, y + h * .8, 0, x + l * .2, y - h, 0, x - l * .15, y - h, 0, x + l * .25, y + h * .8, 0, x + l / 2, y + h * .2, 0, x + l * .2, y - h, 0);
  }
  return geo(a);
}

// birds: two bent wings each, redrawn as they flap
function flock() {
  const rnd = random(23), birds = [];
  const add = (n, cx, cy, rx, ry, s0, s1, speed) => { for (let i = 0; i < n; i++) birds.push({ x: cx + (rnd() - .5) * rx, y: cy + (rnd() - .5) * ry, s: lerp(s0, s1, rnd()), f: 5 + rnd() * 3, p: rnd() * 6.3, speed: speed * (.9 + rnd() * .2) }); };
  add(9, .86, .1, .5, .13, .014, .024, .018); add(6, -.5, .08, .34, .07, .008, .013, .011); add(5, -1.6, .1, .3, .08, .011, .017, .015);
  const pos = new Float32Array(birds.length * 36), g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mesh = new THREE.Mesh(g, flat(TONE.wine)); mesh.frustumCulled = false;
  mesh.userData.fly = (t, half) => {
    const lap = half * 2 + 1; let k = 0;
    for (const b of birds) {
      const x = ((b.x + t * b.speed + half + .5) % lap + lap) % lap - half - .5, y = b.y + Math.sin(t * .5 + b.p) * .008;
      const glide = smooth(-.2, .5, Math.sin(t * .45 + b.p * 2)), up = lerp(.32, Math.sin(t * b.f + b.p) * .75, glide), s = b.s, th = s * .17;
      for (const d of [-1, 1]) {
        const mx = x + d * s * .5, my = y + s * (.18 + up * .5), tx = x + d * s * 1.05, ty = y + s * up * .75;
        for (const v of [x, y + th * .5, x, y - th * .7, mx, my, mx, my, x, y - th * .7, mx, my - th, mx, my, mx, my - th, tx, ty]) { pos[k++] = v; if (k % 3 === 2) pos[k++] = 0; }
      }
    }
    g.attributes.position.needsUpdate = true;
  };
  mesh.userData.fly(0, 2); return mesh;
}

export function buildLanding(calm) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 1, 200), layers = []; cam.position.y = EYE;
  const layer = (depth, ...parts) => { const g = new THREE.Group(); parts.forEach(([geometry, color, z = 0]) => { const m = new THREE.Mesh(geometry, flat(color)); m.position.z = z; m.frustumCulled = false; g.add(m); }); g.position.set(0, EYE, -depth); g.userData.k = depth * TAN; g.scale.setScalar(g.userData.k); scene.add(g); layers.push(g); return g; };
  const clouds = layer(118, [streaks(4), TONE.cloud]).children[0].material; clouds.transparent = true;
  const birds = flock(), air = layer(108); air.add(birds);
  layer(100, [hill(farY), TONE.far], [flank(farY, PEAKS, 5), TONE.farShade, .001]);
  layer(82, [hill(midY), TONE.mid], [flank(midY, HILLS, 8), TONE.midShade, .001]);
  layer(64, [hill(crimsonY), TONE.crimson], [forest(crimsonY, 210, [-SPAN, SPAN], [.05, .15], 3, .42, .02), TONE.crimson]);
  layer(54, [forest(x => trailY(x) - .05, 330, [-SPAN, SPAN], [.1, .25], 6, .4, .05), TONE.wood]);
  const trail = layer(44, [hill(trailY), TONE.maroon]);
  layer(39, [forest(x => trailY(x) - .24, 210, [-SPAN, SPAN], [.09, .2], 27, .38, .07), 0x6a0634]);
  layer(34, [hill(wineY), TONE.wine], [forest(wineY, 230, [-SPAN, SPAN], [.12, .3], 12, .34, .06), TONE.wine]);
  layer(25, [hill(inkY), TONE.ink], [forest(inkY, 105, [-SPAN, SPAN], [.18, .42], 19, .42, .04), TONE.ink]);

  let rider; const api = {
    scene, cam,
    // shade: a Rider whose materials are already painted flat
    setRider(shade) { rider = shade; scene.add(shade.root); shade.root.scale.setScalar(1.6); },
    // t: seconds, leave: 0..1.1 screens scrolled, pan: -1..1 from the cursor
    update(t, dt, leave, pan, aspect) {
      if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
      cam.position.x = calm ? 0 : cam.position.x + (pan * .55 - cam.position.x) * Math.min(1, dt * 3);
      const n = layers.length - 1;
      layers.forEach((g, i) => { const d = (n - i) * .032, k = smooth(.08 + d, .74 + d, leave); g.position.y = EYE - 1.75 * g.userData.k * k * k; });
      clouds.opacity = 1 - smooth(.08, .4, leave); air.position.y = EYE + leave * leave * 70;   // clouds fade and birds climb away
      birds.userData.fly(calm ? 0 : t, Math.max(1.2, aspect));
      if (!rider) return;
      const half = aspect + .25, k = trail.userData.k, x = calm ? aspect * .3 : ((t * .062 + leave * .5 + half * .72) % (half * 2)) - half;
      const slope = (trailY(x + .03) - trailY(x - .03)) / .06;
      rider.pos.set(x * k, trail.position.y + trailY(x) * k - .06, trail.position.z + .5);
      rider.update(dt, Math.PI / 2, calm ? 0 : 6); rider.root.rotation.x = -Math.atan(slope); rider.root.rotation.z = 0;
    },
  };
  return api;
}
