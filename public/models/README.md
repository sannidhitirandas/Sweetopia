# Sweetopia character model

The character model is already stored in this folder as:

`cute_cat_with_strawberries.glb`

The game loads it with Three.js `GLTFLoader`. Its three strawberry meshes are hidden at runtime; the original cat geometry is retained. The model contains no embedded animation clips, so Sweetopia adds procedural four-leg idle, walk, run, jump, and landing animation in `src/game/CatRig.js`.

Keep the filename and capitalization exactly as shown.
