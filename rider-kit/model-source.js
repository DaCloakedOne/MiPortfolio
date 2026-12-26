import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (name, color, rough = 0.6, metal = 0, extra = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  m.name = name; return m;
};

export function buildCharacter() {
  const mat = {
    leather: M('leather', 0x17171a, 0.42, 0.1), rib: M('rib', 0x0d0d0f, 0.95),
    skin: M('skin', 0xa9704c, 0.65), lip: M('lip', 0x87503f, 0.6), hair: M('hair', 0x100d0c, 0.55),
    pants: M('pants', 0xa87b45, 0.85), seam: M('seam', 0x805a30, 0.9),
    boot: M('boot', 0x5a321d, 0.55), sole: M('sole', 0x1c1410, 0.9),
    silver: M('silverPaint', 0xb9bdc0, 0.3, 0.65), chrome: M('chrome', 0xe4e6e8, 0.18, 1),
    black: M('blackPaint', 0x121214, 0.3, 0.35), tyre: M('tyre', 0x151515, 0.95),
    engine: M('engine', 0x8b8f93, 0.45, 0.85), seat: M('seatLeather', 0x8a4a25, 0.6),
    gold: M('gold', 0xd9ab45, 0.25, 1), lens: M('lens', 0x0a1210, 0.06, 0.6),
    lamp: M('headlampGlass', 0xfff4cf, 0.15, 0.1, { emissive: 0xffe9a8, emissiveIntensity: 0.55 }),
    amber: M('indicator', 0xff8a18, 0.3, 0, { emissive: 0xff6a00, emissiveIntensity: 0.25 }),
    red: M('tailLamp', 0xc41818, 0.3, 0, { emissive: 0x900000, emissiveIntensity: 0.4 }),
    white: M('white', 0xf2f2ee, 0.7),
    scarf: M('scarfCloth', 0xffffff, 0.95, 0, { vertexColors: true, side: THREE.DoubleSide }),
  };

  // ---------- helpers ----------
  const buckets = new Map();
  function add(node, geo, m, pos, rot, scale) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k === 'uv') g.deleteAttribute(k);
    const mtx = new THREE.Matrix4().compose(
      pos || V(0, 0, 0),
      rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))),
      scale || V(1, 1, 1));
    g.applyMatrix4(mtx);
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'color'].includes(k) || (k === 'color' && !m.vertexColors)) g.deleteAttribute(k);
    if (!buckets.has(node)) buckets.set(node, new Map());
    const b = buckets.get(node);
    if (!b.has(m)) b.set(m, []);
    b.get(m).push(g);
  }
  function flush() {
    for (const [node, b] of buckets) for (const [m, list] of b) {
      const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(list, false), 1e-4), m);
      mesh.name = `${node.name}_${m.name}`;
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
  }
  const node = (name, parent, pos) => {
    const g = new THREE.Group(); g.name = name; if (pos) g.position.copy(pos); parent.add(g); return g;
  };
  const sphere = (r, w = 20, h = 14) => new THREE.SphereGeometry(r, w, h);
  const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const ell = (n, m, p, sx, sy, sz, rot) => add(n, sphere(1, 24, 18), m, p, rot, V(sx, sy, sz));
  function rod(n, m, a, b, r0, r1 = r0, caps = true, seg = 16) {
    const d = b.clone().sub(a);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
    add(n, new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, !caps ? false : true), m, a.clone().add(b).multiplyScalar(0.5), q);
    if (caps) { add(n, sphere(r0, seg, 10), m, a); add(n, sphere(r1, seg, 10), m, b); }
  }
  const tube = (n, m, pts, r, seg = 32) =>
    add(n, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 10, false), m);
  // loft of elliptical rings: [center, halfWidthX, halfDepth]; rings stack along the path
  function loft(n, m, rings, seg = 28, axis = 'y') {
    const pos = [], idx = [];
    rings.forEach(([c, a, b]) => {
      for (let i = 0; i < seg; i++) {
        const t = i / seg * Math.PI * 2, cs = Math.cos(t), sn = Math.sin(t);
        const sq = v => Math.sign(v) * Math.pow(Math.abs(v), 0.85);
        if (axis === 'y') pos.push(c.x + a * sq(cs), c.y, c.z - b * sq(sn));
        else pos.push(c.x + a * sq(cs), c.y + b * sq(sn), c.z);
      }
    });
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) {
      const p = r * seg + i, q = r * seg + (i + 1) % seg;
      idx.push(p, q, p + seg, q, q + seg, p + seg);
    }
    for (const [r, flip] of [[0, true], [rings.length - 1, false]]) {
      const c = pos.length / 3; pos.push(...rings[r][0].toArray());
      for (let i = 0; i < seg; i++) {
        const p = r * seg + i, q = r * seg + (i + 1) % seg;
        flip ? idx.push(c, q, p) : idx.push(c, p, q);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    add(n, g, m);
  }
  // checked scarf cloth over a parametric surface fn(u,v)
  const ink = new THREE.Color(0x17181c), paper = new THREE.Color(0xeeeeea), mid = new THREE.Color(0x8d8f94);
  function cloth(n, fn, nu, nv, border = false) {
    const pos = [], col = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
      const tooth = [[1,1,1,0],[1,1,0,0],[1,0,0,0],[0,0,0,1]];
      let c = tooth[j % 4][i % 4] ? ink : paper;
      if (border && (j === 1 || j === nv - 2)) c = mid;
      for (const [a, b] of p) { pos.push(...fn(a / nu, b / nv).toArray()); col.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    add(n, g, mat.scarf);
  }

  // ---------- hierarchy (+Z forward, +Y up, metres, origin on the ground) ----------
  const root = new THREE.Group(); root.name = 'RiderBike';
  const bike = node('Bike', root);
  const body = node('Body', root);           // sprung mass: bounces while riding
  const chassis = node('Chassis', body);

  const R = 0.335, frontZ = 0.71, rearZ = -0.70;
  const headTop = V(0, 1.0, 0.43), axleF = V(0, R, frontZ);
  const steer = node('Steering', bike, headTop);
  const rel = v => v.clone().sub(headTop);

  function wheel(n) {
    add(n, new THREE.TorusGeometry(R - 0.055, 0.055, 16, 48), mat.tyre, null, [0, Math.PI / 2, 0]);
    add(n, new THREE.TorusGeometry(R - 0.105, 0.014, 8, 48), mat.chrome, null, [0, Math.PI / 2, 0]);
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2, s = i % 2 ? 0.045 : -0.045;
      rod(n, mat.chrome, V(s, Math.sin(a + 0.35) * 0.04, Math.cos(a + 0.35) * 0.04),
        V(0, Math.sin(a) * (R - 0.11), Math.cos(a) * (R - 0.11)), 0.0035, 0.0035, false, 5);
    }
    rod(n, mat.engine, V(-0.075, 0, 0), V(0.075, 0, 0), 0.045);
    add(n, new THREE.RingGeometry(0.06, 0.13, 32), mat.engine, V(0.06, 0, 0), [0, Math.PI / 2, 0]);
    add(n, new THREE.RingGeometry(0.06, 0.13, 32), mat.engine, V(0.059, 0, 0), [0, -Math.PI / 2, 0]);
  }
  const fender = (n, c, from, to, m) => {
    const pts = [];
    for (let i = 0; i <= 20; i++) {
      const a = from + (to - from) * i / 20;
      pts.push([V(0, c.y + Math.sin(a) * (R + 0.035), c.z + Math.cos(a) * (R + 0.035)), a]);
    }
    const pos = [], idx = [], W = 8;
    pts.forEach(([p, a]) => {
      for (let j = 0; j <= W; j++) {
        const u = j / W * 2 - 1, drop = u * u * 0.05;
        pos.push(u * 0.095, p.y - Math.sin(a) * drop, p.z - Math.cos(a) * drop);
      }
    });
    for (let i = 0; i < 20; i++) for (let j = 0; j < W; j++) {
      const k = i * (W + 1) + j;
      idx.push(k, k + 1, k + W + 1, k + 1, k + W + 2, k + W + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    add(n, g, m);
  };
  m_double(mat.silver);
  function m_double(m) { m.side = THREE.DoubleSide; }

  // front end (turns with the handlebar)
  const frontWheel = node('FrontWheel', steer, rel(axleF)); wheel(frontWheel);
  for (const s of [-1, 1]) {
    rod(steer, mat.chrome, rel(V(s * 0.095, R, frontZ)), rel(V(s * 0.095, 0.62, 0.61)), 0.024);
    rod(steer, mat.black, rel(V(s * 0.095, 0.6, 0.618)), rel(V(s * 0.095, 1.02, 0.45)), 0.036);
    tube(steer, mat.chrome, [rel(V(s * 0.04, 1.02, 0.43)), rel(V(s * 0.16, 1.1, 0.38)), rel(V(s * 0.27, 1.12, 0.33)), rel(V(s * 0.34, 1.12, 0.31))], 0.015);
    rod(steer, mat.tyre, rel(V(s * 0.31, 1.12, 0.318)), rel(V(s * 0.43, 1.12, 0.3)), 0.025);
    rod(steer, mat.black, rel(V(s * 0.25, 1.12, 0.335)), rel(V(s * 0.3, 1.26, 0.37)), 0.008);
    ell(steer, mat.black, rel(V(s * 0.31, 1.28, 0.375)), 0.062, 0.04, 0.022);
    add(steer, new THREE.CircleGeometry(1, 24), mat.chrome, rel(V(s * 0.31, 1.28, 0.352)), [0, Math.PI, 0], V(0.052, 0.032, 1));
    rod(steer, mat.chrome, rel(V(s * 0.11, 0.9, 0.55)), rel(V(s * 0.19, 0.9, 0.57)), 0.009);
    ell(steer, mat.amber, rel(V(s * 0.21, 0.9, 0.57)), 0.033, 0.03, 0.043);
  }
  loft(steer, mat.black, [[rel(V(0, 0.94, 0.47)), 0.05, 0.05], [rel(V(0, 0.94, 0.55)), 0.105, 0.11], [rel(V(0, 0.94, 0.62)), 0.12, 0.12]], 28, 'z');
  add(steer, new THREE.TorusGeometry(0.115, 0.016, 10, 36), mat.chrome, rel(V(0, 0.94, 0.625)));
  add(steer, sphere(0.105, 28, 14), mat.lamp, rel(V(0, 0.94, 0.615)), null, V(1, 1, 0.42));
  add(steer, new THREE.CylinderGeometry(0.06, 0.06, 0.035, 24), mat.chrome, rel(V(0, 1.065, 0.47)), [-0.6, 0, 0]);
  add(steer, new THREE.CircleGeometry(0.048, 24), mat.white, rel(V(0, 1.081, 0.458)), [-Math.PI / 2 - 0.6, 0, 0]);
  fender(steer, rel(axleF), 0.45, 2.55, mat.silver);

  // rear wheel
  const rearWheel = node('RearWheel', bike, V(0, R, rearZ)); wheel(rearWheel);

  // frame, engine, exhaust
  rod(chassis, mat.black, headTop, V(0, 0.8, 0.47), 0.04);
  for (const s of [-1, 1]) {
    tube(chassis, mat.black, [V(0, 0.95, 0.43), V(s * 0.08, 0.6, 0.38), V(s * 0.1, 0.27, 0.22), V(s * 0.11, 0.26, -0.18), V(s * 0.09, 0.55, -0.3), V(s * 0.09, 0.73, -0.45)], 0.022, 48);
    rod(chassis, mat.black, V(s * 0.1, R, rearZ), V(s * 0.1, 0.4, -0.18), 0.024);
    rod(chassis, mat.black, V(s * 0.13, R, rearZ), V(s * 0.12, 0.72, -0.56), 0.014);
    for (let i = 0; i < 9; i++)
      add(chassis, new THREE.TorusGeometry(0.03, 0.007, 8, 18), mat.chrome, V(s * 0.128, 0.43 + i * 0.029, -0.664 + i * 0.012), [Math.PI / 2 - 0.35, 0, 0]);
    rod(chassis, mat.chrome, V(s * 0.1, 0.33, 0.24), V(s * 0.3, 0.33, 0.24), 0.018);
    tube(chassis, mat.chrome, [V(s * 0.08, 0.66, 0.42), V(s * 0.25, 0.58, 0.48), V(s * 0.27, 0.4, 0.48), V(s * 0.09, 0.32, 0.38)], 0.017);
    // side boxes + round badge (deliberately unbranded)
    loft(chassis, mat.silver, [[V(s * 0.12, 0.54, -0.25), 0.035, 0.07], [V(s * 0.13, 0.63, -0.25), 0.05, 0.14], [V(s * 0.12, 0.72, -0.26), 0.035, 0.11]]);
    add(chassis, new THREE.CircleGeometry(0.035, 24), mat.gold, V(s * 0.184, 0.63, -0.24), [0, s * Math.PI / 2, 0]);
  }
  ell(chassis, mat.engine, V(0, 0.37, 0.04), 0.14, 0.12, 0.2);
  for (const s of [-1, 1]) add(chassis, new THREE.CylinderGeometry(0.095, 0.095, 0.05, 28), mat.chrome, V(s * 0.13, 0.37, 0.0), [0, 0, Math.PI / 2]);
  rod(chassis, mat.engine, V(0, 0.45, 0.13), V(0, 0.68, 0.19), 0.07);
  for (let i = 0; i < 8; i++) add(chassis, new THREE.CylinderGeometry(0.115 - i * 0.002, 0.115 - i * 0.002, 0.012, 24), mat.engine, V(0, 0.48 + i * 0.027, 0.137 + i * 0.007), [0.25, 0, 0]);
  ell(chassis, mat.black, V(0, 0.71, 0.2), 0.09, 0.055, 0.1);
  tube(chassis, mat.chrome, [V(-0.07, 0.66, 0.26), V(-0.15, 0.55, 0.38), V(-0.17, 0.31, 0.28), V(-0.18, 0.28, -0.2), V(-0.2, 0.32, -0.55)], 0.03, 48);
  rod(chassis, mat.chrome, V(-0.2, 0.32, -0.52), V(-0.21, 0.36, -1.02), 0.052, 0.062);

  // tank, seat, rear
  loft(chassis, mat.silver, [
    [V(0, 0.86, -0.07), 0.05, 0.035], [V(0, 0.878, 0.03), 0.125, 0.09], [V(0, 0.898, 0.17), 0.178, 0.122],
    [V(0, 0.905, 0.3), 0.165, 0.115], [V(0, 0.9, 0.42), 0.085, 0.065]], 32, 'z');
  for (const s of [-1, 1]) {
    ell(chassis, mat.black, V(s * 0.16, 0.885, 0.11), 0.022, 0.055, 0.1);
    ell(chassis, mat.gold, V(s * 0.167, 0.915, 0.27), 0.012, 0.042, 0.075);
    ell(chassis, mat.black, V(s * 0.174, 0.915, 0.27), 0.009, 0.033, 0.064);
  }
  add(chassis, new THREE.CylinderGeometry(0.035, 0.035, 0.025, 20), mat.chrome, V(0, 1.02, 0.2));
  loft(chassis, mat.seat, [[V(0, 0.8, -0.56), 0.1, 0.03], [V(0, 0.81, -0.45), 0.14, 0.05], [V(0, 0.79, -0.28), 0.14, 0.05],
    [V(0, 0.8, -0.14), 0.11, 0.045], [V(0, 0.84, -0.03), 0.06, 0.03]], 28, 'z');
  fender(chassis, V(0, R, rearZ), 0.6, 2.95, mat.silver);
  for (const s of [-1, 1]) {
    tube(chassis, mat.black, [V(s * 0.1, 0.74, -0.42), V(s * 0.13, 0.78, -0.72), V(s * 0.08, 0.77, -0.93), V(0, 0.77, -0.96)], 0.012);
    rod(chassis, mat.chrome, V(s * 0.08, 0.63, -1.0), V(s * 0.17, 0.63, -1.0), 0.008);
    ell(chassis, mat.amber, V(s * 0.19, 0.63, -1.0), 0.033, 0.03, 0.04);
  }
  ell(chassis, mat.red, V(0, 0.65, -1.055), 0.05, 0.045, 0.035);
  add(chassis, box(0.17, 0.11, 0.012), mat.white, V(0, 0.54, -1.065), [0.18, 0, 0]);
  // open-face helmet strapped to the rack
  const H = V(0, 0.9, -0.77);
  add(chassis, new THREE.SphereGeometry(0.135, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.62), mat.black, H);
  add(chassis, new THREE.TorusGeometry(0.126, 0.012, 8, 36), mat.rib, H.clone().add(V(0, -0.05, 0)), [Math.PI / 2, 0, 0]);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.016 : 0.04;
    i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (const s of [-1, 1]) add(chassis, new THREE.ShapeGeometry(star), mat.white, H.clone().add(V(s * 0.137, 0.005, 0)), [0, s * Math.PI / 2, 0]);

  // ---------- rider ----------
  const rider = node('Rider', body);
  const hip = V(0, 0.91, -0.26);
  loft(rider, mat.pants, [[V(0, 0.84, -0.27), 0.1, 0.085], [V(0, 0.9, -0.27), 0.155, 0.115], [V(0, 0.99, -0.25), 0.14, 0.1]]);
  add(rider, new THREE.TorusGeometry(0.128, 0.018, 8, 36), mat.boot, V(0, 0.99, -0.25), [Math.PI / 2, 0, 0], V(1.06, 0.76, 1));
  add(rider, box(0.05, 0.035, 0.012), mat.chrome, V(0, 0.99, -0.147));
  for (const s of [-1, 1]) {
    const h = V(s * 0.095, 0.9, -0.24), k = V(s * 0.215, 0.9, 0.16), f = V(s * 0.235, 0.43, 0.23);
    rod(rider, mat.pants, h, k, 0.092, 0.066);
    rod(rider, mat.pants, k, f, 0.069, 0.052);
    add(rider, box(0.035, 0.11, 0.13), mat.seam, h.clone().lerp(k, 0.6).add(V(s * 0.068, 0, 0)), [0, s * 0.29, 0]);
    add(rider, box(0.04, 0.02, 0.135), mat.pants, h.clone().lerp(k, 0.6).add(V(s * 0.07, 0.055, 0)), [0, s * 0.29, 0]);
    rod(rider, mat.boot, V(s * 0.235, 0.47, 0.22), V(s * 0.237, 0.39, 0.23), 0.059, 0.057);
    loft(rider, mat.boot, [[V(s * 0.238, 0.385, 0.17), 0.055, 0.04], [V(s * 0.24, 0.39, 0.27), 0.06, 0.047], [V(s * 0.242, 0.37, 0.37), 0.05, 0.028]], 20, 'z');
    add(rider, box(0.115, 0.022, 0.24), mat.sole, V(s * 0.24, 0.345, 0.27));
  }

  // jacket
  loft(rider, mat.leather, [
    [V(0, 0.985, -0.245), 0.148, 0.108], [V(0, 1.07, -0.23), 0.15, 0.108], [V(0, 1.19, -0.2), 0.172, 0.118],
    [V(0, 1.31, -0.165), 0.208, 0.123], [V(0, 1.4, -0.14), 0.215, 0.105], [V(0, 1.45, -0.125), 0.13, 0.082],
    [V(0, 1.475, -0.12), 0.065, 0.06]]);
  add(rider, new THREE.TorusGeometry(0.135, 0.022, 8, 40), mat.rib, V(0, 0.995, -0.243), [Math.PI / 2, 0, 0], V(1.1, 0.8, 1));
  tube(rider, mat.chrome, [V(0, 1.0, -0.134), V(0, 1.07, -0.119), V(0, 1.19, -0.08), V(0, 1.31, -0.04), V(0, 1.39, -0.033)], 0.006);
  for (const s of [-1, 1]) {
    rod(rider, mat.chrome, V(s * 0.075, 1.09, -0.132), V(s * 0.1, 1.18, -0.098), 0.0045);
    ell(rider, mat.leather, V(s * 0.19, 1.372, -0.14), 0.078, 0.066, 0.075);
  }
  rod(rider, mat.skin, V(0, 1.44, -0.12), V(0, 1.55, -0.095), 0.048, 0.046);

  // scarf: two loose wraps round the neck, a triangular drape on the chest
  for (const [y, z, rx, rz, t, tilt] of [[1.475, -0.11, 0.083, 0.078, 0.033, 0.2], [1.442, -0.105, 0.108, 0.098, 0.036, 0.34]]) {
    cloth(rider, (u, v) => {
      const a = u * Math.PI * 2, b = v * Math.PI * 2, wr = t * (1 + 0.16 * Math.sin(a * 5 + b));
      const r = Math.cos(b) * wr;
      return V((rx + r) * Math.sin(a), y + Math.sin(b) * wr - Math.cos(a) * rz * Math.tan(tilt), z + (rz + r) * Math.cos(a));
    }, 96, 24);
  }
  cloth(rider, (u, v) => {
    const w = (1 - v * 0.92) * 0.13, x = (u - 0.5) * 2 * w + 0.015 * v;
    const y = 1.43 - v * 0.23 - Math.abs(u - 0.5) * 0.02;
    const surf = y > 1.31 ? 0.002 + (1.42 - y) * 0.09 : -0.033 - (1.31 - y) * 0.34;
    return V(x, y, surf + 0.022 + Math.sin(u * 14) * 0.007 - (x / 0.2) ** 2 * 0.06);
  }, 44, 40);
  // flying tail (chain of pivots, over the left shoulder)
  const tail = [];
  let parent = node('ScarfTail0', rider, V(0.085, 1.475, -0.16));
  const SEG = 6, L = 0.082;
  for (let i = 0; i < SEG; i++) {
    tail.push(parent);
    const w0 = 0.05 + i * 0.011, w1 = w0 + 0.011;
    cloth(parent, (u, v) => {
      const w = w0 + (w1 - w0) * v;
      return V((u - 0.5) * 2 * w + v * 0.012, v * 0.006 + Math.sin(u * 9 + i) * 0.006, -v * L);
    }, 20, 12, true);
    if (i === SEG - 1) for (let k = 0; k <= 10; k++)
      rod(parent, mat.white, V((k / 5 - 1) * w1 + 0.012, 0, -L), V((k / 5 - 1) * w1 + 0.016, -0.008, -L - 0.035), 0.0025, 0.0015, false, 4);
    else parent = node(`ScarfTail${i + 1}`, parent, V(0.012, 0.006, -L));
  }

  // collar (sits outside the scarf)
  for (const s of [-1, 1]) {
    const g = new THREE.BufferGeometry().setFromPoints([
      V(s * 0.09, 1.475, -0.1), V(s * 0.175, 1.405, -0.045), V(s * 0.085, 1.36, -0.02)]);
    g.computeVertexNormals(); add(rider, g, mat.leather);
    const g2 = g.clone(); const p = g2.attributes.position;
    const a = [p.getX(1), p.getY(1), p.getZ(1)];
    p.setXYZ(1, p.getX(2), p.getY(2), p.getZ(2)); p.setXYZ(2, ...a); g2.computeVertexNormals(); add(rider, g2, mat.leather);
  }

  // head
  const head = node('Head', rider, V(0, 1.53, -0.1));
  const at = (x, y, z) => V(x, y, z);
  loft(head, mat.skin, [
    [at(0, -0.005, 0.045), 0.03, 0.035], [at(0, 0.015, 0.032), 0.058, 0.064], [at(0, 0.05, 0.02), 0.076, 0.084],
    [at(0, 0.1, 0.012), 0.089, 0.096], [at(0, 0.15, 0.008), 0.09, 0.098], [at(0, 0.2, 0.0), 0.08, 0.09],
    [at(0, 0.228, -0.004), 0.05, 0.058]], 32);
  for (const s of [-1, 1]) {
    ell(head, mat.skin, at(s * 0.092, 0.095, 0.0), 0.014, 0.03, 0.022);
    tube(head, mat.hair, [at(s * 0.016, 0.141, 0.107), at(s * 0.04, 0.149, 0.104), at(s * 0.066, 0.142, 0.092)], 0.0055, 12);
    // aviators
    const lens = new THREE.Shape();
    lens.moveTo(-0.029, 0.014); lens.bezierCurveTo(-0.01, 0.022, 0.022, 0.022, 0.031, 0.012);
    lens.bezierCurveTo(0.036, -0.014, 0.016, -0.031, -0.002, -0.029); lens.bezierCurveTo(-0.022, -0.026, -0.034, -0.006, -0.029, 0.014);
    const pts = lens.getPoints(20).map(p => at(s * (0.043 + p.x), 0.113 + p.y, 0.118 - (p.x + 0.012) * 0.2));
    add(head, new THREE.ShapeGeometry(lens, 20), mat.lens, at(s * 0.043, 0.113, 0.1145), [0, s * 0.2, 0], V(s, 1, 1));
    if (s < 0) { // mirrored shape has reversed winding: add an outward-facing copy
      const g = new THREE.ShapeGeometry(lens, 20); g.scale(-1, 1, 1);
      const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];
      g.computeVertexNormals(); add(head, g, mat.lens, at(s * 0.043, 0.113, 0.115), [0, s * 0.2, 0]);
    }
    add(head, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 40, 0.0028, 6, true), mat.gold);
    tube(head, mat.gold, [at(s * 0.073, 0.124, 0.11), at(s * 0.096, 0.122, 0.07), at(s * 0.098, 0.112, 0.0)], 0.0028, 16);
  }
  tube(head, mat.gold, [at(-0.016, 0.127, 0.12), at(0, 0.134, 0.122), at(0.016, 0.127, 0.12)], 0.0028, 10);
  rod(head, mat.skin, at(0, 0.108, 0.103), at(0, 0.068, 0.124), 0.009, 0.015);
  ell(head, mat.skin, at(0, 0.067, 0.113), 0.022, 0.012, 0.015);
  ell(head, mat.lip, at(0, 0.036, 0.103), 0.028, 0.0065, 0.01);
  ell(head, mat.lip, at(0, 0.027, 0.1), 0.023, 0.007, 0.01);
  // hair: one sculpted, side-swept volume with soft strand grooves
  {
    const g = new THREE.SphereGeometry(1, 96, 64), p = g.attributes.position, v = V(0, 0, 0);
    const ss = THREE.MathUtils.smoothstep;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const { x, y, z } = v;
      // hairline: high on the forehead, low at the back; vertices below it sink into the skull
      const line = z > 0 ? -0.05 + 0.56 * ss(z, 0.15, 0.85) : -0.05 + 0.5 * z;
      const cover = ss(y, line - 0.08, line + 0.1);
      const quiff = Math.exp(-((z - 0.55) ** 2) / 0.16 - ((x - 0.1) ** 2) / 0.45) * ss(y, 0.3, 0.9);
      const groove = Math.sin(x * 17 + z * 6 + Math.sin(z * 4) * 1.5) * 0.028 + Math.sin(x * 41 + z * 13) * 0.01;
      const k = 0.88 + cover * (0.22 + groove * ss(y, 0.1, 0.6));
      p.setXYZ(i, x * 0.097 * k + quiff * 0.012,
        y * 0.108 * k + cover * quiff * 0.042,
        z * 0.107 * k + cover * quiff * 0.008);
    }
    g.computeVertexNormals();
    add(head, g, mat.hair, at(0, 0.13, -0.006));
    for (const [x0, lift, r] of [[-0.05, 0.02, 0.012], [-0.022, 0.032, 0.015], [0.008, 0.038, 0.017], [0.038, 0.03, 0.014]]) {
      const c = new THREE.CatmullRomCurve3([at(x0 - 0.012, 0.19, 0.082), at(x0 + 0.004, 0.215 + lift, 0.085), at(x0 + 0.03, 0.222 + lift, 0.035), at(x0 + 0.038, 0.215, -0.025)]);
      const t = new THREE.TubeGeometry(c, 24, r, 10, false), q = t.attributes.position;
      for (let i = 0; i < q.count; i++) { // taper both ends to a point
        const u = Math.floor(i / 11) / 24, m = c.getPointAt(u), f = Math.max(0.05, Math.sin(Math.PI * (0.06 + u * 0.9)));
        q.setXYZ(i, m.x + (q.getX(i) - m.x) * f, m.y + (q.getY(i) - m.y) * f, m.z + (q.getZ(i) - m.z) * f);
      }
      t.computeVertexNormals(); add(head, t, mat.hair);
    }
  }

  // arms (shoulder + elbow pivots; rest pose holds the grips)
  const arms = {};
  for (const [s, id] of [[1, 'L'], [-1, 'R']]) {
    const sh = V(s * 0.215, 1.375, -0.14), el = V(s * 0.315, 1.16, 0.03), wr = V(s * 0.345, 1.128, 0.265);
    const upper = node(`Arm${id}`, rider, sh), fore = node(`Forearm${id}`, upper, el.clone().sub(sh));
    const e = el.clone().sub(sh), w = wr.clone().sub(el), dir = w.clone().normalize();
    rod(upper, mat.leather, V(0, 0, 0), e, 0.065, 0.056);
    rod(fore, mat.leather, V(0, 0, 0), w.clone().multiplyScalar(0.88), 0.057, 0.043);
    rod(fore, mat.rib, w.clone().multiplyScalar(0.8), w.clone().multiplyScalar(0.96), 0.044, 0.038);
    const hand = w.clone().add(dir.clone().multiplyScalar(0.03));
    ell(fore, mat.skin, hand, 0.038, 0.027, 0.045);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.019;
      tube(fore, mat.skin, [hand.clone().add(V(x, 0.008, 0.028)), hand.clone().add(V(x, 0.004, 0.055)), hand.clone().add(V(x, -0.028, 0.05))], 0.0095, 8);
    }
    rod(fore, mat.skin, hand.clone().add(V(-s * 0.028, -0.008, 0)), hand.clone().add(V(-s * 0.036, -0.03, 0.038)), 0.012, 0.01);
    if (s > 0) { // wrist watch
      const q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir);
      add(fore, new THREE.TorusGeometry(0.04, 0.009, 8, 28), mat.chrome, w.clone().multiplyScalar(0.97), q);
    }
    arms[id] = { upper, fore, upperDir: e.clone().normalize(), foreDir: dir };
  }

  flush();
  const clips = buildClips({ body, steer, frontWheel, rearWheel, head, tail, arms });
  return { root, clips };
}

