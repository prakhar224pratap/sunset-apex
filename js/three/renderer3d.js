// The 3D renderer: a drop-in for the 2D Renderer (setTrack, draw), so the game's screens,
// HUD, controls, sound, ghosts and board all stay as they are. It draws into a WebGL canvas
// under the game's own canvas; that canvas is cleared each frame and carries only the HUD.
import * as THREE from '../../vendor/three.min.js';
import { Sky, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } from '../../vendor/three.min.js';
import { W, H, SEG_LEN, STEP } from '../config.js?v=20261213191856';
import { UNIT, centerline, placeOn, bounds } from './world.js?v=20261213191856';
import {
  THEME3D, buildRoad, buildLand, buildSea, buildRidges, buildPalms, buildSigns, buildAfterglow,
  buildStars, buildCity, buildLamps,
} from './scenery.js?v=20261213191856';
import { kenneyCar, KENNEY_CARS } from './car.js?v=20261213191856';
import { loadModel, loadSkyLight } from './assets.js?v=20261213191856';
import { buildDressing, walls, DRESSING_MODELS } from './dressing.js?v=20261213191856';
import { buildSkids } from './skids.js?v=20261213191856';
import { makeSprites } from '../sprites.js?v=20261213191856';

// glow per theme: [strength, radius, threshold]. At sunset only the sun's disc blooms, in a
// tight halo: a wide one spread the sky's glare over the whole screen. At night every lamp,
// tube and window does, a little wider.
const BLOOM = { sunset: [0.2, 0.1, 14], neon: [0.8, 0.35, 1.1] };

// Two levels. Phones start low; a computer starts high and drops to low by itself if it
// cannot hold 45 frames a second. ?q=low or ?q=high fixes it.
const LEVELS = {
  high: { dpr: 1.5, shadow: 2048, water: true, samples: 4 },
  low: { dpr: 1, shadow: 1024, water: false, samples: 2 },
};

// The sky model makes the haze round a low sun many times brighter than anything else, over
// a wide patch: driving straight at it turned the screen white. This rolls that glow off
// smoothly above a knee, so it still reads as the brightest part of the sky; the sun's own
// disc is left as it is, so it still blooms.
function capGlow(sky) {
  const u = sky.material.uniforms;
  u.glowKnee = { value: 0.35 };
  u.glowRange = { value: 0.5 };
  sky.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform float showSunDisc;', 'uniform float showSunDisc;\nuniform float glowKnee;\nuniform float glowRange;')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', `
        vec3 glow = max( texColor - sundiscColor, vec3( 0.0 ) );
        float lum = dot( glow, vec3( 0.2126, 0.7152, 0.0722 ) );
        if ( lum > glowKnee ) glow *= ( glowKnee + ( lum - glowKnee ) / ( 1.0 + ( lum - glowKnee ) / glowRange ) ) / lum;
        gl_FragColor = vec4( glow + sundiscColor, 1.0 );`);
  };
  sky.material.needsUpdate = true;
}

export class Renderer3D {
  // ctx: the game's 2D context; it is laid over the 3D canvas. onProgress(0..1) while loading.
  static async create(ctx, { onProgress = () => {} } = {}) {
    const r = new Renderer3D(ctx);
    const jobs = [
      ...Object.values(KENNEY_CARS).map((m) => loadModel(m)),
      ...DRESSING_MODELS.map((m) => loadModel(m)),
      loadSkyLight(r.gl).then((env) => { r.sunsetEnv = env; }),
    ];
    let done = 0;
    await Promise.all(jobs.map((p) => p.then(() => onProgress(++done / jobs.length))));
    r.models = Object.fromEntries(await Promise.all(Object.entries(KENNEY_CARS).map(async ([id, m]) => [id, await loadModel(m)])));
    return r;
  }

