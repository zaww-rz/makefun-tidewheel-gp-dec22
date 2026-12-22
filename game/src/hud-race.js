// hud-race.js — everything drawn over the scene: lap/position/speed,
// the big item slot, drift charge bar, minimap, standings tower, event
// banners, countdown, the circuit menu and the finish podium.

import { CIRCUITS, BIOMES, LAYOUTS, CIRCUIT_KEYS, LAPS_PER_RACE } from './circuits-catalog.js';
import { ITEM_BY_ID } from './items-comeback.js';
import { drawItemIcon } from './kart-art.js';
import { displaySpeedKmh } from './kart-physics.js';
import { tideForLap, TIDE_LOW } from './causeway-tide.js';
import { ordinal, standings } from './race-state.js';
import { clamp, wrapDistance } from './rng-seeded.js';
import { VIEW_W, VIEW_H } from './render-track.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = 'rgba(7,34,48,0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/**
 * In-race HUD. view: { time, displayPosition?, bannerOverride?, strip? }
 * Shot scenes pass display overrides so staged frames read exactly.
 */
export function drawHud(ctx, race, view) {
  const player = race.player;
  const position = view.displayPosition ?? player.position;

  // Top-left: LAP + circuit + tide state.
  panel(ctx, 18, 16, 292, 104);
  text(ctx, `LAP ${player.lap}/${LAPS_PER_RACE}`, 38, 46, 40);
  const tide = tideForLap(player.lap);
  text(ctx, tide === TIDE_LOW ? 'LOW TIDE · shortcut open' : 'HIGH TIDE · causeway flooded',
    38, 80, 16, tide === TIDE_LOW ? '#7bf1a8' : '#ffb3ab');
  text(ctx, race.circuit.name, 38, 102, 14, '#bdeef7', 'left', 'normal');

  // Top-right: POS big, speed under it.
  panel(ctx, VIEW_W - 270, 16, 252, 96);
  text(ctx, `POS ${position}/8`, VIEW_W - 38, 48, 40, position === 1 ? '#ffd23f' : '#ffffff', 'right');
  text(ctx, `${displaySpeedKmh(player)} km/h`, VIEW_W - 38, 88, 24, '#bdeef7', 'right');

  drawStandings(ctx, race, position);
  drawMinimap(ctx, race);
  drawItemSlot(ctx, race, view.time);
  drawDriftBar(ctx, race);
  drawBanner(ctx, race, view);
  if (view.strip) drawStatsStrip(ctx);
  if (race.state === 'countdown') drawCountdown(ctx, race, view);
  if (race.state === 'finished') drawPodium(ctx, race, view);
  if (view.paused) {
    ctx.fillStyle = 'rgba(4,24,34,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'PAUSED', VIEW_W / 2, VIEW_H / 2 - 24, 64, '#ffffff', 'center');
    text(ctx, 'P to resume · R to restart · Enter for circuits', VIEW_W / 2, VIEW_H / 2 + 30, 22, '#bdeef7', 'center');
  }
}

/** Left standings tower: colour chip + short name, player highlighted. */
function drawStandings(ctx, race, displayPosition) {
  let rows = standings(race);
  // Staged frames pin the player at the displayed position so the tower
  // and the big POS readout always agree.
  if (displayPosition && displayPosition !== race.player.position) {
    const playerRow = rows.find((r) => r.isPlayer);
    rows = rows.filter((r) => !r.isPlayer);
    rows.splice(displayPosition - 1, 0, playerRow);
  }
  const x = 18;
  const y = 136;
  const rowH = 27;
  panel(ctx, x, y, 132, rowH * 8 + 14, 12);
  rows.forEach((row, i) => {
    const ry = y + 20 + i * rowH;
    const isShownPlayer = row.isPlayer;
    if (isShownPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.30)';
      ctx.fillRect(x + 6, ry - 12, 120, 24);
    }
    ctx.fillStyle = row.body;
    ctx.fillRect(x + 12, ry - 8, 14, 16);
    text(ctx, `${i + 1}`, x + 38, ry, 16, '#bdeef7', 'center');
    text(ctx, row.short, x + 52, ry, 17, isShownPlayer ? '#ffd23f' : '#ffffff');
    if (row.finished) text(ctx, '🏁', x + 116, ry, 14, '#ffffff', 'center');
  });
  void displayPosition;
}

