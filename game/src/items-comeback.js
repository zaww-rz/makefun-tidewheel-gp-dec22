// items-comeback.js — six comeback items from floating item boxes.
// The further back you are, the stronger your roll: leaders get defence,
// tail-enders get race-changing tools. Every hit spins its victim exactly
// once — shield blocks one hit, and a spinning kart cannot be re-spun.

import { grantBoost } from './drift-boost.js';

export const ITEMS = [
  {
    id: 'tide-boost',
    name: 'Tide Boost',
    icon: 'boost',
    color: '#48cae4',
    blurb: 'A wave shoves you forward: instant boost flames.',
  },
  {
    id: 'kelp-slick',
    name: 'Kelp Slick',
    icon: 'kelp',
    color: '#57cc5e',
    blurb: 'Drop slippery kelp behind you. First kart over it spins once.',
  },
  {
    id: 'conch-shell',
    name: 'Conch Shell',
    icon: 'conch',
    color: '#f28bb4',
    blurb: 'A homing conch hunts the kart ahead and spins it exactly once.',
  },
  {
    id: 'bubble-shield',
    name: 'Bubble Shield',
    icon: 'shield',
    color: '#caf0f8',
    blurb: 'A bubble that blocks the next hit completely.',
  },
  {
    id: 'starfish-magnet',
    name: 'Starfish Magnet',
    icon: 'magnet',
    color: '#ffb703',
    blurb: 'For 6 seconds item boxes leap to you from down the road.',
  },
  {
    id: 'anchor-drop',
    name: 'Anchor Drop',
    icon: 'anchor',
    color: '#4361ee',
    blurb: 'An anchor lands on the kart ahead and drags it slow.',
  },
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((item) => [item.id, item]));

/**
 * Position-weighted roll table. Rows are race positions 1..8, columns
 * follow ITEMS order. Leaders mostly defend; last place rolls rockets.
 */
const ROLL_TABLE = [
  // boost kelp conch shield magnet anchor
  [0.10, 0.42, 0.04, 0.38, 0.06, 0.00], // 1st: defend the lead
  [0.16, 0.30, 0.14, 0.28, 0.10, 0.02], // 2nd
  [0.20, 0.20, 0.20, 0.20, 0.14, 0.06], // 3rd
  [0.22, 0.14, 0.24, 0.14, 0.16, 0.10], // 4th
  [0.24, 0.10, 0.26, 0.10, 0.16, 0.14], // 5th
  [0.26, 0.06, 0.26, 0.06, 0.16, 0.20], // 6th
  [0.28, 0.04, 0.24, 0.04, 0.14, 0.26], // 7th
  [0.30, 0.02, 0.22, 0.02, 0.12, 0.32], // 8th: comeback tools
];

/** Roll an item for a kart currently in `position` (1..8). */
export function rollItem(position, rng) {
  const row = ROLL_TABLE[Math.min(8, Math.max(1, position)) - 1];
  let roll = rng.next();
  for (let i = 0; i < ITEMS.length; i++) {
    roll -= row[i];
    if (roll <= 0) return ITEMS[i].id;
  }
  return ITEMS[0].id;
}

/** Expected "power" of a roll at a position — used by tests and tuning. */
export function rollPower(position) {
  const power = [2, 1, 3, 1, 2, 3]; // boost, kelp, conch, shield, magnet, anchor
  const row = ROLL_TABLE[Math.min(8, Math.max(1, position)) - 1];
  return row.reduce((sum, w, i) => sum + w * power[i], 0);
}

export const SPIN_TIME = 1.15; // seconds, exactly one full spin
export const SPIN_IMMUNITY = 1.6; // grace after a spin so hits never chain
export const SHIELD_TIME = 9;
export const MAGNET_TIME = 6;
export const ANCHOR_TIME = 2.6;
export const CONCH_SPEED = 13500;
export const CONCH_RANGE = 9000;

/**
 * Apply a hit to a kart. Returns 'spun', 'blocked' or 'immune'.
 * This is the spin-exactly-once guarantee: a kart already spinning, or
 * still in its post-spin grace, cannot be spun again by the same chaos.
 */
export function applyHit(kart, source) {
  if (kart.spinTime > 0 || kart.immuneTime > 0) return 'immune';
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.immuneTime = 0.8;
    kart.lastHitBy = source;
    return 'blocked';
  }
  kart.spinTime = SPIN_TIME;
  kart.spinCount = (kart.spinCount || 0) + 1;
  kart.lastHitBy = source;
  return 'spun';
}

