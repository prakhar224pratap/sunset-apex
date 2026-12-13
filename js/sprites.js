// Every picture in the game, drawn in code at start-up: four original cars seen from
// behind (five steering frames each, plus a cyan ghost of each) and the roadside props.
// No image files, no badges, no one else's car.
import { CARS, W, CAM_H } from './config.js?v=20261213190235';
import { text } from './font.js?v=20261213190235';

const canvas = (w, h) => {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return c;
};

// --- cars --------------------------------------------------------------------------------

export const CAR_W = 80;
export const CAR_H = 44;
// how wide a car is in road units: the player's car is drawn 104 pixels wide at its depth
export const CAR_WW = 104 / ((1 / CAM_H) * (W / 2));

// body shapes: half-width at the body, deck height, roof height, cabin half-widths
const SHAPES = {
  hatch: { body: 29, deck: 19, roof: 4, cabLo: 25, cabHi: 21, wing: false, lights: 'tall', stripe: false },
  rally: { body: 32, deck: 20, roof: 8, cabLo: 23, cabHi: 18, wing: 'lip', lights: 'round', stripe: true },
  gt: { body: 35, deck: 22, roof: 11, cabLo: 20, cabHi: 14, wing: false, lights: 'bar', stripe: false },
  aero: { body: 35, deck: 23, roof: 13, cabLo: 15, cabHi: 10, wing: 'big', lights: 'led', stripe: false },
};

const TYRE = '#16141c', TYRE_HI = '#3a3644', DARK = '#1d1b26', GLASS = '#1c2a4a', GLASS_HI = '#3c5a8a', PLATE = '#e9e4d4', LIGHT = '#ff3b3b', LIGHT_HI = '#ffb0a0', AMBER = '#ffae3b', CHROME = '#b8bcc8';

