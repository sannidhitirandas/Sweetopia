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

## Characters
The game opens on a character menu (cat, white bunny or bear). Only the chosen character's model is downloaded, the choice is remembered, and the **Change character** button in the top bar reopens the menu at any time. A character whose `.glb` is not in `public/models/` shows as "Coming soon".

Characters are listed in `src/game/characters.js`. To add or fix one, put its `.glb` in `public/models/` and edit its entry: `file` (exact filename), `remove` or `keep` (node names to delete, or the only nodes to keep, for models that bundle props or other animals), `height` and `facing` (use `Math.PI` if it walks backwards). The characters turn to face the direction they move. The models have no animation clips, so they slide and jump as a whole; a procedural built-in cat is used as a placeholder if a model fails to load. `src/game/CatRig.js` holds an experimental four-leg rig that is not wired in yet.

## World
The world is Candy Island, `public/models/candy_island.glb`, shown at 2× its original size. Its ground is one flat slab covered with props, so walking uses a simple top-down collision grid (`src/game/islandGrid.js`, used by `src/game/IslandCollision.js`) that stops the player walking through props or off the edge. The camera is pulled in when a prop is behind the player. While the island loads (or if it fails to load) the game uses a small round practice field from `src/game/World.js`.

The grid is generated from the model. Re-run it whenever the island model or its scale changes (needs Python with numpy):
```bash
python3 tools/make_island_collision.py public/models/candy_island.glb --scale 2
```
If you change the scale, pass the same value to the script; the game reads the scale from the generated grid.

## Credits
3D models are used under CC BY 4.0:
- **Cute Cat with Strawberries** by [jiayingc](https://sketchfab.com/jiayingc), https://sketchfab.com/3d-models/cute-cat-with-strawberries-769a5fa758de449e8154a6bbd33e9220
- **candy island** by [samiwaiba2001](https://sketchfab.com/samiwaiba2001), https://sketchfab.com/3d-models/candy-island-0f51283fff9e459ea2cbad306e206ad8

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
