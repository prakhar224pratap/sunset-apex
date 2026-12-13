// Everything around the car, built in code: the road, its kerbs and verges, the land falling
// away to the sea, palms or lamps where the 2D game puts its sprites, the start gantry, signs,
// and the far backdrop (hills at sunset, a lit city at night). Colours come from the track's
// theme (THEME3D), so each track keeps the look of its 2D self.
import * as THREE from '../../vendor/three.min.js';
import { mergeGeometries, Water } from '../../vendor/three.min.js';
import { SEG_LEN } from '../config.js?v=20261213190235';
import { UNIT, HALF_W, placeOn, bounds, nearestRoad } from './world.js?v=20261213190235';

export const THEME3D = {
  sunset: {
    night: false,
    exposure: 0.72,
    sunElevation: 2.2, // degrees
    sunColor: 0xffb27a, sunIntensity: 3.2,
    hemi: [0xffc49a, 0x5a4232, 1.1],
    fog: [0xd98a76, 0.00032],
    afterglow: { horizon: 0xff9a6a, zenith: 0x3a2a5a, strength: 0.4 },
    road: 1, lane: 'rgba(236,232,220,0.92)', laneGlow: 0,
    kerb: ['#d8342c', '#eeeae0'],
    verge: 0xb0835a,
    land: { sand: 0xd9a771, wet: 0x8a6a52, scrub: 0x7d7a45, dusk: 0x6a5a3e },
    water: { color: 0x0d3a52, sun: 0xffc890 },
    board: ['#2a1a4a', '#7a2a5a', '#ffd27a', '#ff7a5a'],
  },
  neon: {
    night: true,
    exposure: 0.95,
    sunElevation: 24, // the moon
    sunColor: 0x8a9cff, sunIntensity: 0.55,
    hemi: [0x6a4aa0, 0x1a1030, 1.5],
    fog: [0x2a1446, 0.00045],
    afterglow: { horizon: 0xb0408e, zenith: 0x05051a, strength: 0.6 },
    road: 0.55, lane: 'rgba(127,246,255,1)', laneGlow: 0.8,
    kerb: ['#ff3fa4', '#e8e4f0'],
    verge: 0x1e1a30,
    land: { sand: 0x1d1c30, wet: 0x141326, scrub: 0x232038, dusk: 0x1a1830 },
    water: { color: 0x060a1c, sun: 0xff6ad0 },
    board: ['#0a0614', '#1a0a2a', '#ff3fa4', '#7ff6ff'],
  },
};

const SEG_M = SEG_LEN * UNIT;

// --- small helpers ---------------------------------------------------------------------

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// value noise, smooth enough for hills and asphalt grain
function makeNoise(seed) {
  const r = rng(seed);
  const p = new Float32Array(256 * 256).map(() => r());
  const at = (x, y) => p[((y & 255) << 8) | (x & 255)];
  const fade = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = fade(x - xi), yf = fade(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}
const noise = makeNoise(3);
const fbm = (x, y, oct = 4) => {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * noise(x * f, y * f); amp *= 0.5; f *= 2.03; }
  return v;
};

function canvasTex(w, h, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// --- textures --------------------------------------------------------------------------

// one tile of road: across the full width (u) and 16 m along it (v)
const ROAD_TILE_M = 16;
function roadTexture(T) {
  return canvasTex(512, 512, (g, w, h) => {
    const img = g.createImageData(w, h);
    const r = rng(9);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm(x / 9, y / 9, 3) * 0.55 + r() * 0.45; // grain
        const patch = fbm(x / 90 + 7, y / 90, 3); // tyre polish and patches
        let v = (96 + n * 38 - (patch > 0.55 ? 12 : 0)) * T.road;
        // the racing line is darker and smoother where cars run
        const lane = Math.abs(x / w - 0.5);
        if (lane > 0.08 && lane < 0.3) v -= 6 * T.road;
        const i = (y * w + x) * 4;
        img.data[i] = v * 0.97; img.data[i + 1] = v * 0.95; img.data[i + 2] = v * 1.02; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // white edge lines, as in the 2D game (0.955 to 0.975 of the half width)
    g.fillStyle = T.lane;
    const edge = (f) => Math.round(((1 + f) / 2) * w);
    g.fillRect(edge(0.955), 0, edge(0.975) - edge(0.955), h);
    g.fillRect(edge(-0.975), 0, edge(-0.955) - edge(-0.975), h);
    // a dashed centre line: 4 m of paint in every 16
    g.fillRect(w / 2 - 4, 0, 8, h * 0.25);
    // worn paint: knock a little noise out of the lines
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.5})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}

function kerbTexture(T) {
  return canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = T.kerb[0]; g.fillRect(0, 0, w, h / 2);
    g.fillStyle = T.kerb[1]; g.fillRect(0, h / 2, w, h / 2);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 6, h);
  });
}

