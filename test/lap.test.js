import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CARS, carById, SAMPLE_HZ, SEG_LEN, STEP, RUNUP } from '../js/config.js';
import { buildTrack, TRACKS, trackLength, segmentAt } from '../js/track.js';
import { ghostAt, ghostTimeAt } from '../js/ghost.js';
import { drive } from '../js/physics.js';
import { Race } from '../js/race.js';

// A bot that floors it and steers back to the middle, driving the game's own Race in
// fixed steps the way main.js does; returns its first lap (every lap is flying).
export function botLap(trackId, carId, { drift = 5 } = {}) {
  const track = buildTrack(trackId);
  const car = carById(carId);
  const race = new Race(track, car, { laps: 2 });
  for (let n = 0; n < 400 / STEP; n++) {
    const seg = segmentAt(track, race.pos);
    const lap = race.step({ up: true, down: false, left: race.x > 0.08, right: race.x < -0.08, drift: Math.abs(seg.curve) >= drift }, STEP);
    if (lap) return { samples: lap.samples, lapMs: lap.ms, track, car, race };
  }
  throw new Error('the bot never finished');
}

// the hub's rules (internal/game/game.go Lap.Check), in JS
function hubAccepts({ samples, lapMs, track, car }) {
  const step = (car.top / SAMPLE_HZ) * 1.15;
  const growth = (car.accel / SAMPLE_HZ / SAMPLE_HZ) * 1.15 + 3;
  if (lapMs < Math.floor((track.length / car.top) * 1000 * 0.99)) return 'faster than the car';
  const want = Math.floor((lapMs * SAMPLE_HZ) / 1000);
  if (Math.abs(samples.length - want) > 5) return `${samples.length} samples for ${lapMs} ms`;
  for (let i = 0; i < samples.length; i++) {
    const [z, x, s] = samples[i];
    if (z < 0 || z > track.length || x < -2.5 || x > 2.5 || ![-1, 0, 1].includes(s)) return `sample ${i} off the track`;
    if (i && (z - samples[i - 1][0] < 0 || z - samples[i - 1][0] > step)) return `sample ${i} jumps ${z - samples[i - 1][0]}`;
    if (i > 1 && (z - samples[i - 1][0]) - (samples[i - 1][0] - samples[i - 2][0]) > growth) return `sample ${i} speeds up too fast`;
  }
  if (samples[0][0] > step || samples.at(-1)[0] < track.length - 2 * step) return 'does not cover the track';
  return 'ok';
}

test('tracks are built to their exact length and close their loop', () => {
  for (const id of Object.keys(TRACKS)) {
    const t = buildTrack(id);
    assert.equal(t.length, trackLength(id));
    assert.equal(t.segs.at(-1).y2, 0, `${id} ends at the start's height`);
    assert.equal(t.segs[0].y1, 0);
    assert.ok(t.map.length > 100);
  }
});

test('every car can lap every track, and the hub accepts the replay', () => {
  for (const id of Object.keys(TRACKS)) {
    for (const c of CARS) {
      const lap = botLap(id, c.id);
      assert.equal(hubAccepts(lap), 'ok', `${id} ${c.id}`);
      const secs = lap.lapMs / 1000;
      assert.ok(secs > 35 && secs < 75, `${id} ${c.id}: a lap of ${secs} s`);
    }
  }
});

test('ghost playback and the time gap', () => {
  const lap = botLap('sunset-coast', 'gt');
  const mid = ghostAt(lap.samples, 20);
  assert.ok(mid.z > 0 && !mid.done);
  const t = ghostTimeAt(lap.samples, mid.z);
  assert.ok(Math.abs(t - 20) < 0.01, `time at its own position: ${t}`);
  assert.equal(ghostAt(lap.samples, 999).done, true);
  // fixed steps: the same inputs give the same lap, to the sample
  assert.deepEqual(botLap('sunset-coast', 'gt').samples, lap.samples);
});

test('a rolling start: the clock starts at the line, near top speed', () => {
  const track = buildTrack('sunset-coast');
  const car = carById('aero');
  const race = new Race(track, car);
  assert.ok(race.z < 0 && race.pos > track.length - RUNUP - 1);
  while (!race.started) race.step({ up: true }, STEP);
  assert.ok(race.speed > car.top * 0.9, `crossed at ${Math.round(race.speed)}`);
  assert.ok(race.lapTime < STEP + 1e-9);
  assert.equal(race.rec.samples[0][0], 0);
});

test('drifting costs speed, so a clean line beats holding the drift', () => {
  const car = carById('gt');
  let s = { speed: car.top, x: 0 };
  for (let i = 0; i < 60; i++) s = drive(car, s, { up: true, left: true, drift: true }, 0, STEP);
  assert.ok(s.drifting && s.speed < car.top * 0.95, `drifting at ${Math.round(s.speed)}`);
  // and no car can lap at its flat-out time any more if it drifts the hairpins
  const lap = botLap('sunset-coast', 'gt');
  assert.ok(lap.lapMs > (lap.track.length / car.top) * 1000 + 300, `${lap.lapMs} ms`);
});

test('the hub knows the same tracks and cars', (t) => {
  const go = new URL('../../vending-machine/internal/game/game.go', import.meta.url);
  if (!existsSync(go)) return t.skip('vending-machine is not next to this repo');
  const src = readFileSync(go, 'utf8');
  for (const id of Object.keys(TRACKS)) {
    assert.match(src, new RegExp(`"${id}":\\s*${trackLength(id)},`), `${id} is ${trackLength(id)} long`);
  }
  for (const c of CARS) assert.match(src, new RegExp(`"${c.id}":\\s*\\{Top: ${c.top}, Accel: ${c.accel}\\}`), `${c.id}: ${c.top} top, ${c.accel} accel`);
  assert.equal(SEG_LEN, 200);
});
