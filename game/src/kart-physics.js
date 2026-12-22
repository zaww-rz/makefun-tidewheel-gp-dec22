// kart-physics.js — one kart's motion: throttle, braking, steering,
// centrifugal push, off-road drag, causeway surface, spin and anchor drag.
// The player and every AI kart run through this same integrator; only the
// input source differs (keyboard/mouse vs ai-racers.js).

import { createDrift, stepDrift, isBoosting, driftSlideX, ROAD_SPEED_CAP, BOOST_SPEED_CAP } from './drift-boost.js';
import { causewayEffect } from './causeway-tide.js';
import { segmentAt } from './track-builder.js';
import { clamp } from './rng-seeded.js';

export const ACCEL = 4600;
export const BRAKE = 9800;
export const COAST_DECEL = 1500;
export const OFFROAD_CAP = 3100;
export const SPIN_CAP = 1100;
export const ANCHOR_CAP_FACTOR = 0.42;
export const MAX_LATERAL = 1.85; // how far off the road a kart can stray

/** Create a kart for a roster entry at a grid slot. */
export function createKart(racer, index, isPlayer) {
  return {
    index,
    name: racer.name,
    short: racer.short,
    body: racer.body,
    trim: racer.trim,
    helmet: racer.helmet,
    skill: racer.skill,
    isPlayer,
    z: 0, // total progress along the race (world units)
    x: 0, // lateral position, road edge at |x| = 1
    speed: 0,
    steerVisual: 0, // smoothed steering for the art
    angle: 0, // visual yaw: drift lean + spin rotation
    drift: createDrift(),
    item: null,
    shieldTime: 0,
    magnetTime: 0,
    anchorTime: 0,
    spinTime: 0,
    spinCount: 0,
    immuneTime: 0,
    offroad: false,
    onCausewayNow: false,
    causewayTide: null,
    lap: 1,
    position: index + 1,
    finished: false,
    finishTime: null,
    lastHitBy: null,
    aiSeed: index * 131 + 7,
    itemTimer: 0, // AI: delay before using a held item
  };
}

/** Current speed cap from surface, items and state. */
export function speedCapFor(kart, segment, lap, topSpeedFactor = 1) {
  if (kart.spinTime > 0) return SPIN_CAP;
  let cap = ROAD_SPEED_CAP * topSpeedFactor;
  const causeway = causewayEffect(segment, kart.x, lap);
  if (causeway) {
    cap = causeway.speedCap;
  } else if (Math.abs(kart.x) > 1.04) {
    cap = OFFROAD_CAP;
  }
  if (isBoosting(kart.drift)) cap = Math.max(cap, BOOST_SPEED_CAP);
  if (kart.anchorTime > 0) cap = Math.min(cap, ROAD_SPEED_CAP * ANCHOR_CAP_FACTOR);
  return cap;
}

/**
 * Advance one kart.
 * input: { steer: -1..1, throttle: bool, brake: bool, driftHeld: bool }
 * options: { topSpeedFactor } — AI skill + rubber-band, 1 for the player.
 * Returns per-tick facts the race layer turns into sound/particles.
 */
