// The landscape: road, valley, river, trees, far mountains, camp.
// Style: a cut-paper relief map. Heights are painted in flat bands with contour lines,
// so it reads as layered mountains from the road and as a map from above.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, random, noise, fbm, ridge } from './noise.js';

const C = h => new THREE.Color(h);
const V = (x, z) => new THREE.Vector3(x, 0, z);
export const ROAD_TOP = 210;                         // the road starts here and runs toward -z

/* ---- road and river lines ---- */
// where each milestone sits, taken from the reference path (z grows downward on the map)
const STOP_Z = [10, -8, 3, 15, -4, -15, 4, 9, -8];
export const STOPS = STOP_Z.map((z, i) => V(34 + i * 32, -232 + z));
const END = V(338, -231);
const curve = (pts, t = .5) => { const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal', t); c.arcLengthDivisions = 1200; return c; };
export const road = curve([
  V(0, ROAD_TOP), V(0, 150), V(0, 90), V(0, 30), V(0, -30), V(0, -90), V(0, -135), V(0, -165), V(3, -192), V(14, -212),
  ...STOPS, V(312, -238), END]);
export const roadLength = road.getLength();
const river = curve([V(52, 330), V(44, 230), V(30, 150), V(42, 80), V(29, 10), V(41, -60), V(31, -125), V(52, -178), V(92, -196),
  V(108, -224), V(122, -252), V(160, -264), V(200, -272), V(232, -256), V(242, -226), V(256, -196), V(296, -192), V(340, -200), V(380, -214)]);
const LAKE = { x: 392, z: -231, rx: 46, rz: 58 };

const sample = (c, n) => { const a = new Float32Array(n * 2); c.getSpacedPoints(n - 1).forEach((p, i) => { a[i * 2] = p.x; a[i * 2 + 1] = p.z; }); return a; };
const roadPts = sample(road, 520), riverPts = sample(river, 420);
function nearest(pts, x, z) {
  let best = 1e9;
  for (let i = 0; i < pts.length; i += 2) { const dx = pts[i] - x, dz = pts[i + 1] - z, d = dx * dx + dz * dz; if (d < best) best = d; }
  return Math.sqrt(best);
}
// arc length (0..1) of the point on the road closest to p
export function roadU(p) {
  let best = 1e9, u = 0;
  for (let i = 0, n = roadPts.length / 2; i < n; i++) { const d = (roadPts[i * 2] - p.x) ** 2 + (roadPts[i * 2 + 1] - p.z) ** 2; if (d < best) { best = d; u = i / (n - 1); } }
  return u;
}

function land(x, z) {
  const d = nearest(roadPts, x, z);
  const lake = (Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz) - 1) * 48;
  const r = Math.min(nearest(riverPts, x, z), Math.max(0, lake + 6));
  const map = smooth(-120, -185, z) * smooth(-70, 0, x);          // 1 in the top-down part, where hills stay lower
  const big = ridge(x * .0125 + 3, z * .0125 + 7, 4), mid = ridge(x * .03 + 11, z * .03, 4);
  const valley = smooth(16, 105, d) * (big * 74 + 6), hills = smooth(9, 38, d) * (mid * 25 + 1);
  let h = lerp(valley, hills, map) + smooth(8, 22, d) * fbm(x * .06, z * .06, 3) * 3.2;
  h *= smooth(3, 34, r);
  h = lerp(-3.2, h, smooth(3.6, 9, r));
  return [h, d, r];
}
export const heightAt = (x, z) => land(x, z)[0];