// a tiling normal map for the sea, from noise: the Water shader animates it
function waterNormals() {
  const N = 256, hgt = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // periodic noise: sample on a torus so the tile repeats without seams
    const a = (x / N) * Math.PI * 2, b = (y / N) * Math.PI * 2;
    hgt[y * N + x] = fbm(Math.cos(a) * 6 + 20, Math.sin(a) * 6 + Math.cos(b) * 6, 4) + 0.5 * fbm(Math.sin(b) * 6 + 40, Math.cos(a) * 3, 3);
  }
  return canvasTex(N, N, (g) => {
    const img = g.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const h = (i, j) => hgt[((j + N) % N) * N + ((i + N) % N)];
      const dx = (h(x + 1, y) - h(x - 1, y)) * 6, dy = (h(x, y + 1) - h(x, y - 1)) * 6;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { srgb: false });
}

// the paint alone, white on black, so lines can glow at night
function laneMask(road) {
  const src = road.image;
  return canvasTex(src.width, src.height, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    const edge = (f) => Math.round(((1 + f) / 2) * w);
    g.fillRect(edge(0.955), 0, edge(0.975) - edge(0.955), h);
    g.fillRect(edge(-0.975), 0, edge(-0.955) - edge(-0.975), h);
    g.fillRect(w / 2 - 4, 0, 8, h * 0.25);
  });
}

// --- the road ---------------------------------------------------------------------------

// A ribbon along the lap between two offsets (in half-widths, `from` left of `to`), lifted
// by `lift` metres; an edge can be dropped, to slope a verge down to the land.
function ribbon(line, from, to, lift, vScale, { dropFrom = 0, dropTo = 0 } = {}) {
  const n = line.n, pos = [], uv = [], idx = [];
  let dist = 0;
  for (let i = 0; i <= n; i++) {
    const f = line.frames[i % n];
    if (i > 0) dist += SEG_M;
    for (const [u, off, drop] of [[0, from, dropFrom], [1, to, dropTo]]) {
      const p = f.p.clone().addScaledVector(f.side, off * HALF_W);
      pos.push(p.x, p.y + lift - drop, p.z);
      uv.push(u, dist / vScale);
    }
    if (i < n) {
      const a = i * 2; // left, right, then the next pair: wound to face up
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildRoad(line, T) {
  const group = new THREE.Group();
  const map = roadTexture(T);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: T.night ? 0.55 : 0.82, metalness: 0.0 });
  if (T.laneGlow) {
    mat.emissiveMap = laneMask(map);
    mat.emissive = new THREE.Color(T.lane.match(/\d+/g).slice(0, 3).map(Number).reduce((h, c) => h * 256 + c, 0));
    mat.emissiveIntensity = T.laneGlow;
  }
  const road = new THREE.Mesh(ribbon(line, -1, 1, 0.02, ROAD_TILE_M), mat);
  road.receiveShadow = true;
  group.add(road);

  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTexture(T), roughness: 0.6 });
  if (T.night) { kerbMat.emissiveMap = kerbMat.map; kerbMat.emissive = new THREE.Color(0xffffff); kerbMat.emissiveIntensity = 0.5; }
  // kerbs: two colours, each block one segment long
  for (const [a, b] of [[-1.09, -1], [1, 1.09]]) {
    const k = new THREE.Mesh(ribbon(line, a, b, 0.07, SEG_M * 2), kerbMat);
    k.receiveShadow = true;
    group.add(k);
  }
  // verges: packed sand (or dark tarmac at night) sloping from the kerb down to the land
  const vergeMat = new THREE.MeshStandardMaterial({ color: T.verge, roughness: 1 });
  for (const g of [ribbon(line, -2.3, -1.09, 0.03, 10, { dropFrom: 2.6 }), ribbon(line, 1.09, 2.3, 0.03, 10, { dropTo: 2.6 })]) {
    const m = new THREE.Mesh(g, vergeMat);
    m.receiveShadow = true;
    group.add(m);
  }
  // at night, neon tubes run along both edges just outside the kerbs
  if (T.night) {
    const tube = (off, hex) => {
      const g = ribbon(line, off - 0.006, off + 0.006, 0.35, 10);
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(4) }));
    };
    group.add(tube(-1.13, 0xff3fa4), tube(1.13, 0x7ff6ff));
  }
  return group;
}

