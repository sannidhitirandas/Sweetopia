# Sweetopia 🍬

A cute third-person 3D adventure game built with Three.js and Vite. Candy World is the first world.

## Controls
- **Move (desktop):** WASD or arrow keys
- **Run (desktop):** Hold Shift
- **Jump (desktop):** Space
- **Move (mobile):** Floating joystick on the left side
- **Run (mobile):** Push the joystick close to its outer edge
- **Look (mobile):** Drag on the right side of the screen
- **Jump (mobile):** Double-tap the right side

## Character
The cat model is stored at `public/models/cute_cat_with_strawberries.glb`. The game removes the three separate strawberry meshes at load time and keeps the cat as-is (no rig edits). The cat turns to face the direction it is moving. The GLB has no embedded animation clips, so the model slides and jumps as a whole; a procedural built-in cat with animated legs is used as a placeholder if the GLB fails to load. `src/game/CatRig.js` holds an experimental four-leg rig that is not wired in yet.

## Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
```

GitHub Pages deployment is configured in `.github/workflows/deploy.yml`.