/* ---- terrain ---- */
export function buildTerrain() {
  const x0 = -190, x1 = 470, z0 = -410, z1 = 250, step = 2.6;
  const nx = Math.round((x1 - x0) / step), nz = Math.round((z1 - z0) / step);
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), info = new Float32Array((nx + 1) * (nz + 1) * 2), idx = [];
  for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, k++) {
    const x = lerp(x0, x1, i / nx), z = lerp(z0, z1, j / nz), [h, d, r] = land(x, z);
    pos.set([x, h, z], k * 3); info.set([d, r], k * 2);
    if (i < nx && j < nz) { const a = k, b = k + 1, c = k + nx + 1, e = c + 1; (i + j) & 1 ? idx.push(a, c, b, b, c, e) : idx.push(a, c, e, a, e, b); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial();
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aInfo;varying vec2 vInfo;varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo=aInfo;vW=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vInfo;varying vec3 vW;
      vec3 hx(float r,float g,float b){return pow(vec3(r,g,b)/255.,vec3(2.2));}
      float wob(vec2 p){return sin(p.x*.31+sin(p.y*.23)*1.7)*.5+sin(p.y*.37+sin(p.x*.19)*2.1)*.5;}`)
    .replace('#include <color_fragment>', `
      float h=vW.y+wob(vW.xz)*.55, aa=fwidth(h)*.7+.001;
      vec3 c=hx(236.,205.,150.);
      #define B(e,col) c=mix(c,col,smoothstep((e)-aa,(e)+aa,h));
      B(-.35,hx(163.,186.,104.)) B(1.5,hx(132.,170.,98.)) B(3.6,hx(98.,149.,98.)) B(7.,hx(214.,168.,92.))
      B(11.,hx(217.,138.,84.)) B(16.,hx(196.,103.,82.)) B(23.,hx(158.,80.,92.)) B(32.,hx(122.,66.,98.)) B(43.,hx(96.,58.,102.)) B(55.,hx(255.,240.,230.))
      float v=vInfo.x+wob(vW.xz*2.)*.35, va=fwidth(v)*.7+.001; c=mix(hx(228.,190.,132.),c,smoothstep(4.4-va,4.4+va,v));
      float k=vW.y/1.75, w=fwidth(k), l=1.-smoothstep(.4,1.4,abs(fract(k-.5)-.5)/max(w,1e-4));
      c*=1.-.2*l*(1.-smoothstep(.12,.4,w))*smoothstep(.2,1.4,vW.y);
      diffuseColor.rgb=c;`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
}

/* ---- water ---- */
export function buildWater(time) {
  const g = new THREE.PlaneGeometry(900, 900); g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshLambertMaterial({ color: 0x3fa3ad });
  m.onBeforeCompile = s => {
    s.uniforms.uT = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=(modelMatrix*vec4(position,1.)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;uniform float uT;')
      .replace('#include <color_fragment>', `vec2 p=vP*.16; float n=sin(p.x*2.1+sin(p.y*1.7+uT*.5)*1.6+uT*.3)+sin(p.y*2.7-uT*.4+sin(p.x*1.3)*1.9);
        float a=fwidth(n)+.02; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.35+.03,smoothstep(1.25-a,1.25+a,n)); diffuseColor.rgb*=mix(1.,.86,smoothstep(-1.1+a,-1.1-a,n));`);
  };
  const w = new THREE.Mesh(g, m); w.position.set(140, -1.15, -80); return w;
}

/* ---- ribbons that follow the road ---- */
function ribbon(half, y, u0 = 0, u1 = 1, n = 900) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const u = lerp(u0, u1, i / n), p = road.getPointAt(u), t = road.getTangentAt(u), sx = -t.z * half, sz = t.x * half;
    pos.push(p.x - sx, y, p.z - sz, p.x + sx, y, p.z + sz); const v = u * roadLength / 8; uv.push(0, v, 1, v);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function buildRoad() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#4d3f58'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#fff1dc'; x.fillRect(12, 0, 6, 256); x.fillRect(238, 0, 6, 256); x.fillRect(124, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const group = new THREE.Group();
  const deck = new THREE.Mesh(ribbon(3.3, .06), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide })); deck.receiveShadow = true; group.add(deck);
  // bridges: parapets wherever the river passes underneath
  const wall = [], box = new THREE.BoxGeometry(.3, 1.9, 1.15);
  for (let s = 0; s < roadLength; s += 1) {
    const p = road.getPointAt(s / roadLength); if (nearest(riverPts, p.x, p.z) > 10) continue;
    const a = road.getTangentAt(s / roadLength), q = Math.atan2(a.x, a.z);
    for (const side of [-1, 1]) { const b = box.clone(); b.rotateY(q); b.translate(p.x - a.z * 3.5 * side, -.15, p.z + a.x * 3.5 * side); wall.push(b); }
  }
  if (wall.length) { const w = new THREE.Mesh(mergeGeometries(wall), new THREE.MeshLambertMaterial({ color: 0xfff1dc })); w.castShadow = true; group.add(w); }
  return group;
}
// the coloured line that grows behind the rider in Mi Journey
export function buildTrail(u0) {
  const n = 900, m = new THREE.Mesh(ribbon(.42, .1, u0, 1, n), new THREE.MeshBasicMaterial({ color: 0xff5a3c, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.userData.set = u => m.geometry.setDrawRange(0, Math.max(0, Math.floor((u - u0) / (1 - u0) * n)) * 6); return m;
}

/* ---- trees and rocks ---- */
export function buildPlants(avoid) {
  const group = new THREE.Group(), rnd = random(7), tint = (g, hex) => { const c = C(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const cone = (r, h, y, hex) => { const g = new THREE.ConeGeometry(r, h, 7); g.translate(0, y, 0); return tint(g, hex); };
  const trunk = new THREE.CylinderGeometry(.14, .2, 1, 5); trunk.translate(0, .5, 0);
  const pine = mergeGeometries([tint(trunk, 0x5b3a45), cone(1.35, 2.3, 1.95, 0x2f6b60), cone(1.05, 2, 3.1, 0x3b7d66), cone(.7, 1.7, 4.2, 0x4d926c)]);
  const trees = [], rocks = [];
  for (let i = 0; i < 16000 && trees.length < 2300; i++) {
    const x = lerp(-150, 440, rnd()), z = lerp(-380, 230, rnd()); if (x > 90 && z > -150) continue;
    if (noise(x * .035 + 40, z * .035) < .42) continue;
    const [h, d, r] = land(x, z); const map = z < -175;
    if (d < (map ? 7.5 : 14.5) || r < 9 || h < .1 || h > 21) continue;
    if (avoid.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r)) continue;
    (rnd() < .07 ? rocks : trees).push([x, h, z, (map ? .55 : .8) + rnd() * .75]);
  }
  const o = new THREE.Object3D(), col = new THREE.Color();
  const put = (geo, mat, list, sink, squash) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length); m.castShadow = true;
    list.forEach(([x, y, z, s], i) => { o.position.set(x, y - sink, z); o.rotation.y = rnd() * 6.3; o.scale.set(s, s * (squash || .85 + rnd() * .4), s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setScalar(.82 + rnd() * .3)); });
    m.frustumCulled = false; group.add(m);
  };
  put(pine, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), trees, .25);
  put(new THREE.IcosahedronGeometry(1.2, 0), new THREE.MeshLambertMaterial({ color: 0xd8a58c, flatShading: true }), rocks, .1, .7);
  return group;
}

/* ---- far mountains: a faceted ring that travels with the camera ---- */
export function buildRange(uniforms, { r0 = 520, r1 = 1000, height = 235, seed = 0, from = 0, to = Math.PI * 2, segs = 300, rings = 9, freq = 5.2, base = -30 } = {}) {
  const pts = [], P = [];
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= segs; i++) {
    const a = lerp(from, to, i / segs), t = j / rings, r = lerp(r0, r1, t);
    const cx = Math.cos(a) * freq * (1 + t * .5) + seed, cz = Math.sin(a) * freq * (1 + t * .5) + seed;
    const env = Math.sin(Math.PI * Math.min(1, t * .92 + .04));
    P.push(new THREE.Vector3(Math.cos(a) * r, base + env * height * (ridge(cx, cz, 4) ** 1.35 * 1.15 + .06), Math.sin(a) * r));
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + 1, c = a + segs + 1, d = c + 1; (i + j) & 1 ? pts.push(P[a], P[b], P[c], P[b], P[d], P[c]) : pts.push(P[a], P[b], P[d], P[a], P[d], P[c]); }
  const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals();
  const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uTop: { value: base + height * .92 } }, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN,vP;void main(){vN=normal;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vN,vP;uniform vec3 uLit,uShade,uSnow,uHaze,uSunDir;uniform float uTop;
      void main(){vec3 n=normalize(vN);if(n.y<0.)n=-n;float d=dot(n,uSunDir)*.5+.5;d=floor(d*5.)/5.+.08;
      vec3 c=mix(uShade,uLit,smoothstep(.25,.85,d));float s=vP.y+sin(vP.x*.05)*7.+sin(vP.z*.07)*6.;
      c=mix(c,mix(uSnow*.8,uSnow,smoothstep(.3,.7,d)),step(uTop*.56,s));c=mix(uHaze,c,smoothstep(-15.,uTop*.95,vP.y)*.88);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

/* ---- sky ---- */
export function buildSky(u) {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vP;uniform vec3 uTopSky,uMidSky,uHaze;void main(){float y=vP.y;vec3 c=mix(uHaze,uMidSky,smoothstep(0.,.2,y));c=mix(c,uTopSky,smoothstep(.16,.62,y));gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    }` })); dome.renderOrder = -3;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(92, 64), new THREE.MeshBasicMaterial({ depthWrite: false, transparent: true, fog: false })); sun.renderOrder = -2;
  const rnd = random(5), p = []; for (let i = 0; i < 900; i++) { const a = rnd() * 6.283, y = .06 + rnd() * .94, r = Math.sqrt(1 - y * y); p.push(Math.cos(a) * r * 1300, y * 1300, Math.sin(a) * r * 1300); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: 0xfff3dc, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false })); stars.renderOrder = -2;
  // flat paper clouds
  const clouds = new THREE.Group(), cm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  for (let i = 0; i < 11; i++) {
    const s = new THREE.Shape(), n = 3 + Math.floor(rnd() * 3), w = 34; s.moveTo(0, 0);
    for (let k = 0; k < n; k++) { const up = 14 + 22 * Math.sin(Math.PI * (k + .8) / (n + .6)) * (.7 + rnd() * .5); s.bezierCurveTo(k * w - 2, up, (k + 1) * w + 2, up, (k + 1) * w, k === n - 1 ? 0 : 9); }
    s.lineTo(0, 0);
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s, 10), cm), a = i / 11 * 6.283 + rnd() * .3; m.position.set(Math.cos(a) * 1050, 240 + rnd() * 210, Math.sin(a) * 1050); m.lookAt(0, m.position.y * .6, 0); m.scale.setScalar(.9 + rnd() * .9); m.renderOrder = -1; clouds.add(m);
  }
  group.add(dome, sun, stars, clouds); group.userData = { sun, stars, clouds, cloudMat: cm }; return group;
}