// --- land and sea -----------------------------------------------------------------------

export function buildLand(line, T) {
  const box = bounds(line);
  const minY = box.min.y;
  const sea = minY - 3.2;
  const near = nearestRoad(line, 40);
  const pad = 900;
  const x0 = box.min.x - pad, x1 = box.max.x + pad, z0 = box.min.z - pad, z1 = box.max.z + pad;
  const res = 260;
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, res, res);
  geo.rotateX(-Math.PI / 2);
  geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(T.land.sand), wet = new THREE.Color(T.land.wet), scrub = new THREE.Color(T.land.scrub),
    dusk = new THREE.Color(T.land.dusk), verge = new THREE.Color(T.verge), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const hit = near(x, z, 6);
    const d = hit ? hit.d : 9999;
    const roadY = hit ? hit.f.p.y : minY;
    const hills = fbm(x / 260, z / 260, 4);
    const far = sea - 7 + Math.max(0, hills - 0.45) * 90; // mostly sea, with headlands
    const t = THREE.MathUtils.smoothstep(d, HALF_W * 2.4, HALF_W * 2.4 + 260);
    const h = THREE.MathUtils.lerp(roadY - 2.8, Math.max(far, roadY - 2.8 - (d - HALF_W * 2.4) * 0.06), t);
    pos.setY(i, h + (fbm(x / 18, z / 18, 2) - 0.5) * 0.8 * t);
    const above = h - sea;
    if (d < HALF_W * 2.6) c.copy(verge);
    else if (above < 0.6) c.copy(wet);
    else if (above < 4) c.copy(sand);
    else c.copy(sand).lerp(scrub, THREE.MathUtils.smoothstep(above, 4, 16)).lerp(dusk, fbm(x / 60, z / 60, 2) * 0.5);
    c.multiplyScalar(0.9 + fbm(x / 7, z / 7, 2) * 0.2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  land.receiveShadow = true;
  return { land, sea, box };
}

export function buildSea(level, sunDir, fog, T, size = 512) {
  const water = new Water(new THREE.PlaneGeometry(30000, 30000), {
    textureWidth: size,
    textureHeight: size,
    waterNormals: waterNormals(),
    sunDirection: sunDir.clone(),
    sunColor: T.water.sun,
    waterColor: T.water.color,
    distortionScale: 2.2,
    fog: Boolean(fog),
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  water.material.uniforms.size.value = 3.5;
  return water;
}

// far hills on the landward side, as low silhouettes against the sky
export function buildRidges(box, T) {
  const r = rng(21);
  const geos = [];
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * 0.15 + (i / 26) * Math.PI * 1.1 + r() * 0.1;
    const dist = 3200 + r() * 1600;
    const h = 120 + r() * 300;
    const g = new THREE.ConeGeometry(h * (1.6 + r()), h, 7 + Math.floor(r() * 4), 3);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      if (p.getY(k) > -h / 2 + 1) p.setX(k, p.getX(k) + (r() - 0.5) * h * 0.25);
    }
    g.translate(cx + Math.sin(a) * dist, h / 2 - 20, cz - Math.cos(a) * dist);
    geos.push(g);
  }
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0x3d2f4a, roughness: 1, flatShading: true }));
  return m;
}

// --- palms ------------------------------------------------------------------------------

