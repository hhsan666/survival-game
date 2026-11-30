// Keyboard and mouse: held keys for movement, one-shot presses for actions, clicks mapped to the canvas.
import { VIEW } from './sim/config.js';

const held = new Set();
const pressed = new Set();
const clicks = [];
let wheel = 0;

export function attachInput(canvas, onFirstGesture) {
  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
    onFirstGesture();
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    clicks.push({ x: ((e.clientX - r.left) / r.width) * VIEW.width, y: ((e.clientY - r.top) / r.height) * VIEW.height, button: e.button });
    onFirstGesture();
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    wheel += Math.sign(e.deltaY);
    e.preventDefault();
  }, { passive: false });
}

export function isHeld(...codes) {
  return codes.some((c) => held.has(c));
}

/** True once per key press. */
export function took(...codes) {
  let hit = false;
  for (const c of codes) {
    if (pressed.has(c)) {
      pressed.delete(c);
      hit = true;
    }
  }
  return hit;
}

export function takeClicks() {
  return clicks.splice(0, clicks.length);
}

export function takeWheel() {
  const w = wheel;
  wheel = 0;
  return w;
}

export function digitPressed() {
  for (let d = 0; d <= 9; d += 1) {
    if (took(`Digit${d}`, `Numpad${d}`)) return d === 0 ? 9 : d - 1;
  }
  return null;
}

export function clearPresses() {
  pressed.clear();
}
