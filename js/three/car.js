// The cars, Kenney's Car Kit models (CC0), with spinning and steering wheels, a body that
// slides and rolls in a drift, glowing tail lights, and a see-through ghost version.
import * as THREE from '../../vendor/three.min.js';

function contactShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.75)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.03;
  return m;
}

// One of Kenney's Car Kit cars (CC0), given the same interface as the code-built car.
// The models are about 2.8 units long; scaled to a real car's 4.3 m.
export const KENNEY_CARS = {
  hatch: 'hatchback-sports.glb', rally: 'sedan-sports.glb', gt: 'race.glb', aero: 'race-future.glb',
};

export function kenneyCar(model, { ghost = false } = {}) {
  const car = new THREE.Group();
  const body = new THREE.Group();
  car.add(body);
  const root = model.clone(true);
  root.scale.setScalar(1.55);
  body.add(root);
  const wheels = {};
  root.traverse((o) => {
    if (o.name.startsWith('wheel-')) wheels[o.name] = o;
    if (o.isMesh) {
      o.castShadow = true;
      // keep Kenney's palette but give it a satin clear coat: it catches the sky, but a low
      // sun on a glossier roof made a blinding spot
      const m = o.material;
      o.material = ghost
        ? new THREE.MeshBasicMaterial({ map: m.map, color: 0xbfe8ff, transparent: true, opacity: 0.38, depthWrite: false })
        : new THREE.MeshPhysicalMaterial({
          map: m.map, color: m.color, metalness: 0.25, roughness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.35,
        });
      o.castShadow = !ghost;
    }
  });
  if (!ghost) car.add(contactShadow());

  // tail lights: Kenney's cars have none of their own, so two glowing bars at the back,
  // bright enough to bloom, brighter still under braking
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const lamp = new THREE.MeshStandardMaterial({ color: 0x400404, emissive: 0xff2a14, emissiveIntensity: 3 });
  const lampY = box.min.y + size.y * 0.42;
  const tails = [-1, 1].map((sx) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size.x * 0.22, size.y * 0.07, 0.04), lamp);
    m.position.set(sx * size.x * 0.3, lampY, box.min.z - 0.01);
    body.add(m);
    const g = glowSprite(0xff3a20, 0.8);
    g.position.set(sx * size.x * 0.3, lampY, box.min.z - 0.08);
    body.add(g);
    return g;
  });
  const front = [wheels['wheel-front-left'], wheels['wheel-front-right']].filter(Boolean);
  const all = Object.values(wheels);
  const base = new Map(all.map((w) => [w, w.quaternion.clone()]));
  const qSpin = new THREE.Quaternion(), qSteer = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  let spin = 0;
  return {
    object: car,
    update(speedMs, steer, drifting, braking, dt) {
      spin += (speedMs / (0.3 * 1.55)) * dt;
      qSpin.setFromAxisAngle(X, spin);
      for (const w of all) {
        const q = base.get(w).clone();
        if (front.includes(w)) q.premultiply(qSteer.setFromAxisAngle(Y, -steer * 0.32));
        w.quaternion.copy(q.multiply(qSpin));
      }
      const yaw = drifting ? -steer * 0.28 : -steer * 0.05;
      const roll = steer * (drifting ? 0.06 : 0.025) * Math.min(1, speedMs / 30);
      const k = 1 - Math.exp(-dt * 7);
      body.rotation.y += (yaw - body.rotation.y) * k;
      body.rotation.z += (roll - body.rotation.z) * k;
      body.rotation.x += ((braking ? 0.025 : 0) - body.rotation.x) * k;
      lamp.emissiveIntensity = braking ? 9 : 3;
      for (const t of tails) t.material.opacity = braking ? 1 : 0.5;
    },
  };
}

function glowSprite(hex, size) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), color: hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
  }));
  s.scale.setScalar(size);
  return s;
}
