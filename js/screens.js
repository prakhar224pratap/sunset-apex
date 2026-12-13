// The menus, all drawn on the canvas: title, garage, countdown, pause, initials, results.
// Each takes the game state and a ui collector for tappable buttons.
import { W, H, CARS, kmh } from './config.js?v=20261213191226';
import { TRACKS } from './track.js?v=20261213191226';
import { text, title } from './font.js?v=20261213191226';
import { panel, tab, button, bars, C, fmt, num, ordinal } from './ui.js?v=20261213191226';
import { CAR_FRAMES } from './sprites.js?v=20261213191226';
import { unlocked, nextUnlock, trackOpen } from './save.js?v=20261213191226';

const dim = (ctx, a = 0.55) => { ctx.fillStyle = `rgba(8,10,30,${a})`; ctx.fillRect(0, 0, W, H); };
const blink = (t, rate = 1.6) => Math.floor(t * rate * 2) % 2 === 0;
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + '.' : s);

// the key legend along the bottom, on a dark band so it reads over the road and the car
function legend(ctx, s) {
  ctx.fillStyle = 'rgba(8,10,30,0.72)';
  ctx.fillRect(0, H - 17, W, 15);
  text(ctx, s, W / 2, H - 13, { color: C.ink, align: 'center' });
}

export function drawTitle(ctx, g, ui) {
  dim(ctx, 0.25);
  title(ctx, 'SUNSET', W / 2, 34, 5);
  title(ctx, 'APEX', W / 2, 76, 7, { colors: ['#fff3a8', '#ffd23f', '#ff7a3a', '#e0306a'] });
  panel(ctx, W / 2 - 96, 138, 192, 18, { cut: 4 });
  text(ctx, 'A TIME TRIAL AGAINST GHOSTS', W / 2, 144, { color: C.cyan, align: 'center' });
  if (blink(g.t)) text(ctx, g.touch ? 'TAP TO START' : 'PRESS ENTER', W / 2, 172, { color: C.ink, scale: 2, align: 'center', shadow: C.shadow });
  if (g.touch && innerHeight > innerWidth) text(ctx, 'TURN YOUR PHONE SIDEWAYS FOR A BIGGER ROAD', W / 2, 196, { color: C.gold, align: 'center', shadow: C.shadow });
  legend(ctx, g.touch ? 'LEFT SIDE STEERS. BRAKE AND DRIFT ON THE RIGHT.' : 'ARROWS DRIVE    SPACE DRIFTS    M SOUND    ESC PAUSES');
  ui.buttons.push({ x: 0, y: 0, w: W, h: H, action: g.actions.toGarage });
}

