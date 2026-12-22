// kart-art.js — every kart is drawn procedurally: body, wheels, driver,
// helmet, spoiler, exhausts and number roundel, in each racer's colours.
// Rear three-quarter view; the kart leans with steering, yaws hard while
// drifting, and flips through exactly one revolution when spun.

import { flameColors } from './drift-boost.js';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Draw a kart centred at (x, groundY). scale 1 ≈ 200px wide (the player
 * foreground kart); rivals scale down with distance. opts: { time, name }
 */
export function drawKart(ctx, kart, x, groundY, scale, opts = {}) {
  const time = opts.time || 0;
  const w = 200 * scale;
  const bounce = Math.abs(kart.speed) > 400 ? Math.sin(time * 26 + kart.index * 2) * 1.6 * scale : 0;
  const lean = kart.angle * 26 * scale;
  const spinning = kart.spinTime > 0;
  const flip = spinning ? Math.cos(kart.angle) : 1;

  // Ground shadow first, unrotated.
  ctx.save();
  ctx.fillStyle = 'rgba(10,30,40,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, groundY + 4 * scale, w * 0.52, 15 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, groundY + bounce);
  ctx.scale(Math.max(0.18, Math.abs(flip)) * (flip < 0 ? -1 : 1), 1);
  ctx.rotate(kart.angle * 0.16);

  const body = kart.body;
  const bodyDark = shade(body, 0.72);
  const bodyLight = shade(body, 1.18);
  const trim = kart.trim;

  // Front wheels (smaller, tucked under the nose, turned with steering).
  drawWheel(ctx, -w * 0.34 + lean * 0.4, -16 * scale, 17 * scale, 30 * scale, kart);
  drawWheel(ctx, w * 0.34 + lean * 0.4, -16 * scale, 17 * scale, 30 * scale, kart);

  // Nose cone stretching ahead.
  ctx.fillStyle = bodyDark;
  ctx.beginPath();
  ctx.moveTo(-w * 0.30 + lean * 0.5, -34 * scale);
  ctx.lineTo(w * 0.30 + lean * 0.5, -34 * scale);
  ctx.lineTo(w * 0.17 + lean * 0.9, -62 * scale);
  ctx.lineTo(-w * 0.17 + lean * 0.9, -62 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-w * 0.05 + lean * 0.7, -62 * scale, w * 0.10, 28 * scale);

  // Side pods.
  ctx.fillStyle = body;
  roundedRect(ctx, -w * 0.50, -46 * scale, w * 0.24, 30 * scale, 8 * scale);
  ctx.fill();
  roundedRect(ctx, w * 0.26, -46 * scale, w * 0.24, 30 * scale, 8 * scale);
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-w * 0.50, -30 * scale, w * 0.24, 6 * scale);
  ctx.fillRect(w * 0.26, -30 * scale, w * 0.24, 6 * scale);

  // Main body shell.
  const shellGrad = ctx.createLinearGradient(0, -84 * scale, 0, -18 * scale);
  shellGrad.addColorStop(0, bodyLight);
  shellGrad.addColorStop(0.55, body);
  shellGrad.addColorStop(1, bodyDark);
  ctx.fillStyle = shellGrad;
  roundedRect(ctx, -w * 0.38, -80 * scale, w * 0.76, 62 * scale, 16 * scale);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,25,35,0.45)';
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.stroke();

  // Racing stripe over the shell.
  ctx.fillStyle = trim;
  ctx.fillRect(-w * 0.07 + lean * 0.3, -80 * scale, w * 0.14, 58 * scale);

  // Seat back.
  ctx.fillStyle = '#22303a';
  roundedRect(ctx, -w * 0.20 + lean * 0.35, -104 * scale, w * 0.40, 34 * scale, 10 * scale);
  ctx.fill();

  // Driver torso (racing suit in trim colour).
  ctx.fillStyle = trim;
  roundedRect(ctx, -w * 0.16 + lean * 0.45, -112 * scale, w * 0.32, 40 * scale, 12 * scale);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.fillRect(-w * 0.16 + lean * 0.45, -92 * scale, w * 0.32, 8 * scale);

  // Arms reaching to the steering wheel.
  ctx.strokeStyle = trim;
  ctx.lineWidth = 11 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.15 + lean * 0.45, -100 * scale);
  ctx.lineTo(-w * 0.10 + lean * 0.8, -78 * scale);
  ctx.moveTo(w * 0.15 + lean * 0.45, -100 * scale);
  ctx.lineTo(w * 0.10 + lean * 0.8, -78 * scale);
  ctx.stroke();
  // Gloves.
  ctx.fillStyle = '#f7f3ea';
  ctx.beginPath();
  ctx.arc(-w * 0.10 + lean * 0.8, -78 * scale, 7 * scale, 0, Math.PI * 2);
  ctx.arc(w * 0.10 + lean * 0.8, -78 * scale, 7 * scale, 0, Math.PI * 2);
  ctx.fill();
  // Steering wheel.
  ctx.strokeStyle = '#16232c';
  ctx.lineWidth = 5 * scale;
  ctx.beginPath();
  ctx.ellipse(lean * 0.8, -76 * scale, w * 0.13, 9 * scale, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Helmet with visor and stripe.
  const hx = lean * 0.55;
  const hy = -128 * scale;
  const hr = 27 * scale;
  const helmGrad = ctx.createRadialGradient(hx - hr * 0.35, hy - hr * 0.4, hr * 0.2, hx, hy, hr * 1.15);
  helmGrad.addColorStop(0, shade(kart.helmet, 1.25));
  helmGrad.addColorStop(1, shade(kart.helmet, 0.8));
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,25,35,0.4)';
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.stroke();
  // Visor band.
  ctx.fillStyle = '#12242f';
  ctx.beginPath();
  ctx.ellipse(hx, hy + hr * 0.08, hr * 0.92, hr * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,235,250,0.75)';
  ctx.beginPath();
  ctx.ellipse(hx - hr * 0.3, hy, hr * 0.34, hr * 0.13, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Helmet stripe.
  ctx.fillStyle = body;
  ctx.fillRect(hx - hr * 0.16, hy - hr, hr * 0.32, hr * 0.62);

  // Rear spoiler on two struts.
  ctx.fillStyle = '#22303a';
  ctx.fillRect(-w * 0.30, -96 * scale, 7 * scale, 26 * scale);
  ctx.fillRect(w * 0.30 - 7 * scale, -96 * scale, 7 * scale, 26 * scale);
  ctx.fillStyle = trim;
  roundedRect(ctx, -w * 0.46, -108 * scale, w * 0.92, 14 * scale, 6 * scale);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.fillRect(-w * 0.46, -108 * scale, w * 0.92, 5 * scale);

  // Number roundel on the back.
  ctx.fillStyle = '#f7f3ea';
  ctx.beginPath();
  ctx.arc(0, -48 * scale, 17 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,25,35,0.5)';
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.stroke();
  ctx.fillStyle = '#16232c';
  ctx.font = `bold ${Math.max(9, 20 * scale)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.index + 1), 0, -47 * scale);

  // Exhaust pipes.
  ctx.fillStyle = '#8fa3ad';
  roundedRect(ctx, -w * 0.30, -30 * scale, 16 * scale, 12 * scale, 4 * scale);
  ctx.fill();
  roundedRect(ctx, w * 0.30 - 16 * scale, -30 * scale, 16 * scale, 12 * scale, 4 * scale);
  ctx.fill();
  ctx.fillStyle = '#2b3a44';
  ctx.beginPath();
  ctx.arc(-w * 0.30 + 8 * scale, -24 * scale, 4.5 * scale, 0, Math.PI * 2);
  ctx.arc(w * 0.30 - 8 * scale, -24 * scale, 4.5 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Boost flames drawn in-kart (particles add the streaming trail).
  if (kart.drift.boostTime > 0) {
    const colors = flameColors(kart.drift.boostTier);
    const flicker = 0.75 + Math.random() * 0.55;
    for (const ex of [-w * 0.30 + 8 * scale, w * 0.30 - 8 * scale]) {
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = colors[layer];
        const len = (52 - layer * 13) * scale * flicker;
        const wid = (13 - layer * 3.4) * scale;
        ctx.beginPath();
        ctx.moveTo(ex - wid, -18 * scale);
        ctx.lineTo(ex + wid, -18 * scale);
        ctx.lineTo(ex, -18 * scale + len);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  // Rear wheels, big and proud, drawn last so they overlap the body.
  drawWheel(ctx, -w * 0.44, -20 * scale, 25 * scale, 42 * scale, kart);
  drawWheel(ctx, w * 0.44, -20 * scale, 25 * scale, 42 * scale, kart);

  ctx.restore();

  // Bubble shield: translucent dome around the whole kart.
  if (kart.shieldTime > 0) {
    ctx.save();
    const pulse = 1 + Math.sin(time * 5) * 0.03;
    ctx.fillStyle = 'rgba(160,225,250,0.20)';
    ctx.strokeStyle = 'rgba(210,245,255,0.85)';
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.beginPath();
    ctx.ellipse(x, groundY - 62 * scale, w * 0.62 * pulse, 84 * scale * pulse, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.3, groundY - 112 * scale, w * 0.14, 16 * scale, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Anchor drag icon bouncing over an anchored kart.
  if (kart.anchorTime > 0) {
    drawAnchorIcon(ctx, x, groundY - 178 * scale + Math.sin(time * 6) * 5 * scale, 20 * scale, '#4361ee');
  }

  // Name tag for rivals close enough to read.
  if (opts.name && scale > 0.34) {
    ctx.save();
    ctx.font = `bold ${Math.max(11, 17 * scale)}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    const label = kart.short;
    const tw = ctx.measureText(label).width + 14;
    const ty = groundY - 196 * scale;
    ctx.fillStyle = 'rgba(8,32,44,0.72)';
    roundedRect(ctx, x - tw / 2, ty - 13, tw, 24, 7);
    ctx.fill();
    ctx.fillStyle = kart.body;
    ctx.fillRect(x - tw / 2, ty - 13, 6, 24);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 3, ty);
    ctx.restore();
  }
}

