// main.js — boot, fixed-timestep loop, screen flow (menu -> countdown ->
// race -> podium), event wiring to particles/sound, and the read-only
// window.__gameState snapshot used by automated verification.

import { createRace, stepRace } from './race-state.js';
import { decideAiInput } from './ai-racers.js';
import { renderScene, VIEW_W, VIEW_H } from './render-track.js';
import { drawHud, drawMenu, menuLayout } from './hud-race.js';
import { createInput, readDrivingInput, circuitIndexForKey, clickInRect } from './input-controls.js';
import { createAudio, ensureAudio, toggleMute, updateEngine, sfx } from './audio-engine.js';
import {
  createParticles, stepAndDrawParticles, addShake, spawnDriftSmoke,
  spawnBoostFlames, spawnSpinStars, spawnSplash, spawnDust, spawnConfetti,
  spawnSparkles,
} from './particles-juice.js';
import { stageShot } from './shot-scenes.js';
import { tideForLap } from './causeway-tide.js';
import { ITEM_BY_ID } from './items-comeback.js';
import { makeRng } from './rng-seeded.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
const shotName = params.get('shot');
const fallback = document.getElementById('fallback');
if (fallback) fallback.remove();

const input = createInput(canvas);
const audio = createAudio();
const particles = createParticles();
const fxRng = makeRng(seed * 31 + 7);

let screen = 'menu'; // menu | race
let selectedCircuit = 0;
let race = null;
let shotView = null;
let paused = false;
let skyOffset = 0;
let elapsed = 0;
let accumulator = 0;
let lastTimestamp = performance.now();
let lastCountdownSecond = 4;
let contactSoundAt = 0;
let confettiTimer = 0;

// Menu attract mode: a demo race the AI drives behind the title.
let demoRace = createRace(0, seed);
demoRace.state = 'racing';
demoRace.karts.forEach((kart, i) => {
  kart.z = 900 - i * 260;
  kart.x = (i % 3 - 1) * 0.45;
  kart.speed = 5600;
});

if (shotName) {
  race = createRace(0, seed);
  shotView = stageShot(race, shotName);
  screen = 'race';
  if (shotView.confetti) spawnConfetti(particles, VIEW_W, fxRng);
}

function startRace() {
  race = createRace(selectedCircuit, seed);
  shotView = null;
  paused = false;
  lastCountdownSecond = 4;
  screen = 'race';
  ensureAudio(audio);
  sfx.click(audio);
}

function backToMenu() {
  screen = 'menu';
  race = null;
  paused = false;
  demoRace = createRace(selectedCircuit, seed);
  demoRace.state = 'racing';
  demoRace.karts.forEach((kart, i) => {
    kart.z = 900 - i * 260;
    kart.x = (i % 3 - 1) * 0.45;
    kart.speed = 5600;
  });
}

/** Discrete keys and clicks, drained once per frame. */
function handleDiscreteInput() {
  for (const key of input.pressed.splice(0)) {
    ensureAudio(audio);
    if (key === 'm') {
      toggleMute(audio);
      continue;
    }
    if (screen === 'menu') {
      const idx = circuitIndexForKey(key);
      if (idx >= 0) {
        selectedCircuit = idx;
        sfx.click(audio);
      } else if (key === 'enter') {
        startRace();
      }
    } else if (race) {
      if (key === 'p' && race.state === 'racing') paused = !paused;
      else if (key === 'r') startRace();
      else if (key === 'enter' && race.state === 'finished') backToMenu();
      else if (key === 'escape') backToMenu();
    }
  }
  for (const click of input.clicks.splice(0)) {
    ensureAudio(audio);
    if (screen === 'menu') {
      const layout = menuLayout();
      const card = layout.cards.find((c) => clickInRect(click, c));
      if (card) {
        if (selectedCircuit === card.index) startRace();
        else {
          selectedCircuit = card.index;
          sfx.click(audio);
        }
      } else if (clickInRect(click, layout.startButton)) {
        startRace();
      }
    } else if (race && race.state === 'racing') {
      input.itemQueued = true; // click uses the held item
    }
  }
}

