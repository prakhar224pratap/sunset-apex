// Panels and buttons in the game's arcade style: navy glass, a bright edge, cut corners.
import { text } from './font.js?v=20261213191856';

export const C = {
  ink: '#f4f1e8',
  dim: '#9aa3c7',
  gold: '#ffd23f',
  cyan: '#7ff6ff',
  edge: '#3fb8ff',
  navy: 'rgba(12,18,48,0.86)',
  red: '#ff5a4a',
  green: '#5fe08a',
  shadow: '#0a0d24',
};

export function panel(ctx, x, y, w, h, { edge = C.edge, fill = C.navy, cut = 5 } = {}) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const shape = (inset) => {
    const k = cut;
    ctx.beginPath();
    ctx.moveTo(x + k + inset, y + inset);
    ctx.lineTo(x + w - inset, y + inset);
    ctx.lineTo(x + w - inset, y + h - k - inset);
    ctx.lineTo(x + w - k - inset, y + h - inset);
    ctx.lineTo(x + inset, y + h - inset);
    ctx.lineTo(x + inset, y + k + inset);
    ctx.closePath();
  };
  shape(0);
  ctx.fillStyle = edge;
  ctx.fill();
  shape(1);
  ctx.fillStyle = C.shadow;
  ctx.fill();
  shape(2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// a header tab sitting on a panel's top edge
export function tab(ctx, label, cx, y, { color = C.gold } = {}) {
  const w = label.length * 6 + 14;
  panel(ctx, cx - w / 2, y - 6, w, 13, { cut: 3 });
  text(ctx, label, cx, y - 2, { color, align: 'center' });
}

const BUTTON = {
  red: ['#ff6a50', '#c8282a', '#6a0f18'],
  blue: ['#5fb8ff', '#2a6fe0', '#13306a'],
  green: ['#8fef6a', '#2fae5a', '#0f4a24'],
  gold: ['#fff3a8', '#ff9f1c', '#7a3a0c'],
  dark: ['#5a6890', '#26305a', '#10142e'],
};

// draws a button and returns its hit box; ui collects them for taps
export function button(ctx, ui, x, y, w, h, label, { color = 'blue', hot = false, action, scale = 1, sub = null, disabled = false } = {}) {
  const [hi, mid, lo] = BUTTON[disabled ? 'dark' : color];
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = hot ? '#fff3a8' : lo;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = lo;
  ctx.fillRect(x, y + 2, w, h - 2);
  ctx.fillStyle = mid;
  ctx.fillRect(x, y, w, h - 3);
  ctx.fillStyle = hi;
  ctx.fillRect(x + 2, y + 1, w - 4, 1);
  const ty = sub ? y + h / 2 - 4 * scale - 3 : y + (h - 3) / 2 - 3.5 * scale;
  text(ctx, label, x + w / 2, ty, { color: disabled ? C.dim : C.ink, scale, align: 'center', shadow: lo });
  if (sub) text(ctx, sub, x + w / 2, y + h - 11, { color: disabled ? C.dim : C.gold, align: 'center' });
  if (action && ui && !disabled) ui.buttons.push({ x, y, w, h, action });
}

export function bars(ctx, x, y, value, { n = 10, w = 7, h = 6, color = C.gold } = {}) {
  for (let i = 0; i < n; i++) {
    const on = i < value;
    const c = !on ? '#26305a' : i < 3 ? '#ff5a4a' : i < 6 ? '#ff9f1c' : color;
    ctx.fillStyle = c;
    ctx.fillRect(x + i * (w + 2), y, w, h);
    if (on) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x + i * (w + 2), y, w, 1); }
  }
}

export const fmt = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return '--:--.--';
  const t = Math.max(0, Math.round(ms / 10));
  const m = Math.floor(t / 6000), s = Math.floor((t % 6000) / 100), c = t % 100;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`;
};

export const num = (n) => Math.round(n).toLocaleString('en-US');

export const ordinal = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