/** One wheel: tyre, tread ticks, hubcap in body colour. */
function drawWheel(ctx, x, y, halfW, height, kart) {
  ctx.save();
  ctx.fillStyle = '#1a242c';
  roundedRect(ctx, x - halfW, y - height / 2, halfW * 2, height, halfW * 0.55);
  ctx.fill();
  ctx.fillStyle = '#2e3d47';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(x - halfW, y - height / 2 + (i * height) / 4, halfW * 2, height / 9);
  }
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.arc(x, y, halfW * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f7f3ea';
  ctx.beginPath();
  ctx.arc(x, y, halfW * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Anchor glyph used by the Anchor Drop item and HUD slot. */
export function drawAnchorIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.18);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y - size * 0.72, size * 0.26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - size * 0.46);
  ctx.lineTo(x, y + size * 0.72);
  ctx.moveTo(x - size * 0.5, y - size * 0.18);
  ctx.lineTo(x + size * 0.5, y - size * 0.18);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + size * 0.1, size * 0.78, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + dir * size * 0.78, y + size * 0.32);
    ctx.lineTo(x + dir * size * 0.52, y + size * 0.3);
    ctx.lineTo(x + dir * size * 0.72, y + size * 0.62);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** Item icons for the HUD slot and floating boxes, by item icon id. */
