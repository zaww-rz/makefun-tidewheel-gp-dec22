// input-controls.js — keyboard + mouse. Arrows/WASD drive, Shift or Space
// drifts (the only way to boost), E/Ctrl/click uses an item, Enter starts,
// P pauses, R restarts, M mutes, 1-9/0/-/= pick a circuit in the menu.
// Mouse steering is optional: hold and drag, or just click buttons.

import { CIRCUIT_KEYS } from './circuits-catalog.js';
import { clamp } from './rng-seeded.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    steer: 0,
    throttle: false,
    brake: false,
    driftHeld: false,
    itemQueued: false,
    mouseSteer: 0,
    mouseDown: false,
    mouseX: 0,
    mouseY: 0,
    clicks: [], // {x, y} in canvas coordinates, drained by main.js
    pressed: [], // discrete key names, drained by main.js
  };

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      input.pressed.push(key);
      if (key === 'e' || key === 'control') input.itemQueued = true;
    }
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const pos = toCanvas(event);
    input.mouseDown = true;
    input.mouseX = pos.x;
    input.mouseY = pos.y;
    input.clicks.push(pos);
  });
  canvas.addEventListener('pointermove', (event) => {
    const pos = toCanvas(event);
    input.mouseX = pos.x;
    input.mouseY = pos.y;
    if (input.mouseDown) {
      // Drag steering: offset from canvas centre, dead zone in the middle.
      const offset = (pos.x - canvas.width / 2) / (canvas.width / 2);
      input.mouseSteer = Math.abs(offset) < 0.08 ? 0 : clamp(offset * 1.6, -1, 1);
    }
  });
  const release = () => {
    input.mouseDown = false;
    input.mouseSteer = 0;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerleave', release);

  return input;
}

/** Fold the raw key/mouse state into one tick of driving input. */
export function readDrivingInput(input) {
  const k = input.keys;
  const left = k.has('arrowleft') || k.has('a');
  const right = k.has('arrowright') || k.has('d');
  const up = k.has('arrowup') || k.has('w');
  const down = k.has('arrowdown') || k.has('s');
  let steer = (right ? 1 : 0) - (left ? 1 : 0);
  if (steer === 0 && input.mouseSteer !== 0) steer = input.mouseSteer;
  const driving = {
    steer,
    throttle: up,
    brake: down,
    driftHeld: k.has('shift') || k.has(' '),
    useItem: input.itemQueued,
  };
  input.itemQueued = false;
  return driving;
}

/** Circuit index for a menu key ('1'..'9','0','-','='), or -1. */
export function circuitIndexForKey(key) {
  return CIRCUIT_KEYS.indexOf(key);
}

/** True when a click lands inside a {x, y, w, h} rectangle. */
export function clickInRect(click, rect) {
  return (
    click.x >= rect.x && click.x <= rect.x + rect.w &&
    click.y >= rect.y && click.y <= rect.y + rect.h
  );
}
