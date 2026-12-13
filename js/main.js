// Sunset Apex: the game loop and the screens' state machine.
//   title -> garage -> countdown -> race <-> pause -> finish -> (initials) -> results
import { W, H, CARS, carById, POINTS, SEG_LEN, STEP, PLAYER_Z } from './config.js?v=20261213190235';
import { TRACKS, buildTrack, segmentAt } from './track.js?v=20261213190235';
import { Race } from './race.js?v=20261213190235';
import { ghostAt, ghostTimeAt } from './ghost.js?v=20261213190235';
import { Renderer } from './render.js?v=20261213190235';
import { drawHud, gearbox } from './hud.js?v=20261213190235';
import { Controls } from './input.js?v=20261213190235';
import { sound } from './audio.js?v=20261213190235';
import * as api from './api.js?v=20261213190235';
import { load, store, unlocked, nextUnlock, trackOpen } from './save.js?v=20261213190235';
import * as S from './screens.js?v=20261213190235';
import { fmt } from './ui.js?v=20261213190235';
import { text, title } from './font.js?v=20261213190235';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;
// 3d.html asks for the 3D renderer; it draws under this canvas, which keeps the HUD and screens.
// If WebGL or the art fails to load, the game falls back to the 2D renderer.
const renderer = document.documentElement.dataset.render === '3d' ? await make3d() : new Renderer(ctx);

async function make3d() {
  const loading = (p) => {
    ctx.fillStyle = '#120c2a';
    ctx.fillRect(0, 0, W, H);
    title(ctx, 'SUNSET APEX', W / 2, 92, 3);
    text(ctx, `LOADING THE 3D TRACK ${Math.round(p * 100)}%`, W / 2, 150, { color: '#7ff6ff', align: 'center' });
    ctx.fillStyle = '#2b1650';
    ctx.fillRect(W / 2 - 80, 166, 160, 6);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(W / 2 - 80, 166, Math.round(160 * p), 6);
  };
  loading(0);
  try {
    const { Renderer3D } = await import('./three/renderer3d.js?v=20261213190235');
    return await Renderer3D.create(ctx, { onProgress: loading });
  } catch (err) {
    console.error('3D renderer failed, using 2D:', err);
    document.querySelector('canvas.gl')?.remove();
    ctx.canvas.classList.remove('over3d');
    return new Renderer(ctx);
  }
}
const controls = new Controls(canvas);
const save = load();

const built = {};
const trackOf = (id) => (built[id] ||= buildTrack(id));
const TRACK_IDS = Object.keys(TRACKS);

const g = {
  screen: 'title',
  t: 0,
  save,
  touch: controls.touch,
  carIndex: Math.max(0, CARS.findIndex((c) => c.id === save.car)),
  trackIds: TRACK_IDS,
  trackIndex: Math.max(0, TRACK_IDS.indexOf(save.track)),
  boards: {},
  ghosts: {},
  chosen: null, // {track, id}: a board ghost picked on the results screen
  race: null,
  ghost: null,
  countdown: 0,
  goT: 0,
  finishT: 0,
  result: null,
  initials: null,
  attract: { z: 0 },
};

// sound stays off until a key or tap, which browsers need before they play anything
sound.set(false);
if (save.sound) {
  const wake = () => { sound.set(true); removeEventListener('keydown', wake); removeEventListener('pointerdown', wake); };
  addEventListener('keydown', wake);
  addEventListener('pointerdown', wake);
}

// --- the board ---------------------------------------------------------------------------

async function loadBoard(id, force = false) {
  const b = g.boards[id];
  if (!force && b && (b.status === 'loading' || (b.status === 'ok' && Date.now() - b.at < 60_000))) return;
  g.boards[id] = { laps: [], ...b, status: 'loading' };
  const res = await api.board(id);
  if (res.error) {
    g.boards[id] = { ...g.boards[id], status: 'offline', msg: res.error };
    return;
  }
  g.boards[id] = { status: 'ok', laps: res.laps || [], fastest: res.fastest || {}, kept: res.kept, keeps: res.keeps, at: Date.now() };
  if (res.laps?.[0]) loadGhost(res.laps[0].id);
  carGhost(id);
}

