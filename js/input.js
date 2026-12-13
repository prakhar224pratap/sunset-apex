// Keyboard, mouse and touch, read in the game's own 480x270 pixels.
import { W, H } from './config.js?v=20261213191226';

const DRIVE = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'],
};
const OURS = new Set([...Object.values(DRIVE).flat(), 'Enter', 'Escape', 'Backspace', 'Tab']);

// where the touch controls sit during a race: the left thumb steers (left quarter of the
// screen turns left, the next quarter right), the right thumb brakes and drifts
export const TOUCH = {
  left: { x: 0, y: 0, w: W / 4, h: H },
  right: { x: W / 4, y: 0, w: W / 4, h: H },
  drift: { x: W - 62, y: H - 64, w: 56, h: 56 },
  brake: { x: W - 124, y: H - 64, w: 56, h: 56 },
  pause: { x: W / 2 - 12, y: 30, w: 24, h: 18 },
};
const inside = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

export class Controls {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.presses = []; // key codes pressed since the last frame
    this.taps = []; // {x, y} since the last frame
    this.pointers = new Map();
    this.touch = matchMedia('(pointer: coarse)').matches;

    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (OURS.has(e.code) || /^Key[A-Z]$/.test(e.code)) e.preventDefault();
      if (!e.repeat) this.presses.push(e.code);
      this.keys.add(e.code);
      this.touch = false;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.pointers.clear(); });

    const at = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
    };
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.focus({ preventScroll: true });
      this.touch = e.pointerType === 'touch';
      try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ }
      const p = at(e);
      this.pointers.set(e.pointerId, p);
      this.taps.push(p);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, at(e));
    });
    const up = (e) => this.pointers.delete(e.pointerId);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  held(name) { return DRIVE[name].some((k) => this.keys.has(k)); }

  // what the driver is doing this frame
  drive() {
    const d = { up: this.held('up'), down: this.held('down'), left: this.held('left'), right: this.held('right'), drift: this.held('drift') };
    if (this.touch) {
      let brake = false;
      for (const p of this.pointers.values()) {
        if (inside(p, TOUCH.drift)) d.drift = true;
        else if (inside(p, TOUCH.brake)) brake = true;
        else if (inside(p, TOUCH.pause)) continue;
        else if (inside(p, TOUCH.left)) d.left = true;
        else if (inside(p, TOUCH.right)) d.right = true;
      }
      d.down = d.down || brake;
      d.up = d.up || !brake; // touch accelerates by itself
    }
    return d;
  }

  // everything pressed or tapped since the last frame, then forget it
  take() {
    const out = { presses: this.presses, taps: this.taps };
    this.presses = [];
    this.taps = [];
    return out;
  }
}