/** Top-centre minimap: circuit outline with a dot per kart. */
function drawMinimap(ctx, race) {
  const w = 210;
  const h = 118;
  const x = VIEW_W / 2 - w / 2;
  const y = 14;
  panel(ctx, x, y, w, h, 14);
  const points = race.track.minimap;
  const pad = 16;
  ctx.strokeStyle = 'rgba(189,238,247,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  points.forEach((p, i) => {
    const px = x + pad + p.x * (w - pad * 2);
    const py = y + pad + p.y * (h - pad * 2 - 8);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start tick.
  const start = points[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x + pad + start.x * (w - pad * 2) - 3, y + pad + start.y * (h - pad * 2 - 8) - 3, 6, 6);
  for (const kart of race.karts) {
    const frac = wrapDistance(kart.z, race.track.length) / race.track.length;
    const idx = Math.floor(frac * points.length) % points.length;
    const p = points[idx];
    const px = x + pad + p.x * (w - pad * 2);
    const py = y + pad + p.y * (h - pad * 2 - 8);
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(8,32,44,0.8)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(px, py, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  text(ctx, race.circuit.name.toUpperCase(), VIEW_W / 2, y + h - 12, 13, '#bdeef7', 'center');
}

/** Bottom-left big item slot: icon, name, and the use key. */
function drawItemSlot(ctx, race, time) {
  const player = race.player;
  const x = 18;
  const y = VIEW_H - 138;
  const size = 118;
  panel(ctx, x, y, size + 118, size, 16);
  // Slot well.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.strokeStyle = player.item ? '#ffd23f' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(x + 12, y + 12, size - 24, size - 24);
  ctx.fill();
  ctx.stroke();
  if (player.item) {
    const item = ITEM_BY_ID[player.item];
    const pulse = 1 + Math.sin(time * 6) * 0.05;
    drawItemIcon(ctx, item.icon, x + size / 2, y + size / 2, 36 * pulse, item.color);
    text(ctx, item.name, x + size + 8, y + 40, 21, '#ffd23f');
    text(ctx, 'Press E / click', x + size + 8, y + 68, 16, '#bdeef7', 'left', 'normal');
    text(ctx, 'to use', x + size + 8, y + 90, 16, '#bdeef7', 'left', 'normal');
  } else {
    text(ctx, '?', x + size / 2, y + size / 2 + 2, 52, 'rgba(255,255,255,0.4)', 'center');
    text(ctx, 'No item', x + size + 8, y + 40, 21, '#ffffff');
    text(ctx, 'Grab a floating', x + size + 8, y + 68, 16, '#bdeef7', 'left', 'normal');
    text(ctx, 'item box!', x + size + 8, y + 90, 16, '#bdeef7', 'left', 'normal');
  }
}

/** Bottom-right drift charge bar: blue then gold, boost flash. */
function drawDriftBar(ctx, race) {
  const player = race.player;
  const w = 268;
  const x = VIEW_W - w - 18;
  const y = VIEW_H - 96;
  panel(ctx, x, y, w, 78, 14);
  const boosting = player.drift.boostTime > 0;
  const label = boosting
    ? (player.drift.boostTier === 'gold' ? 'GOLD BOOST!' : 'BOOST!')
    : player.drift.drifting
      ? (player.drift.tier === 'gold' ? 'GOLD — RELEASE!' : player.drift.tier === 'blue' ? 'BLUE — RELEASE!' : 'DRIFTING…')
      : 'DRIFT = BOOST';
  text(ctx, label, x + 16, y + 24, 20, boosting ? '#ffd23f' : '#ffffff');
  // Bar background + charge fill + tier ticks.
  const barX = x + 16;
  const barY = y + 42;
  const barW = w - 32;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(barX, barY, barW, 16);
  const chargeFrac = clamp(player.drift.charge / 1.05, 0, 1);
  const fill = boosting ? 1 : chargeFrac;
  ctx.fillStyle = player.drift.tier === 'gold' || (boosting && player.drift.boostTier === 'gold')
    ? '#ffb703'
    : '#48cae4';
  ctx.fillRect(barX, barY, barW * fill, 16);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(barX + barW * (0.45 / 1.05) - 1, barY - 3, 2, 22);
  ctx.fillRect(barX + barW - 1, barY - 3, 2, 22);
  if (label === 'DRIFT = BOOST') {
    text(ctx, 'hold Shift in bends, release to boost', x + w - 16, y + 69, 12.5, '#bdeef7', 'right', 'normal');
  }
}

/** Centre event banner (lap, tide flip, item hits, finish). */
function drawBanner(ctx, race, view) {
  const banner = view.bannerOverride
    || (race.banner && race.time < race.banner.until ? race.banner : null);
  if (!banner) return;
  const w = Math.min(980, 240 + banner.text.length * 21);
  const x = VIEW_W / 2 - w / 2;
  const y = 150;
  panel(ctx, x, y, w, banner.sub ? 92 : 68, 16);
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x, y, w, 6);
  // Shrink long banner text to fit its panel instead of spilling out.
  let fontSize = 37;
  ctx.font = `bold ${fontSize}px ${FONT}`;
  while (ctx.measureText(banner.text).width > w - 44 && fontSize > 20) {
    fontSize -= 2;
    ctx.font = `bold ${fontSize}px ${FONT}`;
  }
  text(ctx, banner.text, VIEW_W / 2, y + (banner.sub ? 34 : 36), fontSize, '#ffffff', 'center');
  if (banner.sub) text(ctx, banner.sub, VIEW_W / 2, y + 68, 19, '#bdeef7', 'center', 'normal');
}

/** Bottom stats strip used on the cover frame and menu. */
export function drawStatsStrip(ctx) {
  const label = '12 seeded circuits  ×  8 karts  ×  6 comeback items  ×  3 laps';
  ctx.font = `bold 21px ${FONT}`;
  const w = ctx.measureText(label).width + 52;
  const x = VIEW_W / 2 - w / 2;
  const y = VIEW_H - 46;
  panel(ctx, x, y, w, 38, 19);
  text(ctx, label, VIEW_W / 2, y + 20, 21, '#ffd23f', 'center');
}

/** 3 · 2 · 1 · GO over the grid. */
function drawCountdown(ctx, race, view = {}) {
  const t = race.countdown;
  const label = t > 1.65 ? '3' : t > 0.85 ? '2' : t > 0.05 ? '1' : 'GO!';
  ctx.save();
  ctx.font = `bold 150px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(7,34,48,0.85)';
  ctx.strokeText(label, VIEW_W / 2, 300);
  ctx.fillStyle = label === 'GO!' ? '#7bf1a8' : '#ffd23f';
  ctx.fillText(label, VIEW_W / 2, 300);
  ctx.restore();
  if (!view.bannerOverride) {
    text(ctx, 'ON THE GRID — 8 KARTS · 3 LAPS', VIEW_W / 2, 402, 24, '#ffffff', 'center');
  }
}

/** Finish podium panel with the full order. */
function drawPodium(ctx, race, view) {
  const rows = standings(race);
  const playerPos = view.displayPosition ?? race.player.position;
  const w = 430;
  const x = VIEW_W - w - 26;
  const y = 196;
  panel(ctx, x, y, w, 392, 18);
  text(ctx, playerPos === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(playerPos)}`, x + w / 2, y + 40, 34,
    playerPos === 1 ? '#ffd23f' : '#ffffff', 'center');
  // Podium blocks for the top three.
  const heights = [86, 60, 44];
  const order = [1, 0, 2]; // visual: 2nd, 1st, 3rd
  order.forEach((rankIdx, col) => {
    const row = rows[rankIdx];
    if (!row) return;
    const bx = x + 66 + col * 104;
    const by = y + 196;
    ctx.fillStyle = row.body;
    ctx.fillRect(bx - 42, by - heights[rankIdx], 84, heights[rankIdx]);
    text(ctx, String(rankIdx + 1), bx, by - heights[rankIdx] / 2, 34, '#16232c', 'center');
    text(ctx, row.short, bx, by - heights[rankIdx] - 18, 20, row.isPlayer ? '#ffd23f' : '#ffffff', 'center');
  });
  rows.forEach((row, i) => {
    const ry = y + 228 + i * 20;
    if (i >= 8) return;
    ctx.fillStyle = row.body;
    ctx.fillRect(x + 34, ry - 6, 12, 12);
    text(ctx, `${i + 1}. ${row.name}`, x + 56, ry, 16.5, row.isPlayer ? '#ffd23f' : '#e8f6fb');
    if (row.finishTime != null) {
      text(ctx, `${row.finishTime.toFixed(1)}s`, x + w - 30, ry, 15, '#bdeef7', 'right', 'normal');
    }
  });
  text(ctx, 'R race again · Enter circuits', x + w / 2, y + 372, 16, '#bdeef7', 'center', 'normal');
}

