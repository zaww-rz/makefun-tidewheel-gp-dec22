// render-track.js — pseudo-3D projection and scene drawing: parallax sky
// and sea, segment road with rumble strips and lane paint, the sand
// causeway strip, roadside props, floating item boxes, the finish arch,
// hazards, homing conches and every kart sorted far-to-near.

import {
  SEGMENT_LENGTH, ROAD_WIDTH, CAMERA_HEIGHT, CAMERA_DEPTH, DRAW_DISTANCE, segmentAt,
} from './track-builder.js';
import { tideForLap, tideSignText, TIDE_LOW } from './causeway-tide.js';
import { drawKart, drawItemIcon } from './kart-art.js';
import { clamp, lerp, wrapDistance } from './rng-seeded.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
const HORIZON = 300;

/**
 * Project the road ahead of a camera into screen space.
 * camera: { z, x (lateral -1..1), y (height) }
 * Returns projected segment slices plus projectAt(z, x) for karts/items.
 */
export function projectRoad(track, camera) {
  const baseIndex = Math.floor(wrapDistance(camera.z, track.length) / SEGMENT_LENGTH);
  const baseSegment = track.segments[baseIndex];
  const percent = wrapDistance(camera.z, SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSeg = segmentAt(track, camera.z + 620);
  const camY = CAMERA_HEIGHT + lerp(baseSegment.y, playerSeg.y, 0.4);

  const slices = [];
  let x = 0;
  let dx = -(baseSegment.curve * percent);
  let maxY = VIEW_H;
  for (let n = 0; n < DRAW_DISTANCE; n++) {
    const seg = track.segments[(baseIndex + n) % track.segments.length];
    const looped = seg.index < baseIndex;
    const segWorldZ = seg.z + (looped ? track.length : 0);
    const camWorldZ = wrapDistance(camera.z, track.length);
    const p1 = projectPoint(
      x, seg.y, segWorldZ,
      camera.x * ROAD_WIDTH, camY, camWorldZ,
    );
    const nextSeg = track.segments[(baseIndex + n + 1) % track.segments.length];
    const p2 = projectPoint(
      x + dx, nextSeg.y, segWorldZ + SEGMENT_LENGTH,
      camera.x * ROAD_WIDTH, camY, camWorldZ,
    );
    x += dx;
    dx += seg.curve;
    const slice = {
      seg,
      index: seg.index,
      n,
      x1: p1.x, y1: p1.y, w1: p1.w, scale1: p1.scale,
      x2: p2.x, y2: p2.y, w2: p2.w, scale2: p2.scale,
      clipY: maxY,
      fog: Math.pow(n / DRAW_DISTANCE, 2.1),
    };
    slices.push(slice);
    if (p1.y < maxY) maxY = p1.y;
  }

  return {
    slices,
    baseIndex,
    percent,
    /** Screen position for any world (z, lateral x) near the camera. */
    projectAt(z, lateralX) {
      const dz = z - camera.z;
      if (dz < -900 || dz > DRAW_DISTANCE * SEGMENT_LENGTH) return null;
      const segFloat = dz / SEGMENT_LENGTH + percent;
      const i = clamp(Math.floor(segFloat), 0, slices.length - 2);
      const t = clamp(segFloat - i, 0, 1);
      const a = slices[i];
      const b = slices[i + 1];
      if (!a || !b) return null;
      const cx = lerp(a.x1, b.x1, t);
      const cy = lerp(a.y1, b.y1, t);
      const w = lerp(a.w1, b.w1, t);
      return {
        x: cx + lateralX * w,
        y: cy,
        w,
        scale: (CAMERA_DEPTH / Math.max(180, dz)) * 1080,
        dz,
      };
    },
  };
}

function projectPoint(worldX, worldY, worldZ, camX, camY, camZ) {
  const dz = Math.max(1, worldZ - camZ);
  const scale = CAMERA_DEPTH / dz;
  return {
    scale,
    x: VIEW_W / 2 + scale * (worldX - camX) * (VIEW_W / 2),
    y: HORIZON - scale * (worldY - camY) * (VIEW_H / 2),
    w: scale * ROAD_WIDTH * (VIEW_W / 2),
  };
}

/** Full scene render for a race (menu attract mode reuses this too). */
export function renderScene(ctx, race, view) {
  const { track, player } = race;
  const camera = {
    z: player.z - (view.cameraBack ?? 620),
    x: player.x * 0.82,
  };
  const road = projectRoad(track, camera);
  drawSky(ctx, track.biome, view.skyOffset, view.time);
  drawRoad(ctx, race, road);
  drawRoadsideAndBoxes(ctx, race, road, view.time);
  drawHazardsAndShells(ctx, race, road, view.time);
  drawKarts(ctx, race, road, view.time, view.playerScale ?? 1.34);
  return road;
}

/** Gradient sky, sun, clouds, island mountains and the sea horizon. */
function drawSky(ctx, biome, skyOffset, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON + 40);
  grad.addColorStop(0, biome.skyTop);
  grad.addColorStop(0.55, biome.skyMid);
  grad.addColorStop(1, biome.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun with a soft halo.
  const sunX = VIEW_W * 0.78 - (skyOffset * 0.12) % 60;
  const sunY = 92;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  halo.addColorStop(0, 'rgba(255,243,176,0.85)');
  halo.addColorStop(1, 'rgba(255,243,176,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = biome.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Clouds drifting with parallax.
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  for (let i = 0; i < 9; i++) {
    const cx = ((i * 317 + 90 - skyOffset * (0.25 + i * 0.03) + time * 4) % (VIEW_W + 320)) - 160;
    const cy = 42 + (i % 4) * 34;
    const s = 0.7 + (i % 3) * 0.35;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 58 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 36 * s, cy + 5 * s, 42 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38 * s, cy + 6 * s, 38 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two mountain/island layers.
  drawMountainLayer(ctx, biome.mountainFar, HORIZON - 6, 96, skyOffset * 0.45, 11);
  drawMountainLayer(ctx, biome.mountainNear, HORIZON + 4, 58, skyOffset * 0.9, 7);

  // Sea band at the horizon with foam sparkle.
  ctx.fillStyle = biome.sea;
  ctx.fillRect(0, HORIZON - 4, VIEW_W, 26);
  ctx.fillStyle = biome.seaFoam;
  for (let i = 0; i < 26; i++) {
    const fx = ((i * 173 + Math.sin(time * 1.7 + i) * 22) % VIEW_W + VIEW_W) % VIEW_W;
    ctx.fillRect(fx, HORIZON + 3 + (i % 3) * 6, 26, 2.4);
  }
}

function drawMountainLayer(ctx, color, baseY, height, offset, peaks) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, baseY);
  const step = VIEW_W / peaks;
  const shift = -((offset % step) + step) % step;
  for (let i = -1; i <= peaks + 1; i++) {
    const peakX = shift + i * step + step / 2;
    const peakH = height * (0.55 + 0.45 * Math.abs(Math.sin(i * 2.7 + height)));
    ctx.lineTo(peakX - step / 2, baseY);
    ctx.lineTo(peakX, baseY - peakH);
    ctx.lineTo(peakX + step / 2, baseY);
  }
  ctx.lineTo(VIEW_W, baseY);
  ctx.closePath();
  ctx.fill();
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

/** Road slices far-to-near: ground, causeway, rumble, asphalt, paint. */
function drawRoad(ctx, race, road) {
  const { track, player } = race;
  const biome = track.biome;
  const tide = tideForLap(player.lap);
  for (let i = road.slices.length - 1; i >= 0; i--) {
    const s = road.slices[i];
    if (s.y1 >= s.clipY && i > 2) continue;
    const band = Math.floor(s.index / 3) % 2 === 0;

    // Ground band across the whole frame.
    ctx.fillStyle = band ? biome.groundA : biome.groundB;
    ctx.fillRect(0, s.y2, VIEW_W, Math.max(1, s.y1 - s.y2 + 1));

    // Causeway sand (dry) or floodwater strip on the bend's inside.
    if (s.seg.causewaySide !== 0) {
      const side = s.seg.causewaySide;
      const taper = s.seg.causewayTaper || 1;
      const inner1 = s.x1 + side * s.w1 * 0.99;
      const outer1 = s.x1 + side * s.w1 * (0.99 + 0.62 * taper);
      const inner2 = s.x2 + side * s.w2 * 0.99;
      const outer2 = s.x2 + side * s.w2 * (0.99 + 0.62 * taper);
      polygon(ctx, inner1, s.y1, outer1, s.y1, outer2, s.y2, inner2, s.y2,
        tide === TIDE_LOW ? (band ? biome.sand : biome.sandWet) : biome.flood);
      // Wooden edge posts marching along the strip.
      if (s.index % 4 === 0 && s.w1 > 26) {
        ctx.fillStyle = '#7a4a21';
        const postH = s.w1 * 0.16;
        ctx.fillRect(outer1 - 2, s.y1 - postH, Math.max(2, s.w1 * 0.02), postH);
        ctx.fillStyle = tide === TIDE_LOW ? '#57cc5e' : '#e64545';
        ctx.beginPath();
        ctx.arc(outer1, s.y1 - postH, Math.max(2.5, s.w1 * 0.03), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Rumble strips then asphalt.
    polygon(ctx,
      s.x1 - s.w1 * 1.14, s.y1, s.x1 + s.w1 * 1.14, s.y1,
      s.x2 + s.w2 * 1.14, s.y2, s.x2 - s.w2 * 1.14, s.y2,
      band ? biome.rumbleA : biome.rumbleB);
    polygon(ctx,
      s.x1 - s.w1, s.y1, s.x1 + s.w1, s.y1,
      s.x2 + s.w2, s.y2, s.x2 - s.w2, s.y2,
      band ? biome.roadA : biome.roadB);

    // Lane dashes.
    if (band && s.w1 > 30) {
      for (const laneX of [-0.34, 0.34]) {
        const lw1 = s.w1 * 0.022;
        const lw2 = s.w2 * 0.022;
        polygon(ctx,
          s.x1 + laneX * s.w1 - lw1, s.y1, s.x1 + laneX * s.w1 + lw1, s.y1,
          s.x2 + laneX * s.w2 + lw2, s.y2, s.x2 + laneX * s.w2 - lw2, s.y2,
          biome.lane);
      }
    }

    // Start/finish checker band.
    if (s.seg.checker && s.w1 > 18) {
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const t0 = -1 + (c * 2) / cols;
        const t1 = -1 + ((c + 1) * 2) / cols;
        const dark = (c + s.index) % 2 === 0;
        polygon(ctx,
          s.x1 + t0 * s.w1, s.y1, s.x1 + t1 * s.w1, s.y1,
          s.x2 + t1 * s.w2, s.y2, s.x2 + t0 * s.w2, s.y2,
          dark ? '#16232c' : '#f7f3ea');
      }
    }

    // Painted grid slots behind the line.
    if (s.seg.gridPaint && s.index % 3 === 0 && s.w1 > 40) {
      ctx.strokeStyle = 'rgba(247,243,234,0.85)';
      ctx.lineWidth = Math.max(1.5, s.w1 * 0.012);
      for (const slotX of [-0.42, 0.42]) {
        ctx.strokeRect(
          s.x1 + (slotX - 0.24) * s.w1, s.y2,
          s.w1 * 0.48, Math.max(2, s.y1 - s.y2),
        );
      }
    }

    // Distance haze.
    if (s.fog > 0.03) {
      ctx.fillStyle = `rgba(205,238,247,${(s.fog * 0.55).toFixed(3)})`;
      ctx.fillRect(0, s.y2, VIEW_W, Math.max(1, s.y1 - s.y2 + 1));
    }
  }
}

/** Props, tide sign, billboards, item boxes and the finish arch. */
function drawRoadsideAndBoxes(ctx, race, road, time) {
  const { track, player } = race;
  for (let i = road.slices.length - 1; i >= 0; i--) {
    const s = road.slices[i];
    if (s.w1 < 6) continue;
    for (const prop of s.seg.props) {
      const px = s.x1 + prop.side * s.w1;
      if (px < -260 || px > VIEW_W + 260) continue;
      const scale = (CAMERA_DEPTH / Math.max(180, (s.n - road.percent) * SEGMENT_LENGTH + 620)) * 1080;
      drawProp(ctx, prop, px, s.y1, scale * prop.scale, track.biome, player.lap);
    }
    for (const box of s.seg.itemBoxes) {
      if (box.taken > 0) continue;
      const dz = (s.n - road.percent) * SEGMENT_LENGTH + 620;
      if (dz < 240) continue;
      const scale = (CAMERA_DEPTH / dz) * 1080;
      const bx = s.x1 + box.x * s.w1;
      const bob = Math.sin(time * 3.2 + box.bobPhase) * 9 * Math.min(1, scale);
      drawItemBox(ctx, bx, s.y1 - 64 * scale + bob, scale, time + box.bobPhase);
    }
    if (s.seg.startLine) {
      drawFinishArch(ctx, s);
    }
  }
}

/** A floating, spinning item box with a glowing question mark. */
export function drawItemBox(ctx, x, y, scale, time) {
  const size = 74 * scale;
  if (size < 7) return;
  const spin = Math.abs(Math.cos(time * 2.4));
  const wHalf = size * 0.5 * (0.35 + spin * 0.65);
  ctx.save();
  // Glow + ground shadow.
  ctx.fillStyle = 'rgba(255,210,63,0.28)';
  ctx.beginPath();
  ctx.arc(x, y, size * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(10,30,40,0.30)';
  ctx.beginPath();
  ctx.ellipse(x, y + size * 0.95, size * 0.42, size * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cube faces.
  const grad = ctx.createLinearGradient(x, y - size / 2, x, y + size / 2);
  grad.addColorStop(0, '#ffe66d');
  grad.addColorStop(0.5, '#ffb703');
  grad.addColorStop(1, '#fb8500');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#7a4a00';
  ctx.lineWidth = Math.max(1, 2.4 * scale);
  ctx.beginPath();
  ctx.rect(x - wHalf, y - size / 2, wHalf * 2, size);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x - wHalf, y - size / 2, wHalf * 2, size * 0.24);
  // Question mark — the universal "item inside" read.
  ctx.fillStyle = '#5b2a86';
  ctx.font = `bold ${size * 0.78}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, y + size * 0.04);
  ctx.restore();
}

/** The finish arch: checkered beam, FINISH banner, flags. */
function drawFinishArch(ctx, slice) {
  const { x1: cx, y1: gy, w1: w } = slice;
  if (w < 40) return;
  const postH = w * 0.92;
  const topY = gy - postH;
  ctx.save();
  // Posts.
  for (const dir of [-1, 1]) {
    const px = cx + dir * w * 1.16;
    ctx.fillStyle = '#22303a';
    ctx.fillRect(px - w * 0.035, topY, w * 0.07, postH);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(px - w * 0.035, topY, w * 0.07, w * 0.06);
    // Flag.
    ctx.fillStyle = dir < 0 ? '#e64545' : '#2ec4b6';
    ctx.beginPath();
    ctx.moveTo(px, topY);
    ctx.lineTo(px + dir * w * 0.22, topY + w * 0.07);
    ctx.lineTo(px, topY + w * 0.14);
    ctx.closePath();
    ctx.fill();
  }
  // Beam with checker trim.
  const beamH = w * 0.20;
  ctx.fillStyle = '#16232c';
  ctx.fillRect(cx - w * 1.22, topY, w * 2.44, beamH);
  const cols = 16;
  for (let c = 0; c < cols; c++) {
    ctx.fillStyle = c % 2 === 0 ? '#f7f3ea' : '#16232c';
    ctx.fillRect(cx - w * 1.22 + (c * w * 2.44) / cols, topY, (w * 2.44) / cols, beamH * 0.3);
    ctx.fillStyle = c % 2 === 0 ? '#16232c' : '#f7f3ea';
    ctx.fillRect(cx - w * 1.22 + (c * w * 2.44) / cols, topY + beamH * 0.7, (w * 2.44) / cols, beamH * 0.3);
  }
  ctx.fillStyle = '#ffd23f';
  ctx.font = `bold ${Math.max(13, beamH * 0.42)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ FINISH ★', cx, topY + beamH * 0.52);
  ctx.restore();
}

/** Roadside prop sprites, all procedural. */
function drawProp(ctx, prop, x, groundY, scale, biome, lap) {
  if (scale < 0.05) return;
  ctx.save();
  ctx.translate(x, groundY);
  switch (prop.type) {
    case 'palm': drawPalm(ctx, scale); break;
    case 'coral': drawCoral(ctx, scale); break;
    case 'lamp': drawLamp(ctx, scale); break;
    case 'banner': drawBannerFlag(ctx, scale); break;
    case 'rock': drawRock(ctx, scale); break;
    case 'cactus': drawCactus(ctx, scale); break;
    case 'lighthouse': drawLighthouse(ctx, scale); break;
    case 'billboard': drawBillboard(ctx, scale, prop.text || 'TIDEWHEEL GP', '#1d3557', '#ffd23f'); break;
    case 'tide-sign': {
      const low = tideForLap(lap) === TIDE_LOW;
      drawBillboard(ctx, scale * 1.25, tideSignText(lap), low ? '#14532d' : '#7f1d1d', '#ffffff');
      break;
    }
    default: drawRock(ctx, scale);
  }
  ctx.restore();
}

function drawPalm(ctx, s) {
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 13 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(16 * s, -120 * s, 44 * s, -205 * s);
  ctx.stroke();
  ctx.strokeStyle = '#2f9e44';
  ctx.lineWidth = 9 * s;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * (0.08 + i * 0.17);
    ctx.beginPath();
    ctx.moveTo(44 * s, -205 * s);
    ctx.quadraticCurveTo(
      44 * s + Math.cos(a) * 74 * s, -205 * s - Math.sin(a) * 62 * s,
      44 * s + Math.cos(a) * 118 * s, -205 * s - Math.sin(a) * 30 * s + 34 * s,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4423';
  ctx.beginPath();
  ctx.arc(36 * s, -196 * s, 10 * s, 0, Math.PI * 2);
  ctx.arc(54 * s, -194 * s, 9 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawCoral(ctx, s) {
  const colors = ['#f28bb4', '#fb8500', '#e64545'];
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = colors[i % colors.length];
    ctx.lineWidth = (11 - i) * s;
    const bx = (i - 2) * 17 * s;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.quadraticCurveTo(bx + (i - 2) * 12 * s, -52 * s, bx + (i - 2) * 24 * s, -(78 + (i % 3) * 22) * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bx + (i - 2) * 16 * s, -48 * s);
    ctx.lineTo(bx + (i - 2) * 34 * s, -78 * s);
    ctx.stroke();
  }
}

function drawLamp(ctx, s) {
  ctx.strokeStyle = '#22303a';
  ctx.lineWidth = 7 * s;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -168 * s);
  ctx.lineTo(34 * s, -178 * s);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,233,176,0.35)';
  ctx.beginPath();
  ctx.arc(38 * s, -172 * s, 30 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(38 * s, -172 * s, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22303a';
  ctx.lineWidth = 3 * s;
  ctx.stroke();
}

function drawBannerFlag(ctx, s) {
  ctx.strokeStyle = '#5b4632';
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -190 * s);
  ctx.stroke();
  const colors = ['#e64545', '#ffd23f', '#2ec4b6'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = colors[i];
    ctx.beginPath();
    ctx.moveTo(0, (-190 + i * 26) * s);
    ctx.lineTo(74 * s, (-177 + i * 26) * s);
    ctx.lineTo(0, (-164 + i * 26) * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawRock(ctx, s) {
  ctx.fillStyle = '#7d8a93';
  ctx.beginPath();
  ctx.moveTo(-52 * s, 0);
  ctx.lineTo(-34 * s, -44 * s);
  ctx.lineTo(2 * s, -66 * s);
  ctx.lineTo(42 * s, -38 * s);
  ctx.lineTo(56 * s, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#98a7b1';
  ctx.beginPath();
  ctx.moveTo(-34 * s, -44 * s);
  ctx.lineTo(2 * s, -66 * s);
  ctx.lineTo(16 * s, -30 * s);
  ctx.lineTo(-14 * s, -22 * s);
  ctx.closePath();
  ctx.fill();
}

function drawCactus(ctx, s) {
  ctx.fillStyle = '#2f9e44';
  ctx.strokeStyle = '#2f9e44';
  ctx.lineCap = 'round';
  ctx.lineWidth = 30 * s;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -150 * s);
  ctx.stroke();
  ctx.lineWidth = 20 * s;
  ctx.beginPath();
  ctx.moveTo(0, -92 * s);
  ctx.lineTo(-42 * s, -92 * s);
  ctx.lineTo(-42 * s, -132 * s);
  ctx.moveTo(0, -112 * s);
  ctx.lineTo(42 * s, -112 * s);
  ctx.lineTo(42 * s, -152 * s);
  ctx.stroke();
  ctx.fillStyle = '#f28bb4';
  ctx.beginPath();
  ctx.arc(0, -162 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawLighthouse(ctx, s) {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f7f3ea' : '#e64545';
    const wBottom = (64 - i * 7) * s;
    const wTop = (64 - (i + 1) * 7) * s;
    const y0 = -i * 52 * s;
    ctx.beginPath();
    ctx.moveTo(-wBottom / 2, y0);
    ctx.lineTo(wBottom / 2, y0);
    ctx.lineTo(wTop / 2, y0 - 52 * s);
    ctx.lineTo(-wTop / 2, y0 - 52 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#22303a';
  ctx.fillRect(-24 * s, -292 * s, 48 * s, 34 * s);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillRect(-15 * s, -286 * s, 30 * s, 22 * s);
  ctx.fillStyle = '#e64545';
  ctx.beginPath();
  ctx.moveTo(-30 * s, -292 * s);
  ctx.lineTo(0, -326 * s);
  ctx.lineTo(30 * s, -292 * s);
  ctx.closePath();
  ctx.fill();
}

function drawBillboard(ctx, s, text, bg, fg) {
  const w = 230 * s;
  const h = 118 * s;
  ctx.fillStyle = '#5b4632';
  ctx.fillRect(-8 * s, -86 * s, 16 * s, 86 * s);
  ctx.fillStyle = bg;
  ctx.strokeStyle = '#f7f3ea';
  ctx.lineWidth = Math.max(1.5, 5 * s);
  ctx.beginPath();
  ctx.rect(-w / 2, -86 * s - h, w, h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = text.split('\n');
  let fontSize = lines.length > 1 ? 30 * s : 27 * s;
  ctx.font = `bold ${Math.max(8, fontSize)}px "Trebuchet MS", sans-serif`;
  // Shrink until the longest line fits inside the board.
  while (fontSize > 8 && lines.some((line) => ctx.measureText(line).width > w - 18 * s)) {
    fontSize -= 2 * s;
    ctx.font = `bold ${Math.max(8, fontSize)}px "Trebuchet MS", sans-serif`;
  }
  lines.forEach((line, i) => {
    const ly = -86 * s - h / 2 + (i - (lines.length - 1) / 2) * fontSize * 1.25;
    ctx.fillText(line, 0, ly);
  });
}

/** Kelp slicks on the road and conch shells in flight. */
function drawHazardsAndShells(ctx, race, road, time) {
  for (const hazard of race.hazards) {
    const pos = road.projectAt(hazard.z, hazard.x);
    if (!pos || pos.dz < 200) continue;
    const s = pos.scale;
    ctx.save();
    ctx.fillStyle = 'rgba(23,90,40,0.85)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, 74 * s, 17 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#57cc5e';
    ctx.lineWidth = Math.max(1.5, 5 * s);
    ctx.lineCap = 'round';
    for (const off of [-0.5, -0.15, 0.25, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(pos.x + off * 90 * s, pos.y);
      ctx.quadraticCurveTo(
        pos.x + off * 90 * s - 16 * s, pos.y - 30 * s,
        pos.x + off * 90 * s + 8 * s, pos.y - 52 * s,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  for (const shell of race.projectiles) {
    const pos = road.projectAt(shell.z, shell.x);
    if (!pos || pos.dz < 160) continue;
    const s = pos.scale;
    const bobY = pos.y - 56 * s + Math.sin(time * 9) * 6 * s;
    // Warning ring under the shell so the threat reads before it lands.
    ctx.save();
    ctx.strokeStyle = 'rgba(230,69,69,0.8)';
    ctx.lineWidth = Math.max(1.5, 4 * s);
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, 52 * s, 13 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawItemIcon(ctx, 'conch', pos.x, bobY, 40 * s, '#f28bb4');
    if (shell.target) {
      const targetPos = road.projectAt(shell.target.z, shell.target.x);
      if (targetPos && targetPos.dz > 160) {
        ctx.save();
        ctx.fillStyle = '#e64545';
        ctx.font = `bold ${Math.max(16, 44 * targetPos.scale)}px "Trebuchet MS", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('!', targetPos.x, targetPos.y - 215 * targetPos.scale);
        ctx.restore();
      }
    }
  }
}

/** All karts far-to-near; the player is the big foreground kart. */
function drawKarts(ctx, race, road, time, playerScale) {
  const sorted = [...race.karts].sort((a, b) => b.z - a.z);
  for (const kart of sorted) {
    const pos = road.projectAt(kart.z, kart.x);
    if (!pos) continue;
    if (kart.isPlayer) {
      // Foreground hero kart: fixed generous scale, x from projection.
      drawKart(ctx, kart, pos.x, Math.min(VIEW_H - 36, pos.y + 108), playerScale, { time });
    } else {
      if (pos.dz < 130) continue; // behind the camera
      const scale = clamp(pos.scale, 0.08, 1.25);
      drawKart(ctx, kart, pos.x, pos.y + 26 * scale, scale, { time, name: true });
    }
  }
}
