// test.mjs — TIDEWHEEL GP checks: counts, drift-boost rule, item
// spin-exactly-once, causeway tide flip, rubber-band, full bot races
// (a good line finishes 1st-3rd, a passive driver 6th-8th), seeded
// determinism, screenshot caps, live README badges, no network in game/.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CIRCUITS, RACERS, LAPS_PER_RACE, BIOMES, LAYOUTS } from './game/src/circuits-catalog.js';
import { ITEMS, rollItem, rollPower, applyHit, applyAnchor, useItem } from './game/src/items-comeback.js';
import { createDrift, stepDrift, tierForCharge, boostTimeForCharge } from './game/src/drift-boost.js';
import { tideForLap, causewayEffect, CAUSEWAY_LOW_CAP, CAUSEWAY_HIGH_CAP } from './game/src/causeway-tide.js';
import { buildTrack, segmentAhead, racingLineX } from './game/src/track-builder.js';
import { createRace, stepRace, standings } from './game/src/race-state.js';
import { rubberBandFactor } from './game/src/ai-racers.js';
import { makeRng, clamp } from './game/src/rng-seeded.js';

const here = dirname(fileURLToPath(import.meta.url));
let passed = 0;
let failed = 0;
function check(name, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name} ${detail}`);
  }
}

// --- Counts: 12 circuits x 8 karts x 6 items x 3 laps -------------------
check('12 circuits', CIRCUITS.length === 12);
check('3 biomes x 4 layouts', Object.keys(BIOMES).length === 3 && Object.keys(LAYOUTS).length === 4);
check('every biome/layout pairing exists',
  new Set(CIRCUITS.map((c) => `${c.biome}/${c.layout}`)).size === 12);
check('8 karts, distinct colours',
  RACERS.length === 8 && new Set(RACERS.map((r) => r.body)).size === 8);
check('6 items', ITEMS.length === 6 && new Set(ITEMS.map((i) => i.id)).size === 6);
check('3 laps', LAPS_PER_RACE === 3);
check('circuit names unique', new Set(CIRCUITS.map((c) => c.name)).size === 12);

// --- Drift: charge builds blue -> gold, release fires boost -------------
{
  const drift = createDrift();
  const dt = 1 / 60;
  let fired = null;
  for (let i = 0; i < 50; i++) {
    stepDrift(drift, { driftHeld: true, steer: 1, speed: 6500, curve: 3 }, dt);
  }
  check('drift charge reaches gold tier', drift.tier === 'gold', `charge=${drift.charge}`);
  const events = stepDrift(drift, { driftHeld: false, steer: 0, speed: 6500, curve: 0 }, dt);
  fired = events.boostFired;
  check('releasing a gold drift fires gold boost', fired === 'gold' && drift.boostTime > 1.4);
  check('short drift fizzles (no free boost)',
    boostTimeForCharge(0.2) === 0 && tierForCharge(0.2) === 'none');
  check('blue tier between gold and none',
    tierForCharge(0.6) === 'blue' && boostTimeForCharge(0.6) > 0.7);
  const slow = createDrift();
  stepDrift(slow, { driftHeld: true, steer: 1, speed: 1200, curve: 3 }, dt);
  check('drift will not bite at low speed', slow.drifting === false);
}

// --- Items: spin exactly once, shield blocks, comeback weighting --------
{
  const kart = { spinTime: 0, immuneTime: 0, shieldTime: 0, anchorTime: 0, spinCount: 0 };
  check('first hit spins', applyHit(kart, 'test') === 'spun' && kart.spinCount === 1);
  check('second hit while spinning is immune (spin exactly once)',
    applyHit(kart, 'test') === 'immune' && kart.spinCount === 1);
  kart.spinTime = 0;
  kart.immuneTime = 1.6;
  check('post-spin grace prevents chain spins', applyHit(kart, 'test') === 'immune');
  kart.immuneTime = 0;
  kart.shieldTime = 5;
  check('bubble shield blocks a hit', applyHit(kart, 'test') === 'blocked' && kart.shieldTime === 0);
  kart.shieldTime = 5;
  check('shield blocks anchor too', applyAnchor(kart, 'test') === 'blocked');
  check('anchor drags when unshielded', applyAnchor(kart, 'test') === 'anchored' && kart.anchorTime > 0);
  check('comeback weighting: 8th rolls stronger than 1st', rollPower(8) > rollPower(1) + 0.5);
  const rng = makeRng(42);
  const rolls = new Set(Array.from({ length: 400 }, () => rollItem(5, rng)));
  check('item rolls cover the catalogue', rolls.size >= 5);
}

// --- Causeway tide flips per lap, speed differs -------------------------
{
  check('tide flips lap to lap', tideForLap(1) !== tideForLap(2) && tideForLap(1) === tideForLap(3));
  const seg = { causewaySide: 1 };
  const low = causewayEffect(seg, 1.12, 1);
  const high = causewayEffect(seg, 1.12, 2);
  check('low-tide causeway is fast', low && low.speedCap === CAUSEWAY_LOW_CAP && low.progress > 1);
  check('high-tide causeway is flooded slow', high && high.speedCap === CAUSEWAY_HIGH_CAP);
  check('off the strip = no effect', causewayEffect(seg, 0.2, 1) === null);
  const track = buildTrack(CIRCUITS[0], CIRCUITS[0].seed);
  check('every circuit has a causeway bend', !!track.causeway);
  check('item boxes placed', track.itemRows.length >= 6);
}

// --- Rubber-band: bounded help behind, bounded rein ahead ---------------
check('rubber-band neutral in a close race', rubberBandFactor(0) === 1);
check('rubber-band helps a kart far behind', rubberBandFactor(-30000) > 1.03);
check('rubber-band reins a kart far ahead', rubberBandFactor(30000) < 0.97);
check('rubber-band is bounded',
  rubberBandFactor(-999999) <= 1.071 && rubberBandFactor(999999) >= 0.939);

// --- Seeded determinism --------------------------------------------------
{
  const a = buildTrack(CIRCUITS[2], 777);
  const b = buildTrack(CIRCUITS[2], 777);
  const c = buildTrack(CIRCUITS[2], 778);
  const sig = (t) => t.segments.map((s) => s.curve.toFixed(3)).join(',');
  check('same seed builds the same circuit', sig(a) === sig(b));
  check('different seed changes the circuit', sig(a) !== sig(c));
  check('all 12 circuits build with a causeway',
    CIRCUITS.every((circuit) => buildTrack(circuit, circuit.seed).causeway));
}

// --- Full bot races -------------------------------------------------------
function botRace(mode, circuitIndex = 0, seed = 1) {
  const race = createRace(circuitIndex, seed);
  race.state = 'racing';
  race.countdown = 0;
  const dt = 1 / 60;
  let driftHold = 0;
  for (let step = 0; step < 60 * 240 && race.state !== 'finished'; step++) {
    const player = race.player;
    let input;
    if (mode === 'good') {
      const look = segmentAhead(race.track, player.z, 10);
      let targetX = racingLineX(look);
      if (look.causewaySide !== 0 && tideForLap(player.lap) === 'low') {
        targetX = look.causewaySide * 1.12;
      }
      const steer = clamp((targetX - player.x) * 2.6, -1, 1);
      const inBend = Math.abs(look.curve) > 2.0 && player.speed > 4300;
      if (inBend && driftHold <= 0) driftHold = 0.85;
      driftHold = Math.max(0, driftHold - dt);
      input = {
        steer: driftHold > 0 ? Math.sign(look.curve) || steer : steer,
        throttle: true,
        brake: false,
        driftHeld: driftHold > 0,
        useItem: !!player.item,
      };
    } else {
      // Passive: throttle only, never steers, drifts or uses items.
      input = { steer: 0, throttle: true, brake: false, driftHeld: false, useItem: false };
    }
    stepRace(race, input, dt);
  }
  return race;
}

{
  const good = botRace('good');
  const goodPos = standings(good).find((r) => r.isPlayer).position;
  check('good-line bot finishes the race', good.state === 'finished',
    `state=${good.state} z=${Math.round(good.player.z)}`);
  check('good-line bot finishes 1st-3rd (race is winnable)', goodPos <= 3, `pos=${goodPos}`);
  console.log(`     good bot: P${goodPos}, time=${good.player.finishTime?.toFixed(1)}s, spins=${good.player.spinCount}`);

  const passive = botRace('passive');
  const passivePos = standings(passive).find((r) => r.isPlayer).position;
  check('passive bot finishes 6th-8th (driving matters)', passivePos >= 6, `pos=${passivePos}`);
  console.log(`     passive bot: P${passivePos}, state=${passive.state}, z=${Math.round(passive.player.z)}`);

  const good2 = botRace('good', 5, 3);
  const good2Pos = standings(good2).find((r) => r.isPlayer).position;
  check('good-line bot contends on a second circuit', good2Pos <= 4, `pos=${good2Pos}`);
  console.log(`     good bot circuit 6: P${good2Pos}`);
}

// --- Screenshots: 4 JPEGs, each <= 256 KiB, cover first ------------------
{
  const dir = join(here, 'screenshots');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.')).sort() : [];
  check('4 screenshots', files.length === 4, files.join(','));
  check('cover is first by name', files[0] === '1-cover.jpg', files[0]);
  for (const file of files) {
    const bytes = readFileSync(join(dir, file));
    check(`${file} is JPEG <=256KiB`,
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.length <= 262144,
      `${bytes.length} bytes`);
  }
}

// --- README live badges, exact -------------------------------------------
{
  const readme = readFileSync(join(here, 'README.md'), 'utf8');
  const badges = [
    '[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)',
    '[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/zaww-rz/makefun-tidewheel-gp-dec22/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)',
    '[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/zaww-rz/makefun-tidewheel-gp-dec22/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)',
  ];
  check('README carries the 3 live badges verbatim', badges.every((b) => readme.includes(b)));
  check('README title names the counts',
    readme.startsWith('# TIDEWHEEL GP') && readme.includes('12 seeded circuits'));
}

// --- No network references anywhere in game/ ------------------------------
{
  const gameDir = join(here, 'game');
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
  const files = walk(gameDir);
  const offenders = files.filter((f) => /https?:\/\//.test(readFileSync(f, 'utf8')));
  check('game/ has no http(s) references (offline)', offenders.length === 0, offenders.join(','));
  check('game/index.html exists', existsSync(join(gameDir, 'index.html')));
  const authored = files.reduce((sum, f) => sum + readFileSync(f, 'utf8').split('\n').length, 0);
  const bytes = files.reduce((sum, f) => sum + statSync(f).size, 0);
  console.log(`     game source: ${files.length} files, ${authored} lines, ${bytes} bytes`);
  check('dossier text fits the 160KiB cap', bytes < 163840, `${bytes} bytes`);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
