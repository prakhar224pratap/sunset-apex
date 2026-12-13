// The race HUD: laps and times, the gap to the ghost, a minimap, the rev dial and points.
import { W, H, LAPS, kmh } from './config.js?v=20261213191226';
import { text } from './font.js?v=20261213191226';
import { panel, C, fmt, num } from './ui.js?v=20261213191226';
import { TOUCH } from './input.js?v=20261213191226';

// six gears for every car; revs climb through each
export function gearbox(car, speed) {
  const pct = speed / car.top;
  if (pct < 0.02) return { gear: 1, rpm: 1 };
  const gear = Math.min(6, Math.max(1, Math.ceil(pct * 6)));
  const within = pct * 6 - (gear - 1);
  return { gear, rpm: 2.6 + within * 5 };
}

export function drawHud(ctx, h) {
  // top-left: lap and times
  panel(ctx, 4, 4, 112, 42);
  text(ctx, 'LAP', 10, 10, { color: C.gold });
  text(ctx, `${Math.min(h.lap, LAPS)}/${LAPS}`, 34, 10, { color: C.ink });
  text(ctx, 'TIME', 10, 21, { color: C.gold });
  text(ctx, fmt(h.lapTime * 1000), 40, 21, { color: C.ink });
  text(ctx, 'BEST', 10, 32, { color: C.gold });
  text(ctx, fmt(h.best), 40, 32, { color: C.ink });

  // top-centre: the gap to the ghost
  if (h.ghost) {
    panel(ctx, W / 2 - 62, 4, 124, 20);
    text(ctx, 'VS', W / 2 - 54, 11, { color: C.ink });
    text(ctx, h.ghost.label, W / 2 - 36, 11, { color: C.cyan });
    if (h.gap != null) {
      const ahead = h.gap < 0;
      const s = `${ahead ? '-' : '+'}${Math.abs(h.gap).toFixed(2)}S`;
      text(ctx, s, W / 2 + 56, 11, { color: ahead ? C.green : C.red, align: 'right' });
    }
  }

  // top-right: the track from above
  minimap(ctx, h, W - 84, 4, 80, 58);

  // rev dial, speed and gear: bottom-left, or under the lap panel when the left thumb is there
  if (h.touch) dial(ctx, h, 4, 50); else dial(ctx, h, 6, H - 66);

  // bottom-right: points, unless the touch buttons are there
  if (!h.touch) {
    panel(ctx, W - 150, H - 28, 146, 24);
    text(ctx, 'POINTS', W - 144, H - 23, { color: C.ink });
    text(ctx, num(h.points) + (h.next ? ` / ${num(h.next.cost)}` : ''), W - 100, H - 23, { color: C.gold });
    text(ctx, h.next ? `NEXT: ${h.next.name}` : 'ALL CARS UNLOCKED', W - 144, H - 13, { color: h.next ? C.dim : C.green });
  } else {
    touchButtons(ctx, h);
  }
}

function minimap(ctx, h, x, y, w, hh) {
  panel(ctx, x, y, w, hh);
  const pts = h.track.map;
  const pad = 7;
  const size = Math.min(w, hh) - pad * 2;
  const ox = x + (w - size) / 2, oy = y + (hh - size) / 2;
  const P = (p) => [ox + p[0] * size, oy + p[1] * size];
  ctx.strokeStyle = h.track.theme === 'neon' ? '#ff3fa4' : '#ff9f1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  pts.forEach((p, i) => { const [px, py] = P(p); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.closePath();
  ctx.stroke();
  ctx.lineWidth = 1;
  const at = (z) => P(pts[Math.min(pts.length - 1, Math.floor((z / h.track.length) * pts.length))]);
  const dot = ([px, py], c) => { ctx.fillStyle = '#0a0d24'; ctx.fillRect(Math.round(px) - 2, Math.round(py) - 2, 5, 5); ctx.fillStyle = c; ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3); };
  dot(P(pts[0]), C.ink);
  if (h.ghostZ != null) dot(at(h.ghostZ), C.cyan);
  dot(at(h.z), C.red);
}

function dial(ctx, h, x, y) {
  const { gear, rpm } = gearbox(h.car, h.speed);
  panel(ctx, x, y, 92, 62);
  const cx = x + 32, cy = y + 34, r = 24;
  const ang = (v) => Math.PI * (0.75 + (v / 8) * 1.5);
  ctx.fillStyle = '#0a0d24';
  ctx.beginPath();
  ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a6890'; // a bezel, so the dial stands off the panel
  ctx.stroke();
  ctx.strokeStyle = C.red; // the red line, 7 to 8
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, ang(7), ang(8));
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let v = 0; v <= 8; v++) {
    const a = ang(v);
    const red = v >= 7;
    ctx.fillStyle = red ? C.red : C.ink;
    ctx.fillRect(Math.round(cx + Math.cos(a) * (r - 2)), Math.round(cy + Math.sin(a) * (r - 2)), 2, 2);
    if (v % 2 === 0) text(ctx, String(v), cx + Math.cos(a) * (r - 10) - 2, cy + Math.sin(a) * (r - 10) - 3, { color: red ? C.red : C.dim });
  }
  // needle
  const a = ang(Math.min(8, rpm));
  ctx.strokeStyle = C.red;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = C.gold;
  ctx.fillRect(cx - 2, cy - 2, 4, 4);
  // speed and gear
  ctx.fillStyle = '#0a0d24';
  ctx.fillRect(x + 6, y + 48, 50, 11);
  text(ctx, String(kmh(h.speed)).padStart(3, ' '), x + 8, y + 50, { color: C.cyan });
  text(ctx, 'KM/H', x + 30, y + 50, { color: C.dim });
  text(ctx, 'GEAR', x + 63, y + 12, { color: C.dim });
  ctx.fillStyle = '#0a0d24';
  ctx.fillRect(x + 64, y + 22, 22, 22);
  text(ctx, String(gear), x + 75, y + 26, { color: C.gold, scale: 2, align: 'center' });
}

function touchButtons(ctx, h) {
  const held = h.held || {};
  const btn = (r, label, on) => {
    ctx.globalAlpha = on ? 0.85 : 0.45;
    panel(ctx, r.x, r.y, r.w, r.h, { cut: 6 });
    ctx.globalAlpha = 1;
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 - 3, { color: on ? C.gold : C.ink, align: 'center' });
  };
  btn(TOUCH.brake, 'BRAKE', held.down);
  btn(TOUCH.drift, 'DRIFT', held.drift);
  // the steering pad: one cue in each quarter the left thumb uses
  const pad = (r, label, on) => {
    ctx.globalAlpha = on ? 0.8 : 0.35;
    panel(ctx, r.x + r.w / 2 - 26, H - 64, 52, 56, { cut: 6 });
    ctx.globalAlpha = 1;
    text(ctx, label, r.x + r.w / 2, H - 42, { color: on ? C.gold : C.ink, scale: 2, align: 'center' });
  };
  pad(TOUCH.left, '<', held.left);
  pad(TOUCH.right, '>', held.right);
  ctx.globalAlpha = 0.5;
  panel(ctx, TOUCH.pause.x, TOUCH.pause.y, TOUCH.pause.w, TOUCH.pause.h, { cut: 3 });
  ctx.globalAlpha = 1;
  text(ctx, 'II', TOUCH.pause.x + 12, TOUCH.pause.y + 6, { align: 'center' });
}