/* ---- opening scene: paper ridges in front of the camera ---- */
// height of the hill the silhouetted rider travels along
export const trailY = x => -4.6 + Math.sin(x * .105 + .6) * 1.75 + Math.sin(x * .23 + 2) * .75 + Math.sin(x * .051) * 1.2;
export function buildStage() {
  const group = new THREE.Group(), rnd = random(11);
  const sheet = (fy, z, half, top, bottom, step = .5) => {
    const pos = [], col = [], idx = [], a = C(top), b = C(bottom), n = Math.round(half * 2 / step);
    for (let i = 0; i <= n; i++) { const x = -half + i * step, y = fy(x); pos.push(x, y, 0, x, y - 11, 0, x, -60, 0); col.push(a.r, a.g, a.b, b.r, b.g, b.b, b.r, b.g, b.b);
      if (i < n) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.position.z = z; group.add(m); return m;
  };
  const back = sheet(x => -3.4 + ridge(x * .034 + 8, 2, 4) * 9.5, -72, 110, 0xc9707f, 0xefa59a);
  const mid = sheet(x => -5 + ridge(x * .045 + 3.2, 9, 4) * 7, -56, 90, 0x97486c, 0xd98088);
  const trail = sheet(trailY, -40, 70, 0x64305f, 0xa8557a, .25);
  const near = sheet(x => -6.6 + fbm(x * .11 + 5, 3, 3) * 4.4 + Math.abs(x) * .055, -24, 46, 0x351640, 0x552456, .2);
  // pines standing on the nearest hill
  const s = []; const fy = x => -6.6 + fbm(x * .11 + 5, 3, 3) * 4.4 + Math.abs(x) * .055;
  for (let i = 0; i < 120; i++) {
    const x = (rnd() * 2 - 1) * 44; if (Math.abs(x) < 3 + rnd() * 7 && rnd() < .8) continue;
    const h = .9 + rnd() * 2.1, y = fy(x) - .15, w = h * .24;
    for (let k = 0; k < 3; k++) { const b = y + h * (.12 + k * .25), ww = w * (1 - k * .24); s.push(x - ww, b, .01, x + ww, b, .01, x, b + h * .42, .01); }
  }
  const pines = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(s, 3)), new THREE.MeshBasicMaterial({ color: 0x351640, side: THREE.DoubleSide }));
  near.add(pines);
  group.userData = { layers: [[back, 26], [mid, 30], [trail, 30], [near, 24]], trail }; return group;
}

