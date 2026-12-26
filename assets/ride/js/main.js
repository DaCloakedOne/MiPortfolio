// The ride: one scroll position drives the camera, the rider and the time of day.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, smooth } from './noise.js';
import * as W from './world.js';
import { loadRider } from './rider.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IMG = 'assets/ride/img/';

/* ---- content comes from the page ---- */
const projects = $$('.project').map(el => ({ el, id: el.id, images: +el.dataset.images, color: el.dataset.color, ink: el.dataset.ink, sign: el.dataset.sign.split('|'), title: el.querySelector('h3').textContent, kind: el.querySelector('.kind').textContent }));
const stops = $$('.stops li').map(el => ({ el, short: el.dataset.short, year: el.dataset.year, kind: el.dataset.kind }));

// Without WebGL the page stays a normal page: add the thumbnails and stop here.
function plain() { for (const p of projects) { const i = new Image(900, 900); i.loading = 'lazy'; i.alt = ''; i.src = `${IMG}${p.id}.webp`; p.el.prepend(i); } }

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch { plain(); }
if (renderer) start();

function start() {
root.classList.add('ride');
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let ratio = Math.min(devicePixelRatio, 2);

/* ---- chapters, measured in screens of scrolling ---- */
const ROAD_IN = 1.25, WORKS_END = ROAD_IN + projects.length * .42 + .3, MAP = WORKS_END + 1.1, GAP = .75;
const MAP_END = MAP + (stops.length - 1) * GAP, LEAVE = MAP_END + .35, FINISH = MAP_END + 1.55;
let U = innerHeight, vw = innerWidth, vh = innerHeight, tall = false;
const spacing = 15, boardZ = i => 92 - i * spacing, CAM0 = 140, CAM1 = boardZ(projects.length - 1) + 17;
const camAt = T => lerp(CAM0, CAM1, clamp((T - .6) / (WORKS_END - .6)));
const boardT = i => .6 + (CAM0 - (boardZ(i) + 16)) / (CAM0 - CAM1) * (WORKS_END - .6);

/* ---- scenes ---- */
const sky = new THREE.Scene(), world = new THREE.Scene(), stage = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(42, 1, .3, 900), skyCam = new THREE.PerspectiveCamera(42, 1, 1, 3000), stageCam = new THREE.PerspectiveCamera(42, 1, 1, 200);
const time = { value: 0 }, col = h => ({ value: new THREE.Color(h) });
const u = { uTopSky: col(0), uMidSky: col(0), uHaze: col(0), uLit: col(0), uShade: col(0), uSnow: col(0), uSunDir: { value: new THREE.Vector3(0, 1, 0) } };
const skyThings = W.buildSky(u), range = W.buildRange(u); sky.add(skyThings, range);

// time of day: dawn, morning, noon, late afternoon, night
const DAY = [
  { uTopSky: 0xe98f8c, uMidSky: 0xf7bfa4, uHaze: 0xf9d3b8, uLit: 0xe5a09b, uShade: 0xb56d86, uSnow: 0xffece0, sunDisc: 0xe8412a, dir: [.47, .335, -1], sun: 0xffc9a0, sunI: 2.2, amb: 0xffd9cc, gnd: 0x8a5a78, ambI: 1.5, stars: 0, cloud: .55 },
  { uTopSky: 0xf3cfa4, uMidSky: 0xf9e0bb, uHaze: 0xf9e7cd, uLit: 0xe2a396, uShade: 0xa66f8c, uSnow: 0xfff6ee, sunDisc: 0xffa66b, dir: [.46, .3, -.9], sun: 0xffe0b8, sunI: 2.5, amb: 0xf6e4d8, gnd: 0x99727f, ambI: 1.65, stars: 0, cloud: .8 },
  { uTopSky: 0x4fb3c4, uMidSky: 0x9fdad2, uHaze: 0xe6efd9, uLit: 0xd9a08c, uShade: 0x8f6c94, uSnow: 0xffffff, sunDisc: 0xfff3c4, dir: [.62, .52, -.8], sun: 0xfff2d6, sunI: 2.7, amb: 0xdff3f2, gnd: 0xa88a86, ambI: 1.75, stars: 0, cloud: .95 },
  { uTopSky: 0xe9a45f, uMidSky: 0xf6cf98, uHaze: 0xf6dcb4, uLit: 0xe0966c, uShade: 0x8b4f74, uSnow: 0xfff0dc, sunDisc: 0xffe0a0, dir: [.6, .35, -.6], sun: 0xffe3b4, sunI: 2.9, amb: 0xfbe6d6, gnd: 0x9a6a80, ambI: 1.6, stars: 0, cloud: .6 },
  { uTopSky: 0x120f2e, uMidSky: 0x2f2257, uHaze: 0x7c3f72, uLit: 0x6d4a86, uShade: 0x2c1f4f, uSnow: 0xcdbfe6, sunDisc: 0xfff0cf, dir: [1, .3, -.12], sun: 0xa9b2ff, sunI: .85, amb: 0x7a72c4, gnd: 0x2d2148, ambI: .95, stars: 1, cloud: .1 },
].map(k => Object.fromEntries(Object.entries(k).map(([n, v]) => [n, Array.isArray(v) ? new THREE.Vector3(...v).normalize() : typeof v === 'number' && v > 9 ? new THREE.Color(v) : v])));
const now = { sunDisc: new THREE.Color(), dir: new THREE.Vector3() };
const sun = new THREE.DirectionalLight(), ambient = new THREE.HemisphereLight();
sun.castShadow = true; sun.shadow.mapSize.setScalar(vw < 800 ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .06; sun.shadow.camera.near = 1; sun.shadow.camera.far = 260;
world.add(sun, sun.target, ambient); world.fog = new THREE.Fog(0xffffff, 90, 470);
function setDay(t) {
  const i = Math.min(DAY.length - 2, Math.floor(t)), f = t - i, a = DAY[i], b = DAY[i + 1];
  for (const n of ['uTopSky', 'uMidSky', 'uHaze', 'uLit', 'uShade', 'uSnow']) u[n].value.lerpColors(a[n], b[n], f);
  now.sunDisc.lerpColors(a.sunDisc, b.sunDisc, f); now.dir.lerpVectors(a.dir, b.dir, f); if (tall && i === 0) now.dir.set(lerp(.12, now.dir.x, f), lerp(.25, now.dir.y, f), -1); now.dir.normalize();
  u.uSunDir.value.copy(now.dir).setZ(now.dir.z + .9).normalize();
  sun.color.lerpColors(a.sun, b.sun, f); sun.intensity = lerp(a.sunI, b.sunI, f);
  ambient.color.lerpColors(a.amb, b.amb, f); ambient.groundColor.lerpColors(a.gnd, b.gnd, f); ambient.intensity = lerp(a.ambI, b.ambI, f);
  world.fog.color.copy(u.uHaze.value);
  const s = skyThings.userData; s.sun.material.color.copy(now.sunDisc); s.sun.position.copy(now.dir).multiplyScalar(1250);
  s.stars.material.opacity = lerp(a.stars, b.stars, f); s.stars.visible = s.stars.material.opacity > .01; s.cloudMat.opacity = lerp(a.cloud, b.cloud, f);
}

/* ---- build the world ---- */
const paper = W.buildStage(); stage.add(paper);
const boards = projects.map((p, i) => { const b = W.buildBoard(p); b.userData.i = i; world.add(b); return b; });
const stones = stops.map(s => { const g = W.buildStone(s.short, s.year, s.kind); world.add(g); return g; });
const stopU = W.STOPS.map(W.roadU), ringGeo = new THREE.CircleGeometry(1.5, 40).rotateX(-Math.PI / 2), dotGeo = new THREE.CircleGeometry(.95, 40).rotateX(-Math.PI / 2);
const dots = W.STOPS.map(p => { const g = new THREE.Group(), a = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xfff6ec })), b = new THREE.Mesh(dotGeo, new THREE.MeshBasicMaterial({ color: 0x4d3f58 })); a.position.y = .12; b.position.y = .15; g.add(a, b); g.position.copy(p); g.userData.dot = b; world.add(g); return g; });
const trail = W.buildTrail(stopU[0]), camp = W.buildCamp(), gantry = W.buildGantry(103);
world.add(W.buildTerrain(), W.buildWater(time), W.buildRoad(), trail, camp, gantry, W.buildPlants(W.STOPS.map(p => ({ x: p.x, z: p.z, r: 13 })).concat({ x: W.CAMP.x + 2, z: W.CAMP.z, r: 17 })));
const pm = new THREE.PMREMGenerator(renderer); world.environment = pm.fromScene(new RoomEnvironment(), .04).texture; world.environmentIntensity = .55;

