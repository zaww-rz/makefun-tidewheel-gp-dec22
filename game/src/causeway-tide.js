// causeway-tide.js — the low-tide shortcut rule.
// One bend per circuit has a sand causeway on its inside. The tide flips
// every lap: at LOW tide the causeway is dry, shorter and faster; at HIGH
// tide it is flooded and crawling. Reading the tide sign and choosing
// road vs causeway each lap is the track-knowledge skill of the game.

import { segmentAt } from './track-builder.js';

export const TIDE_LOW = 'low';
export const TIDE_HIGH = 'high';

// Speed caps (world units/sec) and progress multipliers on the causeway.
export const CAUSEWAY_LOW_CAP = 8800; // dry sand: faster than the road cap
export const CAUSEWAY_HIGH_CAP = 2400; // flooded: barely paddling
export const CAUSEWAY_LOW_PROGRESS = 1.16; // the cut is physically shorter
export const CAUSEWAY_HIGH_PROGRESS = 0.92;

/** Tide state for a 1-based lap. Lap 1 low, lap 2 high, lap 3 low. */
export function tideForLap(lap) {
  return lap % 2 === 1 ? TIDE_LOW : TIDE_HIGH;
}

/** Banner text shown when a lap (and therefore the tide) flips. */
export function tideBanner(lap) {
  return tideForLap(lap) === TIDE_LOW
    ? 'LOW TIDE — CAUSEWAY SHORTCUT OPEN'
    : 'HIGH TIDE — CAUSEWAY FLOODED';
}

/** Short sign text painted on the billboard before the causeway bend. */
export function tideSignText(lap) {
  return tideForLap(lap) === TIDE_LOW ? 'LOW TIDE\nSHORTCUT OPEN' : 'HIGH TIDE\nCAUSEWAY FLOODED';
}

/**
 * Is a kart at lateral x on the causeway strip of this segment?
 * The strip sits outside the road edge on the bend's inside:
 * |x| between 0.72 and 1.5 on the causeway side.
 */
export function onCauseway(segment, x) {
  if (!segment || segment.causewaySide === 0) return false;
  const side = segment.causewaySide;
  return Math.sign(x) === side && Math.abs(x) >= 0.72 && Math.abs(x) <= 1.52;
}

/** Convenience: causeway check straight from track + distance + x. */
export function kartOnCauseway(track, z, x) {
  return onCauseway(segmentAt(track, z), x);
}

/**
 * What the causeway does to a kart this tick: a speed cap and a progress
 * multiplier, or null when the kart is not on the strip.
 */
export function causewayEffect(segment, x, lap) {
  if (!onCauseway(segment, x)) return null;
  if (tideForLap(lap) === TIDE_LOW) {
    return { tide: TIDE_LOW, speedCap: CAUSEWAY_LOW_CAP, progress: CAUSEWAY_LOW_PROGRESS };
  }
  return { tide: TIDE_HIGH, speedCap: CAUSEWAY_HIGH_CAP, progress: CAUSEWAY_HIGH_PROGRESS };
}

/** True when cutting the causeway this lap is the fast choice. */
export function causewayIsFast(lap) {
  return tideForLap(lap) === TIDE_LOW;
}