/* ---- camp by the lake ---- */
export function buildCamp() {
  const g = new THREE.Group(), end = END;
  const tent = new THREE.BufferGeometry(), a = [-1.7, 0, 2.1], b = [1.7, 0, 2.1], c = [0, 2.1, 2], d = [-1.7, 0, -2.1], e = [1.7, 0, -2.1], f = [0, 2.1, -2];
  tent.setAttribute('position', new THREE.Float32BufferAttribute([a, c, d, d, c, f, b, e, c, e, f, c, a, b, c, d, f, e].flat(), 3)); tent.computeVertexNormals();
  const t = new THREE.Mesh(tent, new THREE.MeshLambertMaterial({ color: 0xf5c02c, side: THREE.DoubleSide, emissive: 0xc06a14, emissiveIntensity: .55 })); t.position.set(end.x + 8, .05, end.z - 5.5); t.rotation.y = -.75; t.castShadow = true;
  const door = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-.62, 0), new THREE.Vector2(.62, 0), new THREE.Vector2(0, 1.6)])), new THREE.MeshBasicMaterial({ color: 0x5a2436 })); door.position.set(0, 0, 2.13); t.add(door);
  const fire = new THREE.Group(); fire.position.set(end.x + 4.2, .05, end.z - 4.2);
  for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1.2, 6), new THREE.MeshLambertMaterial({ color: 0x5b3a45 })); l.rotation.set(Math.PI / 2, 0, i * 1.05); l.rotation.order = 'YXZ'; l.rotation.y = i * 1.05; l.position.y = .1; fire.add(l); }
  const flames = [[.34, 1, 0xff5a3c], [.22, .7, 0xffb03a], [.12, .42, 0xfff0b8]].map(([r, h, col], i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), new THREE.MeshBasicMaterial({ color: col })); m.geometry.translate(0, h / 2, 0); m.position.set(0, .1, i * .12); fire.add(m); return m; });
  const light = new THREE.PointLight(0xff8a3c, 0, 26, 1.4); light.position.set(0, 1.4, 0); fire.add(light);
  g.add(t, fire); g.userData = { flames, light, end }; return g;
}
export { END as CAMP };