/** Drop an anchor on a kart: heavy drag, no spin. Shield blocks it too. */
export function applyAnchor(kart, source) {
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.immuneTime = Math.max(kart.immuneTime, 0.8);
    return 'blocked';
  }
  if (kart.anchorTime > 0) return 'immune';
  kart.anchorTime = ANCHOR_TIME;
  kart.lastHitBy = source;
  return 'anchored';
}

/**
 * Use the kart's held item. Mutates race hazards/projectiles and returns a
 * description event for banners, sounds and particles, or null if empty.
 * race: { karts, hazards, projectiles } — hazards are kelp slicks on the
 * road, projectiles are homing conches in flight.
 */
export function useItem(race, kart) {
  const itemId = kart.item;
  if (!itemId) return null;
  kart.item = null;
  const event = { item: itemId, by: kart, target: null, result: null };

  switch (itemId) {
    case 'tide-boost':
      grantBoost(kart.drift, 1.5, 'gold');
      event.result = 'boost';
      break;
    case 'bubble-shield':
      kart.shieldTime = SHIELD_TIME;
      event.result = 'shield';
      break;
    case 'starfish-magnet':
      kart.magnetTime = MAGNET_TIME;
      event.result = 'magnet';
      break;
    case 'kelp-slick':
      race.hazards.push({
        type: 'kelp',
        z: kart.z - 420,
        x: kart.x,
        owner: kart,
        life: 26,
        armed: 0.7, // brief grace so the dropper does not spin itself
      });
      event.result = 'dropped';
      break;
    case 'conch-shell': {
      const target = nearestKartAhead(race.karts, kart, CONCH_RANGE);
      race.projectiles.push({
        type: 'conch',
        z: kart.z + 320,
        x: kart.x,
        speed: Math.max(CONCH_SPEED, kart.speed + 4200),
        owner: kart,
        target,
        life: 4.5,
      });
      event.target = target;
      event.result = target ? 'homing' : 'fired';
      break;
    }
    case 'anchor-drop': {
      const target = nearestKartAhead(race.karts, kart, 16000) || raceLeader(race.karts, kart);
      if (target) {
        event.target = target;
        event.result = applyAnchor(target, kart.name);
      } else {
        grantBoost(kart.drift, 1.0, 'blue'); // nobody ahead: ride the wave
        event.result = 'boost';
      }
      break;
    }
    default:
      event.result = 'fizzle';
  }
  return event;
}

/** Closest kart strictly ahead of `kart` within range (by progress). */
export function nearestKartAhead(karts, kart, range) {
  let best = null;
  let bestGap = Infinity;
  for (const other of karts) {
    if (other === kart || other.finished) continue;
    const gap = other.z - kart.z;
    if (gap > 60 && gap < range && gap < bestGap) {
      best = other;
      bestGap = gap;
    }
  }
  return best;
}

/** Current race leader other than `except`. */
export function raceLeader(karts, except) {
  let best = null;
  for (const kart of karts) {
    if (kart === except) continue;
    if (!best || kart.z > best.z) best = kart;
  }
  return best;
}

/**
 * Advance hazards and projectiles one tick; returns hit events so the
 * race can banner/particle/sound them. Karts are tested in progress space.
 */
export function stepHazards(race, dt) {
  const events = [];
  for (const hazard of race.hazards) {
    hazard.life -= dt;
    hazard.armed = Math.max(0, hazard.armed - dt);
    if (hazard.armed > 0 || hazard.life <= 0) continue;
    for (const kart of race.karts) {
      if (kart.finished) continue;
      if (Math.abs(kart.z - hazard.z) < 240 && Math.abs(kart.x - hazard.x) < 0.34) {
        const result = applyHit(kart, 'Kelp Slick');
        if (result !== 'immune') {
          hazard.life = 0; // the slick is spent by the kart it caught
          events.push({ type: 'kelp-hit', kart, result });
        }
        break;
      }
    }
  }
  race.hazards = race.hazards.filter((h) => h.life > 0);

  for (const shell of race.projectiles) {
    shell.life -= dt;
    const target = shell.target;
    if (target && !target.finished) {
      // Home laterally toward the target so the threat reads on screen.
      const dx = target.x - shell.x;
      shell.x += Math.max(-dt * 2.6, Math.min(dt * 2.6, dx * dt * 5));
    }
    shell.z += shell.speed * dt;
    for (const kart of race.karts) {
      if (kart === shell.owner || kart.finished) continue;
      if (Math.abs(kart.z - shell.z) < 300 && Math.abs(kart.x - shell.x) < 0.42) {
        const result = applyHit(kart, 'Conch Shell');
        shell.life = 0;
        events.push({ type: 'conch-hit', kart, result });
        break;
      }
    }
    if (target && shell.z > target.z + 2600) shell.life = 0; // overshot
  }
  race.projectiles = race.projectiles.filter((p) => p.life > 0);
  return events;
}
