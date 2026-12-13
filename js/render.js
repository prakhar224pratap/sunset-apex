// Draws one frame of the road: sky, two parallax layers, the road segment by segment from
// near to far, then props and cars from far to near, then the player's car and its smoke.
import { W, H, SEG_LEN, ROAD_W, CAM_H, CAM_D, PLAYER_Z, DRAW_DIST } from './config.js?v=20261213191226';
import { SPRITES, CAR_FRAMES, GHOST_FRAMES, CAR_WW, CAR_W, CAR_H, makeSprites } from './sprites.js?v=20261213191226';
import { segmentAt } from './track.js?v=20261213191226';
import { text } from './font.js?v=20261213191226';

export const THEMES = {
  sunset: {
    sky: ['#2b1650', '#4a1f66', '#7a2a78', '#b23f7c', '#e0607a', '#f58a6a', '#ffb877', '#ffd99a'],
    sun: ['#fff3a8', '#ffd23f', '#ff9f1c', '#f2542d'],
    far: '#6a3a7a', farHi: '#8a4f8c',
    near: '#2a6f8a', nearHi: '#7fd0e0',
    fog: '#ffb877',
    ground: ['#e8c07a', '#ddb16a'],
    rumble: ['#d8352a', '#f4f1e8'],
    road: ['#5e5a68', '#504c5a'],
    lane: '#f4f1e8',
    accent: '#ffd23f',
  },
  neon: {
    sky: ['#05051a', '#0a0a26', '#130f36', '#1e1446', '#2c1a56', '#43206a', '#64287a', '#8a3486'],
    sun: null,
    far: '#1a1440', farHi: '#ff3fa4',
    near: '#0e1030', nearHi: '#ffd23f',
    fog: '#43206a',
    ground: ['#151a32', '#11152a'],
    rumble: ['#ff3fa4', '#f4f1e8'],
    road: ['#2e2d40', '#242335'],
    lane: '#7ff6ff',
    accent: '#7ff6ff',
  },
};

const HORIZON = Math.round(H * 0.5);

function canvas(w, h) {
  return Object.assign(document.createElement('canvas'), { width: w, height: h });
}

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// the sky and the two layers that slide past it, built once per theme; layers are twice
// the screen wide so they wrap
function backdrop(name) {
  const t = THEMES[name];
  const r = rng(name === 'sunset' ? 3 : 5);
  const sky = canvas(W, HORIZON + 40);
  let g = sky.getContext('2d');
  const band = Math.ceil(sky.height / t.sky.length);
  t.sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * band, W, band); });
  if (t.sun) {
    // a striped sun sinking into the sea
    const cx = W / 2, cy = HORIZON - 24, rad = 44;
    for (let y = -rad; y < 8; y++) {
      const half = Math.sqrt(Math.max(0, rad * rad - y * y));
      const k = (y + rad) / (rad + 8);
      if (y > -10 && (y + 40) % 7 < 2 + k * 3) continue;
      g.fillStyle = t.sun[Math.min(t.sun.length - 1, Math.floor(k * t.sun.length))];
      g.fillRect(Math.round(cx - half), cy + y, Math.round(half * 2), 1);
    }
    for (let i = 0; i < 5; i++) { // a few clouds
      const x = r() * W, y = 18 + r() * 50, w = 24 + r() * 40;
      g.fillStyle = 'rgba(255,190,170,0.55)';
      g.fillRect(x, y, w, 3);
      g.fillRect(x + 6, y - 2, w * 0.5, 2);
      g.fillStyle = 'rgba(255,230,200,0.5)';
      g.fillRect(x + 4, y - 1, w * 0.4, 1);
    }
  } else {
    for (let i = 0; i < 70; i++) {
      g.fillStyle = r() < 0.2 ? '#7ff6ff' : '#e9e4ff';
      g.fillRect(Math.floor(r() * W), Math.floor(r() * (HORIZON - 20)), 1, 1);
    }
    g.fillStyle = '#e9e4ff'; // a thin moon
    for (let y = -8; y <= 8; y++) {
      const half = Math.sqrt(64 - y * y);
      g.fillRect(Math.round(380 - half), 40 + y, Math.round(half * 0.8), 1);
    }
  }

  // far layer: hills on the coast, or a city skyline at night
  const far = canvas(W * 2, 70);
  g = far.getContext('2d');
  if (name === 'sunset') {
    let y = 52;
    for (let x = 0; x < far.width; x++) {
      y += (r() - 0.5) * 3 + Math.sin(x / 60) * 0.6;
      y = Math.max(38, Math.min(64, y));
      const yy = x > far.width - 60 ? y + ((52 - y) * (x - (far.width - 60))) / 60 : y;
      g.fillStyle = t.far;
      g.fillRect(x, Math.round(yy), 1, 70);
      g.fillStyle = t.farHi;
      g.fillRect(x, Math.round(yy), 1, 1);
    }
  } else {
    let x = 0;
    while (x < far.width) {
      const w = 10 + Math.floor(r() * 18), h = 14 + Math.floor(r() * 50);
      g.fillStyle = t.far;
      g.fillRect(x, 70 - h, w, h);
      for (let wy = 70 - h + 3; wy < 66; wy += 4) {
        for (let wx = x + 2; wx < x + w - 2; wx += 3) {
          if (r() < 0.35) { g.fillStyle = r() < 0.15 ? '#ff7fd0' : '#ffe08a'; g.fillRect(wx, wy, 1, 2); }
        }
      }
      if (r() < 0.15) { g.fillStyle = t.farHi; g.fillRect(x + w / 2, 70 - h - 6, 1, 6); }
      x += w + Math.floor(r() * 3);
    }
  }

  // near layer: the sea with glints, or the bay and a lit bridge
  const near = canvas(W * 2, 24);
  g = near.getContext('2d');
  g.fillStyle = t.near;
  g.fillRect(0, 0, near.width, 24);
  for (let i = 0; i < 160; i++) {
    g.fillStyle = r() < 0.5 ? t.nearHi : 'rgba(255,255,255,0.35)';
    g.fillRect(Math.floor(r() * near.width), Math.floor(r() * 22), 2 + Math.floor(r() * 6), 1);
  }
  if (name === 'neon') {
    g.fillStyle = '#2a2050';
    g.fillRect(0, 2, near.width, 2);
    for (let x = 0; x < near.width; x += 8) { g.fillStyle = '#ffd23f'; g.fillRect(x, 1, 1, 1); }
  }
  return { sky, far, near };
}