export function drawGarage(ctx, g, ui) {
  const { save } = g;
  const car = CARS[g.carIndex];
  const open = unlocked(save, car);
  dim(ctx, 0.2);

  panel(ctx, 4, 4, 140, 26);
  title(ctx, 'SELECT CAR', 74, 10, 2, { align: 'center' });

  const next = nextUnlock(save);
  panel(ctx, W - 236, 4, 232, 18);
  text(ctx, 'POINTS', W - 228, 10, { color: C.ink });
  text(ctx, num(save.points), W - 186, 10, { color: C.gold });
  text(ctx, next ? `NEXT UNLOCK ${num(next.cost)} PTS` : 'EVERY CAR UNLOCKED', W - 10, 10, { color: next ? C.ink : C.green, align: 'right' });

  // the garage list
  panel(ctx, 4, 40, 130, 190);
  tab(ctx, 'GARAGE', 69, 40);
  CARS.forEach((c, i) => {
    const y = 50 + i * 44;
    const sel = i === g.carIndex;
    const have = unlocked(save, c);
    panel(ctx, 9, y, 120, 40, { edge: sel ? C.gold : '#2a4a8a', fill: sel ? 'rgba(60,40,20,0.9)' : 'rgba(20,30,70,0.9)', cut: 4 });
    text(ctx, c.name, 14, y + 5, { color: have ? C.ink : C.dim });
    ctx.globalAlpha = have ? 1 : 0.45;
    ctx.drawImage(CAR_FRAMES[c.id][2], 14, y + 15, 40, 22);
    ctx.globalAlpha = 1;
    const status = save.car === c.id ? 'SELECTED' : have ? 'UNLOCKED' : `${num(c.cost)} PTS`;
    text(ctx, status, 124, y + 27, { color: save.car === c.id ? C.gold : have ? C.green : C.dim, align: 'right' });
    if (!have) text(ctx, 'LOCKED', 124, y + 17, { color: C.red, align: 'right' });
    ui.buttons.push({ x: 9, y, w: 120, h: 40, action: () => g.actions.pickCar(i) });
  });

  // the car itself, big
  const img = CAR_FRAMES[car.id][2];
  ctx.globalAlpha = open ? 1 : 0.5;
  ctx.drawImage(img, W / 2 - 92 + 18, H - 100 - 12, 160, 88);
  ctx.globalAlpha = 1;
  if (!open) { panel(ctx, W / 2 - 50 + 18, H - 74, 100, 16, { edge: C.red, cut: 3 }); text(ctx, `${num(car.cost)} PTS`, W / 2 + 18, H - 69, { color: C.gold, align: 'center' }); }

  // its sheet
  const sx = W - 134;
  panel(ctx, sx, 40, 130, 110);
  text(ctx, car.name, sx + 65, 47, { color: C.gold, align: 'center' });
  text(ctx, `CLASS: ${car.cls}`, sx + 65, 58, { color: C.dim, align: 'center' });
  [['SPEED', car.stats.speed], ['ACCEL', car.stats.accel], ['GRIP', car.stats.grip], ['DRIFT', car.stats.drift]].forEach(([k, v], i) => {
    text(ctx, k, sx + 7, 71 + i * 11, { color: C.ink });
    bars(ctx, sx + 42, 71 + i * 11, v, { w: 6, h: 7 });
  });
  ctx.fillStyle = '#2a4a8a';
  ctx.fillRect(sx + 6, 116, 118, 1);
  text(ctx, `TOP ${kmh(car.top)} KM/H`, sx + 65, 122, { color: C.ink, align: 'center' });
  text(ctx, car.engine, sx + 65, 134, { color: C.dim, align: 'center' });

  // track and ghost
  const tid = g.trackIds[g.trackIndex];
  const topen = trackOpen(save, tid);
  panel(ctx, sx, 154, 130, 44);
  text(ctx, `TRACK ${TRACKS[tid].number}`, sx + 65, 159, { color: C.dim, align: 'center' });
  text(ctx, '<', sx + 7, 170, { color: C.gold });
  text(ctx, '>', sx + 118, 170, { color: C.gold });
  text(ctx, TRACKS[tid].name, sx + 65, 170, { color: topen ? C.ink : C.dim, align: 'center' });
  text(ctx, topen ? clip(g.ghostLine(), 20) : 'FINISH TRACK 1 FIRST', sx + 65, 184, { color: topen ? C.cyan : C.red, align: 'center' });
  ui.buttons.push({ x: sx, y: 162, w: 30, h: 20, action: () => g.actions.pickTrack(-1) });
  ui.buttons.push({ x: sx + 100, y: 162, w: 30, h: 20, action: () => g.actions.pickTrack(1) });

  const can = open && topen;
  button(ctx, ui, sx, 204, 130, 30, can ? 'RACE!' : 'LOCKED', { color: 'gold', scale: 2, action: g.actions.race, disabled: !can, sub: null });

  legend(ctx, g.touch ? 'TAP A CAR, THEN RACE' : 'UP DOWN CAR    LEFT RIGHT TRACK    ENTER RACE    I INITIALS');
  soundTag(ctx, g, ui, 148, 4);
}

export function soundTag(ctx, g, ui, x = 4, y = H - 18) {
  const label = g.save.sound ? 'SOUND ON' : 'SOUND OFF';
  const w = label.length * 6 + 8;
  panel(ctx, x, y, w, 14, { cut: 3, edge: g.save.sound ? C.green : '#2a4a8a' });
  text(ctx, label, x + w / 2, y + 4, { color: g.save.sound ? C.green : C.dim, align: 'center' });
  ui.buttons.push({ x, y, w, h: 14, action: g.actions.toggleSound });
}

export function drawCountdown(ctx, g) {
  const n = Math.ceil(g.countdown);
  if (n > 0) title(ctx, String(n), W / 2, 70, 7);
}

export function drawGo(ctx, g) {
  if (g.goT > 0) title(ctx, 'GO!', W / 2, 70, 7, { colors: ['#e9fff0', '#8fef6a', '#2fae5a', '#1f7d3e'] });
}

export function drawRunup(ctx) {
  panel(ctx, W / 2 - 124, 150, 248, 16, { cut: 3 });
  text(ctx, 'ROLLING START: CLOCK STARTS AT THE LINE', W / 2, 155, { color: C.cyan, align: 'center' });
}

export function drawFinish(ctx) {
  title(ctx, 'FINISH', W / 2, 80, 6);
}

export function drawPause(ctx, g, ui) {
  dim(ctx, 0.6);
  panel(ctx, W / 2 - 80, 50, 160, 160);
  title(ctx, 'PAUSED', W / 2, 62, 3);
  button(ctx, ui, W / 2 - 60, 100, 120, 26, 'RESUME', { color: 'green', action: g.actions.resume });
  button(ctx, ui, W / 2 - 60, 134, 120, 26, 'RESTART', { color: 'red', action: g.actions.retry });
  button(ctx, ui, W / 2 - 60, 168, 120, 26, 'GARAGE', { color: 'blue', action: g.actions.toGarage });
  legend(ctx, 'ESC RESUME    R RESTART    G GARAGE');
}