// fetch the board's fastest lap in the car you have picked, to race by default
function carGhost(id = save.track) {
  const e = g.boards[id]?.fastest?.[save.car];
  if (e) loadGhost(e.id);
}

async function loadGhost(id) {
  if (g.ghosts[id] && g.ghosts[id] !== 'loading') return g.ghosts[id];
  if (g.ghosts[id] === 'loading') return null;
  g.ghosts[id] = 'loading';
  const res = await api.ghost(id);
  g.ghosts[id] = res.error ? null : res;
  return g.ghosts[id];
}

const fromBoard = (e) => ({ label: e.initials, samples: e.ghost, ms: e.lap_ms, car: CARS.some((c) => c.id === e.car) ? e.car : 'hatch', id: e.id });

// the ghost you race: one you picked from the board; else the board's fastest lap in the
// car you drive, so a hatch is not left alone behind a far faster car; else your own best;
// else the board's fastest in any car; else none. Never a made-up one.
function pickGhost(id = save.track) {
  const ok = (e) => e && e !== 'loading' && e.track === id;
  if (g.chosen?.track === id && ok(g.ghosts[g.chosen.id])) return fromBoard(g.ghosts[g.chosen.id]);
  const same = g.boards[id]?.fastest?.[save.car];
  if (same && ok(g.ghosts[same.id])) return fromBoard(g.ghosts[same.id]);
  const mine = save.best[id];
  if (mine?.ghost) return { label: 'YOU', samples: mine.ghost, ms: mine.ms, car: mine.car };
  const top = g.boards[id]?.laps?.[0];
  if (top && ok(g.ghosts[top.id])) return fromBoard(g.ghosts[top.id]);
  return null;
}

g.ghostLine = () => {
  const gh = pickGhost(TRACK_IDS[g.trackIndex]);
  if (gh) return `GHOST ${gh.label} ${fmt(gh.ms)}`;
  return g.boards[TRACK_IDS[g.trackIndex]]?.status === 'loading' ? 'ASKING THE BOARD...' : 'NO GHOST YET';
};
g.otherTrack = () => {
  const r = g.result;
  const next = TRACK_IDS[(TRACK_IDS.indexOf(r ? r.track : save.track) + 1) % TRACK_IDS.length];
  return trackOpen(save, next) && next !== (r ? r.track : save.track) ? next : null;
};

// --- actions -----------------------------------------------------------------------------

const to = (screen) => { g.screen = screen; };

const actions = {
  toGarage() {
    to('garage');
    g.carIndex = Math.max(0, CARS.findIndex((c) => c.id === save.car));
    g.trackIndex = Math.max(0, TRACK_IDS.indexOf(save.track));
    renderer.setTrack(trackOf(save.track));
    loadBoard(save.track);
  },
  pickCar(i) {
    g.carIndex = (i + CARS.length) % CARS.length;
    if (unlocked(save, CARS[g.carIndex])) { save.car = CARS[g.carIndex].id; store(save); carGhost(); }
  },
  pickTrack(d) {
    g.trackIndex = (g.trackIndex + d + TRACK_IDS.length) % TRACK_IDS.length;
    const id = TRACK_IDS[g.trackIndex];
    renderer.setTrack(trackOf(id));
    if (trackOpen(save, id)) { save.track = id; store(save); loadBoard(id); }
  },
  race() {
    const car = CARS[g.carIndex];
    const id = TRACK_IDS[g.trackIndex];
    if (!unlocked(save, car) || !trackOpen(save, id)) return;
    save.car = car.id;
    save.track = id;
    store(save);
    startRace();
  },
  retry() { startRace(); },
  resume() { to(g.pausedFrom || 'race'); },
  nextTrack() {
    const next = g.otherTrack();
    if (!next) return;
    save.track = next;
    store(save);
    g.chosen = null;
    loadBoard(next);
    actions.toGarage();
  },
  async raceGhost(id) {
    g.chosen = { track: g.result?.track || save.track, id };
    const gh = await loadGhost(id);
    if (gh && gh !== 'loading') startRace();
  },
  toggleSound() {
    save.sound = !save.sound;
    sound.set(save.sound);
    store(save);
    if (save.sound) sound.beep(880, 0.08);
  },
  letter(i, d) {
    const s = g.initials;
    s.pos = i;
    const c = (s.letters[i].charCodeAt(0) - 65 + d + 26) % 26;
    s.letters[i] = String.fromCharCode(65 + c);
    s.msg = '';
  },
  sendInitials() {
    const s = g.initials;
    save.initials = s.letters.join('');
    store(save);
    if (s.mode === 'edit') { actions.toGarage(); return; }
    submitLap();
    to('results');
  },
  skipInitials() {
    if (g.initials.mode === 'edit') { actions.toGarage(); return; }
    g.result.board = { status: 'skipped' };
    to('results');
  },
};
g.actions = actions;

