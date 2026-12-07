# Sweetopia 🍬

A cute third-person 3D adventure game built with Three.js and Vite. Candy World is the first world.

## Controls
- **Move (desktop):** WASD or arrow keys
- **Run (desktop):** Hold Shift
- **Jump (desktop):** Space
- **Look (desktop):** Hold the left or right mouse button and drag, or press Q / E
- **Move (mobile):** Floating joystick on the left side
- **Run (mobile):** Push the joystick close to its outer edge
- **Look (mobile):** Drag on the right side of the screen
- **Jump (mobile):** Double-tap the right side

## Character
Players choose one of three characters on the selection screen: cat, bunny or bear (`public/models/cute_cat.glb`, `cute_bunny.glb`, `cute_bear.glb`). All three use the same movement, camera and jump controls. The source GLBs are never edited; the only runtime tweak is hiding the duplicate bunny in the bunny file (`src/game/characterModels.js`).

**The first choice is final.** It is saved in the browser (`localStorage`, key `sweetopia.character`), later visits skip the selection screen and download only that character's model, and there is no in-game way to switch. Clearing the site's data resets it. First-time players load all three models for the selection screen; the preview cards are drawn once by a single temporary renderer that is released as soon as a character is picked.

The GLBs have no embedded animation clips, so `src/game/CharacterAnimator.js` applies the same procedural motion to every character (turning to face the heading, a walking bob, a lean when running, stretch in the air and a squash on landing). A procedural built-in cat is used as a placeholder if the cat GLB fails to load. `src/game/CatRig.js` holds an experimental four-leg rig that is not wired in yet.

## Sound
All audio is generated in code with the Web Audio API (`src/game/Audio.js`), so there are no audio files to download: a soft looping music-box tune plus sound effects for jumping, landing, candy pickups, checkpoints, respawning, choosing a character and finishing the trail. Browsers keep sound locked until the player interacts, so it starts on the first click, tap or key press. Press **M** or use the 🔊 button to mute; the choice is remembered (`localStorage`, key `sweetopia.muted`). Sound pauses while the tab is hidden.

## Progress
Collected candies and the latest checkpoint are saved in the browser (`localStorage`, key `sweetopia.progress`, code in `src/game/Progress.js`). On the next visit the collected candies stay collected and the player starts at their last checkpoint. Clearing the site's data starts a fresh game.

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