/** Autopilot input so the menu demo (and its player kart) drives itself. */
function autopilotInput(demo) {
  const inputForKart = decideAiInput(demo.player, {
    track: demo.track,
    player: demo.player,
    karts: demo.karts,
    rng: demo.rng,
    time: demo.time,
  });
  return { ...inputForKart, useItem: false };
}

function stepMenu(dt) {
  stepRace(demoRace, autopilotInput(demoRace), dt);
  if (demoRace.player.z > demoRace.track.length * 0.9 || demoRace.state === 'finished') {
    backToMenu();
  }
  skyOffset += demoRace.player.speed * dt * 0.004;
}

/** Race events -> sound, shake, banners, particles. */
function handleRaceEvents() {
  for (const event of race.events) {
    const player = race.player;
    switch (event.type) {
      case 'go':
        sfx.countdownBeep(audio, true);
        break;
      case 'boost':
        if (event.kart.isPlayer) {
          sfx.boost(audio, event.tier);
          addShake(particles, event.tier === 'gold' ? 0.32 : 0.2);
        }
        break;
      case 'item-pickup':
        if (event.kart.isPlayer) {
          sfx.pickup(audio);
          const item = ITEM_BY_ID[event.item];
          spawnSparkles(particles, 640 + player.x * 240, 600, 1.2, item ? item.color : '#ffd23f', fxRng);
          race.banner = {
            text: `${item ? item.name : 'Item'}!`,
            sub: item ? item.blurb : '',
            until: race.time + 1.7,
          };
        }
        break;
      case 'item-used':
        if (event.by.isPlayer) {
          if (event.item === 'conch-shell') sfx.conchFire(audio);
          else if (event.item === 'anchor-drop') sfx.anchor(audio);
          else if (event.item === 'tide-boost') sfx.boost(audio, 'gold');
          else sfx.pickup(audio);
        }
        break;
      case 'conch-hit':
      case 'kelp-hit':
        if (event.kart.isPlayer) {
          if (event.result === 'spun') {
            sfx.spin(audio);
            addShake(particles, 0.55);
            race.banner = {
              text: event.type === 'conch-hit' ? 'SPUN BY A CONCH SHELL!' : 'KELP SLICK — YOU SPIN!',
              sub: 'One spin only — shield up next time',
              until: race.time + 1.8,
            };
          } else if (event.result === 'blocked') {
            sfx.shieldBlock(audio);
            race.banner = { text: 'BUBBLE SHIELD BLOCKED IT!', sub: '', until: race.time + 1.5 };
          }
        } else if (event.result === 'spun') {
          race.banner = {
            text: `${event.kart.short} SPINS!`,
            sub: event.type === 'conch-hit' ? 'Conch shell connects — exactly one spin' : 'Kelp slick claims a victim',
            until: race.time + 1.4,
          };
        }
        break;
      case 'contact':
        if (elapsed - contactSoundAt > 0.25) {
          sfx.contact(audio);
          addShake(particles, 0.22);
          contactSoundAt = elapsed;
        }
        break;
      case 'offroad':
        addShake(particles, 0.14);
        break;
      case 'lap':
        sfx.lap(audio);
        break;
      case 'player-finished':
        sfx.finish(audio, event.position === 1);
        spawnConfetti(particles, VIEW_W, fxRng);
        confettiTimer = 1.4;
        break;
      default:
        break;
    }
  }
}

