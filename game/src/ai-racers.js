// ai-racers.js — the 7 rivals: racing-line steering, curve braking,
// drift-boosting through bends, item use, and light rubber-banding so the
// pack stays in the race without ever feeling scripted.

import { segmentAhead, racingLineX } from './track-builder.js';
import { causewayIsFast } from './causeway-tide.js';
import { clamp } from './rng-seeded.js';

/**
 * Rubber-band factor for an AI kart relative to the player.
 * Far behind: up to +7% top speed. Far ahead: down to -6%.
 * Inside one second of gap the factor is 1 — the race is honest there.
 */
export function rubberBandFactor(gapToPlayer) {
  const seconds = gapToPlayer / 7000; // gap in world units -> rough seconds
  if (seconds > 1.2) return 1 - Math.min(0.06, (seconds - 1.2) * 0.02);
  if (seconds < -1.2) return 1 + Math.min(0.07, (-seconds - 1.2) * 0.022);
  return 1;
}

/** Top-speed factor an AI kart drives at this tick (skill x rubber-band). */
export function aiTopSpeedFactor(kart, player) {
  return kart.skill * rubberBandFactor(kart.z - player.z);
}

/**
 * Decide one AI kart's input for this tick.
 * ctx: { track, player, rng, time }
 * Returns { steer, throttle, brake, driftHeld, useItem }
 */
export function decideAiInput(kart, ctx) {
  const { track, player, time } = ctx;
  const lookSeg = segmentAhead(track, kart.z, 9);
  const farSeg = segmentAhead(track, kart.z, 20);

  // Target line: racing line plus a personal wobble so rivals spread out
  // instead of forming a single-file train. On a low-tide lap, brave AI
  // (skill > 0.94) dives for the causeway when the bend arrives.
  let targetX = racingLineX(lookSeg);
  targetX += Math.sin(time * 0.35 + kart.aiSeed) * 0.16;
  if (lookSeg.causewaySide !== 0 && causewayIsFast(kart.lap) && kart.skill > 0.935) {
    targetX = lookSeg.causewaySide * 1.12;
  }
  // Avoid sitting exactly on a rival ahead: offset to pass.
  for (const other of ctx.karts) {
    if (other === kart) continue;
    const gap = other.z - kart.z;
    if (gap > 0 && gap < 900 && Math.abs(other.x - kart.x) < 0.4) {
      targetX += kart.x <= other.x ? -0.55 : 0.55;
    }
  }
  targetX = clamp(targetX, -1.25, 1.25);

  const dx = targetX - kart.x;
  const steer = clamp(dx * 2.4, -1, 1);

  // Brake (lift) for the sharpest bends when arriving too hot.
  const bend = Math.max(Math.abs(lookSeg.curve), Math.abs(farSeg.curve) * 0.8);
  const safeSpeed = 7600 - bend * 620;
  const brake = kart.speed > safeSpeed + 500 && bend > 3.4;
  const throttle = !brake;

  // Drift through real bends, release on the exit for the boost — the AI
  // plays by the same boost rule as the player.
  const inBend = Math.abs(lookSeg.curve) > 2.1 && kart.speed > 4200;
  const driftHeld = inBend && Math.sign(steer) === Math.sign(lookSeg.curve);

  // Item use: hold briefly after pickup, then fire with judgement.
  let useItem = false;
  if (kart.item) {
    kart.itemTimer -= 1 / 60;
    if (kart.itemTimer <= 0) {
      useItem = shouldUseItem(kart, ctx);
      if (!useItem) kart.itemTimer = 0.4; // re-check shortly
    }
  }

  return { steer, throttle, brake, driftHeld, useItem };
}

/** Item judgement: don't waste a conch with nobody ahead, and so on. */
function shouldUseItem(kart, ctx) {
  const ahead = ctx.karts.some((o) => o !== kart && o.z - kart.z > 200 && o.z - kart.z < 9000);
  const behind = ctx.karts.some((o) => o !== kart && kart.z - o.z > 0 && kart.z - o.z < 2600);
  switch (kart.item) {
    case 'tide-boost':
      return Math.abs(segmentAhead(ctx.track, kart.z, 6).curve) < 2.6;
    case 'conch-shell':
    case 'anchor-drop':
      return ahead;
    case 'kelp-slick':
      return behind || kart.position <= 2;
    case 'bubble-shield':
    case 'starfish-magnet':
      return true;
    default:
      return true;
  }
}

/** Arm the AI item delay when a rival picks a box up. */
export function noteAiPickup(kart, rng) {
  kart.itemTimer = rng.range(0.7, 2.2);
}
