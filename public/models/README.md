# Sweetopia character models

- `cute_cat.glb` — original cat model, including its strawberry meshes
- `cute_bunny.glb` — original bunny model
- `cute_bear.glb` — original bear model
- `candy_island.glb` — shared Candy Island world

The character-selection screen loads the three GLB files with Three.js `GLTFLoader`. A player's first pick is saved and final; later visits go straight into the world. Models are uniformly scaled to a common display height and positioned at the ground; their source geometry, mesh contents, and orientation are not edited. All three characters use the same movement, camera, and interaction controls.

These character GLBs do not contain embedded animation clips. This milestone keeps the supplied models intact rather than attempting to rig or deform them.
