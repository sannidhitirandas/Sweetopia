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
The cat model is stored at `public/models/cute_cat_with_strawberries.glb`. The loader removes the three separate strawberry meshes at runtime, keeps the original cat meshes, and reuses the model's original paw geometry to create four independently animated legs. Procedural animation provides idle, walk, run, jump, and landing poses because the source GLB has no embedded animation clips.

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