/** Continuous particle emitters from kart states. */
function emitKartParticles(activeRace, dt) {
  const player = activeRace.player;
  const px = 640 + player.x * 240;
  if (player.drift.drifting && player.speed > 3000) {
    spawnDriftSmoke(particles, px - 78, 700, 1.25, fxRng);
    spawnDriftSmoke(particles, px + 78, 700, 1.25, fxRng);
  }
  if (player.drift.boostTime > 0) {
    spawnBoostFlames(particles, px, 688, 1.35, player.drift.boostTier, fxRng);
  }
  if (player.offroad && player.speed > 2400) {
    spawnDust(particles, px, 706, 1.2, fxRng);
  }
  if (player.onCausewayNow && player.causewayTide === 'high' && player.speed > 900) {
    spawnSplash(particles, px, 700, 1.2, fxRng);
  }
  if (player.spinTime > 0) {
    spawnSpinStars(particles, px, 640, 1.35, elapsed);
  }
  void dt;
}

function publishGameState(activeRace, stateLabel) {
  const player = activeRace.player;
  window.__gameState = Object.freeze({
    state: stateLabel,
    lap: player.lap,
    position: shotView?.displayPosition ?? player.position,
    speed: Math.round(player.speed),
    item: player.item,
    driftCharge: Number(player.drift.charge.toFixed(3)),
    drifting: player.drift.drifting,
    boosting: player.drift.boostTime > 0,
    tide: tideForLap(player.lap),
    circuit: activeRace.circuit.name,
    karts: activeRace.karts.length,
    time: Number(activeRace.time.toFixed(2)),
  });
}

function frame(timestamp) {
  const frameDt = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  elapsed += frameDt;
  handleDiscreteInput();

  accumulator += frameDt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    if (shotName) {
      // Staged screenshot frame: hold the scene, animate only particles.
    } else if (screen === 'menu') {
      stepMenu(STEP);
    } else if (race && !paused) {
      const before = race.countdown;
      stepRace(race, readDrivingInput(input), STEP);
      handleRaceEvents();
      if (race.state === 'countdown') {
        const second = Math.ceil(race.countdown / 0.8);
        if (second !== lastCountdownSecond && second >= 1 && second <= 3 && before > race.countdown) {
          lastCountdownSecond = second;
          sfx.countdownBeep(audio, false);
        }
      }
      skyOffset += race.player.speed * STEP * 0.004;
    }
    accumulator -= STEP;
    steps++;
  }
  if (steps === 5) accumulator = 0;

  // Confetti encore after the finish.
  if (confettiTimer > 0) {
    confettiTimer -= frameDt;
    if (confettiTimer <= 0 && race && race.state === 'finished') {
      spawnConfetti(particles, VIEW_W, fxRng);
      confettiTimer = 2.2;
    }
  }
  if (shotView?.confetti && Math.random() < frameDt * 0.5) {
    spawnConfetti(particles, VIEW_W, fxRng);
  }

  // Render with shake.
  ctx.save();
  ctx.translate(particles.shakeX, particles.shakeY);
  if (screen === 'menu') {
    renderScene(ctx, demoRace, { skyOffset, time: elapsed });
    stepAndDrawParticles(ctx, particles, frameDt);
    ctx.restore();
    drawMenu(ctx, selectedCircuit, elapsed);
    publishGameState(demoRace, 'menu');
    updateEngine(audio, 0, false, false);
  } else {
    const view = {
      skyOffset,
      time: elapsed,
      paused,
      ...(shotView || {}),
    };
    emitKartParticles(race, frameDt);
    const road = renderScene(ctx, race, view);
    // Spin stars over spinning rivals, placed by the road projection so
    // they orbit the victim's helmet wherever it is on screen.
    for (const kart of race.karts) {
      if (!kart.isPlayer && kart.spinTime > 0) {
        const pos = road.projectAt(kart.z, kart.x);
        if (pos && pos.dz > 200 && pos.dz < 4200) {
          spawnSpinStars(particles, pos.x, pos.y - 40 * pos.scale, Math.min(1.2, pos.scale), elapsed);
        }
      }
    }
    stepAndDrawParticles(ctx, particles, frameDt);
    ctx.restore();
    drawHud(ctx, race, view);
    publishGameState(race, paused ? 'paused' : race.state);
    updateEngine(
      audio,
      race.player.speed / 7200,
      race.state === 'racing' && !paused,
      race.player.drift.boostTime > 0,
    );
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
