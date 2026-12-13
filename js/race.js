// One race: the car, the laps and their ghosts. Pure and stepped at a fixed rate, so the
// tests drive exactly the code the game runs and the same inputs always give the same lap.
//
// The start is rolling: the car begins RUNUP units before the line and the clock starts as
// it crosses, so every lap is a flying lap and compares fairly with any ghost.
import { LAPS, RUNUP } from './config.js?v=20261213191856';
import { segmentAt } from './track.js?v=20261213191856';
import { drive } from './physics.js?v=20261213191856';
import { Recorder } from './ghost.js?v=20261213191856';

const IDLE = { up: false, down: false, left: false, right: false, drift: false };

export class Race {
  constructor(track, car, { laps = LAPS, runup = RUNUP } = {}) {
    this.track = track;
    this.car = car;
    this.lapsToRun = laps;
    this.z = -runup; // distance into the current lap; negative on the run-up
    this.started = runup <= 0;
    this.x = 0;
    this.speed = 0;
    this.steer = 0;
    this.drifting = false;
    this.offroad = false;
    this.lapTime = 0; // seconds into the current lap
    this.time = 0; // seconds since the line was first crossed
    this.laps = []; // finished laps: { ms, samples, number }
    this.finished = false;
    this.rec = new Recorder();
  }

  // where the car is on the loop, for drawing: the run-up is the end of the last straight
  get pos() { return (this.z + this.track.length) % this.track.length; }

  get lap() { return Math.min(this.laps.length + 1, this.lapsToRun); }

  get best() {
    return this.laps.reduce((b, l) => (!b || l.ms < b.ms ? l : b), null);
  }

  // one step; returns the lap just finished, if this step crossed the line
  step(input, dt) {
    const { track } = this;
    const seg = segmentAt(track, this.pos);
    const out = drive(this.car, { speed: this.speed, x: this.x }, this.finished ? IDLE : input, seg.curve, dt);
    const z1 = this.z + out.speed * dt;
    let done = null;
    if (!this.started) {
      if (z1 >= 0) {
        // the clock starts inside this step, at the line
        const f = -this.z / (z1 - this.z);
        const xLine = this.x + (out.x - this.x) * f;
        this.started = true;
        this.lapTime = dt * (1 - f);
        this.rec.frame(0, this.lapTime, 0, z1, xLine, out.x, out.steer);
      }
      this.z = z1;
    } else if (this.finished) {
      this.z = z1 % track.length;
    } else if (z1 >= track.length) {
      // the line falls inside this step: end the lap's samples there, start the next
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
    if (this.started && (!this.finished || done)) this.time += dt;
    this.x = out.x;
    this.speed = out.speed;
    this.steer = out.steer;
    this.drifting = out.drifting;
    this.offroad = out.offroad;
    return done;
  }
}
