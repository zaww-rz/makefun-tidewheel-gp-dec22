// track-builder.js — turns a circuit (biome + layout + seed) into segments.
// A segment is one slice of road: curve, hill height, roadside props, item
// boxes and (on one famous bend) the low-tide causeway shortcut.

import { BIOMES, LAYOUTS } from './circuits-catalog.js';
import { makeRng, clamp, lerp, easeInOut, wrapDistance } from './rng-seeded.js';

export const SEGMENT_LENGTH = 200; // world units per segment
export const ROAD_WIDTH = 2100; // half-width of the road in world units
export const CAMERA_HEIGHT = 1150;
export const CAMERA_DEPTH = 0.84;
export const DRAW_DISTANCE = 96; // segments rendered ahead

const SECTION_BASE = 34; // segments per layout section before seed jitter

/**
 * Build a full track. Deterministic for (circuit, seed): the same inputs
 * always produce the same curves, props, item rows and causeway bend.
 */
export function buildTrack(circuit, seedOverride) {
  const seed = seedOverride ?? circuit.seed;
  const rng = makeRng(seed * 7919 + 17);
  const layout = LAYOUTS[circuit.layout];
  const biome = BIOMES[circuit.biome];
  const segments = [];
  let y = 0;

  const pushSegment = (curve, segY) => {
    const index = segments.length;
    segments.push({
      index,
      curve,
      y: segY,
      z: index * SEGMENT_LENGTH,
      props: [],
      itemBoxes: [],
      causewaySide: 0, // -1 left, +1 right, 0 none
      startLine: false,
      checker: false,
    });
  };

  // Stretch each layout section over enter/hold/leave sub-runs so curves
  // ease in and out instead of snapping — that easing is the racing line.
  for (const [curve, hill] of layout.sections) {
    const total = SECTION_BASE + rng.int(-5, 7);
    const enter = Math.max(4, Math.floor(total * 0.32));
    const leave = Math.max(4, Math.floor(total * 0.32));
    const hold = Math.max(2, total - enter - leave);
    const startY = y;
    const endY = y + hill * 260;
    const startCurve = segments.length ? segments[segments.length - 1].curve : 0;
    let done = 0;
    for (let i = 0; i < enter; i++, done++) {
      const t = easeInOut(i / enter);
      pushSegment(lerp(startCurve, curve, t), lerp(startY, endY, done / total));
    }
    for (let i = 0; i < hold; i++, done++) {
      pushSegment(curve, lerp(startY, endY, done / total));
    }
    for (let i = 0; i < leave; i++, done++) {
      const t = easeInOut(i / leave);
      pushSegment(lerp(curve, 0, t), lerp(startY, endY, done / total));
    }
    y = endY;
  }

  // Close the loop: ease the last hill back to the start height.
  const tail = 18;
  for (let i = 0; i < tail; i++) {
    pushSegment(0, lerp(y, 0, easeInOut((i + 1) / tail)));
  }

  const track = {
    circuit,
    biome,
    seed,
    segments,
    length: segments.length * SEGMENT_LENGTH,
    causeway: null,
    itemRows: [],
  };

  markStartLine(track);
  placeCauseway(track, rng);
  placeItemRows(track, rng);
  dressRoadside(track, rng);
  track.minimap = buildMinimapPoints(track);
  return track;
}

/** The start/finish straight: checker band + a short painted grid. */
function markStartLine(track) {
  const n = track.segments.length;
  for (let i = -2; i <= 2; i++) {
    const seg = track.segments[(i + n) % n];
    seg.checker = true;
    if (i === 0) seg.startLine = true;
  }
  // Grid slots painted behind the line so the start reads as a grid.
  for (let i = 3; i <= 14; i++) {
    track.segments[(n - i + n) % n].gridPaint = true;
  }
}

/**
 * The causeway: a sand strip on the INSIDE of one strong bend, roughly
 * mid-lap. Cutting across it is shorter and faster at low tide, flooded
 * and slow at high tide (see causeway-tide.js).
 */
