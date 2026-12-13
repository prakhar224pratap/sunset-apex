// Kenney Racing Kit pieces (CC0) placed along the lap: grandstands by the start straight,
// barriers on the outside of the sharp bends, cones at the apexes.
import * as THREE from '../../vendor/three.min.js';
import { SEG_LEN } from '../config.js?v=20261213190235';
import { placeOn } from './world.js?v=20261213190235';
import { loadModel, instances } from './assets.js?v=20261213190235';

const Y = new THREE.Vector3(0, 1, 0);

function frameAt(line, seg, offset, drop = 0, yawExtra = 0, scale = 1) {
  const t = placeOn(line, seg * SEG_LEN, offset, {});
  const yaw = Math.atan2(t.dir.x, t.dir.z) + yawExtra; // +Z of the piece points down the road
  const q = new THREE.Quaternion().setFromAxisAngle(Y, yaw);
  return new THREE.Matrix4().compose(t.pos.clone().setY(t.pos.y - drop), q, new THREE.Vector3(scale, scale, scale));
}

export const DRESSING_MODELS = ['grandStand.gltf', 'grandStandCovered.gltf', 'barrierWhite.gltf', 'barrierRed.gltf', 'cone.glb'];

export async function buildDressing(line, track) {
  const group = new THREE.Group();
  const [stand, standCovered, white, red, cone] = await Promise.all([
    loadModel('grandStand.gltf'), loadModel('grandStandCovered.gltf'),
    loadModel('barrierWhite.gltf'), loadModel('barrierRed.gltf'), loadModel('cone.glb'),
  ]);

  // grandstands: 9 m modules on both sides of the start straight, facing the road
  const left = [], right = [], open = [];
  for (let k = 0; k < 8; k++) {
    const seg = 44 + k * 8;
    left.push(frameAt(line, seg, -1.75, 1.0, Math.PI / 2));
    (k % 2 ? open : right).push(frameAt(line, seg + 4, 1.75, 1.0, -Math.PI / 2));
  }
  group.add(instances(standCovered, [...left, ...right], { scale: 9 }));
  group.add(instances(stand, open, { scale: 9 }));

  // barriers: a white and red wall on the outside of every sharp bend, 2 m blocks
  const w = [], r = [];
  let n = 0;
  track.segs.forEach((s, i) => {
    if (Math.abs(s.curve) < 3) return;
    const side = s.curve > 0 ? -1 : 1; // the outside of the bend
    const off = side * 1.2;
    (n++ % 2 ? r : w).push(frameAt(line, i, off, 0.15, Math.PI / 2, 8));
  });
  group.add(instances(white, w));
  group.add(instances(red, r));

  // cones at the apex of each sharp bend, every few metres
  const c = [];
  track.segs.forEach((s, i) => {
    if (Math.abs(s.curve) >= 4 && i % 6 === 0) c.push(frameAt(line, i, (s.curve > 0 ? 1 : -1) * 1.13, 0.05, 0, 1.6));
  });
  group.add(instances(cone, c));
  return group;
}

// Where the dressing is solid, per segment: how far out (in half-widths) the car may go on
// each side. The same rules that place the barriers and stands above, so they always agree.
export function walls(track) {
  const n = track.segs.length;
  const left = new Float32Array(n).fill(Infinity);
  const right = new Float32Array(n).fill(Infinity);
  track.segs.forEach((s, i) => {
    if (Math.abs(s.curve) < 3) return;
    if (s.curve > 0) left[i] = 1.12; else right[i] = 1.12; // barrier on the outside, its inner face
  });
  for (let i = 40; i <= 108; i++) { left[i] = Math.min(left[i], 1.6); right[i] = Math.min(right[i], 1.6); }
  return { left, right };
}
