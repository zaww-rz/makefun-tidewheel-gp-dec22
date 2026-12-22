// rng-seeded.js — deterministic randomness for circuits, items and particles.
// Every seeded thing in TIDEWHEEL GP flows through here so a ?seed= replay,
// a screenshot stage and a unit test all see the exact same world.

/** Hash a string seed ("coral-cay", "1", ...) into a 32-bit integer. */
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: tiny, fast, good enough for track dressing and item rolls. */
export function makeRng(seed) {
  let state = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** float in [lo, hi) */
    range: (lo, hi) => lo + next() * (hi - lo),
    /** integer in [lo, hi] inclusive */
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    /** pick one element */
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    /** true with probability p */
    chance: (p) => next() < p,
    /** -1 or +1 */
    sign: () => (next() < 0.5 ? -1 : 1),
  };
}

/** Clamp helper shared by physics, AI and rendering. */
export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Linear interpolation, t in [0,1]. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Ease-in-out used for hills and banner motion. */
export function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Wrap a distance into [0, length). */
export function wrapDistance(z, length) {
  return ((z % length) + length) % length;
}
