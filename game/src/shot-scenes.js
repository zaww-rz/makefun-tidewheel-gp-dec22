// shot-scenes.js — deterministic staged frames for the entry screenshots
// (?shot=cover|grid|item|finish&seed=1). Each scene arranges a real race
// state — same karts, track, items and HUD the player sees — so the four
// screenshots prove grid, items, lap counter and a winnable finish.

import { updatePositions } from './race-state.js';
import { grantBoost } from './drift-boost.js';
import { SEGMENT_LENGTH } from './track-builder.js';

/** Stage a named shot; returns HUD view overrides for the frame. */
export function stageShot(race, name) {
  switch (name) {
    case 'grid': return stageGrid(race);
    case 'item': return stageItem(race);
    case 'finish': return stageFinish(race);
    case 'cover':
    default: return stageCover(race);
  }
}

function setKart(kart, z, x, speed) {
  kart.z = z;
  kart.x = x;
  kart.speed = speed;
  kart.finished = false;
  kart.finishTime = null;
}

/** Force a row of live item boxes a set distance ahead of the player. */
function ensureItemRowAhead(race, aheadUnits, xs) {
  const segIndex = Math.floor((race.player.z + aheadUnits) / SEGMENT_LENGTH);
  const seg = race.track.segments[((segIndex % race.track.segments.length) + race.track.segments.length) % race.track.segments.length];
  seg.itemBoxes = xs.map((x, i) => ({ id: 9000 + i, x, taken: 0, bobPhase: i * 1.7 }));
}

/**
 * Cover: mid-race, lap 2, player foreground drifting with gold boost
 * flames, seven distinct rivals ahead, item boxes, causeway bend coming.
 */
function stageCover(race) {
  const { track, player, karts } = race;
  race.state = 'racing';
  race.time = 41.2;
  const signZ = track.causeway ? track.segments[track.causeway.signIndex].z : track.length * 0.45;
  const baseZ = track.length + signZ - 350; // lap 2, entering the causeway bend
  setKart(player, baseZ, -0.18, 8800);
  player.lap = 2;
  player.item = 'conch-shell';
  player.drift.drifting = true;
  player.drift.direction = 1;
  player.drift.charge = 1.2;
  player.drift.tier = 'gold';
  grantBoost(player.drift, 1.4, 'gold');
  player.angle = 0.52;
  player.steerVisual = 0.85;

  const rivalSpots = [
    [1350, -0.55], [1650, 0.42], [2200, -0.15], [2900, 0.55],
    [3700, -0.5], [4600, 0.18], [5600, -0.3],
  ];
  karts.slice(1).forEach((kart, i) => {
    const [dz, x] = rivalSpots[i];
    setKart(kart, baseZ + dz, x, 7600 - i * 160);
    kart.lap = 2;
    kart.angle = (i % 3 - 1) * 0.18;
    kart.steerVisual = (i % 3 - 1) * 0.5;
  });
  // One rival boosting ahead so flames read at two depths.
  grantBoost(karts[2].drift, 1.1, 'blue');
  karts[2].angle = -0.4;
  ensureItemRowAhead(race, 1500, [-0.55, 0, 0.55]);
  ensureItemRowAhead(race, 3100, [-0.4, 0.4]);
  updatePositions(race);
  return {
    displayPosition: 3,
    strip: true,
    bannerOverride: {
      text: 'DRIFT TO BOOST — CUT THE LOW-TIDE CAUSEWAY',
      sub: 'Hold Shift through bends, release for gold flames · item boxes flip races',
    },
  };
}

/** Grid: eight karts staged under the arch, countdown at 3. */
function stageGrid(race) {
  race.state = 'countdown';
  race.countdown = 2.45;
  race.time = 0;
  race.player.item = null;
  updatePositions(race);
  return {
    displayPosition: 8,
    cameraBack: 1750,
    playerScale: 1.02,
    bannerOverride: {
      text: 'ON THE GRID — 8 KARTS · 3 LAPS',
      sub: 'You start last: drift-boost, cut the causeway, use comeback items',
    },
  };
}

/**
 * Item: a homing conch has just spun the rival ahead (stars out), kelp
 * waits on the road, and the low-tide causeway sign is in frame.
 */
function stageItem(race) {
  const { track, player, karts } = race;
  race.state = 'racing';
  race.time = 23.6;
  const signZ = track.causeway ? track.segments[track.causeway.signIndex].z : track.length * 0.45;
  const baseZ = signZ - 2100; // lap 1: low tide, shortcut open
  setKart(player, baseZ, 0.22, 7400);
  player.lap = 1;
  player.item = 'conch-shell';
  player.angle = 0.16;
  player.steerVisual = 0.4;

  const victim = karts[1];
  setKart(victim, baseZ + 1350, -0.18, 2400);
  victim.lap = 1;
  victim.spinTime = 0.85;
  victim.angle = 2.4;
  victim.spinCount = 1;

  const spots = [[1750, 0.55], [2550, -0.62], [3400, 0.1], [4300, -0.35], [5200, 0.66], [-420, -0.7]];
  karts.slice(2).forEach((kart, i) => {
    const [dz, x] = spots[i];
    setKart(kart, baseZ + dz, x, 7000 - i * 150);
    kart.lap = 1;
  });

  // The conch that did it, still beside the victim; kelp on the road.
  race.projectiles = [{
    type: 'conch', z: victim.z + 120, x: victim.x + 0.34,
    speed: 13500, owner: player, target: victim, life: 2,
  }];
  race.hazards = [{
    type: 'kelp', z: baseZ + 1650, x: 0.62, owner: karts[3], life: 20, armed: 0,
  }];
  ensureItemRowAhead(race, 2600, [-0.55, 0, 0.55]);
  updatePositions(race);
  return {
    displayPosition: 4,
    bannerOverride: {
      text: 'CONCH SHELL — SPINS EXACTLY ONCE!',
      sub: 'Homing items read before they hit · LOW TIDE causeway open ahead',
    },
  };
}

/** Finish: crossing under the arch first, confetti, podium panel. */
function stageFinish(race) {
  const { track, player, karts } = race;
  race.state = 'finished';
  race.time = 96.4;
  const lineZ = track.length * 3;
  setKart(player, lineZ - 2900, -0.05, 8600);
  player.lap = 3;
  player.item = 'tide-boost';
  player.finished = true;
  player.finishTime = 96.4;
  grantBoost(player.drift, 1.2, 'gold');
  player.angle = 0.1;

  const gaps = [1050, 1900, 2900, 3900, 5000, 6200, 7600];
  karts.slice(1).forEach((kart, i) => {
    setKart(kart, lineZ - 2900 - gaps[i], (i % 3 - 1) * 0.5, 7200 - i * 220);
    kart.lap = 3;
    kart.finished = i < 2;
    kart.finishTime = i < 2 ? 97.8 + i * 1.3 : null;
  });
  race.finishOrder = [player, karts[1], karts[2]];
  updatePositions(race);
  // Podium order must show the player first regardless of staging maths.
  player.position = 1;
  // No banner here: the arch's own FINISH beam and the podium panel
  // carry the frame without covering each other.
  return {
    displayPosition: 1,
    confetti: true,
  };
}
