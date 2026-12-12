import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CARS, carById, SAMPLE_HZ, SEG_LEN } from '../js/config.js';
import { buildTrack, TRACKS, trackLength, segmentAt } from '../js/track.js';
import { ghostAt, ghostTimeAt } from '../js/ghost.js';
import { Race } from '../js/race.js';

// A bot that floors it and steers back to the middle, driving the game's own Race at
// 60 fps with a little jitter; returns its second (flying) lap.
export function botLap(trackId, carId, jitter = 0.004) {
  const track = buildTrack(trackId);
  const car = carById(carId);
  const race = new Race(track, car, { laps: 2 });
  for (let frames = 1; frames < 60 * 400; frames++) {
    const dt = 1 / 60 + (frames % 3 - 1) * jitter;
    const seg = segmentAt(track, race.z);
    const lap = race.step({ up: true, down: false, left: race.x > 0.08, right: race.x < -0.08, drift: Math.abs(seg.curve) >= 5 }, dt);
    if (lap && lap.number === 2) return { samples: lap.samples, lapMs: lap.ms, track, car };
  }
  throw new Error('the bot never finished');
}

// the hub's rules (internal/game/game.go Lap.Check), in JS
function hubAccepts({ samples, lapMs, track, car }) {
  const step = (car.top / SAMPLE_HZ) * 1.15;
  if (lapMs < Math.floor((track.length / car.top) * 1000 * 0.99)) return 'faster than the car';
  const want = Math.floor((lapMs * SAMPLE_HZ) / 1000);
  if (Math.abs(samples.length - want) > 5) return `${samples.length} samples for ${lapMs} ms`;
  for (let i = 0; i < samples.length; i++) {
    const [z, x, s] = samples[i];
    if (z < 0 || z > track.length || x < -2.5 || x > 2.5 || ![-1, 0, 1].includes(s)) return `sample ${i} off the track`;
    if (i && (z - samples[i - 1][0] < 0 || z - samples[i - 1][0] > step)) return `sample ${i} jumps ${z - samples[i - 1][0]}`;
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
  // a ghost recorded at another frame rate still lines up within a frame
  const other = botLap('sunset-coast', 'gt', 0.006);
  assert.ok(Math.abs(other.lapMs - lap.lapMs) < 60, `${other.lapMs} vs ${lap.lapMs}`);
});

test('the hub knows the same tracks and cars', (t) => {
  const go = new URL('../../vending-machine/internal/game/game.go', import.meta.url);
  if (!existsSync(go)) return t.skip('vending-machine is not next to this repo');
  const src = readFileSync(go, 'utf8');
  for (const id of Object.keys(TRACKS)) {
    assert.match(src, new RegExp(`"${id}":\\s*${trackLength(id)},`), `${id} is ${trackLength(id)} long`);
  }
  for (const c of CARS) assert.match(src, new RegExp(`"${c.id}":\\s*${c.top},`), `${c.id} tops out at ${c.top}`);
  assert.equal(SEG_LEN, 200);
});