// s is the steering frame, -2..2: the car turns and shows a flank on that side
function drawCar(car, s) {
  const c = canvas(CAR_W, CAR_H);
  const g = c.getContext('2d');
  const sh = SHAPES[car.id];
  const [paint, mid, deep] = car.paint;
  const cx = CAR_W / 2;
  const R = (x, y, w, h, col) => { if (w > 0 && h > 0) { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); } };
  // mirrored about the centre, shifted by dx
  const M = (x, y, w, h, col, dx = 0) => { R(cx - x - w + dx, y, w, h, col); R(cx + x + dx, y, w, h, col); };
  const flank = Math.abs(s) * 4; // pixels of side panel showing
  const side = Math.sign(s);
  const shift = -s; // the rear face slides away from the flank
  const bodyL = cx - sh.body + shift, bodyR = cx + sh.body + shift;

  // shadow
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(cx - sh.body - 2 - (side < 0 ? flank : 0), CAR_H - 5, sh.body * 2 + 4 + flank, 4);

  // tyres (the far one peeks out on the flank side)
  const tyreY = 30, tyreH = CAR_H - 3 - tyreY;
  M(sh.body - 11, tyreY, 10, tyreH, TYRE, shift);
  M(sh.body - 10, tyreY + 2, 2, tyreH - 4, TYRE_HI, shift);
  if (s) R(side > 0 ? bodyR - 2 : bodyL - flank, tyreY + 1, flank + 2, tyreH - 1, TYRE);

  // the flank: a darker panel on the turning side
  if (s) {
    const fx = side > 0 ? bodyR : bodyL - flank;
    R(fx, sh.deck + 1, flank, tyreY - sh.deck + 2, mid);
    R(fx, sh.deck + 1, flank, 2, paint);
    R(fx, tyreY + 1, flank, 2, deep);
  }

  // rear face of the body
  R(bodyL, sh.deck, sh.body * 2, 33 - sh.deck, paint);
  R(bodyL, sh.deck, sh.body * 2, 2, lighten(paint));
  R(bodyL, 31, sh.body * 2, 3, mid);
  R(bodyL + 1, sh.deck + 2, 1, 29 - sh.deck, mid);
  R(bodyR - 2, sh.deck + 2, 1, 29 - sh.deck, mid);
  // rounded shoulders, so the body is not a plain box
  g.clearRect(bodyL, sh.deck, 2, 1);
  g.clearRect(bodyL, sh.deck + 1, 1, 1);
  g.clearRect(bodyR - 2, sh.deck, 2, 1);
  g.clearRect(bodyR - 1, sh.deck + 1, 1, 1);
  // bumper and diffuser, with a shadow line under them
  R(bodyL + 2, 34, sh.body * 2 - 4, 4, DARK);
  R(bodyL + 4, 38, sh.body * 2 - 8, 1, '#0b0a12');
  if (car.id === 'aero' || car.id === 'gt') for (let i = -3; i <= 3; i++) R(cx + i * 6 + shift, 35, 1, 3, '#2e2b3a');
  // exhausts
  if (car.id === 'hatch') R(cx + 14 + shift, 36, 4, 2, CHROME);
  else if (car.id === 'rally') { R(cx + 16 + shift, 35, 5, 3, CHROME); R(cx + 17 + shift, 36, 3, 1, DARK); }
  else M(7, 35, 4, 3, CHROME, shift), M(8, 36, 2, 1, DARK, shift);

  // number plate, blank
  R(cx - 7 + shift, 26, 14, 5, PLATE);
  R(cx - 7 + shift, 30, 14, 1, '#b9b3a2');

  // lights
  const ly = sh.deck + 3;
  if (sh.lights === 'tall') { M(sh.body - 7, ly - 1, 5, 8, LIGHT, shift); M(sh.body - 6, ly, 2, 3, LIGHT_HI, shift); M(sh.body - 7, ly + 5, 5, 2, AMBER, shift); }
  if (sh.lights === 'round') { M(sh.body - 8, ly, 6, 5, LIGHT, shift); M(sh.body - 15, ly, 5, 5, LIGHT, shift); M(sh.body - 7, ly + 1, 2, 2, LIGHT_HI, shift); M(sh.body - 14, ly + 1, 2, 2, LIGHT_HI, shift); }
  if (sh.lights === 'bar') { R(bodyL + 3, ly, sh.body * 2 - 6, 3, '#7a1418'); R(bodyL + 3, ly, 9, 3, LIGHT); R(bodyR - 12, ly, 9, 3, LIGHT); R(bodyL + 12, ly + 1, sh.body * 2 - 24, 1, '#ff5a4a'); }
  if (sh.lights === 'led') { M(sh.body - 13, ly, 11, 2, LIGHT, shift); M(sh.body - 4, ly - 1, 2, 4, LIGHT, shift); R(cx - 3 + shift, ly + 4, 6, 2, LIGHT_HI); }
  if (sh.stripe) { R(cx - 4 + shift, sh.deck, 3, 33 - sh.deck, '#f4f1e8'); R(cx + 1 + shift, sh.deck, 3, 33 - sh.deck, '#f4f1e8'); }

  // cabin: a trapezoid of glass under a roof, leaning with the steering
  const cabDx = s * 2.5 + shift;
  for (let y = sh.roof + 2; y < sh.deck; y++) {
    const t = (y - sh.roof - 2) / Math.max(1, sh.deck - sh.roof - 3);
    const half = sh.cabHi + (sh.cabLo - sh.cabHi) * t;
    R(cx - half - 1 + cabDx * (1 - t), y, half * 2 + 2, 1, paint);
    R(cx - half + 1 + cabDx * (1 - t), y, half * 2 - 2, 1, t < 0.25 ? GLASS_HI : GLASS);
  }
  R(cx - sh.cabHi - 1 + cabDx, sh.roof, sh.cabHi * 2 + 2, 2, lighten(paint));
  if (car.id === 'hatch') R(cx - sh.cabHi + 3 + cabDx * 0.5, sh.deck - 3, 4, 1, '#55607a'); // wiper

  // wings
  if (sh.wing === 'lip') R(cx - sh.cabHi - 2 + cabDx, sh.roof - 2, sh.cabHi * 2 + 4, 2, deep);
  if (sh.wing === 'big') {
    M(16, 12, 2, sh.deck - 12, DARK, shift);
    R(bodyL - 2, 9, sh.body * 2 + 4, 3, deep);
    R(bodyL - 2, 9, sh.body * 2 + 4, 1, mid);
    M(sh.body + 1, 6, 2, 8, deep, shift);
  }
  if (car.id === 'gt') { // a low ducktail and two vents
    R(bodyL + 2, sh.deck - 2, sh.body * 2 - 4, 2, mid);
    M(sh.body - 12, sh.deck + 8, 8, 1, deep, shift);
    M(sh.body - 12, sh.deck + 10, 8, 1, deep, shift);
  }
  return c;
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.min(255, Math.round(v + (255 - v) * 0.35));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