const lerp = (a, b, t) => a + (b - a) * t;

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.backs = {};
    this.farX = 0;
    this.nearX = 0;
    this.lastZ = null;
    this.particles = [];
    this.time = 0;
    this.slide = 0; // how far the car's rear steps out in a drift, in pixels
    this.tilt = 0;
    makeSprites();
  }

  setTrack(track) {
    if (this.track === track) return;
    this.track = track;
    for (const s of track.segs) {
      s.p1.world.y = s.y1;
      s.p1.world.z = s.index * SEG_LEN;
      s.p2.world.y = s.y2;
      s.p2.world.z = (s.index + 1) * SEG_LEN;
    }
    this.theme = THEMES[track.theme];
    this.back = this.backs[track.theme] ||= backdrop(track.theme);
    this.lastZ = null;
    this.particles = [];
  }

  // v: { z, x, speed, steer, drifting, offroad, car, ghost: {z, x, steer, car, label} | null, carScale }
  draw(v, dt) {
    const { ctx, track, theme } = this;
    const len = track.length;
    this.time += dt;
    const pos = (v.z - PLAYER_Z + len) % len;
    const base = track.segs[Math.floor(pos / SEG_LEN) % track.segs.length];
    const basePct = (pos % SEG_LEN) / SEG_LEN;
    const pseg = segmentAt(track, v.z);
    const playerY = lerp(pseg.y1, pseg.y2, (v.z % SEG_LEN) / SEG_LEN);

    // parallax follows the bends
    if (this.lastZ !== null) {
      let dz = v.z - this.lastZ;
      if (dz < -len / 2) dz += len;
      this.farX = (this.farX + (pseg.curve * dz) / SEG_LEN * 0.0016) % 1;
      this.nearX = (this.nearX + (pseg.curve * dz) / SEG_LEN * 0.0032) % 1;
    }
    this.lastZ = v.z;

    // sky and layers; they ride up and down a little with the hills
    const lift = Math.max(-14, Math.min(14, Math.round(playerY / 900)));
    ctx.drawImage(this.back.sky, 0, lift);
    ctx.fillStyle = theme.sky[0];
    if (lift > 0) ctx.fillRect(0, 0, W, lift);
    const wrap = (img, f, y) => {
      const off = -Math.round((((f % 1) + 1) % 1) * img.width);
      ctx.drawImage(img, off, y);
      ctx.drawImage(img, off + img.width, y);
    };
    wrap(this.back.far, this.farX, HORIZON - 84 + lift);
    wrap(this.back.near, this.nearX, HORIZON - 20 + lift);
    ctx.fillStyle = theme.near;
    ctx.fillRect(0, HORIZON + 4 + lift, W, H);

    // the road, near to far; maxy clips what hills hide
    let maxy = H;
    let x = 0, dx = -(base.curve * basePct);
    const camY = playerY + CAM_H;
    const camX = v.x * ROAD_W;
    const drawn = [];
    for (let n = 0; n < DRAW_DIST; n++) {
      const seg = track.segs[(base.index + n) % track.segs.length];
      const looped = seg.index < base.index;
      const camZ = pos - (looped ? len : 0);
      project(seg.p1, camX - x, camY, camZ);
      project(seg.p2, camX - x - dx, camY, camZ);
      x += dx;
      dx += seg.curve;
      seg.clip = maxy;
      if (seg.p1.camera.z <= CAM_D || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
      this.segment(seg, n / DRAW_DIST);
      maxy = seg.p2.screen.y; // the top of what is drawn: farther road must rise above it
      drawn.push(seg);
    }

    // props and the ghost, far to near
    const gseg = v.ghost ? segmentAt(track, v.ghost.z) : null;
    for (let n = DRAW_DIST - 1; n > 0; n--) {
      const seg = track.segs[(base.index + n) % track.segs.length];
      if (seg.p1.camera.z <= CAM_D) continue;
      for (const sp of seg.sprites) {
        const s = SPRITES[sp.id];
        const scale = seg.p1.screen.scale;
        const sx = seg.p1.screen.x + (scale * sp.offset * ROAD_W * W) / 2;
        this.sprite(s.img, s.ww, scale, sx, seg.p1.screen.y, sp.offset < 0 ? -1 : 0, -1, seg.clip);
      }
      if (seg.index === 2) this.banner(seg);
      if (gseg === seg) this.ghost(v.ghost, seg);
    }

    if (v.hideCar) return;
    // the player
    const pw = (CAR_WW * (1 / CAM_H) * W) / 2 * (v.carScale || 1);
    const ph = (pw / CAR_W) * CAR_H;
    const bounce = v.speed > 100 ? Math.round(Math.sin(this.time * 31) * (v.offroad ? 1.5 : 0.5)) : 0;
    const frame = Math.max(0, Math.min(4, (v.steer || 0) * (v.drifting ? 2 : 1) + 2));
    const py = H - ph + bounce - 2;
    // in a drift the rear steps out to the outside of the bend and the body rolls onto it
    const ease = Math.min(1, dt * 9);
    this.slide += ((v.drifting ? -(v.steer || 0) * 8 : 0) - this.slide) * ease;
    this.tilt += ((v.drifting ? -(v.steer || 0) * 0.045 : 0) - this.tilt) * ease;
    ctx.save();
    ctx.translate(Math.round(W / 2 + this.slide), Math.round(py + ph));
    ctx.rotate(this.tilt);
    ctx.drawImage(CAR_FRAMES[v.car][frame], Math.round(-pw / 2), Math.round(-ph), Math.round(pw), Math.round(ph));
    ctx.restore();
    this.smoke(v, pw, dt);
  }

  segment(seg, far) {
    const { ctx, theme } = this;
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    const alt = Math.floor(seg.index / 3) % 2;
    ctx.fillStyle = theme.ground[alt];
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    const r1 = p1.w / 6, r2 = p2.w / 6;
    poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, theme.rumble[alt]);
    poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, theme.rumble[alt]);
    poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, theme.road[alt]);
    // a continuous white line just inside each kerb
    for (const side of [-1, 1]) {
      const a1 = p1.x + side * p1.w * 0.955, b1 = p1.x + side * p1.w * 0.975;
      const a2 = p2.x + side * p2.w * 0.955, b2 = p2.x + side * p2.w * 0.975;
      poly(ctx, a1, p1.y, b1, p1.y, b2, p2.y, a2, p2.y, '#ece8dc');
    }
    if (seg.index < 3) { // the start line, chequered
      const n = 16;
      for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n;
        poly(ctx, lerp(p1.x - p1.w, p1.x + p1.w, a), p1.y, lerp(p1.x - p1.w, p1.x + p1.w, b), p1.y,
          lerp(p2.x - p2.w, p2.x + p2.w, b), p2.y, lerp(p2.x - p2.w, p2.x + p2.w, a), p2.y, (i + seg.index) % 2 ? '#f4f1e8' : '#1d1b26');
      }
    } else if (!alt) {
      const l1 = p1.w / 40, l2 = p2.w / 40;
      for (const lane of [-1 / 3, 1 / 3]) {
        const x1 = p1.x + p1.w * lane * 2, x2 = p2.x + p2.w * lane * 2;
        poly(ctx, x1 - l1, p1.y, x1 + l1, p1.y, x2 + l2, p2.y, x2 - l2, p2.y, theme.lane);
      }
    }
    // haze toward the horizon
    const fog = Math.pow(far, 2.2);
    if (fog > 0.02) {
      ctx.globalAlpha = Math.min(0.85, fog);
      ctx.fillStyle = theme.fog;
      ctx.fillRect(0, p2.y, W, p1.y - p2.y);
      ctx.globalAlpha = 1;
    }
  }

  // ax: -1 anchors the right edge at x, 0 the left; ay: -1 anchors the bottom
  sprite(img, ww, scale, x, y, ax, ay, clip) {
    const w = (ww * scale * W) / 2;
    const h = (w / img.width) * img.height;
    if (w < 1 || w > W * 3) return;
    const dx = x + w * ax, dy = y + h * ay;
    const hidden = clip ? Math.max(0, dy + h - clip) : 0;
    if (hidden >= h) return;
    this.ctx.drawImage(img, 0, 0, img.width, img.height - (img.height * hidden) / h, Math.round(dx), Math.round(dy), Math.round(w), Math.round(h - hidden));
  }

  banner(seg) {
    const { ctx } = this;
    const p = seg.p1.screen;
    const postH = (SPRITES.startLeft.ww * p.scale * W) / 2 / 12 * 120;
    const left = p.x - p.w * 1.15, right = p.x + p.w * 1.15;
    const top = p.y - postH, h = Math.max(2, postH * 0.16);
    if (top + h > seg.clip || right - left < 8) return;
    const cell = Math.max(1, h / 2);
    for (let cx = left, i = 0; cx < right; cx += cell, i++) {
      ctx.fillStyle = i % 2 ? '#f4f1e8' : '#1d1b26';
      ctx.fillRect(Math.round(cx), Math.round(top), Math.ceil(cell), Math.ceil(h / 2));
      ctx.fillStyle = i % 2 ? '#1d1b26' : '#f4f1e8';
      ctx.fillRect(Math.round(cx), Math.round(top + h / 2), Math.ceil(cell), Math.ceil(h / 2));
    }
    if (h >= 14) {
      const bw = Math.min(right - left - 8, 100);
      ctx.fillStyle = '#2a1036';
      ctx.fillRect(Math.round((left + right) / 2 - bw / 2), Math.round(top + h / 2 - 6), Math.round(bw), 12);
      text(ctx, 'SUNSET APEX', (left + right) / 2, top + h / 2 - 3, { color: '#ffd23f', align: 'center' });
    }
  }

  ghost(gh, seg) {
    const pct = (gh.z % SEG_LEN) / SEG_LEN;
    const scale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
    const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + (scale * gh.x * ROAD_W * W) / 2;
    const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
    if (scale <= 0) return;
    const frame = Math.max(0, Math.min(4, (gh.steer || 0) + 2));
    const flicker = 0.75 + Math.sin(this.time * 12) * 0.1;
    this.ctx.globalAlpha = flicker;
    this.sprite(GHOST_FRAMES[gh.car][frame], CAR_WW, scale, sx, sy, -0.5, -1, seg.clip);
    this.ctx.globalAlpha = 1;
    const w = (CAR_WW * scale * W) / 2;
    if (gh.label && w > 26 && sy - (w / CAR_W) * CAR_H - 10 < seg.clip) {
      text(this.ctx, gh.label, sx, sy - (w / CAR_W) * CAR_H - 10, { color: '#7ff6ff', align: 'center', shadow: '#0a1a3a' });
    }
  }

  smoke(v, pw, dt) {
    const { ctx } = this;
    const wheels = [W / 2 + this.slide - pw * 0.36, W / 2 + this.slide + pw * 0.36];
    if (v.speed > 1500 && (v.drifting || v.offroad)) {
      for (const wx of wheels) {
        if (Math.random() < 0.7) this.particles.push({ x: wx + (Math.random() - 0.5) * 6, y: H - 6, vx: (Math.random() - 0.5) * 30 - (v.steer || 0) * 25, vy: -8 - Math.random() * 10, life: 0, max: 0.6 + Math.random() * 0.4, kind: v.offroad ? 'dust' : 'smoke' });
        if (v.drifting && Math.random() < 0.6) this.particles.push({ x: wx, y: H - 7, vx: (Math.random() - 0.5) * 140, vy: -30 - Math.random() * 60, life: 0, max: 0.25 + Math.random() * 0.2, kind: 'spark' });
      }
    }
    const keep = [];
    for (const p of this.particles) {
      p.life += dt;
      if (p.life > p.max) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'spark') p.vy += 220 * dt;
      const k = p.life / p.max;
      if (p.kind === 'spark') {
        ctx.fillStyle = k < 0.5 ? '#fff3a8' : '#ff9f1c';
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      } else {
        const s = Math.round(3 + k * 10);
        ctx.globalAlpha = (1 - k) * 0.55;
        ctx.fillStyle = p.kind === 'dust' ? '#c9a46a' : '#d8d4e4';
        ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
        ctx.globalAlpha = 1;
      }
      keep.push(p);
    }
    this.particles = keep.slice(-260);
  }
}

function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_D / p.camera.z;
  p.screen.x = W / 2 + (p.screen.scale * p.camera.x * W) / 2;
  p.screen.y = H / 2 - (p.screen.scale * p.camera.y * H) / 2;
  p.screen.w = (p.screen.scale * ROAD_W * W) / 2;
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}
