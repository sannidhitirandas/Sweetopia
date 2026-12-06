import * as THREE from 'three';

// The small placeholder "practice field". It is shown while Candy Island loads, and
// stays as the fallback if the island fails to load. Returns the group holding it all.
export function createWorld(scene) {
  const world = new THREE.Group();
  scene.add(world);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(8, 64),
    new THREE.MeshStandardMaterial({ color: 0x9b6eaa, roughness: 0.9 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.4;
  ground.receiveShadow = true;
  world.add(ground);

  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.8, 0.45, 48),
    new THREE.MeshStandardMaterial({ color: 0xf4a8cb, roughness: 0.55 })
  );
  platform.position.set(0, -0.9, 0);
  platform.castShadow = true;
  platform.receiveShadow = true;
  world.add(platform);

  const colors = [0xffd66b, 0xa8e6cf, 0xf6a6c9, 0xb9a7f5];
  for (let i = 0; i < 28; i += 1) {
    const angle = (i / 28) * Math.PI * 2;
    const radius = 3.3 + (i % 3) * 0.45;
    const sprinkle = new THREE.Mesh(
      new THREE.SphereGeometry(0.09 + (i % 2) * 0.035, 12, 10),
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.45 })
    );
    sprinkle.position.set(Math.cos(angle) * radius, -0.15 + (i % 4) * 0.12, Math.sin(angle) * radius);
    world.add(sprinkle);
  }

  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xffe7f3, roughness: 1 });
  for (let i = 0; i < 7; i += 1) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 3; j += 1) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.55 + (j === 1 ? 0.18 : 0), 16, 12),
        cloudMaterial
      );
      puff.position.set((j - 1) * 0.55, j === 1 ? 0.15 : 0, 0);
      cloud.add(puff);
    }
    cloud.position.set((i - 3) * 3.2, 2.2 + (i % 2) * 0.7, -5 - (i % 3) * 2);
    world.add(cloud);
  }
  return world;
}
