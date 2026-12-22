// race-state.js — a whole race: grid, countdown, laps, positions, item
// boxes, hazards, finish and podium. Pure simulation (no DOM), stepped at
// a fixed 1/60 by main.js and directly by test.mjs bot races.

import { CIRCUITS, RACERS, LAPS_PER_RACE } from './circuits-catalog.js';
import { buildTrack, segmentAt, SEGMENT_LENGTH } from './track-builder.js';
import { createKart, stepKart, resolveKartContact } from './kart-physics.js';
import { decideAiInput, aiTopSpeedFactor, noteAiPickup } from './ai-racers.js';
import { rollItem, useItem, stepHazards } from './items-comeback.js';
import { tideForLap, tideBanner } from './causeway-tide.js';
import { makeRng, wrapDistance } from './rng-seeded.js';

export const COUNTDOWN_TIME = 2.45; // 3 · 2 · 1 · GO
export const GRID_SPACING = 560; // world units between grid rows

/**
 * Create a race on a circuit. The player starts 8th on the grid: every
 * place up the order is earned with drift boosts, causeway cuts and items.
 */
export function createRace(circuitIndex = 0, seed = 1) {
  const circuit = CIRCUITS[circuitIndex % CIRCUITS.length];
  const track = buildTrack(circuit, circuit.seed + seed * 101);
  const rng = makeRng(seed * 2654435761 + circuit.seed);
  const karts = RACERS.map((racer, i) => createKart(racer, i, i === 0));
  placeOnGrid(karts, track);
  return {
    circuit,
    circuitIndex,
    track,
    karts,
    player: karts[0],
    rng,
    state: 'countdown', // countdown | racing | finished
    countdown: COUNTDOWN_TIME,
    time: 0,
    hazards: [],
    projectiles: [],
    banner: null, // { text, sub, until }
    events: [], // drained by main.js for sound/particles
    finishOrder: [],
    playerFinishAt: null,
    seed,
  };
}

/** Stagger karts in two columns behind the start line, player last. */
export function placeOnGrid(karts, track) {
  // Grid order: rivals front to back by skill, player at the very back.
  const order = [...karts.slice(1)].sort((a, b) => b.skill - a.skill);
  order.push(karts[0]);
  order.forEach((kart, slot) => {
    const row = Math.floor(slot / 2);
    const col = slot % 2 === 0 ? -0.42 : 0.42;
    // z is total progress; start just behind the line (negative = grid).
    kart.z = -GRID_SPACING * (row + 1) - (slot % 2) * 160;
    kart.x = col;
    kart.speed = 0;
    kart.gridSlot = slot;
  });
  updatePositions({ karts });
}

/** Rank karts by progress; finished karts keep their finish order. */
export function updatePositions(race) {
  const sorted = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.z - a.z;
  });
  sorted.forEach((kart, i) => {
    kart.position = i + 1;
  });
  return sorted;
}

/** Lap (1..3) for a progress distance; 0 while still on the grid. */
export function lapForZ(track, z) {
  if (z < 0) return 1;
  return Math.min(LAPS_PER_RACE, Math.floor(z / track.length) + 1);
}

/**
 * Step the whole race one fixed tick.
 * playerInput: { steer, throttle, brake, driftHeld, useItem }
 */
export function stepRace(race, playerInput, dt) {
  race.events.length = 0;
  if (race.state === 'countdown') {
    race.countdown -= dt;
    // Karts rev on the grid; a throttle held at GO earns a launch boost
    // only if timed — holding it through the whole count bogs the start.
    if (race.countdown <= 0) {
      race.state = 'racing';
      race.banner = { text: 'GO!', sub: 'Drift to boost — cut the causeway at low tide', until: race.time + 1.6 };
      race.events.push({ type: 'go' });
    }
    return race;
  }
  if (race.state === 'finished') {
    // Let the field roll out behind the results panel.
    for (const kart of race.karts) {
      stepKart(kart, race.track, { steer: 0, throttle: kart.speed > 1800, brake: false, driftHeld: false }, dt);
    }
    race.time += dt;
    return race;
  }

  race.time += dt;
  const { track, player } = race;

  // Player first, then rivals, then contact and hazards.
  const playerFacts = stepKart(player, track, playerInput, dt);
  collectFacts(race, player, playerFacts);
  if (playerInput.useItem && player.item) {
    const event = useItem(race, player);
    if (event) race.events.push({ type: 'item-used', ...event });
  }

  for (const kart of race.karts) {
    if (kart.isPlayer || kart.finished) continue;
    const input = decideAiInput(kart, {
      track,
      player,
      karts: race.karts,
      rng: race.rng,
      time: race.time,
    });
    const facts = stepKart(kart, track, input, dt, {
      topSpeedFactor: aiTopSpeedFactor(kart, player),
    });
    collectFacts(race, kart, facts);
    if (input.useItem && kart.item) {
      const event = useItem(race, kart);
      if (event) race.events.push({ type: 'item-used', ...event });
    }
  }

  for (const contact of resolveKartContact(race.karts)) {
    race.events.push({ type: 'contact', ...contact });
  }
  for (const hit of stepHazards(race, dt)) {
    race.events.push(hit);
  }

  checkItemBoxes(race, dt);
  updateLapsAndFinish(race);
  updatePositions(race);
  return race;
}