// the same car as a cyan hologram: bright edges, see-through panels, no shadow
function ghostOf(src) {
  const c = canvas(src.width, src.height);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data, w = c.width;
  const solid = (i) => d[i + 3] > 200;
  const out = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) {
    if (!solid(i)) continue;
    const p = i / 4, x = p % w, y = (p / w) | 0;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx < 0 || ny < 0 || nx >= w || ny >= c.height || !solid((ny * w + nx) * 4);
    });
    const lum = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
    if (edge) { out[i] = 170; out[i + 1] = 252; out[i + 2] = 255; out[i + 3] = 235; }
    else { out[i] = 30 + lum * 120; out[i + 1] = 170 + lum * 70; out[i + 2] = 230; out[i + 3] = 70 + lum * 90; }
  }
  img.data.set(out);
  g.putImageData(img, 0, 0);
  return c;
}

// --- props -------------------------------------------------------------------------------

function palm(w, h, { trunk, ring, leaf, leafHi, nut, lean = 1 }) {
  const c = canvas(w, h);
  const g = c.getContext('2d');
  const R = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), ww, hh); };
  const topY = Math.round(h * 0.28);
  const bend = (y) => w / 2 - 2 + Math.sin(((h - y) / (h - topY)) * 1.25) * (w * 0.16) * lean;
  for (let y = h - 1; y >= topY; y--) {
    const x = bend(y);
    const th = y > h - 12 ? 5 : 4;
    R(x - th / 2, y, th, 1, (h - y) % 5 === 0 ? ring : trunk);
  }
  const tx = bend(topY), ty = topY;
  const fronds = [[-2.9, 1], [-2.3, 1.1], [-1.6, 0.8], [-0.5, 0.8], [0.25, 1.1], [0.8, 1]];
  for (const [a, len] of fronds) {
    const L = w * 0.48 * len;
    for (let t = 0; t <= 1; t += 1 / L) {
      const x = tx + Math.cos(a) * t * L;
      const y = ty + Math.sin(a) * t * L * 0.6 + t * t * L * 0.55;
      const th = Math.max(1, Math.round(3.5 * (1 - t)) + 1);
      R(x - 1, y - th / 2, 2, th, leaf);
      R(x - 1, y - th / 2, 2, 1, leafHi);
      if (t > 0.2 && Math.round(t * L) % 3 === 0) R(x - 1, y + th / 2, 1, 2 + t * 3, leaf);
    }
  }
  if (nut) { R(tx - 3, ty + 1, 3, 3, nut); R(tx + 1, ty + 2, 3, 3, nut); }
  return c;
}

function lamp() {
  const c = canvas(32, 100);
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const glow = g.createRadialGradient(24, 24, 1, 24, 24, 9);
  glow.addColorStop(0, 'rgba(255,240,190,0.9)');
  glow.addColorStop(1, 'rgba(255,240,190,0)');
  g.fillStyle = glow;
  g.fillRect(14, 14, 18, 20);
  R(5, 16, 3, 84, '#6c7183');
  R(5, 16, 1, 84, '#9aa0b4');
  R(5, 16, 20, 2, '#6c7183');
  R(19, 18, 9, 3, '#4a4e5e');
  R(20, 21, 7, 2, '#fff3c4');
  R(3, 94, 7, 6, '#3a3d4a');
  return c;
}