  constructor(ctx) {
    this.ctx = ctx;
    makeSprites(); // the garage and results screens draw the pixel cars
    const params = new URLSearchParams(location.search);
    const fixed = params.get('q');
    this.level = LEVELS[fixed] ? fixed : matchMedia('(pointer: coarse)').matches ? 'low' : 'high';
    this.autoLevel = !LEVELS[fixed];
    const q = LEVELS[this.level];

    // the WebGL canvas sits exactly under the game's canvas
    const top = ctx.canvas;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'gl';
    this.canvas.setAttribute('aria-hidden', 'true');
    top.parentNode.insertBefore(this.canvas, top);
    top.classList.add('over3d');

    const gl = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, powerPreference: 'high-performance' });
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl = gl;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 12000);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    Object.assign(this.sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 600 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight();
    this.scene.add(this.sun, this.sun.target, this.hemi);

    // headlights, used at night: one spot that follows the player's car
    this.head = new THREE.SpotLight(0xfff1d6, 0, 90, 0.42, 0.55, 1.2);
    this.head.target = new THREE.Object3D();
    this.scene.add(this.head, this.head.target);

    this.skids = buildSkids();
    this.scene.add(this.skids.object);

    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.samples });
    this.composer = new EffectComposer(gl, this.target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.45, 0.4, 6);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this.worlds = {};
    this.cars = {};
    this.ghosts = {};
    this.at = {};
    this.gat = {};
    this.camDir = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.roadUp = new THREE.Vector3();
    this.camReady = false;
    this.shake = 0;
    this.scraping = false;
    this.lastSpeed = 0;
    this.lastZ = null;
    this.frameMs = [];
    this.fit();
    new ResizeObserver(() => this.fit()).observe(top);
    addEventListener('resize', () => this.fit());
  }

  // match the game canvas's place and size on the page
  fit() {
    const top = this.ctx.canvas;
    const a = top.getBoundingClientRect(), b = top.parentNode.getBoundingClientRect();
    const w = a.width, h = a.height;
    if (!w || !h) return;
    // to the sub-pixel, so the HUD's edges sit exactly on the scene's
    Object.assign(this.canvas.style, { left: `${a.left - b.left}px`, top: `${a.top - b.top}px`, width: `${w}px`, height: `${h}px` });
    const dpr = Math.min(window.devicePixelRatio || 1, LEVELS[this.level].dpr);
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
  }

  setLevel(level) {
    if (level === this.level) return;
    this.level = level;
    const q = LEVELS[level];
    this.sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.target.samples = q.samples;
    for (const w of Object.values(this.worlds)) this.showWater(w);
    this.fit();
  }

  showWater(w) {
    if (w.water) w.water.visible = LEVELS[this.level].water;
    w.flatSea.visible = !w.water?.visible;
  }

  // --- a world per track, built once ------------------------------------------------------

  setTrack(track) {
    if (this.track === track) return;
    if (this.world) this.scene.remove(this.world.group);
    this.track = track;
    this.world = this.worlds[track.id] ||= this.build(track);
    this.scene.add(this.world.group);
    const w = this.world, T = w.T;
    this.gl.toneMappingExposure = T.exposure;
    this.scene.fog = new THREE.FogExp2(T.fog[0], T.fog[1]);
    this.scene.background = T.night ? new THREE.Color(0x02020a) : null;
    this.scene.environment = w.env;
    this.scene.environmentIntensity = T.night ? 1.6 : 0.9;
    this.sun.color.set(T.sunColor);
    this.sun.intensity = T.sunIntensity;
    this.hemi.color.set(T.hemi[0]);
    this.hemi.groundColor.set(T.hemi[1]);
    this.hemi.intensity = T.hemi[2];
    this.head.intensity = T.night ? 60 : 0;
    const [s, r, th] = BLOOM[track.theme] || BLOOM.sunset;
    Object.assign(this.bloom, { strength: s, radius: r, threshold: th });
    this.skids.clear();
    this.camReady = false;
    this.lastZ = null;
  }

  build(track) {
    const T = THEME3D[track.theme] || THEME3D.sunset;
    const line = centerline(track);
    const group = new THREE.Group();
    // the sun (or the moon) sits a little left of the start straight, low at sunset
    const d0 = line.frames[0].t;
    const az = Math.atan2(d0.x, -d0.z) - (T.night ? -0.7 : 0.22);
    const el = THREE.MathUtils.degToRad(T.sunElevation);
    const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));

    let sky = null;
    if (!T.night) {
      sky = new Sky();
      sky.scale.setScalar(10000);
      const u = sky.material.uniforms;
      u.turbidity.value = 9;
      u.rayleigh.value = 3.2;
      u.mieCoefficient.value = 0.0035; // a small halo: a bigger one washes the start straight out
      u.mieDirectionalG.value = 0.9;
      u.sunPosition.value.copy(sunDir);
      if (u.cloudCoverage) { u.cloudCoverage.value = 0.32; u.cloudDensity.value = 0.5; u.cloudElevation.value = 0.45; }
      capGlow(sky);
      group.add(sky);
    } else {
      group.add(buildStars());
    }
    const afterglow = buildAfterglow(sunDir, T.afterglow);
    group.add(afterglow);

    group.add(buildRoad(line, T));
    const { land, sea, box } = buildLand(line, T);
    group.add(land);
    const flatSea = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000),
      new THREE.MeshStandardMaterial({ color: T.water.color, roughness: 0.15, metalness: 0.4 }));
    flatSea.rotation.x = -Math.PI / 2;
    flatSea.position.y = sea;
    group.add(flatSea);
    const water = buildSea(sea, sunDir, true, T, 512);
    group.add(water);
    group.add(T.night ? buildCity(box) : buildRidges(box, T));
    group.add(buildPalms(line, track, { keepClear: true }));
    group.add(buildSigns(line, track, T));
    if (T.night) group.add(buildLamps(line, track));
    buildDressing(line, track).then((d) => group.add(d));

    const w = { T, line, group, sky, afterglow, water, flatSea, sunDir, walls: walls(track), env: null };
    w.env = T.night ? this.nightEnv(sunDir, T) : this.sunsetEnv;
    this.showWater(w);
    return w;
  }

  // reflections at night: the dark sky with a few bright neon panels, so paint has highlights
  nightEnv(sunDir, T) {
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x03030c);
    room.add(buildAfterglow(sunDir, { ...T.afterglow, strength: 1 }));
    const r = [0xff3fa4, 0x7ff6ff, 0xffd9a0, 0xff3fa4, 0x7ff6ff];
    r.forEach((hex, i) => {
      const a = (i / r.length) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(3), side: THREE.DoubleSide }));
      m.position.set(Math.sin(a) * 200, 20 + (i % 2) * 25, Math.cos(a) * 200);
      m.lookAt(0, 20, 0);
      room.add(m);
    });
    const pmrem = new THREE.PMREMGenerator(this.gl);
    const env = pmrem.fromScene(room, 0.02, 0.1, 1000).texture;
    pmrem.dispose();
    return env;
  }

  // --- cars --------------------------------------------------------------------------------

  car(id) {
    const key = KENNEY_CARS[id] ? id : 'hatch';
    if (!this.cars[key]) { this.cars[key] = kenneyCar(this.models[key]); this.scene.add(this.cars[key].object); }
    return this.cars[key];
  }

  ghostCar(id) {
    const key = KENNEY_CARS[id] ? id : 'hatch';
    if (!this.ghosts[key]) { this.ghosts[key] = kenneyCar(this.models[key], { ghost: true }); this.scene.add(this.ghosts[key].object); }
    return this.ghosts[key];
  }

  // Called after every physics step of a race: the barriers and stands are solid. The shared
  // physics knows only the road, so the car is stopped at their inner face here. A hit costs
  // a fifth of the speed once; scraping along costs more.
  afterStep(race) {
    const wall = this.world?.walls;
    if (!wall) return;
    const i = Math.floor(race.pos / SEG_LEN) % race.track.segs.length;
    const lim = race.x < 0 ? wall.left[i] : wall.right[i];
    if (Math.abs(race.x) <= lim) { this.scraping = false; return; }
    race.x = Math.sign(race.x) * (lim - 0.01);
    if (!this.scraping) {
      race.speed *= 0.8;
      this.shake = Math.min(0.5, 0.15 + (race.speed / race.car.top) * 0.4);
    }
    race.speed = Math.max(0, race.speed - race.car.top * 0.3 * STEP);
    this.scraping = true;
  }

  // --- a frame -------------------------------------------------------------------------------

  // v: { z, x, speed, steer, drifting, offroad, car, ghost: {z, x, steer, car} | null, hideCar }
  draw(v, dt) {
    this.ctx.clearRect(0, 0, W, H);
    const w = this.world;
    if (!w) return;
    const at = placeOn(w.line, v.z, v.x, this.at);

    // a big drop in speed is braking: light the brake lights and lay rubber
    let braking = false;
    if (dt > 0) {
      braking = (this.lastSpeed - v.speed) / dt > 5000;
      this.lastSpeed = v.speed;
    }
    const top = 14000;
    const pct = Math.min(1, v.speed / top);

    for (const [id, c] of Object.entries(this.cars)) c.object.visible = !v.hideCar && id === (KENNEY_CARS[v.car] ? v.car : 'hatch');
    const car = this.car(v.car);
    car.object.visible = !v.hideCar;
    car.object.position.copy(at.pos);
    car.object.lookAt(at.pos.clone().add(at.dir));
    car.update(v.speed * UNIT, v.steer || 0, Boolean(v.drifting), braking, dt);

    for (const g of Object.values(this.ghosts)) g.object.visible = false;
    if (v.ghost) {
      const g = this.ghostCar(v.ghost.car);
      const ga = placeOn(w.line, v.ghost.z, v.ghost.x, this.gat);
      g.object.visible = true;
      g.object.position.copy(ga.pos);
      g.object.lookAt(ga.pos.clone().add(ga.dir));
      g.update(v.speed * UNIT, v.ghost.steer || 0, false, false, dt);
    }

    // a jump in z means a new race or a teleport: no skid line across the map
    const jumped = this.lastZ !== null && Math.abs(v.z - this.lastZ) > 3000 && Math.abs(v.z - this.lastZ) < this.track.length - 3000;
    if (jumped || this.lastZ === null) { this.camReady = false; this.skids.update(car.object, false); }
    this.lastZ = v.z;
    if (!v.hideCar && dt > 0) {
      this.skids.update(car.object, (v.drifting && pct > 0.3) || (braking && pct > 0.5) || (this.scraping && pct > 0.2));
    }

    this.placeCamera(at, pct, dt, v.hideCar);

    this.sun.position.copy(at.pos).addScaledVector(w.sunDir, 300);
    this.sun.target.position.copy(at.pos);
    this.head.position.copy(at.pos).addScaledVector(at.dir, 1.6).setY(at.pos.y + 0.9);
    this.head.target.position.copy(at.pos).addScaledVector(at.dir, 30);
    w.afterglow.position.copy(this.camera.position);
    if (w.water.visible) w.water.material.uniforms.time.value += dt * 0.6;
    if (w.sky?.material.uniforms.time) w.sky.material.uniforms.time.value += dt;

    this.composer.render();
    if (dt > 0) this.watch(dt);
  }

  // The camera rides a fixed distance behind the car along the road's own slope, so it tilts
  // up for a climb and down for a descent the way a chase camera on a real car does; the
  // road ahead stays in the same place on screen. Only its direction is eased, so it never
  // falls behind at speed but still swings wide through a bend and over a crest.
  placeCamera(at, pct, dt, garage) {
    const cam = this.camera;
    if (!this.camReady) this.camDir.copy(at.dir);
    this.camDir.lerp(at.dir, this.camReady ? 1 - Math.exp(-dt * 6) : 1).normalize();
    const dist = garage ? 9 : 6.4 + pct * 1.1;
    const height = garage ? 3 : 2.2 + pct * 0.2;
    // "up" is the road's own up, square to its slope, so a hill is framed like the flat
    const roadUp = this.roadUp.crossVectors(at.side, this.camDir).normalize();
    cam.position.copy(at.pos).addScaledVector(this.camDir, -dist).addScaledVector(roadUp, height);
    const look = at.pos.clone().addScaledVector(this.camDir, 6).addScaledVector(roadUp, 1);
    this.camLook.lerp(look, this.camReady ? 1 - Math.exp(-dt * 14) : 1);
    this.camReady = true;
    cam.lookAt(this.camLook);
    if (this.shake > 0 && dt > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      cam.rotation.z += (Math.random() - 0.5) * this.shake * 0.08;
      cam.position.y += (Math.random() - 0.5) * this.shake * 0.25;
    }
    const fov = 58 + pct * 12;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * (dt > 0 ? 1 - Math.exp(-dt * 4) : 0); cam.updateProjectionMatrix(); }
  }

  // drop to the low level if the last two seconds ran under 45 frames a second
  watch(dt) {
    if (!this.autoLevel || this.level === 'low') return;
    this.frameMs.push(dt * 1000);
    if (this.frameMs.length < 120) return;
    const avg = this.frameMs.reduce((a, b) => a + b, 0) / this.frameMs.length;
    this.frameMs.length = 0;
    if (avg > 1000 / 45 && !document.hidden) this.setLevel('low');
  }
}