export function drawItemIcon(ctx, icon, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  if (icon === 'boost') {
    const colors = flameColors('gold');
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = colors[layer];
      const len = size * (1.5 - layer * 0.34);
      const wid = size * (0.52 - layer * 0.13);
      ctx.beginPath();
      ctx.moveTo(-wid, size * 0.55);
      ctx.lineTo(wid, size * 0.55);
      ctx.lineTo(0, size * 0.55 - len);
      ctx.closePath();
      ctx.fill();
    }
  } else if (icon === 'kelp') {
    ctx.strokeStyle = '#2f9e44';
    ctx.lineWidth = size * 0.2;
    ctx.lineCap = 'round';
    for (const off of [-0.4, 0, 0.4]) {
      ctx.beginPath();
      ctx.moveTo(off * size, size * 0.7);
      ctx.quadraticCurveTo(off * size - size * 0.35, 0, off * size + size * 0.15, -size * 0.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#57cc5e';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.62, size * 0.72, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'conch') {
    ctx.fillStyle = '#f8c8dc';
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d96c9e';
    ctx.lineWidth = size * 0.13;
    for (let r = 0.55; r > 0.12; r -= 0.16) {
      ctx.beginPath();
      ctx.arc(size * 0.08, -size * 0.05, size * r, Math.PI * 0.2, Math.PI * 1.75);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff0f6';
    ctx.beginPath();
    ctx.ellipse(-size * 0.34, size * 0.4, size * 0.3, size * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'shield') {
    ctx.fillStyle = 'rgba(160,225,250,0.45)';
    ctx.strokeStyle = '#caf0f8';
    ctx.lineWidth = size * 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.74, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath();
    ctx.ellipse(-size * 0.3, -size * 0.34, size * 0.22, size * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'magnet') {
    ctx.fillStyle = '#ffb703';
    ctx.strokeStyle = '#e07b00';
    ctx.lineWidth = size * 0.08;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? size * 0.8 : size * 0.38;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath();
    ctx.arc(-size * 0.2, -size * 0.08, size * 0.08, 0, Math.PI * 2);
    ctx.arc(size * 0.2, -size * 0.08, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'anchor') {
    drawAnchorIcon(ctx, 0, 0, size * 0.85, color || '#4361ee');
  }
  ctx.restore();
}
