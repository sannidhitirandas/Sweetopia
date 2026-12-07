import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { registerPlatformSurface } from './PlatformPhysics.js';
import { GROUND_Y } from './Island.js';

const ASSET_BASE = import.meta.env.BASE_URL + 'models/';

function addWalkableBounds(root, names, idPrefix, unregister) {
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!object.isMesh || !names.has(object.name)) return;
    const bounds = new THREE.Box3().setFromObject(object);
    if (bounds.isEmpty()) return;
    const inset = Math.min(0.12, (bounds.max.x - bounds.min.x) * 0.12, (bounds.max.z - bounds.min.z) * 0.12);
    unregister.push(registerPlatformSurface({
      id: idPrefix + object.name,
      minX: bounds.min.x + inset,
      maxX: bounds.max.x - inset,
      minZ: bounds.min.z + inset,
      maxZ: bounds.max.z - inset,
      topY: bounds.max.y
    }));
  });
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
  addWalkableBounds(candyPath, new Set([
    'Chocolate_Path_Tile',
    'Peppermint_Stone_Large',
    'Peppermint_Stone_Small'
  ]), 'candy-path-', unregister);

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
  addWalkableBounds(marshmallows, new Set([
    'Marshmallow_Short_Mallow1',
    'Marshmallow_Medium_Mallow1',
    'Marshmallow_Tall_Mallow1',
    'Marshmallow_Tall_Mallow2'
  ]), 'mallow-', unregister);

  return {
    dispose() {
      unregister.forEach((remove) => remove());
      scene.remove(candyPath, marshmallows);
    }
  };
}