function chevron(dir) {
  const c = canvas(26, 34);
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  R(5, 18, 2, 16, '#8a8f9e');
  R(19, 18, 2, 16, '#8a8f9e');
  R(1, 1, 24, 19, '#1d1b26');
  R(2, 2, 22, 17, '#ffd23f');
  for (let i = 0; i < 7; i++) {
    const x = dir > 0 ? 7 + i : 18 - i;
    R(x, 4 + i, 5, 2, '#1d1b26');
    R(x, 15 - i, 5, 2, '#1d1b26');
  }
  return c;
}

function billboard(neon) {
  const c = canvas(72, 52);
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  R(14, 32, 3, 20, '#5a5e6e');
  R(55, 32, 3, 20, '#5a5e6e');
  R(0, 0, 72, 34, neon ? '#ff3fa4' : '#f4f1e8');
  if (neon) {
    R(2, 2, 68, 30, '#140d2e');
    text(g, 'NEON', 36, 6, { color: '#7ff6ff', scale: 2, align: 'center' });
    text(g, 'COAST', 36, 22, { color: '#ff7fd0', align: 'center' });
  } else {
    const sky = g.createLinearGradient(0, 2, 0, 32);
    sky.addColorStop(0, '#ff9f1c');
    sky.addColorStop(1, '#f2542d');
    g.fillStyle = sky;
    g.fillRect(2, 2, 68, 30);
    R(2, 24, 68, 8, '#2a1036');
    text(g, 'SUNSET', 36, 5, { color: '#2a1036', align: 'center' });
    text(g, 'APEX', 36, 13, { color: '#fff3a8', scale: 1, align: 'center' });
    text(g, 'DRIVE IT', 36, 25, { color: '#ffd23f', align: 'center' });
  }
  return c;
}

function startPost() {
  const c = canvas(12, 120);
  const g = c.getContext('2d');
  g.fillStyle = '#3a3d4a';
  g.fillRect(3, 0, 6, 120);
  for (let y = 0; y < 120; y += 6) {
    g.fillStyle = (y / 6) % 2 ? '#f4f1e8' : '#1d1b26';
    g.fillRect(4, y, 4, 6);
  }
  return c;
}

// --- registry ----------------------------------------------------------------------------

// ww: width in road units
export const SPRITES = {};
export const CAR_FRAMES = {}; // id -> [5 frames], frame index = steer + 2
export const GHOST_FRAMES = {};

export function makeSprites() {
  if (SPRITES.palmTall) return;
  const add = (id, img, ww) => (SPRITES[id] = { img, ww });
  add('palmTall', palm(44, 110, { trunk: '#8a5a2b', ring: '#6b4320', leaf: '#2f8a3a', leafHi: '#6fcf55', nut: '#5a3a1a' }), 1100);
  add('palmShort', palm(40, 70, { trunk: '#8a5a2b', ring: '#6b4320', leaf: '#3d9a3f', leafHi: '#8fdf60', nut: '#5a3a1a', lean: -1 }), 900);
  add('palmNeon', palm(44, 110, { trunk: '#2a2040', ring: '#ff3fa4', leaf: '#c22f8a', leafHi: '#7ff6ff', nut: null }), 1100);
  add('lamp', lamp(), 800);
  add('chevronLeft', chevron(-1), 480);
  add('chevronRight', chevron(1), 480);
  add('billboard', billboard(false), 1700);
  add('billboardNeon', billboard(true), 1700);
  add('startLeft', startPost(), 260);
  add('startRight', startPost(), 260);
  for (const car of CARS) {
    CAR_FRAMES[car.id] = [-2, -1, 0, 1, 2].map((s) => drawCar(car, s));
    GHOST_FRAMES[car.id] = CAR_FRAMES[car.id].map(ghostOf);
  }
}