let rider, shade;
loadRider('assets/ride/rider.glb', calm).then(([a, b]) => {
  rider = a; shade = b; rider.pos.set(-1.4, .06, CAM0 + 6); world.add(rider.root); stage.add(shade.root); shade.root.scale.setScalar(2.3);
}).catch(e => console.warn('The rider could not be loaded', e));

// billboards repaint once the font and their thumbnails arrive
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
(async () => {
  try { await Promise.all([document.fonts.load('700 40px "Ride"'), document.fonts.load('400 40px "Ride"')]); } catch {}
  stones.forEach((s, i) => s.userData.paint(s.userData.on)); world.remove(gantry); world.add(W.buildGantry(103));
  boards.forEach(b => b.userData.draw());
  for (const [i, p] of projects.entries()) try { boards[i].userData.draw(await load(`${IMG}${p.id}.webp`)); } catch {}
})();

/* ---- layout ---- */
const topUp = new THREE.Vector3();
let stoneSize = 2.7, riderSize = 2.5;
function layout() {
  const w = innerWidth, h = innerHeight;
  if (w !== vw || Math.abs(h - U) > 130 || !layout.done) U = h;        // ignore phone address bars sliding away
  const keep = layout.done ? target : null; layout.done = true;
  vw = w; vh = h; tall = w / h < .9;
  $('#hero').style.height = ROAD_IN * U + 'px'; $('#portfolio').style.height = (WORKS_END + .9 - ROAD_IN) * U + 'px';
  $('#resume').style.height = (FINISH - WORKS_END - .9) * U + 'px'; $('#contact').style.height = Math.max(U, h) + 'px';
  projects.forEach((p, i) => p.el.style.top = (boardT(i) - ROAD_IN) * U + 'px');
  if (keep !== null) scrollTo({ top: keep * U, behavior: 'instant' });
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  for (const c of [cam, skyCam, stageCam]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  const bx = tall ? 4.7 : 7.9, bs = tall ? .62 : 1;
  boards.forEach((b, i) => { const side = i % 2 ? 1 : -1; b.position.set(side * bx, 0, boardZ(i)); b.rotation.y = -side * (tall ? .22 : .36); b.scale.setScalar(bs); });
  topUp.set(tall ? 1 : 0, 0, tall ? 0 : -1); stoneSize = tall ? 3.7 : 2.7; riderSize = tall ? 3.8 : 3.1;
  stones.forEach((s, i) => {
    const p = W.STOPS[i], next = W.STOPS[i + 1] || { z: p.z + 1 }, above = next.z > p.z; s.userData.above = above;
    s.rotation.order = 'YXZ'; s.rotation.set(-1.08, tall ? -Math.PI / 2 : 0, 0);
    if (tall) s.position.set(p.x - stoneSize * 1.05, .8, p.z + (above ? -1 : 1) * (stoneSize + 4.4));
    else s.position.set(p.x, .8, p.z + (above ? -4.6 : 4.4 + stoneSize * 2.15));
    s.scale.setScalar(stoneSize);
  });
}

/* ---- input ---- */
let target = scrollY / innerHeight, T = target, hover = -1, opened = -1, openK = 0, page = 0;
const mouse = new THREE.Vector2(-.12, -.45), ray = new THREE.Raycaster(); let seen = false;
addEventListener('scroll', () => { target = scrollY / U; }, { passive: true });
addEventListener('resize', layout);
addEventListener('pointermove', e => { mouse.set(e.clientX / vw * 2 - 1, 1 - e.clientY / vh * 2); seen = true; if (e.pointerType === 'mouse') pick(e.target); }, { passive: true });
const interactive = t => t.closest?.('a,button,#panel,#bar');
function hit() {
  if (T < .75 || T > WORKS_END + .35 || openK > .02) return -1;
  ray.setFromCamera(mouse, cam); ray.far = 75;
  const h = ray.intersectObjects(boards.flatMap(b => [b.userData.face, b.userData.frame]))[0];
  return h ? h.object.parent.userData.i : -1;
}
function pick(t) { hover = opened < 0 && !interactive(t) ? hit() : -1; root.classList.toggle('pointing', hover >= 0); }
addEventListener('click', e => {
  if (interactive(e.target)) return;
  mouse.set(e.clientX / vw * 2 - 1, 1 - e.clientY / vh * 2);
  if (opened >= 0) { ray.setFromCamera(mouse, cam); ray.far = 60; if (ray.intersectObject(boards[opened].userData.face).length) flip(1); return; }
  const i = hit(); if (i >= 0) open(i);
});
// anchors jump along the ride
const anchors = { hero: 0, portfolio: ROAD_IN, resume: MAP, contact: FINISH, about: MAP, otherportfolios: FINISH };
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute('href').slice(1);
  if (!(id in anchors)) return; e.preventDefault(); go(anchors[id]); history.replaceState(null, '', '#' + id);
});
const go = (t, now) => scrollTo({ top: t * U, behavior: calm || now ? 'instant' : 'smooth' });
// each project gets a button for keyboards and screen readers
projects.forEach((p, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = `Open ${p.title}`; p.el.append(b); p.button = b;
  p.el.querySelectorAll('a').forEach(a => a.tabIndex = -1);
  b.addEventListener('focus', () => { if (opened < 0 && b.matches(':focus-visible')) { go(boardT(i)); hover = i; } });
  b.addEventListener('blur', () => { if (hover === i) hover = -1; });
  b.addEventListener('click', () => open(i));
});

