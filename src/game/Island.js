import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import grid from './islandGrid.js';

// World height of the island's ground. The player already walks at this height.
export const GROUND_Y = -1.4;

// Loads Candy Island, scaled and placed so its ground slab is centred on the origin
// with the top of the slab at GROUND_Y. The scale must match the one the collision
// grid was generated with (grid.scale).
export function loadIsland(onProgress) {
  return new Promise((resolve, reject) => {
    const url = import.meta.env.BASE_URL + 'models/candy_island.glb';
    new GLTFLoader().load(url, (gltf) => {
      const island = gltf.scene;
      const s = grid.scale;
      island.scale.setScalar(s);
      island.position.set(-s * grid.centerX, GROUND_Y - s * grid.groundY, -s * grid.centerZ);
      island.traverse((part) => {
        if (part.isMesh) {
          part.castShadow = false;   // the island is huge; only the cat casts shadows onto it
          part.receiveShadow = true;
        }
      });
      resolve(island);
    }, onProgress, reject);
  });
}
