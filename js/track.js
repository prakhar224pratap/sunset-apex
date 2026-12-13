// Tracks: a loop of road segments, each with a curve and a height. Built the same way
// every time, so a ghost recorded today still fits the road tomorrow.
import { SEG_LEN } from './config.js?v=20261213191226';

const ease = (a, b, t) => a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5);

export const TRACKS = {
  'sunset-coast': {
    name: 'SUNSET COAST', number: 1, segments: 2600, theme: 'sunset',
    // [enter, hold, leave, curve, hill]
    sections: [
      [25, 50, 25, 0, 0], [50, 100, 50, 2, 20], [40, 80, 40, 0, -20], [50, 100, 50, -4, 0],
      [30, 60, 30, 0, 30], [60, 120, 60, 5, -30], [40, 100, 40, -3, 10], [50, 80, 50, 0, -10],
      [50, 120, 50, -5, 15], [40, 90, 40, 3, -15], [60, 140, 60, 2, 0], [30, 50, 30, -4, 0],
      [30, 50, 30, 4, 0], [50, 100, 50, -2, 0],
    ],
  },
  'neon-coast': {
    name: 'NEON COAST', number: 2, segments: 2800, theme: 'neon',
    sections: [
      [25, 75, 25, 0, 0], [40, 80, 40, -3, 15], [40, 60, 40, 5, -15], [30, 60, 30, 0, 25],
      [50, 100, 50, -6, -25], [30, 40, 30, 4, 0], [30, 40, 30, -4, 0], [60, 150, 60, 0, 20],
      [50, 110, 50, 5, -20], [40, 80, 40, -2, 10], [30, 60, 30, 6, -10], [50, 120, 50, -4, 0],
      [40, 90, 40, 3, 15], [40, 80, 40, 0, -15],
    ],
  },
};

export const trackLength = (id) => TRACKS[id].segments * SEG_LEN;

export function buildTrack(id) {
  const def = TRACKS[id];
  const segs = [];
  const lastY = () => (segs.length ? segs[segs.length - 1].y2 : 0);
  const add = (curve, y) => {
    const i = segs.length;
    segs.push({ index: i, curve, y1: lastY(), y2: y, sprites: [], clip: 0, p1: pt(), p2: pt() });
  };
  const section = (enter, hold, leave, curve, hill) => {
    const y0 = lastY();
    const y1 = y0 + hill * SEG_LEN;
    const n = enter + hold + leave;
    for (let i = 0; i < enter; i++) add(ease(0, curve, i / enter), ease(y0, y1, (i + 1) / n));
    for (let i = 0; i < hold; i++) add(curve, ease(y0, y1, (enter + i + 1) / n));
    for (let i = 0; i < leave; i++) add(ease(curve, 0, i / leave), ease(y0, y1, (enter + hold + i + 1) / n));
  };
  for (const s of def.sections) section(...s);
  // a last straight brings the road back to the start's height, at exactly the track's length
  const rest = def.segments - segs.length;
  if (rest < 20) throw new Error(`${id}: sections leave only ${rest} segments for the closing straight`);
  section(0, rest, 0, 0, -lastY() / SEG_LEN);
  segs[segs.length - 1].y2 = 0;

  placeSprites(segs, def.theme);
  return { id, ...def, segs, length: segs.length * SEG_LEN, map: minimap(segs) };
}

const pt = () => ({ world: { x: 0, y: 0, z: 0 }, camera: { x: 0, y: 0, z: 0 }, screen: { x: 0, y: 0, w: 0, scale: 0 } });

// a small deterministic random, so the scenery is the same on every visit
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function placeSprites(segs, theme) {
  const r = rng(theme === 'sunset' ? 7 : 11);
  const side = theme === 'sunset' ? ['palmTall', 'palmShort'] : ['lamp', 'palmNeon'];
  for (let i = 12; i < segs.length - 8; i++) {
    const s = segs[i];
    if (i % 9 === 0) s.sprites.push({ id: side[0], offset: -1.35 - r() * 0.3 });
    if (i % 9 === 4) s.sprites.push({ id: theme === 'sunset' ? side[r() < 0.5 ? 0 : 1] : side[0], offset: 1.35 + r() * 0.3 });
    if (theme === 'sunset' && i % 23 === 11) s.sprites.push({ id: 'palmShort', offset: -2.2 - r() * 0.8 });
    if (theme === 'neon' && i % 17 === 8) s.sprites.push({ id: 'palmNeon', offset: 2.1 + r() * 0.6 });
    // chevrons on the outside of sharp bends
    if (Math.abs(s.curve) >= 3.5 && i % 14 === 0) {
      s.sprites.push({ id: s.curve > 0 ? 'chevronRight' : 'chevronLeft', offset: s.curve > 0 ? -1.2 : 1.2 });
    }
    if (i % 260 === 130) s.sprites.push({ id: theme === 'sunset' ? 'billboard' : 'billboardNeon', offset: r() < 0.5 ? -1.9 : 1.9 });
  }
  // the start gantry
  segs[2].sprites.push({ id: 'startLeft', offset: -1.15 }, { id: 'startRight', offset: 1.15 });
}

// the road from above, for the minimap: integrate the curves into a path
function minimap(segs) {
  // bends turn the path; a steady bias makes the whole lap turn one full circle, so it closes
  const k = 0.0026;
  const bias = (Math.PI * 2 - k * segs.reduce((a, s) => a + s.curve, 0)) / segs.length;
  let a = 0, x = 0, y = 0;
  const pts = [];
  for (let i = 0; i < segs.length; i++) {
    a += segs[i].curve * k + bias;
    x += Math.sin(a);
    y -= Math.cos(a);
    if (i % 10 === 0) pts.push([x, y]);
  }
  // close the loop: spread the gap between the last point and the first over the whole path
  const [gx, gy] = pts[pts.length - 1];
  const n = pts.length - 1;
  const closed = pts.map(([px, py], i) => [px - (gx * i) / n, py - (gy * i) / n]);
  const xs = closed.map((p) => p[0]), ys = closed.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  return closed.map(([px, py]) => [(px - minX) / span, (py - minY) / span]);
}

export const segmentAt = (track, z) => track.segs[Math.floor(z / SEG_LEN) % track.segs.length];
