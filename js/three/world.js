// The game's track, turned into a real 3D road. The physics still runs in road units on the
// pseudo-3D track (sim/), so laps, ghosts and the leaderboard stay exactly as they are;
// this file only says where a point of that track sits in the world.
import * as THREE from '../../vendor/three.min.js';
import { SEG_LEN, ROAD_W } from '../config.js?v=20261213191856';

// 158 road units to a metre makes the speed dial honest: the aero's 14000 u/s is 320 km/h
export const UNIT = 1 / 157.5;
export const HALF_W = ROAD_W * UNIT; // half the road, in metres (about 12.7)

// Bends turn the road the way the minimap draws it: each unit of curve turns it a little,
// and a steady bias makes the whole lap one full circle so it closes on itself.
const K = 0.0026;

export function centerline(track) {
  const segs = track.segs;
  const n = segs.length;
  const len = SEG_LEN * UNIT;
  const bias = (Math.PI * 2 - K * segs.reduce((a, s) => a + s.curve, 0)) / n;
  const raw = [];
  let a = 0, x = 0, z = 0;
  for (let i = 0; i <= n; i++) {
    raw.push([x, z, a]);
    const c = segs[i % n].curve;
    a += c * K + bias;
    x += Math.sin(a) * len;
    z -= Math.cos(a) * len;
  }
  // spread the small gap between the end and the start over the lap, so it closes exactly
  const [gx, gz] = raw[n];
  const pts = [];
  for (let i = 0; i < n; i++) {
    const s = segs[i];
    const p = new THREE.Vector3(raw[i][0] - (gx * i) / n, s.y1 * UNIT, raw[i][1] - (gz * i) / n);
    pts.push(p);
  }
  // tangents and side normals from neighbours, so the road is smooth between segments
  const frames = pts.map((p, i) => {
    const next = pts[(i + 1) % n], prev = pts[(i - 1 + n) % n];
    const t = next.clone().sub(prev).normalize();
    const flat = new THREE.Vector3(t.x, 0, t.z).normalize();
    const side = new THREE.Vector3(-flat.z, 0, flat.x); // to the right of travel
    return { p, t, side, curve: segs[i].curve };
  });
  return { frames, n, length: n * SEG_LEN };
}

// where a point of the track is: z in road units along the lap, x in half-widths
export function placeOn(line, z, x = 0, out = {}) {
  const f = (((z / SEG_LEN) % line.n) + line.n) % line.n;
  const i = Math.floor(f), j = (i + 1) % line.n, u = f - i;
  const A = line.frames[i], B = line.frames[j];
  out.pos = (out.pos || new THREE.Vector3()).lerpVectors(A.p, B.p, u);
  out.dir = (out.dir || new THREE.Vector3()).lerpVectors(A.t, B.t, u).normalize();
  out.side = (out.side || new THREE.Vector3()).lerpVectors(A.side, B.side, u).normalize();
  out.pos.addScaledVector(out.side, x * HALF_W);
  return out;
}

// the bounds of the lap, for the terrain and the shadow camera
export function bounds(line) {
  const b = new THREE.Box3();
  for (const f of line.frames) b.expandByPoint(f.p);
  return b;
}

// A coarse grid of centreline points, to find the road nearest any spot of terrain.
export function nearestRoad(line, cell = 40) {
  const grid = new Map();
  const key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  line.frames.forEach((f, i) => {
    if (i % 2) return;
    const k = key(f.p.x, f.p.z);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(f);
  });
  return (x, z, reach = 3) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    let best = null, bd = Infinity;
    for (let r = 0; r <= reach && !best; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const list = grid.get(`${cx + dx},${cz + dz}`);
          if (!list) continue;
          for (const f of list) {
            const d = (f.p.x - x) ** 2 + (f.p.z - z) ** 2;
            if (d < bd) { bd = d; best = f; }
          }
        }
      }
      // one more ring after the first hit, since a nearer point can sit in the next ring
      if (best && r < reach) {
        const r2 = r + 1;
        for (let dx = -r2; dx <= r2; dx++) {
          for (let dz = -r2; dz <= r2; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== r2) continue;
            const list = grid.get(`${cx + dx},${cz + dz}`);
            if (!list) continue;
            for (const f of list) {
              const d = (f.p.x - x) ** 2 + (f.p.z - z) ** 2;
              if (d < bd) { bd = d; best = f; }
            }
          }
        }
      }
    }
    return best ? { f: best, d: Math.sqrt(bd) } : null;
  };
}
