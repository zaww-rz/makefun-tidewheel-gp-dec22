// particles-juice.js — smoke, boost flames, spin stars, splash, confetti
// and screen shake. Particles live in screen space, spawned by main.js
// from race events at projected kart positions.

import { flameColors } from './drift-boost.js';

const MAX_PARTICLES = 520;

export function createParticles() {
  return { list: [], shake: 0, shakeX: 0, shakeY: 0 };
}

/** Add screen shake (trauma decays; offset is trauma squared). */
export function addShake(particles, amount) {
  particles.shake = Math.min(1, particles.shake + amount);
}

function spawn(particles, particle) {
  if (particles.list.length >= MAX_PARTICLES) particles.list.shift();
  particles.list.push(particle);
}

/** Drift smoke puffs at the rear wheels. */
export function spawnDriftSmoke(particles, x, y, scale, rng) {
  spawn(particles, {
    kind: 'smoke',
    x: x + rng.range(-0.4, 0.4) * 60 * scale,
    y,
    vx: rng.range(-30, 30),
    vy: rng.range(-55, -20),
    life: rng.range(0.35, 0.7),
    age: 0,
    size: rng.range(10, 22) * scale,
    color: 'rgba(240,244,246,0.55)',
  });
}

/** Boost flames streaming from the exhausts, coloured by drift tier. */
export function spawnBoostFlames(particles, x, y, scale, tier, rng) {
  const colors = flameColors(tier);
  for (let i = 0; i < 3; i++) {
    spawn(particles, {
      kind: 'flame',
      x: x + rng.range(-0.32, 0.32) * 90 * scale,
      y: y + rng.range(-4, 6) * scale,
      vx: rng.range(-24, 24),
      vy: rng.range(90, 190) * scale,
      life: rng.range(0.16, 0.34),
      age: 0,
      size: rng.range(12, 26) * scale,
      color: colors[i % colors.length],
    });
  }
}

/** Stars orbiting a spinning kart's helmet. */
export function spawnSpinStars(particles, x, y, scale, time) {
  for (let i = 0; i < 3; i++) {
    const a = time * 7 + (i * Math.PI * 2) / 3;
    spawn(particles, {
      kind: 'star',
      x: x + Math.cos(a) * 44 * scale,
      y: y - 86 * scale + Math.sin(a) * 12 * scale,
      vx: 0,
      vy: -8,
      life: 0.22,
      age: 0,
      size: 13 * scale,
      color: '#ffd23f',
    });
  }
}

/** Splash when a kart paddles through the flooded causeway. */
export function spawnSplash(particles, x, y, scale, rng) {
  for (let i = 0; i < 4; i++) {
    spawn(particles, {
      kind: 'drop',
      x: x + rng.range(-50, 50) * scale,
      y,
      vx: rng.range(-90, 90),
      vy: rng.range(-190, -70),
      life: rng.range(0.3, 0.55),
      age: 0,
      size: rng.range(3, 7) * scale,
      color: '#bdeef7',
    });
  }
}

/** Sand/dirt kicked up off-road. */
export function spawnDust(particles, x, y, scale, rng) {
  spawn(particles, {
    kind: 'smoke',
    x: x + rng.range(-46, 46) * scale,
    y,
    vx: rng.range(-40, 40),
    vy: rng.range(-70, -25),
    life: rng.range(0.3, 0.6),
    age: 0,
    size: rng.range(9, 18) * scale,
    color: 'rgba(217,180,120,0.6)',
  });
}

/** Finish-line confetti cannon. */
export function spawnConfetti(particles, width, rng) {
  const colors = ['#ffd23f', '#e64545', '#2ec4b6', '#4361ee', '#f28bb4', '#57cc5e'];
  for (let i = 0; i < 230; i++) {
    spawn(particles, {
      kind: 'confetti',
      x: rng.range(0, width),
      y: rng.range(-220, -10),
      vx: rng.range(-45, 45),
      vy: rng.range(90, 240),
      life: rng.range(1.8, 3.2),
      age: 0,
      size: rng.range(6, 13),
      color: colors[i % colors.length],
      spin: rng.range(-9, 9),
      angle: rng.range(0, Math.PI),
    });
  }
}

/** Sparkle burst on item pickup. */
export function spawnSparkles(particles, x, y, scale, color, rng) {
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, Math.PI * 2);
    spawn(particles, {
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * rng.range(50, 170),
      vy: Math.sin(a) * rng.range(50, 170) - 40,
      life: rng.range(0.3, 0.6),
      age: 0,
      size: rng.range(3, 6) * scale,
      color,
    });
  }
}

/** Advance and draw all particles; also decays shake. */
export function stepAndDrawParticles(ctx, particles, dt) {
  particles.shake = Math.max(0, particles.shake - dt * 1.7);
  const trauma = particles.shake * particles.shake;
  particles.shakeX = (Math.random() * 2 - 1) * trauma * 16;
  particles.shakeY = (Math.random() * 2 - 1) * trauma * 11;

  const alive = [];
  for (const p of particles.list) {
    p.age += dt;
    if (p.age >= p.life) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop' || p.kind === 'confetti') p.vy += 520 * dt;
    if (p.kind === 'confetti') {
      p.angle += p.spin * dt;
      p.x += Math.sin(p.age * 6 + p.spin) * 34 * dt;
    }
    alive.push(p);
    drawParticle(ctx, p);
  }
  particles.list = alive;
}

function drawParticle(ctx, p) {
  const fade = 1 - p.age / p.life;
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  ctx.fillStyle = p.color;
  if (p.kind === 'smoke') {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + p.age * 1.6), 0, Math.PI * 2);
    ctx.fill();
  } else if (p.kind === 'flame') {
    ctx.beginPath();
    ctx.moveTo(p.x - p.size * 0.55, p.y);
    ctx.lineTo(p.x + p.size * 0.55, p.y);
    ctx.lineTo(p.x, p.y + p.size * 2.1 * fade);
    ctx.closePath();
    ctx.fill();
  } else if (p.kind === 'star') {
    drawStar(ctx, p.x, p.y, p.size);
  } else if (p.kind === 'confetti') {
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
  } else {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Five-point star path, used for spin stars and the magnet icon. */
export function drawStar(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}