/* ---- billboard view ---- */
const panel = $('#panel'), info = $('#panel .info'), slide = document.createElement('canvas'); slide.width = 1600; slide.height = 900;
const sx = slide.getContext('2d'), slideTex = new THREE.CanvasTexture(slide); slideTex.colorSpace = THREE.SRGBColorSpace; slideTex.anisotropy = 8;
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); let pics = [], move = null, lastFocus;
function paintSlide(img, dx) {
  if (!img) return; const pad = img.width / img.height > 1.6 ? 0 : 30, k = Math.min((1600 - pad * 2) / img.width, (900 - pad * 2) / img.height), w = img.width * k, h = img.height * k;
  if (!img.edge) { probe.drawImage(img, 3, 3, 1, 1, 0, 0, 1, 1); img.edge = `rgb(${[...probe.getImageData(0, 0, 1, 1).data].slice(0, 3)})`; }
  sx.fillStyle = img.edge; sx.fillRect(dx, 0, 1600, 900); sx.drawImage(img, dx + (1600 - w) / 2, (900 - h) / 2, w, h);
}
async function show(n, dir) {
  const p = projects[opened], me = opened; page = (n + p.images) % p.images; $('#count').textContent = `${page + 1} of ${p.images}`;
  const want = page; let img; try { img = await (pics[want] ||= load(`${IMG}${p.id}-${want + 1}.webp`)); } catch { return; }
  if (opened !== me || page !== want) return;
  pics[(want + 1) % p.images] ||= load(`${IMG}${p.id}-${(want + 1) % p.images + 1}.webp`); pics[(want + 1) % p.images].catch(() => {});
  const from = move?.to; move = { from, to: img, dir, k: from && dir && !calm ? 0 : 1 };
  paintSlide(img, move.k < 1 ? 1600 * dir : 0); if (move.k < 1) paintSlide(from, 0); slideTex.needsUpdate = true;
  const m = boards[me].userData.face.material; if (m.map !== slideTex) m.map = slideTex;
}
const flip = d => { if (opened >= 0 && projects[opened].images > 1) show(page + d, d); };
function open(i) {
  if (opened >= 0) return; opened = i; hover = -1; pics = []; move = null; lastFocus = document.activeElement; root.classList.remove('pointing');
  const p = projects[i]; info.replaceChildren(); const h = document.createElement('h2'); h.id = 'panel-title'; h.textContent = p.title;
  for (const n of p.el.children) if (n.tagName !== 'BUTTON' && n.tagName !== 'H3') { const c = n.cloneNode(true); c.querySelectorAll('a').forEach(a => a.removeAttribute('tabindex')); info.append(c); }
  info.querySelector('.kind').after(h); $('.slides').classList.toggle('one', p.images < 2);
  panel.hidden = false; root.classList.add('open'); $('main').inert = $('#bar').inert = true; $('#back').focus({ preventScroll: true });
  if (Math.abs(target - boardT(i)) > .5) go(boardT(i), true);
  history.replaceState(null, '', '#' + p.id); show(0, 0);
}
function close() {
  if (opened < 0) return; const b = boards[opened]; b.userData.face.material.map = b.userData.tex;
  closing = opened; opened = -1; panel.hidden = true; root.classList.remove('open'); $('main').inert = $('#bar').inert = false;
  history.replaceState(null, '', '#portfolio'); (lastFocus && lastFocus !== document.body ? lastFocus : document.body).focus?.({ preventScroll: true });
}
let closing = 0;
$('#back').onclick = close; $('#prev').onclick = () => flip(-1); $('#next').onclick = () => flip(1);
addEventListener('keydown', e => {
  if (opened < 0) return;
  if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') flip(1); else if (e.key === 'ArrowLeft') flip(-1);
  else if (e.key === 'Tab') { const f = [...panel.querySelectorAll('a,button')].filter(x => x.offsetParent && getComputedStyle(x).visibility !== 'hidden'), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
  else return; if (e.key.startsWith('Arrow')) e.preventDefault();
});
let swipe = null;
addEventListener('touchstart', e => { swipe = opened >= 0 && !e.target.closest('#panel') ? e.touches[0].clientX : null; }, { passive: true });
addEventListener('touchend', e => { if (swipe === null) return; const d = e.changedTouches[0].clientX - swipe; if (Math.abs(d) > 45) flip(d < 0 ? 1 : -1); }, { passive: true });
addEventListener('touchmove', e => { if (opened >= 0 && !e.target.closest('#panel')) e.preventDefault(); }, { passive: false });

/* ---- camera poses ---- */
const pose = () => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() }), chase = pose(), over = pose(), lake = pose(), front = pose();
const m4 = new THREE.Matrix4(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const look = (o, x, y, z, up = UP) => o.q.setFromRotationMatrix(m4.lookAt(o.p, v.set(x, y, z), up));
const TAN = Math.tan(21 * Math.PI / 180);
function frontPose(i) {                                 // straight in front of a billboard, leaving room for the panel
  const b = boards[i], s = b.scale.x, bar = tall ? 14 : 24;
  const aw = tall ? vw : vw - panel.offsetWidth, ah = tall ? vh * .46 : vh;
  const px = Math.min((aw - bar * 2) / ((W.BOARD.w + .4) * s), (ah - bar * 2) / ((W.BOARD.h + .4) * s)) * (tall ? 1 : .94), d = vh / 2 / (TAN * px);
  const n = v.set(Math.sin(b.rotation.y), 0, Math.cos(b.rotation.y)), r = v2.set(n.z, 0, -n.x);
  front.p.set(b.position.x, W.BOARD.y * s, b.position.z).addScaledVector(n, d).addScaledVector(r, (vw - aw) / 2 / px);
  if (!tall) front.p.y = Math.max(front.p.y - .25 * vh / 900, 1);
  front.q.setFromAxisAngle(UP, b.rotation.y);
}

/* ---- every frame ---- */
if (matchMedia('(pointer: coarse)').matches) $('#tip').textContent = 'Tap a billboard to pull over';
const card = $('#card'), tip = $('#tip'), navs = $$('#bar nav a'), clock = new THREE.Clock(), tgt = new THREE.Vector3(), tan = new THREE.Vector3(), before = new THREE.Vector3();
let camWas = null, active = -1, frames = 0, slow = 0, lastWave = 0, railS = null;
const endS = W.ROAD_TOP - (CAM1 - 9);
function railAt(T) {                                    // distance along the road once the map view begins
  const L = W.roadLength;
  if (T < MAP) return lerp(endS, stopU[0] * L, smooth(WORKS_END, MAP, T));
  if (T < LEAVE) { const j = clamp((T - MAP) / GAP, 0, stops.length - 1), k = Math.min(stops.length - 2, Math.floor(j)), f = j - k; return lerp(stopU[k], stopU[k + 1], lerp(f, smooth(.12, .88, f), .85)) * L; }
  return lerp(stopU[stops.length - 1], .996, smooth(LEAVE, FINISH - .15, T)) * L;
}
function frame() {
  const dt = Math.min(clock.getDelta(), .05); time.value += calm ? 0 : dt; const t = time.value;
  T = calm ? target : T + (target - T) * (1 - Math.exp(-dt * 5.5)); if (Math.abs(target - T) < .0002) T = target;
  const a = smooth(.12, 1.1, T), b = smooth(WORKS_END, MAP, T), c = smooth(LEAVE, FINISH - .1, T), camZ = camAt(T);
  const wantOpen = opened >= 0 ? 1 : 0; openK = calm ? wantOpen : clamp(openK + (wantOpen - openK > 0 ? 1 : wantOpen - openK < 0 ? -1 : 0) * dt / .95); if (Math.abs(openK - wantOpen) < dt) openK = wantOpen;
  const ok = openK * openK * (3 - 2 * openK);
  setDay(clamp((T - .1) / 1.1) * 2 + b + c);

  // rider
  if (rider) {
    before.copy(rider.pos);
    if (T < WORKS_END) {
      railS = null; let ahead, x;
      if (opened >= 0) { const q = boards[opened], s = q.scale.x, n = v.set(Math.sin(q.rotation.y), 0, Math.cos(q.rotation.y)); tgt.copy(q.position).addScaledVector(n, 1.7 * s).addScaledVector(v2.set(n.z, 0, -n.x), -2.7 * s); }
      else {
        const dir = v.set(mouse.x, mouse.y, .5).unproject(cam).sub(cam.position).normalize();
        const far = tall ? 15 : 15, near = tall ? 11 : 7.2; ahead = dir.y < -.02 && dir.z < 0 ? clamp(cam.position.y / -dir.y * -dir.z, near, far) : far;
        x = dir.z < -.05 && openK < .3 ? cam.position.x + dir.x / -dir.z * ahead : -1.4;
        if (!seen) { x = -1.5; ahead = tall ? 11.5 : 9.5; }
        const enter = smooth(.45, 1.05, T); tgt.set(clamp(x, tall ? -1.8 : -2.9, tall ? 1.8 : 2.9), 0, camZ - lerp(-5, ahead, enter));
      }
      const drift = camWas === null || opened >= 0 ? 0 : camZ - camWas; camWas = camZ; rider.pos.z += drift;   // ride along with the camera, then steer to the cursor
      if (Math.abs(tgt.z - rider.pos.z) > 45 || calm) rider.pos.copy(tgt);
      const vel = v.subVectors(tgt, rider.pos).multiplyScalar(4.2); vel.clampLength(0, 60); rider.pos.addScaledVector(vel, dt); vel.z += drift / Math.max(dt, .004);
      const sp = vel.length(), back = vel.z > 7 || opened >= 0 && sp > 1.5;
      rider.update(dt, sp > .8 ? back ? Math.atan2(vel.x, vel.z) : Math.atan2(vel.x * .55, Math.min(vel.z, -6)) : opened >= 0 ? boards[opened].rotation.y + 2.5 : Math.PI, sp);
    } else {
      const s = railAt(T); if (railS === null || Math.abs(s - railS) > 60) railS = s; const old = railS; railS = calm ? s : railS + (s - railS) * Math.min(1, dt * 9);
      const q = clamp(railS / W.roadLength); W.road.getPointAt(q, tgt); W.road.getTangentAt(q, tan); const ds = (railS - old) / Math.max(dt, .001);
      const k = smooth(WORKS_END, WORKS_END + .4, T); rider.pos.x = tgt.x + (1 - k) * -1.4; rider.pos.z = lerp(rider.pos.z + (tgt.z - rider.pos.z) * Math.min(1, dt * 9), tgt.z, k);
      if (Math.abs(ds) > .5) rider.dir = ds < 0 && b > .4 ? -1 : 1; const d = rider.dir || 1;
      rider.update(dt, Math.atan2(tan.x * d, tan.z * d), Math.abs(ds) / 2, 9);
      if (c > .985 && t - lastWave > 7) { rider.wave(); lastWave = t; } if (c < .9) lastWave = t - 6;
    }
    rider.pos.y = .06; rider.root.scale.setScalar(lerp(lerp(1, riderSize, b), 1, smooth(.1, .75, c)) * (tall ? 1 - .36 * ok : 1));
    rider.root.visible = T > .4;
  }

  // camera
  const sway = calm ? 0 : mouse.x * .5 * (1 - b);
  chase.p.set(sway, lerp(8.5, tall ? 3.5 : 3.1, a), camZ); look(chase, sway * .6, lerp(8.3, tall ? 2.9 : 2.75, a), camZ - 20);
  const s = railAt(Math.max(T, WORKS_END)) / W.roadLength; W.road.getPointAt(clamp(s), tgt);
  const H = tall ? 44 / (2 * TAN * vw / vh) : Math.max(86 / (2 * TAN * vw / vh), 56), lead = tall ? 7 : 11 * (1 - c);
  tgt.x += lead; tgt.z = lerp(tgt.z, -231, smooth(MAP - .5, MAP, T) * (tall ? .5 : .82));
  over.p.copy(tgt).addScaledVector(topUp, -H * .24); over.p.y = H; look(over, tgt.x, 0, tgt.z, topUp);
  const e = W.CAMP; lake.p.set(e.x - 8.8, 2.2, e.z + 2.2); if (tall) lake.p.x -= 4.5; look(lake, lake.p.x + 26, tall ? -3.4 : 3.2, lake.p.z + (tall ? -9 : -25));
  cam.position.lerpVectors(chase.p, over.p, b); cam.quaternion.slerpQuaternions(chase.q, over.q, b);
  if (c > 0) { cam.position.lerp(lake.p, c); cam.quaternion.slerp(lake.q, c); }
  if (openK > 0) { frontPose(opened >= 0 ? opened : closing); cam.position.lerp(front.p, ok); cam.quaternion.slerp(front.q, ok); }
  // on phones the panel fills the lower half, so shift the lens to lift the billboard above it
  const shift = tall ? Math.round(vh * .27 * ok) : 0;
  if (shift !== frame.shift) { frame.shift = shift; for (const x of [cam, skyCam]) shift ? x.setViewOffset(vw, vh, 0, shift, vw, vh) : x.clearViewOffset(); }
  cam.updateMatrixWorld(); skyCam.quaternion.copy(cam.quaternion); skyThings.userData.sun.quaternion.copy(cam.quaternion);

  // opening ridges fold away as you start to move
  const showStage = T < 1.12; stage.visible = showStage;
  if (showStage) {
    paper.userData.layers.forEach(([m, drop], i) => { const k = smooth(.08 + (3 - i) * .06, .78 + (3 - i) * .08, T); m.position.y = -drop * k * k; m.scale.setScalar(1 + k * .25); });
    stageCam.position.y = 1.5; stageCam.position.x = calm ? 0 : mouse.x * .35; skyCam.rotateX(.125 * (1 - a));
    if (shade) {
      const span = Math.min(34, 40 * TAN * vw / vh + 3), x = calm ? span * .35 : ((t * 2.3 + T * 14 + span * 1.25) % (span * 2)) - span, L = paper.userData.trail, k = L.scale.x;
      const y = W.trailY(x / k), sl = (W.trailY(x / k + .6) - W.trailY(x / k - .6)) / 1.2; shade.pos.set(x, y * k + L.position.y - .05, -39.6);
      shade.update(dt, Math.PI / 2, calm ? 0 : 6); shade.root.rotation.x = -Math.atan(sl); shade.root.rotation.z = 0;
    }
  }

  // light follows the action
  const f = b > .5 ? tgt : v2.set(0, 0, camZ - 22), half = lerp(34, tall ? 62 : 52, b) * lerp(1, .5, c), sc = sun.shadow.camera;
  sun.target.position.copy(f); sun.position.copy(now.dir).setY(Math.max(now.dir.y, .55)).normalize().multiplyScalar(130).add(f);
  if (Math.abs(sc.right - half) > .5) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
  skyThings.userData.clouds.rotation.y = t * .003;
  const cp = camp.userData; cp.light.intensity = c * (26 + Math.sin(t * 11) * 4 + Math.sin(t * 23) * 3); cp.flames.forEach((m, i) => m.scale.set(1, 1 + Math.sin(t * (9 + i * 4)) * .16, 1));

  // billboards
  boards.forEach((m, i) => { const base = tall ? .62 : 1, to = base * (i === hover ? 1.045 : 1); m.scale.setScalar(calm ? to : m.scale.x + (to - m.scale.x) * Math.min(1, dt * 12)); m.userData.frame.material.color.set(i === hover ? 0xe8412a : 0xf4e6da); m.visible = b < .8 && m.position.z < camZ + 14 || i === opened; });
  if (move && move.k < 1) { move.k = Math.min(1, move.k + dt / .5); const q = 1 - (1 - move.k) ** 3; paintSlide(move.from, -1600 * move.dir * q); paintSlide(move.to, 1600 * move.dir * (1 - q)); slideTex.needsUpdate = true; }

  // milestones
  const j = (T - MAP) / GAP, act = T > MAP - .12 && T < LEAVE + .1 ? clamp(Math.round(j), 0, stops.length - 1) : -1;
  stones.forEach((m, i) => {
    const on = b > .9 && j > i - .5; if (on !== !!m.userData.on) { m.userData.on = on; m.userData.paint(on); dots[i].userData.dot.material.color.set(on ? stops[i].kind === 'study' ? 0xf5c02c : 0xff5a3c : 0x4d3f58); }
    const to = stoneSize * (i === act ? 1.2 : 1); m.scale.setScalar(calm ? to : m.scale.x + (to - m.scale.x) * Math.min(1, dt * 8)); m.visible = b > .02 && c < .5;
    dots[i].scale.setScalar(i === act ? 1.25 : 1); dots[i].visible = c < .6;
  });
  trail.userData.set(railS === null ? 0 : railS / W.roadLength); trail.visible = b > .9 && c < .6;
  if (act !== active) { active = act; if (act >= 0) card.replaceChildren(...[...stops[act].el.children].map(n => n.cloneNode(true))); card.classList.toggle('on', act >= 0 && !!stops[act].el.querySelector('.where')); }
  if (act >= 0 && !(vw <= 900 || vh > vw)) {
    const m = stones[act], up = m.userData.above; v.set(m.position.x + stoneSize * 1.32, .8, m.position.z - stoneSize * 1.12).project(cam);
    const px = (v.x + 1) / 2 * vw + 10, py = (1 - v.y) / 2 * vh, ch = card.offsetHeight; card.style.transform = `translate(${clamp(px, 16, vw - 336).toFixed(1)}px,${clamp(py - (up ? ch * .62 : ch * .42), 74, vh - ch - 16).toFixed(1)}px)`;
  }
  tip.classList.toggle('on', T > 1.02 && T < 2.3 && opened < 0);
  $('.cartouche').style.visibility = c > .12 ? 'hidden' : '';
  const cur = T < 1 ? -1 : T < WORKS_END + .6 ? 0 : T < LEAVE + .6 ? 1 : 2; if (cur !== frame.cur) { frame.cur = cur; navs.forEach((n, i) => i === cur ? n.setAttribute('aria-current', 'true') : n.removeAttribute('aria-current')); }

  // draw: sky, then world, then the paper ridges
  renderer.clear(); renderer.render(sky, skyCam);
  if (T > .1) { renderer.clearDepth(); renderer.render(world, cam); }
  if (showStage) { renderer.clearDepth(); renderer.render(stage, stageCam); }

  // step the resolution down on slower machines
  if (++frames > 30 && !root.dataset.quality) { slow = slow * .95 + (dt > .03 ? .05 : 0); if (slow > .6 && ratio > .75) { ratio = Math.max(.75, ratio - .5); slow = 0; frames = -30; renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false); } }
}
layout();
const first = projects.findIndex(p => '#' + p.id === location.hash);
if (first >= 0) { go(boardT(first), true); target = T = boardT(first); open(first); }
else if (location.hash.slice(1) in anchors) { go(anchors[location.hash.slice(1)], true); target = T = anchors[location.hash.slice(1)]; }
else { target = T = scrollY / U; }
renderer.compile(world, cam);
renderer.setAnimationLoop(frame);
}
