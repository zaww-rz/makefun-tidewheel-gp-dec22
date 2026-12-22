// drift-boost.js — boost comes from drifting, never from a button.
// Hold drift while steering through a bend: charge builds blue, then gold.
// Release and the charge fires as flaming boost. Drift longer for a bigger
// boost, but the kart's line widens toward the edge while you hold it —
// that trade-off is the core control skill of TIDEWHEEL GP.

import { clamp } from './rng-seeded.js';

export const DRIFT_MIN_SPEED = 3400; // below this a drift will not bite
export const DRIFT_BLUE_AT = 0.45; // seconds of charge for a blue boost
export const DRIFT_GOLD_AT = 1.05; // seconds of charge for a gold boost
export const DRIFT_MAX_CHARGE = 1.6;
export const BOOST_BLUE_TIME = 0.85;
export const BOOST_GOLD_TIME = 1.7;
export const BOOST_SPEED_CAP = 9900;
export const ROAD_SPEED_CAP = 7200;

/** Fresh drift state for a kart. */
export function createDrift() {
  return {
    drifting: false,
    direction: 0, // -1 left, +1 right
    charge: 0, // seconds held
    tier: 'none', // 'none' | 'blue' | 'gold'
    boostTime: 0, // seconds of boost remaining
    boostTier: 'none',
  };
}

/** Charge tier for a held duration. */
export function tierForCharge(charge) {
  if (charge >= DRIFT_GOLD_AT) return 'gold';
  if (charge >= DRIFT_BLUE_AT) return 'blue';
  return 'none';
}

/** Boost duration a release would grant at this charge (0 = fizzle). */
export function boostTimeForCharge(charge) {
  const tier = tierForCharge(charge);
  if (tier === 'gold') return BOOST_GOLD_TIME + Math.min(0.5, (charge - DRIFT_GOLD_AT) * 0.6);
  if (tier === 'blue') return BOOST_BLUE_TIME;
  return 0;
}

/**
 * Advance the drift state machine one tick.
 * input: { driftHeld, steer, speed, curve }
 * Returns events: { started, released, boostFired: tier|null }
 */
export function stepDrift(drift, input, dt) {
  const events = { started: false, released: false, boostFired: null };
  const canDrift = input.speed >= DRIFT_MIN_SPEED && input.steer !== 0;

  if (!drift.drifting && input.driftHeld && canDrift) {
    drift.drifting = true;
    drift.direction = Math.sign(input.steer);
    drift.charge = 0;
    drift.tier = 'none';
    events.started = true;
  }

  if (drift.drifting) {
    if (!input.driftHeld || input.speed < DRIFT_MIN_SPEED * 0.55) {
      // Release: fire whatever charge was banked.
      const boost = boostTimeForCharge(drift.charge);
      if (boost > 0) {
        drift.boostTime = Math.max(drift.boostTime, boost);
        drift.boostTier = tierForCharge(drift.charge);
        events.boostFired = drift.boostTier;
      }
      drift.drifting = false;
      drift.charge = 0;
      drift.tier = 'none';
      drift.direction = 0;
      events.released = true;
    } else {
      // Charge faster in sharper bends: the track rewards commitment.
      const curveBonus = 1 + Math.min(0.7, Math.abs(input.curve || 0) * 0.14);
      drift.charge = clamp(drift.charge + dt * curveBonus, 0, DRIFT_MAX_CHARGE);
      drift.tier = tierForCharge(drift.charge);
      // Steering against the drift scrubs charge — hold your line.
      if (input.steer !== 0 && Math.sign(input.steer) !== drift.direction) {
        drift.charge = Math.max(0, drift.charge - dt * 1.4);
        drift.tier = tierForCharge(drift.charge);
      }
    }
  }

  if (drift.boostTime > 0) {
    drift.boostTime = Math.max(0, drift.boostTime - dt);
    if (drift.boostTime === 0) drift.boostTier = 'none';
  }
  return events;
}

/** Grant a boost directly (Tide Boost item, start-line launch). */
export function grantBoost(drift, seconds, tier = 'blue') {
  drift.boostTime = Math.max(drift.boostTime, seconds);
  drift.boostTier = tier;
}

/** Is the kart currently under boost power? */
export function isBoosting(drift) {
  return drift.boostTime > 0;
}

/**
 * Lateral slide while drifting: the kart keeps travelling toward the
 * outside of the bend, widening its line the longer the drift is held.
 */
export function driftSlideX(drift, dt) {
  if (!drift.drifting) return 0;
  const widen = 0.34 + drift.charge * 0.30;
  return -drift.direction * widen * dt; // slide outward, away from the apex
}

/** Flame colours for rendering, by tier. */
export function flameColors(tier) {
  if (tier === 'gold') return ['#fff3b0', '#ffb703', '#fb8500'];
  if (tier === 'blue') return ['#caf0f8', '#48cae4', '#4361ee'];
  return ['#ffe5b4', '#f4842c', '#d62828'];
}