function buildClips({ body, steer, frontWheel, rearWheel, head, tail, arms }) {
  const times = (dur, n) => Array.from({ length: n + 1 }, (_, i) => dur * i / n);
  const quat = (obj, t, fn) => new THREE.QuaternionKeyframeTrack(`${obj.name}.quaternion`, t,
    t.flatMap(x => fn(x).toArray()));
  const pos = (obj, t, fn) => new THREE.VectorKeyframeTrack(`${obj.name}.position`, t, t.flatMap(x => fn(x).toArray()));
  const E = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  const TAU = Math.PI * 2;
  const base = body.position.clone();

  const scarf = (t, speed, amp, droop) => tail.map((n, i) => quat(n, t, x =>
    E((i === 0 ? droop : -droop * 0.08) + Math.sin(TAU * speed * x - i * 0.9) * amp,
      (i === 0 ? -0.28 : 0.02) + Math.sin(TAU * speed * x - i * 0.7 + 1) * amp * 0.5, 0)));

  const ti = times(4, 80);
  const idle = new THREE.AnimationClip('Idle', 4, [
    pos(body, ti, x => base.clone().add(V(0, Math.sin(TAU * 3 * x) * 0.0022, 0))),
    quat(head, ti, x => E(Math.sin(TAU * x / 2) * 0.025, Math.sin(TAU * x / 4) * 0.35, 0)),
    ...scarf(ti, 0.75, 0.07, -0.85),
  ]);
  const td = times(1, 48);
  // wheels: one turn per second (= 2.1 m/s at timeScale 1). The demo spins them from real speed instead.
  const drive = new THREE.AnimationClip('Drive', 1, [
    quat(frontWheel, td, x => E(TAU * x, 0, 0)),
    quat(rearWheel, td, x => E(TAU * x, 0, 0)),
    pos(body, td, x => base.clone().add(V(0, Math.sin(TAU * 3 * x) * 0.006, 0))),
    quat(head, td, x => E(Math.sin(TAU * x) * 0.02, 0, 0)),
    ...scarf(td, 3, 0.2, -0.05),
  ]);
  const tw = times(2.4, 72);
  const ease = x => THREE.MathUtils.smoothstep(x, 0, 0.5) * (1 - THREE.MathUtils.smoothstep(x, 1.9, 2.4));
  const a = arms.L;
  const qUp = new THREE.Quaternion().setFromUnitVectors(a.upperDir, V(0.92, 0.2, 0.28).normalize());
  const upAt = x => new THREE.Quaternion().slerp(qUp, ease(x));
  const wave = new THREE.AnimationClip('Wave', 2.4, [
    quat(a.upper, tw, upAt),
    quat(a.fore, tw, x => {
      const target = V(0.15 + Math.sin(TAU * 2.2 * x) * 0.38, 1, 0.12).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(a.foreDir, target);
      const local = qUp.clone().invert().multiply(q);
      return new THREE.Quaternion().slerp(local, ease(x));
    }),
    quat(head, tw, x => E(0, 0.45 * ease(x), -0.06 * ease(x))),
    ...scarf(tw, 1.25, 0.07, -0.85),
  ]);
  return [idle, drive, wave];
}
