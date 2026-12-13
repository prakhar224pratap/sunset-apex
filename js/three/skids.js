// Tyre marks: while the car drifts or brakes hard, each rear tyre lays a dark strip on the
// road. One InstancedMesh used as a ring buffer, so old marks are recycled, not piled up.
import * as THREE from '../../vendor/three.min.js';

const MAX = 1600;
const Y = new THREE.Vector3(0, 1, 0);

export function buildSkids() {
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0a0807, transparent: true, opacity: 0.55, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const wheels = [new THREE.Vector3(-0.78, 0.03, -1.25), new THREE.Vector3(0.78, 0.03, -1.25)];
  const last = [null, null];
  const p = new THREE.Vector3(), mid = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), m = new THREE.Matrix4();
  let next = 0;

  return {
    object: mesh,
    clear() { mesh.count = 0; next = 0; last[0] = last[1] = null; },
    // carObject: the car's placed group; marking: whether the tyres are sliding now
    update(carObject, marking) {
      wheels.forEach((local, k) => {
        if (!marking) { last[k] = null; return; }
        carObject.localToWorld(p.copy(local));
        const prev = last[k];
        last[k] = p.clone();
        if (!prev) return;
        const len = prev.distanceTo(p);
        if (len < 0.05 || len > 6) return;
        mid.addVectors(prev, p).multiplyScalar(0.5);
        q.setFromAxisAngle(Y, Math.atan2(p.x - prev.x, p.z - prev.z));
        sc.set(0.26, 1, len + 0.05);
        mesh.setMatrixAt(next, m.compose(mid, q, sc));
        next = (next + 1) % MAX;
        mesh.count = Math.max(mesh.count, next === 0 ? MAX : next);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