export function drawInitials(ctx, g, ui) {
  dim(ctx, 0.6);
  const s = g.initials;
  panel(ctx, W / 2 - 130, 22, 260, 222);
  if (s.mode === 'edit') {
    title(ctx, 'YOUR INITIALS', W / 2, 32, 2);
    text(ctx, 'USED FOR EVERY LAP YOU PUT ON THE BOARD', W / 2, 54, { color: C.dim, align: 'center' });
  } else {
    title(ctx, 'NEW BEST LAP', W / 2, 32, 2);
    text(ctx, fmt(g.result.best.ms), W / 2, 52, { color: C.ink, scale: 2, align: 'center' });
    text(ctx, 'PUT IT ON THE GLOBAL BOARD?', W / 2, 70, { color: C.cyan, align: 'center' });
  }
  for (let i = 0; i < 3; i++) {
    const cx = W / 2 - 40 + i * 40;
    const cur = i === s.pos;
    panel(ctx, cx - 15, 98, 30, 40, { edge: cur ? C.gold : '#2a4a8a', cut: 4 });
    text(ctx, s.letters[i], cx, 106, { color: cur ? C.gold : C.ink, scale: 4, align: 'center' });
    if (cur && blink(g.t, 2)) { ctx.fillStyle = C.gold; ctx.fillRect(cx - 10, 134, 20, 2); }
    button(ctx, ui, cx - 12, 82, 24, 13, '^', { color: 'dark', action: () => g.actions.letter(i, 1) });
    button(ctx, ui, cx - 12, 141, 24, 13, 'V', { color: 'dark', action: () => g.actions.letter(i, -1) });
  }
  if (s.msg) text(ctx, clip(s.msg, 40), W / 2, 162, { color: C.red, align: 'center' });
  button(ctx, ui, W / 2 - 104, 176, 100, 26, s.mode === 'edit' ? 'SAVE' : 'SEND', { color: 'green', action: g.actions.sendInitials });
  button(ctx, ui, W / 2 + 4, 176, 100, 26, s.mode === 'edit' ? 'CANCEL' : 'SKIP', { color: 'dark', action: g.actions.skipInitials });
  text(ctx, 'THE BOARD KEEPS THESE LETTERS, YOUR CAR,', W / 2, 212, { color: C.dim, align: 'center' });
  text(ctx, 'THE TIME AND THE LAP PATH. NOTHING ELSE.', W / 2, 222, { color: C.dim, align: 'center' });
  legend(ctx, g.touch ? 'TAP THE ARROWS' : 'TYPE A TO Z    ENTER SENDS    ESC SKIPS');
}

