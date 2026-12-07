import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GROUND_Y } from './Island.js';

// These positions follow one continuous, radius-safe route through the island
// collision grid, starting at the player spawn.
const CANDY_PATH = [
  [-9.75, 1.75], [-6.75, 11.75], [-5.25, 22.75],
  [2.75, 27.75], [9.75, 21.75], [16.25, 15.75],
  [19.25, 5.75], [23.75, -2.75], [26.75, -12.25],
  [23.75, -22.25], [14.75, -26.25], [4.75, -28.75],
  [1.75, -38.75]
];

const CANDY_MODEL_NAMES = [
  'Gummybear_1_Gummybear_Pink_0',
  'Gumdrop_1_Gumdrop_Blue_0',
  'Taffy_1_Taffy_Purple_0',
  'Peppermint_Swirl_1_Peppermint_Swirl_Pink_0',
  'Peppermint_Twist_1_Peppermint_twist_Green_0',
  'Candy_corn_1_Candy_Corn_0',
  'Atomic_Fireball_1_Atomic_Fireball_Purple_0',
  'Marshmallow_1_Candy_Marshmallow_0'
];

const CANDY_COLORS = [0xff8fc7, 0xffd76b, 0xb9a7ff, 0x8fe3d0];

function createPlaceholder(color) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    new THREE.MeshStandardMaterial({
      color, roughness: 0.28, metalness: 0.04,
      emissive: color, emissiveIntensity: 0.16
    })
  );
  mesh.scale.set(1, 1.18, 0.72);
  mesh.castShadow = true;
  return mesh;
}

function createCandyModel(source) {
  const model = source.clone(true);
  model.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
      if (Array.isArray(part.material)) part.material = part.material.map((material) => material.clone());
      else if (part.material) part.material = part.material.clone();
    }
  });
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.sub(center);
  const largestDimension = Math.max(size.x, size.y, size.z, 0.001);
  model.scale.multiplyScalar(0.78 / largestDimension);
  return model;
}

export function createCandyTrail(scene, counterElement) {
  const items = [];
  const sparkleGeometry = new THREE.OctahedronGeometry(0.09, 0);
  const ringGeometry = new THREE.TorusGeometry(0.42, 0.035, 8, 28);

  CANDY_PATH.forEach(([x, z], index) => {
    const group = new THREE.Group();
    const color = CANDY_COLORS[index % CANDY_COLORS.length];
    const placeholder = createPlaceholder(color);
    group.add(placeholder);

    const ring = new THREE.Mesh(
      ringGeometry,
      new THREE.MeshBasicMaterial({ color: 0xfff0fa, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.scale.setScalar(0.78);
    group.add(ring);

    const sparkle = new THREE.Mesh(
      sparkleGeometry,
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    sparkle.position.set(0.34, 0.28, 0.02);
    group.add(sparkle);

    group.position.set(x, GROUND_Y + 1.05, z);
    group.userData.baseY = group.position.y;
    group.userData.phase = index * 0.62;
    scene.add(group);
    items.push({ group, placeholder, collected: false });
  });

  // Load the lightweight, extracted candy-only GLB. If it is unavailable,
  // the simple placeholder candies remain visible rather than breaking gameplay.
  const loader = new GLTFLoader();
  const assetUrl = import.meta.env.BASE_URL + 'models/sweetopia-candy-collectibles.glb';
  loader.load(assetUrl, (gltf) => {
    const sourceModels = new Map();
    gltf.scene.traverse((part) => {
      if (part.isMesh && CANDY_MODEL_NAMES.includes(part.name)) {
        sourceModels.set(part.name, part);
      }
    });

    if (sourceModels.size === 0) {
      console.warn('Candy collectible GLB loaded, but no named candy meshes were found.');
      return;
    }

    items.forEach((item, index) => {
      if (item.collected) return;
      const modelName = CANDY_MODEL_NAMES[(index * 3) % CANDY_MODEL_NAMES.length];
      const source = sourceModels.get(modelName);
      if (!source) return;
      item.group.remove(item.placeholder);
      item.placeholder.geometry.dispose();
      item.placeholder.material.dispose();
      item.group.add(createCandyModel(source));
    });
  }, undefined, (error) => {
    console.warn('Could not load candy collectibles. Keeping the fallback candy shapes.', error);
  });

  let collected = 0;
  const total = items.length;
  const renderCount = () => {
    if (counterElement) counterElement.textContent = `🍬 ${collected} / ${total}`;
  };
  renderCount();

  return {
    update(playerPosition, time) {
      for (const item of items) {
        if (item.collected) continue;
        const { group } = item;
        group.position.y = group.userData.baseY + Math.sin(time * 2.2 + group.userData.phase) * 0.12;
        group.rotation.y = time * 0.75 + group.userData.phase;
        const dx = playerPosition.x - group.position.x;
        const dz = playerPosition.z - group.position.z;
        if (dx * dx + dz * dz < 0.95 * 0.95 && Math.abs(playerPosition.y - GROUND_Y) < 0.8) {
          item.collected = true;
          group.visible = false;
          collected += 1;
          renderCount();
        }
      }
    },
    get collected() { return collected; },
    get total() { return total; }
  };
}