/** Turn per-kart physics facts into race events (boosts, off-road). */
function collectFacts(race, kart, facts) {
  if (facts.driftEvents?.boostFired) {
    race.events.push({ type: 'boost', kart, tier: facts.driftEvents.boostFired });
  }
  if (facts.justOffroad && kart.isPlayer) {
    race.events.push({ type: 'offroad', kart });
  }
}

/**
 * Item boxes: a kart crossing a live box at its lateral offset collects a
 * position-weighted item. The starfish magnet vacuums boxes from ahead.
 */
function checkItemBoxes(race, dt) {
  const { track } = race;
  // Respawn timers tick on rows near the player (cheap and sufficient).
  for (const kart of race.karts) {
    if (kart.finished) continue;
    const seg = segmentAt(track, kart.z);
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) continue;
      if (Math.abs(kart.x - box.x) < 0.4 && !kart.item) {
        awardItem(race, kart, box);
      }
    }
    if (kart.magnetTime > 0 && !kart.item) {
      // Magnet reach: scan a few segments ahead for a live box.
      for (let ahead = 2; ahead <= 14 && !kart.item; ahead++) {
        const aheadSeg = segmentAt(track, kart.z + ahead * SEGMENT_LENGTH);
        for (const box of aheadSeg.itemBoxes) {
          if (box.taken <= 0) {
            awardItem(race, kart, box);
            race.events.push({ type: 'magnet-pull', kart });
            break;
          }
        }
      }
    }
  }
  // Tick respawns for boxes around the field.
  for (const kart of race.karts) {
    const base = Math.floor(wrapDistance(kart.z, track.length) / SEGMENT_LENGTH);
    for (let i = -4; i <= 30; i++) {
      const seg = track.segments[(base + i + track.segments.length) % track.segments.length];
      for (const box of seg.itemBoxes) {
        if (box.taken > 0) box.taken = Math.max(0, box.taken - dt);
      }
    }
  }
}

/** Give a kart its rolled item and start the box respawn. */
function awardItem(race, kart, box) {
  box.taken = 7; // seconds until the box floats back
  kart.item = rollItem(kart.position, race.rng);
  if (!kart.isPlayer) noteAiPickup(kart, race.rng);
  race.events.push({ type: 'item-pickup', kart, item: kart.item });
}

/** Lap crossings, tide flips, final-lap banner and the finish. */
function updateLapsAndFinish(race) {
  const { track, player } = race;
  const raceDistance = track.length * LAPS_PER_RACE;
  for (const kart of race.karts) {
    const newLap = lapForZ(track, kart.z);
    if (newLap !== kart.lap) {
      kart.lap = newLap;
      if (kart.isPlayer && !kart.finished) {
        if (newLap === LAPS_PER_RACE) {
          race.banner = {
            text: 'FINAL LAP!',
            sub: tideBanner(newLap),
            until: race.time + 2.6,
          };
        } else {
          race.banner = {
            text: `LAP ${newLap} / ${LAPS_PER_RACE}`,
            sub: tideBanner(newLap),
            until: race.time + 2.6,
          };
        }
        race.events.push({ type: 'lap', kart, lap: newLap, tide: tideForLap(newLap) });
      }
    }
    if (!kart.finished && kart.z >= raceDistance) {
      kart.finished = true;
      kart.finishTime = race.time;
      race.finishOrder.push(kart);
      race.events.push({ type: 'kart-finished', kart });
      if (kart.isPlayer) {
        race.playerFinishAt = race.time;
        race.state = 'finished';
        race.banner = {
          text: player.position === 1 ? 'FINISH — 1st PLACE!' : `FINISH — ${ordinal(player.position)} PLACE`,
          sub: 'Press R to race again · Enter for circuits',
          until: race.time + 6,
        };
        race.events.push({ type: 'player-finished', kart, position: player.position });
      }
    }
  }
}

/** 1st, 2nd, 3rd, 4th... */
export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

/** Final standings for the podium: finishers first, then by progress. */
export function standings(race) {
  return updatePositions(race).map((kart) => ({
    position: kart.position,
    name: kart.name,
    short: kart.short,
    body: kart.body,
    isPlayer: kart.isPlayer,
    finished: kart.finished,
    finishTime: kart.finishTime,
  }));
}
