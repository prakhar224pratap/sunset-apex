// One race: the car, the laps and their ghosts. Pure and frame-driven, so the tests drive
// exactly the code the game runs.
import { LAPS } from './config.js';
import { segmentAt } from './track.js';
import { drive } from './physics.js';
import { Recorder } from './ghost.js';

const IDLE = { up: false, down: false, left: false, right: false, drift: false };

export class Race {
  constructor(track, car, { laps = LAPS } = {}) {
    this.track = track;
    this.car = car;
    this.lapsToRun = laps;
    this.z = 0; // distance into the current lap
    this.x = 0;
    this.speed = 0;
    this.steer = 0;
    this.drifting = false;
    this.offroad = false;
    this.lapTime = 0; // seconds into the current lap
    this.time = 0; // seconds since the start
    this.laps = []; // finished laps: { ms, samples }
    this.finished = false;
    this.rec = new Recorder();
  }

  get lap() { return Math.min(this.laps.length + 1, this.lapsToRun); }

  get best() {
    return this.laps.reduce((b, l) => (!b || l.ms < b.ms ? l : b), null);
  }

  // one frame; returns the lap just finished, if this frame crossed the line
  step(input, dt) {
    const { track } = this;
    const seg = segmentAt(track, this.z);
    const out = drive(this.car, { speed: this.speed, x: this.x }, this.finished ? IDLE : input, seg.curve, dt);
    const z1 = this.z + out.speed * dt;
    let done = null;
    if (this.finished) {
      this.z = z1 % track.length;
    } else if (z1 >= track.length) {
      // the line falls inside this frame: end the lap's samples there, start the next
      const f = (track.length - this.z) / (z1 - this.z);
      const tEnd = this.lapTime + dt * f;
      this.rec.frame(this.lapTime, tEnd, this.z, track.length - 1, this.x, out.x, out.steer);
      done = { ms: Math.round(tEnd * 1000), samples: this.rec.samples, number: this.laps.length + 1 };
      this.laps.push(done);
      this.finished = this.laps.length >= this.lapsToRun;
      this.rec.reset();
      this.lapTime = dt * (1 - f);
      this.z = z1 - track.length;
      this.rec.frame(0, this.lapTime, 0, this.z, out.x, out.x, out.steer);
    } else {
      this.rec.frame(this.lapTime, this.lapTime + dt, this.z, z1, this.x, out.x, out.steer);
      this.lapTime += dt;
      this.z = z1;
    }
    if (!this.finished || done) this.time += dt;
    this.x = out.x;
    this.speed = out.speed;
    this.steer = out.steer;
    this.drifting = out.drifting;
    this.offroad = out.offroad;
    return done;
  }
}
