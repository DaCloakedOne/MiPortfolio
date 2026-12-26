// Small deterministic noise helpers, so the landscape is the same on every visit.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export function random(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), a), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), a), b);
}
export function fbm(x, y, n = 4) { let s = 0, a = .5, t = 0; for (let i = 0; i < n; i++) { s += noise(x, y) * a; t += a; a *= .5; x = x * 2.03 + 17; y = y * 2.03 + 9; } return s / t; }
// ridged noise: sharp crests, for mountains
export function ridge(x, y, n = 4) { let s = 0, a = .5, t = 0; for (let i = 0; i < n; i++) { const r = 1 - Math.abs(noise(x, y) * 2 - 1); s += r * r * a; t += a; a *= .48; x = x * 2.07 + 31; y = y * 2.07 + 13; } return s / t; }