function palmGeometry(seed, height, { trunk = [0x6b4a32, 0x7a5638], fronds = [0x2f6b2c, 0x3b7d32, 0x4a8a38], boost = 1, nuts = true } = {}) {
  const r = rng(seed);
  const parts = [];
  const lean = 0.18 + r() * 0.2;
  const spine = (t) => new THREE.Vector3(Math.sin(t * 1.4) * lean * height * 0.35, t * height, 0);
  // trunk: rings that taper, each a little ridge, coloured bark
  const rings = 14;
  for (let k = 0; k < rings; k++) {
    const t0 = k / rings, t1 = (k + 1) / rings;
    const a = spine(t0), b = spine(t1);
    const rad0 = 0.26 - t0 * 0.12, rad1 = 0.24 - t1 * 0.12;
    const g = new THREE.CylinderGeometry(rad1, rad0 * 1.08, a.distanceTo(b), 7, 1, true);
    const dir = b.clone().sub(a).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    paint(g, trunk[k % 2]);
    parts.push(g);
  }
  // fronds: arched, tapering, folded strips
  const top = spine(1);
  const count = 9;
  for (let k = 0; k < count; k++) {
    const yaw = (k / count) * Math.PI * 2 + r() * 0.4;
    const len = height * (0.42 + r() * 0.12);
    const droop = 0.9 + r() * 0.5;
    const steps = 7, pos = [], idx = [];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const along = t * len;
      const y = Math.sin(t * Math.PI * 0.55) * len * 0.28 - t * t * len * 0.5 * droop;
      const w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * len * 0.16 + 0.02;
      pos.push(along, y, -w, along, y + w * 0.35, 0, along, y, w); // a V fold
      if (s < steps) {
        const a = s * 3;
        idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.rotateY(yaw);
    g.translate(top.x, top.y, top.z);
    paint(g, fronds[k % 3], boost);
    parts.push(g);
  }
  // coconuts
  for (let k = 0; k < (nuts ? 3 : 0); k++) {
    const g = new THREE.SphereGeometry(0.17, 6, 5);
    g.translate(top.x + Math.cos(k * 2.1) * 0.25, top.y - 0.25, top.z + Math.sin(k * 2.1) * 0.25);
    paint(g, 0x4a3a1c);
    parts.push(g);
  }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

function paint(g, hex, boost = 1) {
  const c = new THREE.Color(hex).multiplyScalar(boost);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
}

export function buildPalms(line, track, { keepClear = false } = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  // neon palms: dark trunks, fronds lit from within, so drawn unlit with colours past white
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const kinds = {
    palmTall: palmGeometry(5, 11), palmShort: palmGeometry(8, 7.5),
    palmNeon: palmGeometry(5, 10, { trunk: [0x120a1e, 0x1a0e2a], fronds: [0x7ff6ff, 0xff3fa4, 0x7ff6ff], boost: 3, nuts: false }),
  };
  const mats = { palmTall: mat, palmShort: mat, palmNeon: glow };
  const spots = { palmTall: [], palmShort: [], palmNeon: [] };
  track.segs.forEach((s, i) => {
    // leave room for the grandstands along the start straight (see dressing.js)
    if (keepClear && i >= 40 && i <= 112) return;
    for (const sp of s.sprites) if (spots[sp.id]) spots[sp.id].push([i, sp.offset]);
  });
  const r = rng(13);
  const group = new THREE.Group();
  const tmp = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  for (const [id, list] of Object.entries(spots)) {
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(kinds[id], mats[id], list.length);
    list.forEach(([i, off], k) => {
      placeOn(line, i * SEG_LEN, off * 1.05, tmp);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * Math.PI * 2);
      const s = 0.85 + r() * 0.35;
      sc.set(s, s, s);
      m.compose(tmp.pos.clone().setY(tmp.pos.y - 0.6), q, sc);
      mesh.setMatrixAt(k, m);
    });
    mesh.castShadow = id !== 'palmNeon';
    mesh.receiveShadow = id !== 'palmNeon';
    group.add(mesh);
  }
  return group;
}

// --- signs and the start gantry ---------------------------------------------------------

function signTexture(draw, w = 256, h = 128) {
  return canvasTex(w, h, draw, { repeat: false });
}

export function buildSigns(line, track, T) {
  const group = new THREE.Group();
  const post = new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.4, metalness: 0.7 });
  const chevron = (dir) => new THREE.MeshStandardMaterial({
    map: signTexture((g, w, h) => {
      g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1a1a1a';
      for (let k = 0; k < 3; k++) {
        const x = 40 + k * 64;
        g.beginPath();
        if (dir > 0) { g.moveTo(x, 14); g.lineTo(x + 40, h / 2); g.lineTo(x, h - 14); g.lineTo(x + 18, h / 2); }
        else { g.moveTo(x + 40, 14); g.lineTo(x, h / 2); g.lineTo(x + 40, h - 14); g.lineTo(x + 22, h / 2); }
        g.fill();
      }
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    }),
    roughness: 0.5,
  });
  const mats = { chevronRight: chevron(1), chevronLeft: chevron(-1) };
  const board = new THREE.MeshStandardMaterial({
    map: signTexture((g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, T.board[0]); grad.addColorStop(1, T.board[1]);
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      g.fillStyle = T.board[2]; g.font = 'bold 54px ui-monospace, monospace'; g.textAlign = 'center';
      g.fillText('SUNSET', w / 2, h / 2 - 8);
      g.fillStyle = T.board[3]; g.fillText('APEX', w / 2, h / 2 + 50);
    }, 512, 256),
    roughness: 0.6, emissive: 0x221018,
  });
  if (T.night) { board.emissiveMap = board.map; board.emissive = new THREE.Color(0xffffff); board.emissiveIntensity = 2.2; }
  const tmp = {};
  const up = new THREE.Vector3(0, 1, 0);
  track.segs.forEach((s, i) => {
    for (const sp of s.sprites) {
      const isBoard = sp.id === 'billboard' || sp.id === 'billboardNeon';
      if (!(sp.id in mats) && !isBoard) continue;
      placeOn(line, i * SEG_LEN, sp.offset * 1.08, tmp);
      const facing = Math.atan2(-tmp.dir.x, -tmp.dir.z); // face oncoming cars
      const big = isBoard;
      const w = big ? 9 : 2.4, h = big ? 4.5 : 1.2, lift = big ? 4 : 1.1;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), big ? board : mats[sp.id]);
      plate.position.copy(tmp.pos).addScaledVector(up, lift + h / 2);
      plate.rotation.y = facing;
      plate.castShadow = true;
      group.add(plate);
      for (const sx of big ? [-w * 0.35, w * 0.35] : [0]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, lift + 0.6, 6), post);
        p.position.copy(tmp.pos).addScaledVector(tmp.side, sx * Math.cos(0)).setY(tmp.pos.y + (lift + 0.6) / 2 - 0.6);
        p.castShadow = true;
        group.add(p);
      }
    }
  });
  group.add(gantry(line, T));
  return group;
}

