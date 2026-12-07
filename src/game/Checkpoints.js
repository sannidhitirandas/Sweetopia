import * as THREE from 'three';
import { GROUND_Y } from './Island.js';
import { SPAWN } from './IslandCollision.js';

// These checkpoints sit on the already-tested Candy Trail route.
const CHECKPOINT_PATH = [
  [SPAWN.x, SPAWN.z],
  [2.75, 27.75],
  [19.25, 5.75],
  [23.75, -22.25],
  [1.75, -38.75]
];

function makeMarker(index) {
  const group = new THREE.Group();
  const activeColor = 0xffd7ef;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.68, 0.075, 10, 36),
    new THREE.MeshStandardMaterial({
      color: activeColor,
      emissive: 0xc65da8,
      emissiveIntensity: 0.45,
      roughness: 0.3
    })
  );
  ring.position.y = 0.95;
  group.add(ring);

  const base = new THREE.Mesh(
    new THREE.TorusGeometry(0.82, 0.045, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0xfff0fa, transparent: true, opacity: 0.8 })
  );
  base.rotation.x = Math.PI / 2;
  base.position.y = 0.08;
  group.add(base);

  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.25, 0),
    new THREE.MeshStandardMaterial({
      color: index === 0 ? 0xffe28a : 0xd9b5ff,
      emissive: 0x9c69d0,
      emissiveIntensity: 0.35,
      metalness: 0.08,
      roughness: 0.25
    })
  );
  crystal.position.y = 1.0;
  group.add(crystal);
  group.position.set(CHECKPOINT_PATH[index][0], GROUND_Y, CHECKPOINT_PATH[index][1]);
  group.userData.crystal = crystal;
  group.userData.ring = ring;
  return group;
}

// startIndex: checkpoint reached in an earlier visit (the player restarts there).
// onReach: called with the new checkpoint index each time the player reaches the next one.
export function createCheckpoints(scene, statusElement, { startIndex = 0, onReach = () => {} } = {}) {
  const markers = CHECKPOINT_PATH.map((_, index) => makeMarker(index));
  markers.forEach((marker) => scene.add(marker));
  let currentIndex = Number.isInteger(startIndex) ? Math.min(Math.max(startIndex, 0), markers.length - 1) : 0;
  let announcedIndex = -1;

  function renderStatus() {
    if (statusElement) statusElement.textContent = `✦ Checkpoint ${currentIndex + 1} / ${markers.length}`;
  }
  renderStatus();

  return {
    update(playerPosition, grounded, time) {
      markers.forEach((marker, index) => {
        const active = index <= currentIndex;
        marker.userData.ring.material.emissiveIntensity = active ? 0.7 : 0.18;
        marker.userData.crystal.rotation.y = time * 0.8 + index;
        marker.userData.crystal.position.y = 1 + Math.sin(time * 2 + index) * 0.08;
        marker.userData.ring.rotation.y = Math.sin(time * 0.7 + index) * 0.12;
      });

      if (!grounded || currentIndex >= markers.length - 1) return null;
      const nextIndex = currentIndex + 1;
      const [x, z] = CHECKPOINT_PATH[nextIndex];
      const dx = playerPosition.x - x;
      const dz = playerPosition.z - z;
      if (dx * dx + dz * dz > 1.8 * 1.8) return null;

      currentIndex = nextIndex;
      renderStatus();
      announcedIndex = currentIndex;
      onReach(currentIndex);
      return { x, y: GROUND_Y, z, index: currentIndex };
    },
    get respawnPosition() {
      const [x, z] = CHECKPOINT_PATH[currentIndex];
      return { x, y: GROUND_Y, z };
    },
    get currentIndex() { return currentIndex; },
    get total() { return markers.length; }
  };
}