export function drawResults(ctx, g, ui) {
  dim(ctx, 0.45);
  const r = g.result;
  const tdef = TRACKS[r.track];

  panel(ctx, W / 2 - 120, 4, 240, 34, { edge: C.gold });
  title(ctx, 'RACE COMPLETE', W / 2, 9, 2);
  text(ctx, `${tdef.name}   TRACK ${tdef.number}`, W / 2, 27, { color: C.cyan, align: 'center' });

  // left: this race
  const lx = 6, ly = 50, lw = 226;
  panel(ctx, lx, ly, lw, 150);
  tab(ctx, 'RACE RESULTS', lx + lw / 2, ly);
  text(ctx, 'BEST LAP', lx + 10, ly + 13, { color: C.ink });
  text(ctx, fmt(r.best.ms), lx + lw - 10, ly + 10, { color: C.gold, scale: 2, align: 'right' });
  let y = ly + 30;
  if (r.newBest) {
    panel(ctx, lx + 10, y - 2, 64, 12, { edge: C.gold, fill: 'rgba(90,50,10,0.95)', cut: 3 });
    text(ctx, 'NEW BEST!', lx + 42, y + 1, { color: C.gold, align: 'center' });
  }
  y += 16;
  const row = (k, v, color = C.ink) => { text(ctx, k, lx + 10, y, { color: C.dim }); text(ctx, v, lx + lw - 10, y, { color, align: 'right' }); y += 11; };
  row('LAPS', r.laps.map((l) => fmt(l.ms).slice(3)).join('  '));
  if (r.ghost) row(`VS GHOST ${r.ghost.label}`, `${r.ghostGap < 0 ? '-' : r.ghostGap > 0 ? '+' : ''}${Math.abs(r.ghostGap / 1000).toFixed(2)}S`, r.ghostGap < 0 ? C.green : r.ghostGap > 0 ? C.red : C.ink);
  row('PREVIOUS BEST', fmt(r.prevBest));
  row('GLOBAL BOARD', boardLine(r), r.board.status === 'kept' ? C.gold : C.ink);
  y += 3;
  row(`EARNED +${r.points.reduce((a, p) => a + p[1], 0)}`, r.points.map((p) => p[0]).join(' '), C.gold);
  // progress to the next car
  const next = nextUnlock(g.save);
  const by = ly + 120;
  text(ctx, 'POINTS', lx + 10, by, { color: C.ink });
  text(ctx, next ? `${num(g.save.points)} / ${num(next.cost)}` : num(g.save.points), lx + 54, by, { color: C.gold });
  ctx.fillStyle = '#0a0d24';
  ctx.fillRect(lx + 10, by + 10, lw - 20, 6);
  ctx.fillStyle = C.gold;
  ctx.fillRect(lx + 10, by + 10, Math.round((lw - 20) * (next ? Math.min(1, g.save.points / next.cost) : 1)), 6);
  text(ctx, r.unlocked.length ? `UNLOCKED: ${r.unlocked.join(', ')}!` : next ? `NEXT UNLOCK: ${next.name}` : 'EVERY CAR UNLOCKED', lx + 10, by + 19, { color: r.unlocked.length ? C.green : C.dim });

  // right: the board
  const rx = 242, rw = 232;
  panel(ctx, rx, ly, rw, 150);
  tab(ctx, 'TOP GHOSTS   GLOBAL', rx + rw / 2, ly);
  const b = g.boards[r.track];
  if (!b || b.status === 'loading' && !(b.laps || []).length) {
    text(ctx, 'ASKING THE BOARD...', rx + rw / 2, ly + 60, { color: C.dim, align: 'center' });
  } else if (b.status === 'offline' && !(b.laps || []).length) {
    text(ctx, 'THE BOARD IS OFFLINE', rx + rw / 2, ly + 55, { color: C.dim, align: 'center' });
    text(ctx, 'YOUR GHOST IS SAVED HERE', rx + rw / 2, ly + 67, { color: C.dim, align: 'center' });
  } else if (!b.laps.length) {
    text(ctx, 'NO LAPS YET.', rx + rw / 2, ly + 55, { color: C.ink, align: 'center' });
    text(ctx, 'THE FIRST ONE COULD BE YOURS.', rx + rw / 2, ly + 67, { color: C.dim, align: 'center' });
  } else {
    text(ctx, 'NAME', rx + 26, ly + 11, { color: C.dim });
    text(ctx, 'TIME', rx + 150, ly + 11, { color: C.dim, align: 'right' });
    b.laps.slice(0, 6).forEach((e, i) => {
      const yy = ly + 22 + i * 20;
      const mine = r.board.id === e.id;
      panel(ctx, rx + 6, yy, rw - 12, 18, { edge: mine ? C.gold : '#2a4a8a', fill: mine ? 'rgba(90,50,10,0.9)' : 'rgba(20,30,70,0.9)', cut: 3 });
      text(ctx, `${e.rank}.`, rx + 22, yy + 6, { color: i === 0 ? C.gold : C.ink, align: 'right' });
      text(ctx, e.initials + (mine ? ' (YOU)' : ''), rx + 26, yy + 6, { color: mine ? C.gold : C.ink });
      if (CAR_FRAMES[e.car]) ctx.drawImage(CAR_FRAMES[e.car][2], rx + 86, yy + 4, 20, 11);
      text(ctx, fmt(e.lap_ms), rx + 166, yy + 6, { color: C.ink, align: 'right' });
      button(ctx, ui, rx + 172, yy + 3, 50, 12, 'RACE', { color: 'blue', action: () => g.actions.raceGhost(e.id) });
    });
  }

  const bw = 140, gap = 10, bx = W / 2 - (bw * 3 + gap * 2) / 2;
  button(ctx, ui, bx, 212, bw, 28, 'RETRY', { color: 'red', scale: 2, action: g.actions.retry });
  button(ctx, ui, bx + bw + gap, 212, bw, 28, 'GARAGE', { color: 'blue', scale: 2, action: g.actions.toGarage });
  const other = g.otherTrack();
  button(ctx, ui, bx + (bw + gap) * 2, 212, bw, 28, 'NEXT TRACK', { color: 'green', scale: 2, action: g.actions.nextTrack, disabled: !other });
  legend(ctx, g.touch ? 'TAP RACE TO CHASE A GHOST' : 'ENTER GARAGE    R RETRY    N NEXT TRACK    1-6 RACE A GHOST');
}

function boardLine(r) {
  const b = r.board;
  if (b.status === 'kept') return `${ordinal(b.rank)} PLACE`;
  if (b.status === 'sending') return 'SENDING...';
  if (b.status === 'slow') return 'NOT IN THE TOP 50';
  if (b.status === 'error') return clip(b.msg.toUpperCase(), 22);
  if (b.status === 'skipped') return 'NOT SENT';
  return 'NOT A NEW BEST';
}
