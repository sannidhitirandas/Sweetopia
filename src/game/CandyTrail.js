import * as THREE from 'three';
import { GROUND_Y } from './Island.js';

// These positions follow open cells in the existing Candy Island collision grid,
// starting at the player spawn and staying on the island's walkable ground.
// These points were sampled from one continuous, radius-safe route through the
// collision grid, starting at SPAWN. Every point and each connecting segment is
// reachable with the same collision radius used by player movement.
const CANDY_PATH = [
  [-9.75, 1.75], [-6.75, 11.75], [-5.25, 22.75],
  [2.75, 27.75], [9.75, 21.75], [16.25, 15.75],
  [19.25, 5.75], [23.75, -2.75], [26.75, -12.25],
  [23.75, -22.25], [14.75, -26.25], [4.75, -28.75],
  [1.75, -38.75]
];

const CANDY_COLORS = [0xff8fc7, 0xffd76b, 0xb9a7ff, 0x8fe3d0];

export function createCandyTrail(scene, counterElement) {
  const items = [];
  const candyGeometry = new THREE.SphereGeometry(0.28, 18, 14);
  const sparkleGeometry = new THREE.OctahedronGeometry(0.09, 0);
  const ringGeometry = new THREE.TorusGeometry(0.42, 0.035, 8, 28);

  CANDY_PATH.forEach(([x, z], index) => {
    const group = new THREE.Group();
    const color = CANDY_COLORS[index % CANDY_COLORS.length];
    const candy = new THREE.Mesh(
      candyGeometry,
      new THREE.MeshStandardMaterial({
        color, roughness: 0.28, metalness: 0.04,
        emissive: color, emissiveIntensity: 0.16
      })
    );
    candy.scale.set(1, 1.18, 0.72);
    candy.castShadow = true;
    group.add(candy);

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
    items.push({ group, collected: false });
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