/* ---- signs ---- */
export const FONT = '"Ride","Helvetica Neue",Helvetica,Arial,sans-serif';
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export function fitText(x, lines, size, maxW) { do { x.font = `700 ${size}px ${FONT}`; size -= 2; } while (size > 12 && lines.some(l => x.measureText(l).width > maxW)); return size + 2; }

export function buildGantry(z) {
  const g = new THREE.Group(), post = new THREE.MeshLambertMaterial({ color: 0x4d3f58 });
  for (const x of [-5.6, 5.6]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.17, .2, 8.2, 8), post); p.position.set(x, 4.1, 0); p.castShadow = true; g.add(p); }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(11.6, .28, .28), post); beam.position.y = 8; g.add(beam);
  const [c, x] = canvas(1600, 340); x.fillStyle = '#17594f'; x.fillRect(0, 0, 1600, 340); x.strokeStyle = '#fff6ec'; x.lineWidth = 10; x.beginPath(); x.roundRect(16, 16, 1568, 308, 26); x.stroke();
  x.fillStyle = '#fff6ec'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.letterSpacing = '-6px'; x.font = `700 190px ${FONT}`; x.fillText('Selected Works', 797, 180);
  const s = new THREE.Mesh(new THREE.BoxGeometry(10.2, 2.17, .16), [0, 1, 2, 3, 4, 5].map(i => i === 4 ? new THREE.MeshBasicMaterial({ map: texture(c) }) : post)); s.position.set(0, 6.75, .22); g.add(s);
  g.position.z = z; return g;
}

