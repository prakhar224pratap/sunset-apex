// Ghosts: a lap recorded as [z, x, steer] ten times a second, exactly on the tenth.
import { SAMPLE_HZ } from './config.js?v=20261213190235';

const STEP = 1 / SAMPLE_HZ;

// A recorder takes frame-by-frame positions and writes samples at exact tenths of a
// second, interpolating between frames, so uneven frames never stretch a sample.
export class Recorder {
  constructor() { this.reset(); }
  reset() {
    this.samples = [];
    this.next = 0; // time of the next sample, in seconds since the lap began
  }
  // t0 -> t1 is one frame within the lap; z0 -> z1 the distance along it
  frame(t0, t1, z0, z1, x0, x1, steer) {
    while (this.next <= t1 + 1e-9) {
      const f = t1 > t0 ? Math.max(0, Math.min(1, (this.next - t0) / (t1 - t0))) : 1;
      this.samples.push([Math.round(z0 + (z1 - z0) * f), round2(x0 + (x1 - x0) * f), steer]);
      this.next += STEP;
    }
  }
}

const round2 = (v) => Math.round(v * 100) / 100;

// where the ghost is t seconds into its lap
export function ghostAt(samples, t) {
  if (!samples || !samples.length) return null;
  const i = Math.min(samples.length - 1, Math.max(0, Math.floor(t * SAMPLE_HZ)));
  const j = Math.min(samples.length - 1, i + 1);
  const f = Math.max(0, Math.min(1, t * SAMPLE_HZ - i));
  const a = samples[i], b = samples[j];
  return { z: a[0] + (b[0] - a[0]) * f, x: a[1] + (b[1] - a[1]) * f, steer: a[2], done: t * SAMPLE_HZ >= samples.length - 1 };
}

// when the ghost reached distance z, in seconds: how far ahead (negative) or behind
// (positive) you are is your lap time minus this
export function ghostTimeAt(samples, z) {
  if (!samples || samples.length < 2) return null;
  let lo = 0, hi = samples.length - 1;
  if (z >= samples[hi][0]) return hi / SAMPLE_HZ;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid][0] <= z) lo = mid; else hi = mid;
  }
  const za = samples[lo][0], zb = samples[hi][0];
  const f = zb > za ? (z - za) / (zb - za) : 0;
  return (lo + f) / SAMPLE_HZ;
}