function startRace() {
  const car = carById(save.car);
  const track = trackOf(save.track);
  renderer.setTrack(track);
  g.race = new Race(track, car);
  g.ghost = pickGhost();
  g.countdown = 3;
  g.goT = 0;
  g.acc = 0;
  g.lastBeep = 4;
  to('countdown');
}

// --- a race ends -------------------------------------------------------------------------

function finishRace() {
  const r = g.race;
  const best = r.best;
  const id = r.track.id;
  const prev = save.best[id];
  const newBest = !prev || best.ms < prev.ms;
  const points = [['FINISH', POINTS.finish]];
  const ghostGap = g.ghost ? best.ms - g.ghost.ms : null;
  if (g.ghost && ghostGap < 0) points.push(['GHOST', POINTS.beatGhost]);
  if (newBest) points.push(['BEST', POINTS.personalBest]);
  const before = CARS.filter((c) => unlocked(save, c)).length;
  save.points += points.reduce((a, p) => a + p[1], 0);
  save.done[id] = true;
  if (newBest) save.best[id] = { ms: best.ms, car: r.car.id, ghost: best.samples };
  store(save);
  g.result = {
    track: id, car: r.car.id, best, laps: r.laps, newBest, prevBest: prev?.ms ?? null, ghost: g.ghost, ghostGap,
    points, board: { status: newBest ? 'pending' : 'none' }, unlocked: [],
  };
  addUnlocks(before);
  g.finishT = 2.2;
  to('finish');
  sound.beep(1320, 0.3, 'triangle');
}

function addUnlocks(before) {
  const now = CARS.filter((c) => unlocked(save, c));
  if (now.length > before) g.result.unlocked = [...g.result.unlocked, ...now.slice(before).map((c) => c.name)];
}

// pause remembers whether the countdown was still running, so resuming does not skip it
function pause() {
  if (g.screen !== 'race' && g.screen !== 'countdown') return;
  g.pausedFrom = g.screen;
  to('pause');
}

function afterFinish() {
  const r = g.result;
  loadBoard(r.track, true);
  if (r.board.status !== 'pending') return to('results');
  if (save.initials) {
    submitLap();
    return to('results');
  }
  g.initials = { letters: ['A', 'A', 'A'], pos: 0, msg: '', mode: 'submit' };
  to('initials');
}

async function submitLap() {
  const r = g.result;
  r.board = { status: 'sending' };
  const res = await api.submit({ track: r.track, car: r.car, initials: save.initials, lap_ms: r.best.ms, ghost: r.best.samples });
  if (res.error) {
    if (/initials/i.test(res.error)) {
      // the hub turned the letters down: ask again
      g.initials = { letters: save.initials.split(''), pos: 0, msg: 'PICK OTHER INITIALS', mode: 'submit' };
      save.initials = '';
      store(save);
      r.board = { status: 'pending' };
      if (g.screen === 'results') to('initials');
      return;
    }
    r.board = { status: 'error', msg: res.offline ? 'board offline' : res.error };
    return;
  }
  r.board = { status: res.kept ? 'kept' : 'slow', rank: res.rank, id: res.id };
  if (res.kept && res.rank <= 10) {
    const before = CARS.filter((c) => unlocked(save, c)).length;
    r.points.push(['TOP 10', POINTS.board]);
    save.points += POINTS.board;
    store(save);
    addUnlocks(before);
  }
  loadBoard(r.track, true);
}

// --- keys --------------------------------------------------------------------------------