/**
 * Menu layout rectangles (shared by drawing and click handling).
 * 12 circuit cards in a 4x3 grid plus the big START button.
 */
export function menuLayout() {
  const cards = [];
  const cardW = 268;
  const cardH = 74;
  const gapX = 16;
  const gapY = 12;
  const startX = VIEW_W / 2 - (cardW * 4 + gapX * 3) / 2;
  const startY = 332;
  for (let i = 0; i < 12; i++) {
    cards.push({
      x: startX + (i % 4) * (cardW + gapX),
      y: startY + Math.floor(i / 4) * (cardH + gapY),
      w: cardW,
      h: cardH,
      index: i,
    });
  }
  return {
    cards,
    startButton: { x: VIEW_W / 2 - 190, y: 618, w: 380, h: 64 },
  };
}

/** Title menu over the attract-mode race. */
export function drawMenu(ctx, selectedIndex, time) {
  ctx.fillStyle = 'rgba(4,28,40,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Title block.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = `bold 92px ${FONT}`;
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(7,34,48,0.9)';
  ctx.strokeText('TIDEWHEEL GP', VIEW_W / 2, 104);
  const titleGrad = ctx.createLinearGradient(0, 40, 0, 140);
  titleGrad.addColorStop(0, '#ffe66d');
  titleGrad.addColorStop(0.55, '#ffb703');
  titleGrad.addColorStop(1, '#fb8500');
  ctx.fillStyle = titleGrad;
  ctx.textBaseline = 'middle';
  ctx.fillText('TIDEWHEEL GP', VIEW_W / 2, 104);
  ctx.restore();
  text(ctx, 'DRIFT TO BOOST — CUT THE LOW-TIDE CAUSEWAY', VIEW_W / 2, 168, 30, '#ffffff', 'center');
  text(ctx, 'Boost comes only from drifting. The causeway shortcut is fast at low tide, flooded at high tide.',
    VIEW_W / 2, 202, 19, '#dff4fb', 'center', 'normal');
  drawStatsStripAt(ctx, 238);

  text(ctx, 'PICK A CIRCUIT  (keys 1-9, 0, -, =  or click)', VIEW_W / 2, 306, 19, '#bdeef7', 'center');

  const layout = menuLayout();
  for (const card of layout.cards) {
    const circuit = CIRCUITS[card.index];
    const biome = BIOMES[circuit.biome];
    const selected = card.index === selectedIndex;
    ctx.save();
    ctx.beginPath();
    ctx.rect(card.x, card.y, card.w, card.h);
    ctx.fillStyle = selected ? 'rgba(255,183,3,0.92)' : 'rgba(7,34,48,0.82)';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = selected ? 4 : 2;
    ctx.stroke();
    // Biome stripe.
    ctx.fillStyle = biome.sea;
    ctx.fillRect(card.x, card.y, 12, card.h);
    ctx.fillStyle = biome.sand;
    ctx.fillRect(card.x + 12, card.y, 5, card.h);
    text(ctx, CIRCUIT_KEYS[card.index], card.x + 40, card.y + 24, 20,
      selected ? '#5b2a00' : '#ffd23f', 'center');
    text(ctx, circuit.name, card.x + 62, card.y + 24, 20,
      selected ? '#3b2d00' : '#ffffff');
    text(ctx, `${biome.label} · ${LAYOUTS[circuit.layout].label}`, card.x + 62, card.y + 52, 15,
      selected ? '#6b4e00' : '#bdeef7', 'left', 'normal');
    ctx.restore();
  }

  // Start button with a gentle pulse.
  const btn = layout.startButton;
  const pulse = 1 + Math.sin(time * 4) * 0.012;
  ctx.save();
  ctx.translate(VIEW_W / 2, btn.y + btn.h / 2);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#2f9e44';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(-btn.w / 2, -btn.h / 2, btn.w, btn.h);
  ctx.fill();
  ctx.stroke();
  text(ctx, '▶  START RACE  (Enter)', 0, 2, 30, '#ffffff', 'center');
  ctx.restore();

  text(ctx, 'Arrows/WASD drive · Shift/Space drift · E item · P pause · R restart · M mute · drag mouse to steer',
    VIEW_W / 2, 706, 16.5, '#dff4fb', 'center', 'normal');
}

function drawStatsStripAt(ctx, y) {
  const label = '12 seeded circuits  ×  8 karts  ×  6 comeback items  ×  3 laps';
  ctx.font = `bold 21px ${FONT}`;
  const w = ctx.measureText(label).width + 52;
  panel(ctx, VIEW_W / 2 - w / 2, y - 19, w, 38, 19);
  text(ctx, label, VIEW_W / 2, y + 1, 21, '#ffd23f', 'center');
}