function gantry(line, T) {
  const g = new THREE.Group();
  const tmp = placeOn(line, 2 * SEG_LEN, 0, {});
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d36, roughness: 0.35, metalness: 0.8 });
  const span = HALF_W * 2.35, hgt = 7.5;
  const facing = Math.atan2(-tmp.dir.x, -tmp.dir.z);
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.6, hgt, 0.6), steel);
    leg.position.copy(tmp.pos).addScaledVector(tmp.side, (s * span) / 2).setY(tmp.pos.y + hgt / 2);
    leg.castShadow = true;
    g.add(leg);
  }
  const banner = new THREE.Mesh(
    new THREE.BoxGeometry(span + 0.6, 1.6, 0.4),
    [steel, steel, steel, steel, new THREE.MeshStandardMaterial({
      map: signTexture((c, w, h) => {
        const n = 32;
        for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
          c.fillStyle = (i + j) % 2 ? '#111' : '#eee';
          c.fillRect((i * w) / n, (j * h) / 4, w / n + 1, h / 4 + 1);
        }
        c.fillStyle = '#ff6a3a'; c.fillRect(w * 0.3, 0, w * 0.4, h);
        c.fillStyle = '#fff3d6'; c.font = 'bold 30px ui-monospace, monospace'; c.textAlign = 'center';
        c.fillText('SUNSET APEX', w / 2, h / 2 + 11);
      }, 1024, 64),
      emissive: 0x331a10, roughness: 0.5,
    }), steel],
  );
  if (T.night) { const m = banner.material[4]; m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 1.4; }
  banner.position.copy(tmp.pos).setY(tmp.pos.y + hgt);
  banner.rotation.y = facing;
  banner.castShadow = true;
  g.add(banner);
  return g;
}