export function stepKart(kart, track, input, dt, options = {}) {
  const segment = segmentAt(track, kart.z);
  const facts = {
    segment,
    driftEvents: null,
    justOffroad: false,
    causeway: null,
    crossedLap: false,
  };

  // Timers tick down regardless of state.
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.magnetTime = Math.max(0, kart.magnetTime - dt);
  kart.anchorTime = Math.max(0, kart.anchorTime - dt);
  kart.immuneTime = Math.max(0, kart.immuneTime - dt);
  if (kart.spinTime > 0) {
    kart.spinTime = Math.max(0, kart.spinTime - dt);
    if (kart.spinTime === 0) kart.immuneTime = Math.max(kart.immuneTime, 1.6);
  }

  const spinning = kart.spinTime > 0;
  const steer = spinning ? 0 : clamp(input.steer || 0, -1, 1);

  // Drift state machine (charge, release boost).
  facts.driftEvents = stepDrift(kart.drift, {
    driftHeld: !spinning && !!input.driftHeld,
    steer,
    speed: kart.speed,
    curve: segment.curve,
  }, dt);

  // Longitudinal: accelerate toward the surface cap, brake hard, coast.
  const cap = speedCapFor(kart, segment, kart.lap, options.topSpeedFactor ?? 1);
  if (spinning) {
    kart.speed = Math.max(SPIN_CAP * 0.7, kart.speed - 9000 * dt);
  } else if (input.throttle) {
    const boostAccel = isBoosting(kart.drift) ? 7200 : ACCEL;
    kart.speed += boostAccel * dt;
    if (kart.speed > cap) kart.speed = Math.max(cap, kart.speed - 5200 * dt);
  } else if (input.brake) {
    kart.speed -= BRAKE * dt;
  } else {
    kart.speed -= COAST_DECEL * dt;
  }
  if (kart.speed > cap && !input.throttle) kart.speed = Math.max(cap, kart.speed - 4200 * dt);
  kart.speed = clamp(kart.speed, 0, BOOST_SPEED_CAP + 600);

  // Lateral: steering authority grows with speed; drifting trades some
  // authority for charge and slides the line outward.
  const speedRatio = clamp(kart.speed / ROAD_SPEED_CAP, 0, 1.3);
  const steerRate = kart.drift.drifting ? 1.28 : 1.95;
  kart.x += steer * steerRate * (0.35 + speedRatio) * dt;
  kart.x += driftSlideX(kart.drift, dt);

  // Centrifugal push: bends throw the kart toward the outside edge.
  const centrifugal = segment.curve * speedRatio * speedRatio * 0.52;
  kart.x -= centrifugal * dt * (kart.drift.drifting ? 0.45 : 1);

  kart.x = clamp(kart.x, -MAX_LATERAL, MAX_LATERAL);

  // Surface facts for HUD, sound and particles.
  const causeway = causewayEffect(segment, kart.x, kart.lap);
  facts.causeway = causeway;
  kart.onCausewayNow = !!causeway;
  kart.causewayTide = causeway ? causeway.tide : null;
  const wasOffroad = kart.offroad;
  kart.offroad = Math.abs(kart.x) > 1.04 && !causeway;
  facts.justOffroad = kart.offroad && !wasOffroad && kart.speed > 2600;

  // Progress: the low-tide cut is physically shorter, so it pays extra.
  const progressMul = causeway ? causeway.progress : 1;
  kart.z += kart.speed * dt * progressMul;

  // Visual yaw: lean into steering, deeper while drifting, full spin.
  kart.steerVisual += (steer - kart.steerVisual) * Math.min(1, dt * 10);
  if (spinning) {
    kart.angle += dt * Math.PI * 2 / 1.15; // exactly one revolution per spin
  } else if (kart.drift.drifting) {
    kart.angle = kart.drift.direction * 0.52;
  } else {
    kart.angle = kart.steerVisual * 0.22;
  }
  return facts;
}

/**
 * Kart-vs-kart contact: overlapping karts shove each other sideways and
 * the faster one sheds a little speed. No spins from contact — items do
 * that, exactly once.
 */
export function resolveKartContact(karts) {
  const events = [];
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dz = b.z - a.z;
      if (Math.abs(dz) > 300) continue;
      const dx = b.x - a.x;
      if (Math.abs(dx) >= 0.36) continue;
      const push = (0.36 - Math.abs(dx)) * 0.5 * (dx >= 0 ? 1 : -1);
      a.x = clamp(a.x - push, -MAX_LATERAL, MAX_LATERAL);
      b.x = clamp(b.x + push, -MAX_LATERAL, MAX_LATERAL);
      if (Math.abs(dz) < 170) {
        const faster = a.speed > b.speed ? a : b;
        faster.speed *= 0.985;
      }
      if (a.isPlayer || b.isPlayer) events.push({ a, b });
    }
  }
  return events;
}

/** Display speed in km/h for the HUD. */
export function displaySpeedKmh(kart) {
  return Math.round(kart.speed / 62);
}
