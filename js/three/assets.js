// Loading the downloaded CC0 art: Kenney's Car Kit and Racing Kit and a Poly Haven sunset
// sky, under assets/3d. Sources and licences: assets/3d/SOURCES.txt.
import * as THREE from '../../vendor/three.min.js';
import { GLTFLoader, HDRLoader } from '../../vendor/three.min.js';

const gltf = new GLTFLoader();
const cache = new Map();

export function loadModel(name) {
  const url = `assets/3d/models/${name}`;
  if (!cache.has(url)) cache.set(url, gltf.loadAsync(url).then((g) => g.scene));
  return cache.get(url);
}

// the sky photograph, prefiltered for reflections and image-based light. Venice's sunset is
// cool overhead, which turned the cars and road lilac; a warm filter over it matches the drawn sky.
export async function loadSkyLight(renderer, tint = 0xffc9a0) {
  const hdr = await new HDRLoader().loadAsync('assets/3d/sky/venice_sunset_1k.hdr');
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(100, 64, 32),
    new THREE.MeshBasicMaterial({ map: hdr, color: tint, side: THREE.BackSide }),
  );
  const room = new THREE.Scene();
  room.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0, 0.1, 1000).texture;
  hdr.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  pmrem.dispose();
  return env;
}

// One InstancedMesh per mesh in a model, so hundreds of copies cost one draw call each.
export function instances(root, matrices, { scale = 1, castShadow = true } = {}) {
  const group = new THREE.Group();
  root.updateMatrixWorld(true);
  // Kenney's pieces sit off their own origin; centre each one on its footprint, base at 0
  const box = new THREE.Box3().setFromObject(root);
  const c = box.getCenter(new THREE.Vector3());
  const s = new THREE.Matrix4().makeScale(scale, scale, scale)
    .multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
  root.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(s, o.matrixWorld));
    const mesh = new THREE.InstancedMesh(geo, o.material, matrices.length);
    matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  });
  return group;
}
