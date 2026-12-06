# Sweetopia character model

The character model is already stored in this folder as:

`cute_cat_with_strawberries.glb`

The game loads it with Three.js `GLTFLoader`. Its three strawberry meshes (`Object_3`, `Object_5`, `Object_7`) are removed at load time in `src/main.js`; the cat itself is otherwise unmodified. The model contains no embedded animation clips; an experimental procedural four-leg rig exists in `src/game/CatRig.js` but is not wired in yet.

Keep the filename and capitalization exactly as shown.