function keys(presses) {
  for (const k of presses) {
    if (k === 'KeyM' && g.screen !== 'initials') { actions.toggleSound(); continue; }
    switch (g.screen) {
      case 'title':
        if (k === 'Enter' || k === 'Space') actions.toGarage();
        break;
      case 'garage':
        if (k === 'ArrowUp' || k === 'KeyW') actions.pickCar(g.carIndex - 1);
        else if (k === 'ArrowDown' || k === 'KeyS') actions.pickCar(g.carIndex + 1);
        else if (k === 'ArrowLeft' || k === 'KeyA') actions.pickTrack(-1);
        else if (k === 'ArrowRight' || k === 'KeyD') actions.pickTrack(1);
        else if (k === 'Enter' || k === 'Space') actions.race();
        else if (k === 'KeyI') { g.initials = { letters: (save.initials || 'AAA').split(''), pos: 0, msg: '', mode: 'edit' }; to('initials'); }
        else if (k === 'Escape') to('title');
        break;
      case 'race':
      case 'countdown':
        if (k === 'Escape' || k === 'KeyP') pause();
        break;
      case 'pause':
        if (k === 'Escape' || k === 'KeyP' || k === 'Enter') actions.resume();
        else if (k === 'KeyR') actions.retry();
        else if (k === 'KeyG') actions.toGarage();
        break;
      case 'initials': {
        const s = g.initials;
        if (/^Key[A-Z]$/.test(k)) { s.letters[s.pos] = k[3]; s.pos = Math.min(2, s.pos + 1); s.msg = ''; }
        else if (k === 'Backspace') s.pos = Math.max(0, s.pos - 1);
        else if (k === 'ArrowLeft') s.pos = Math.max(0, s.pos - 1);
        else if (k === 'ArrowRight') s.pos = Math.min(2, s.pos + 1);
        else if (k === 'ArrowUp') actions.letter(s.pos, 1);
        else if (k === 'ArrowDown') actions.letter(s.pos, -1);
        else if (k === 'Enter') actions.sendInitials();
        else if (k === 'Escape') actions.skipInitials();
        break;
      }
      case 'results':
        if (k === 'Enter' || k === 'KeyG') actions.toGarage();
        else if (k === 'KeyR') actions.retry();
        else if (k === 'KeyN') actions.nextTrack();
        else if (/^Digit[1-6]$/.test(k)) {
          const e = g.boards[g.result.track]?.laps?.[Number(k[5]) - 1];
          if (e) actions.raceGhost(e.id);
        }
        break;
    }
  }
}

// --- the loop ----------------------------------------------------------------------------

// the ghost waits on the line during the run-up, then laps; once it falls behind your car
// it is hidden, since it would be drawn under you
function ghostView() {
  const r = g.race, gh = g.ghost;
  if (!gh || r.finished) return null;
  const at = ghostAt(gh.samples, r.started ? r.lapTime : 0);
  if (!at || at.done) return null;
  if (r.started && at.z < r.z) return null;
  return { z: at.z, x: at.x, steer: at.steer, car: gh.car, label: gh.label };
}

function raceView(r, ghost) {
  return { z: r.pos, x: r.x, speed: r.speed, steer: r.steer, drifting: r.drifting, offroad: r.offroad, car: r.car.id, ghost };
}