function placeCauseway(track, rng) {
  const segs = track.segments;
  let best = -1;
  let bestScore = -1;
  for (let i = Math.floor(segs.length * 0.3); i < segs.length * 0.75; i++) {
    const score = Math.abs(segs[i].curve) + rng.range(0, 0.6);
    if (score > bestScore && Math.abs(segs[i].curve) >= 2.4) {
      bestScore = score;
      best = i;
    }
  }
  if (best < 0) best = Math.floor(segs.length / 2);
  const side = Math.sign(segs[best].curve) || 1; // inside of the bend
  const span = 26;
  const from = best - Math.floor(span / 2);
  const to = from + span;
  for (let i = from; i <= to; i++) {
    const seg = segs[(i + segs.length) % segs.length];
    seg.causewaySide = side;
    // Taper flag for rendering the sand strip's pointed ends.
    const edge = Math.min(i - from, to - i);
    seg.causewayTaper = clamp(edge / 5, 0.25, 1);
  }
  track.causeway = {
    side,
    fromIndex: ((from % segs.length) + segs.length) % segs.length,
    toIndex: ((to % segs.length) + segs.length) % segs.length,
    signIndex: ((from - 6) % segs.length + segs.length) % segs.length,
  };
  // A billboard before the bend announces the tide state to the driver.
  const signSeg = segs[track.causeway.signIndex];
  signSeg.props.push({ type: 'tide-sign', side: side * 1.38, scale: 1.15 });
}

/**
 * Item box rows: three floating boxes across the road every ~34 segments,
 * plus a tempting line of boxes out on the causeway itself.
 */
function placeItemRows(track, rng) {
  const segs = track.segments;
  let rowId = 0;
  const addRow = (index, xs) => {
    const seg = segs[((index % segs.length) + segs.length) % segs.length];
    for (const x of xs) {
      seg.itemBoxes.push({ id: rowId++, x, taken: 0, bobPhase: rng.range(0, Math.PI * 2) });
    }
    track.itemRows.push(seg.index);
  };
  for (let i = 26; i < segs.length - 8; i += 34) {
    const shift = rng.range(-0.12, 0.12);
    addRow(i, [-0.55 + shift, shift, 0.55 + shift]);
  }
  if (track.causeway) {
    const mid = Math.floor((track.causeway.fromIndex + track.causeway.toIndex) / 2);
    addRow(mid - 6, [track.causeway.side * 1.12]);
    addRow(mid + 5, [track.causeway.side * 1.12]);
  }
}

/** Roadside dressing: biome props, banners and the occasional lighthouse. */
function dressRoadside(track, rng) {
  const segs = track.segments;
  const propTypes = track.biome.props;
  for (let i = 4; i < segs.length; i++) {
    if (i % 5 === 0) {
      const side = rng.sign();
      segs[i].props.push({
        type: rng.pick(propTypes),
        side: side * rng.range(1.5, 2.3),
        scale: rng.range(0.85, 1.35),
      });
    }
    if (i % 11 === 3) {
      const side = rng.sign();
      segs[i].props.push({
        type: rng.pick(propTypes),
        side: side * rng.range(1.7, 2.7),
        scale: rng.range(1.0, 1.6),
      });
    }
    if (i % 47 === 20) {
      segs[i].props.push({ type: 'billboard', side: rng.sign() * 1.9, scale: 1.2, text: rng.pick(BILLBOARD_TEXTS) });
    }
  }
  // One lighthouse per circuit, watching over a bend.
  const lightAt = Math.floor(segs.length * 0.62);
  segs[lightAt].props.push({ type: 'lighthouse', side: -2.6, scale: 1.9 });
  // Start gantry banners either side of the line.
  segs[2].props.push({ type: 'banner', side: -1.45, scale: 1.3 });
  segs[2].props.push({ type: 'banner', side: 1.45, scale: 1.3 });
}

export const BILLBOARD_TEXTS = [
  'DRIFT = BOOST',
  'CUT THE CAUSEWAY',
  'LOW TIDE = SHORTCUT',
  'ITEMS = COMEBACK',
  'TIDEWHEEL GP',
];

/** Segment under a world distance z (wraps around the loop). */
export function segmentAt(track, z) {
  const idx = Math.floor(wrapDistance(z, track.length) / SEGMENT_LENGTH);
  return track.segments[idx % track.segments.length];
}

/** Segment a few slices ahead — used for AI lookahead and drift hints. */
export function segmentAhead(track, z, aheadSegments) {
  return segmentAt(track, z + aheadSegments * SEGMENT_LENGTH);
}

/**
 * The racing line x for a segment: hug the inside of the bend, swing wide
 * on straights. AI steers for this; the test bot does too.
 */
export function racingLineX(segment) {
  return clamp(-segment.curve * 0.16, -0.72, 0.72) * -1;
}

/**
 * Integrate segment curves into a 2D loop outline for the minimap.
 * The loop is scaled into a unit box; karts plot by segment fraction.
 */
function buildMinimapPoints(track) {
  const points = [];
  let angle = -Math.PI / 2;
  let px = 0;
  let py = 0;
  for (const seg of track.segments) {
    angle += seg.curve * 0.0115;
    px += Math.cos(angle);
    py += Math.sin(angle);
    points.push({ x: px, y: py });
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  return points.map((p) => ({ x: (p.x - minX) / w, y: (p.y - minY) / h }));
}
