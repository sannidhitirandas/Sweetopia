import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { registerPlatformSurface } from './PlatformPhysics.js';
import { GROUND_Y } from './Island.js';

const ASSET_BASE = import.meta.env.BASE_URL + 'models/';

function addWalkableBounds(root, idPrefix, unregister) {
  root.updateMatrixWorld(true);
  let registered = 0;

  // Use the real transformed mesh bounds instead of relying on exporter-specific
  // node names. This keeps the collision surfaces aligned with the visible GLB.
  root.traverse((object) => {
    if (!object.isMesh) return;
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new THREE.Vector3());
    if (size.x < 0.15 || size.z < 0.15) return;

    const insetX = Math.min(0.025, size.x * 0.04);
    const insetZ = Math.min(0.025, size.z * 0.04);
    if (size.x - insetX * 2 < 0.2 || size.z - insetZ * 2 < 0.2) return;

    unregister.push(registerPlatformSurface({
      id: idPrefix + object.name + '-' + registered,
      minX: bounds.min.x + insetX,
      maxX: bounds.max.x - insetX,
      minZ: bounds.min.z + insetZ,
      maxZ: bounds.max.z - insetZ,
      baseY: bounds.min.y,
      topY: bounds.max.y
    }));
    registered += 1;
  });

  console.info('[Sweetopia] Registered ' + registered + ' solid surfaces for ' + idPrefix);
}

function loadModel(file) {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(ASSET_BASE + file, (gltf) => resolve(gltf.scene), undefined, reject);
  });
}

export async function createObbyCourse(scene) {
  const unregister = [];
  const [candyPath, marshmallows] = await Promise.all([
    loadModel('candy-path-set.glb'),
    loadModel('marshmallow-jump-set.glb')
  ]);

  // A compact stepping-stone run beside the existing Candy Trail route.
  candyPath.position.set(9.75, GROUND_Y, 21.75);
  candyPath.scale.setScalar(0.36);
  candyPath.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
    }
  });
  scene.add(candyPath);
  addWalkableBounds(candyPath, 'candy-path-', unregister);

  // Three marshmallow heights create a small, climbable jump sequence.
  marshmallows.position.set(19.25, GROUND_Y, 5.75);
  marshmallows.scale.setScalar(0.12);
  marshmallows.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
    }
  });
  scene.add(marshmallows);
  addWalkableBounds(marshmallows, 'mallow-', unregister);

  return {
    dispose() {
      unregister.forEach((remove) => remove());
      scene.remove(candyPath, marshmallows);
    }
  };
}