// physics in fixed steps of 1/60 s, however fast or slow the screen draws
function advance(r, input, dt) {
  g.acc = Math.min(g.acc + dt, 0.25);
  let lap = null;
  while (g.acc >= STEP) {
    g.acc -= STEP;
    lap = r.step(input, STEP) || lap;
    renderer.afterStep?.(r);
  }
  return lap;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  g.t += dt;
  g.touch = controls.touch;
  const { presses, taps } = controls.take();
  keys(presses);
  const ui = { buttons: [] };

  switch (g.screen) {
    case 'title': {
      const track = trackOf(save.track);
      renderer.setTrack(track);
      const a = g.attract;
      a.z = (a.z + 5200 * dt) % track.length;
      const c = segmentAt(track, a.z).curve;
      renderer.draw({ z: a.z, x: 0, speed: 5200, steer: c > 2 ? 1 : c < -2 ? -1 : 0, car: save.car, ghost: null }, dt);
      S.drawTitle(ctx, g, ui);
      sound.engine(0, false, false);
      break;
    }
    case 'garage':
      renderer.draw({ z: SEG_LEN * 1.5, x: 0, speed: 0, steer: 0, car: save.car, hideCar: true }, dt);
      S.drawGarage(ctx, g, ui);
      break;
    case 'initials':
      if (g.initials.mode === 'edit') renderer.draw({ z: SEG_LEN * 1.5, x: 0, speed: 0, steer: 0, car: save.car, hideCar: true }, dt);
      else renderer.draw(raceView(g.race, null), dt);
      S.drawInitials(ctx, g, ui);
      break;
    case 'countdown': {
      const r = g.race;
      g.countdown -= dt;
      const n = Math.ceil(g.countdown);
      if (n < g.lastBeep && n > 0) { sound.beep(520, 0.12); g.lastBeep = n; }
      renderer.draw(raceView(r, ghostView()), dt);
      hud(r);
      S.drawCountdown(ctx, g);
      S.drawRunup(ctx);
      sound.engine(1.5 + (controls.held('up') ? 2 : 0), true, false);
      if (g.countdown <= 0) { g.goT = 0.8; sound.beep(1040, 0.3); to('race'); }
      break;
    }
    case 'race': {
      const r = g.race;
      const input = controls.drive();
      const lap = advance(r, input, dt);
      if (lap) sound.beep(r.finished ? 1320 : 880, 0.15);
      renderer.draw(raceView(r, ghostView()), dt);
      hud(r, input);
      g.goT -= dt;
      S.drawGo(ctx, g);
      if (!r.started) S.drawRunup(ctx);
      const { rpm } = gearbox(r.car, r.speed);
      sound.engine(rpm, true, r.drifting);
      if (r.finished) finishRace();
      break;
    }
    case 'pause':
      renderer.draw(raceView(g.race, ghostView()), 0);
      S.drawPause(ctx, g, ui);
      sound.engine(0, false, false);
      break;
    case 'finish': {
      const r = g.race;
      r.step({}, dt);
      renderer.draw(raceView(r, null), dt);
      S.drawFinish(ctx);
      sound.engine(gearbox(r.car, r.speed).rpm, true, false);
      g.finishT -= dt;
      if (g.finishT <= 0) afterFinish();
      break;
    }
    case 'results': {
      const r = g.race;
      r.step({}, dt);
      renderer.draw(raceView(r, null), dt);
      S.drawResults(ctx, g, ui);
      sound.engine(0, false, false);
      break;
    }
  }
  if (g.screen === 'pause' || g.screen === 'title') S.soundTag(ctx, g, ui);

  for (const tap of taps) {
    const hit = [...ui.buttons].reverse().find((b) => tap.x >= b.x && tap.x < b.x + b.w && tap.y >= b.y && tap.y < b.y + b.h);
    if (hit) { hit.action(); break; }
    if (g.screen === 'race' && controls.touch && tap.y < 52 && Math.abs(tap.x - W / 2) < 16) pause();
  }
  requestAnimationFrame(frame);
}

function hud(r, input) {
  const best = r.best?.ms ?? save.best[r.track.id]?.ms ?? null;
  let gap = null, ghostZ = null;
  if (g.ghost && !r.finished) {
    const at = ghostAt(g.ghost.samples, r.started ? r.lapTime : 0);
    if (at && !at.done) ghostZ = at.z;
    const tg = r.started ? ghostTimeAt(g.ghost.samples, r.z) : null;
    if (tg != null && r.z > 400) gap = r.lapTime - tg;
  }
  drawHud(ctx, {
    lap: r.lap, lapTime: r.lapTime, best, ghost: g.ghost, gap, track: r.track, z: r.pos, ghostZ, car: r.car, speed: r.speed,
    points: save.points, next: nextUnlock(save), touch: controls.touch, held: input,
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});

// the canvas keeps its 16:9 shape at whatever size fits
function fit() {
  const room = innerHeight < 500 ? innerHeight : innerHeight - 60; // short screens: the note can scroll
  const s = Math.min(innerWidth / W, room / H);
  const k = s >= 1 ? Math.floor(s * 4) / 4 : s;
  canvas.style.width = `${Math.round(W * k)}px`;
  canvas.style.height = `${Math.round(H * k)}px`;
}
addEventListener('resize', fit);
fit();

if (new URLSearchParams(location.search).has('garage')) actions.toGarage();
loadBoard(save.track);
canvas.focus({ preventScroll: true });
requestAnimationFrame(frame);

// for play-testing on this machine
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__apex = { g, save, actions, controls, renderer };