/* a roadside milestone: white stone, coloured cap, name and year painted on the face */
export function buildStone(short, year, kind) {
  const w = 512, h = 600, g = new THREE.Group();
  const shape = new THREE.Shape(); shape.moveTo(-1, 0); shape.lineTo(1, 0); shape.lineTo(1, 1.35); shape.absarc(0, 1.35, 1, 0, Math.PI); shape.lineTo(-1, 0);
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .5, bevelEnabled: false, curveSegments: 24 }), new THREE.MeshLambertMaterial({ color: 0xe9d9cc })); body.position.z = -.5; body.castShadow = true;
  const [c, x] = canvas(w, h), tex = texture(c);
  const uv = new THREE.ShapeGeometry(shape, 24), p = uv.attributes.position, q = uv.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, (p.getX(i) + 1) / 2, p.getY(i) / 2.35);
  const face = new THREE.Mesh(uv, new THREE.MeshBasicMaterial({ map: tex })); face.position.z = .012;
  g.add(body, face);
  g.userData.paint = on => {
    const cap = !on ? '#b9a7b3' : kind === 'study' ? '#f5c02c' : '#e8412a';
    x.fillStyle = on ? '#ffffff' : '#efe3da'; x.fillRect(0, 0, w, h); x.fillStyle = cap; x.fillRect(0, 0, w, 232);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = on ? (kind === 'study' ? '#2a1230' : '#ffffff') : '#4d3f58'; x.font = `700 108px ${FONT}`; x.fillText(year, w / 2, 148);
    x.fillStyle = on ? '#2a1230' : '#6b5b72'; const s = fitText(x, [short], 230, w - 60); x.font = `700 ${s}px ${FONT}`; x.letterSpacing = '-5px'; x.fillText(short, w / 2 - 2, 422); x.letterSpacing = '0px';
    tex.needsUpdate = true;
  };
  g.userData.paint(false); return g;
}

/* a billboard: posts, frame and a canvas face */
export const BOARD = { w: 8.4, h: 4.725, y: 4.75 };
export function buildBoard(p) {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x3b2745 });
  for (const x of [-2.6, 2.6]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.26, 2.24, .18), dark); m.position.set(x, 1.12, -.18); m.castShadow = true; g.add(m); }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w + .36, BOARD.h + .36, .26), new THREE.MeshBasicMaterial({ color: 0xf4e6da })); frame.position.set(0, BOARD.y, -.15); frame.castShadow = true; g.add(frame);
  const [c, x] = canvas(1024, 576), tex = texture(c);
  const draw = img => {
    x.fillStyle = p.color; x.fillRect(0, 0, 1024, 576);
    if (img) x.drawImage(img, 0, 0, 576, 576);
    x.fillStyle = p.ink; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.letterSpacing = '-3px';
    const s = fitText(x, p.sign, 104, 384), lh = s * .98; p.sign.forEach((l, i) => x.fillText(l, 610, 62 + s * .72 + i * lh));
    x.letterSpacing = '0px'; x.font = `400 32px ${FONT}`; x.fillText(p.kind, 612, 526); tex.needsUpdate = true;
  };
  draw();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD.w, BOARD.h), new THREE.MeshBasicMaterial({ map: tex })); face.position.set(0, BOARD.y, .01); g.add(face);
  g.userData = { face, tex, draw, frame }; return g;
}