// The drawn sky is physically right, which leaves the sky opposite a low sun a dark teal. This
// dome adds the warm afterglow a sunset photograph has: peach at the horizon, fading to a
// violet zenith, strongest towards the sun. Added light, so the sun and clouds show through.
export function buildAfterglow(sunDir, { horizon, zenith, strength }) {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      sunDir: { value: sunDir.clone().normalize() },
      horizon: { value: new THREE.Color(horizon) },
      zenith: { value: new THREE.Color(zenith) },
      strength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w; // on the far plane, behind everything
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sunDir, horizon, zenith;
      uniform float strength;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        float toSun = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(sunDir.x, 0.0, sunDir.z))), -1.0);
        vec3 col = mix(horizon, zenith, pow(h, 0.45));
        float glow = 0.55 + 0.45 * (toSun * 0.5 + 0.5);
        float below = smoothstep(-0.08, 0.0, d.y);
        gl_FragColor = vec4(col * strength * glow * below, 1.0);
      }`,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    transparent: true,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  dome.scale.setScalar(9000);
  dome.frustumCulled = false;
  dome.renderOrder = -1;
  return dome;
}

// --- night: stars, a lit city, street lamps ----------------------------------------------

export function buildStars(count = 1400) {
  const r = rng(41);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // upper half of a sphere, thinning towards the horizon's glow
    const u = r() * Math.PI * 2, y = 0.08 + Math.pow(r(), 0.7) * 0.92, rad = Math.sqrt(1 - y * y);
    pos.set([Math.cos(u) * rad * 8000, y * 8000, Math.sin(u) * rad * 8000], i * 3);
    const b = 0.6 + r() * 1.8;
    col.set([b, b, b * (1.05 + r() * 0.2)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  stars.frustumCulled = false;
  stars.renderOrder = -2;
  return stars;
}

// windows: a dark facade with a few hundred lit panes, warm and cool, tiled up each tower
function windowTexture() {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const r = rng(17);
    const cols = 16, rows = 16;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (r() > 0.42) continue;
      const k = r();
      g.fillStyle = k < 0.55 ? '#ffd9a0' : k < 0.8 ? '#9fe8ff' : k < 0.92 ? '#ff8ad0' : '#ffffff';
      g.globalAlpha = 0.45 + r() * 0.55;
      g.fillRect(x * (w / cols) + 3, y * (h / rows) + 4, w / cols - 6, h / rows - 8);
    }
    g.globalAlpha = 1;
  });
}

// A city on the landward side: towers 40 to 260 m tall, a little beyond the track's bounds,
// merged into one mesh whose windows are an emissive map tiled to each tower's size.
export function buildCity(box) {
  const r = rng(29);
  const geos = [];
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
  const reach = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
  for (let i = 0; i < 170; i++) {
    const a = -Math.PI * 0.35 + r() * Math.PI * 1.5;
    const dist = reach + 500 + r() * 2200;
    const h = 40 + Math.pow(r(), 1.8) * 220, w = 22 + r() * 40, d = 22 + r() * 40;
    const g = new THREE.BoxGeometry(w, h, d);
    // tile the windows: one texture repeat is 16 panes, about 4 m a pane
    const uv = g.attributes.uv, nrm = g.attributes.normal;
    for (let k = 0; k < uv.count; k++) {
      const side = Math.abs(nrm.getX(k)) > 0.5 ? d : w;
      const top = Math.abs(nrm.getY(k)) > 0.5;
      uv.setXY(k, top ? 0 : (uv.getX(k) * side) / 64, top ? 0 : (uv.getY(k) * h) / 60);
    }
    g.rotateY(r() * Math.PI);
    g.translate(cx + Math.sin(a) * dist, h / 2 - 30, cz - Math.cos(a) * dist);
    geos.push(g);
  }
  const win = windowTexture();
  return new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({
    color: 0x0c0a16, roughness: 0.6, metalness: 0.3, emissive: 0xffffff, emissiveMap: win, emissiveIntensity: 1.6,
  }));
}

// street lamps where the 2D game puts its `lamp` sprites: a pole, an arm over the road and a
// head bright enough to bloom; no real lights, so a hundred cost one draw call each part
export function buildLamps(line, track) {
  const spots = [];
  track.segs.forEach((s, i) => {
    if (i >= 40 && i <= 112) return; // the grandstands' straight (see dressing.js)
    for (const sp of s.sprites) if (sp.id === 'lamp') spots.push([i, sp.offset]);
  });
  const group = new THREE.Group();
  if (!spots.length) return group;
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 8, 6).translate(0, 4, 0);
  const arm = new THREE.BoxGeometry(0.1, 0.1, 2.6).translate(0, 7.9, 1.2);
  const head = new THREE.BoxGeometry(0.5, 0.14, 0.9).translate(0, 7.8, 2.4);
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2838, roughness: 0.4, metalness: 0.8 });
  const light = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe2b0).multiplyScalar(6) });
  const parts = [[pole, steel], [arm, steel], [head, light]].map(([g, m]) => new THREE.InstancedMesh(g, m, spots.length));
  const tmp = {}, m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  spots.forEach(([i, off], k) => {
    placeOn(line, i * SEG_LEN, off, tmp);
    // the arm reaches over the road: +Z of the lamp points towards the centre line
    const toRoad = tmp.side.clone().multiplyScalar(-Math.sign(off));
    q.setFromAxisAngle(Y, Math.atan2(toRoad.x, toRoad.z));
    m.compose(tmp.pos, q, one);
    for (const p of parts) p.setMatrixAt(k, m);
  });
  parts[0].castShadow = parts[1].castShadow = true;
  group.add(...parts);
  return group;
}
