import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';
import { createWorld } from './game/World.js';
import { createCat } from './game/Cat.js';
import { stripExtraParts } from './game/characterModels.js';
import { createCharacterAnimator } from './game/CharacterAnimator.js';
import { loadIsland, GROUND_Y } from './game/Island.js';
import { moveWithCollision, freeDistance, SPAWN, isOffIsland } from './game/IslandCollision.js';
import { findPlatformLanding, findPlatformSupport, moveWithPlatformCollision } from './game/PlatformPhysics.js';
import { createCandyTrail } from './game/CandyTrail.js';
import { createCheckpoints } from './game/Checkpoints.js';
import { getProgress, saveCandies, saveCheckpoint } from './game/Progress.js';
import { createObbyCourse } from './game/ObbyCourse.js';
import { unlock as unlockAudio, startMusic, sfx, isMuted, toggleMuted, onMuteChange } from './game/Audio.js';

const mount = document.querySelector('#scene');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x39244f);
scene.fog = new THREE.Fog(0x39244f, 16, 42); // pulled back once Candy Island is loaded
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 400);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffe8f4, 0x55416e, 2.1));
const keyLight = new THREE.DirectionalLight(0xfff0d9, 2.4);
// The light (and its shadow area) follows the player so shadows stay sharp on a big island.
const keyLightOffset = new THREE.Vector3(-4, 8, 5);
keyLight.position.copy(keyLightOffset);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
Object.assign(keyLight.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
keyLight.shadow.camera.updateProjectionMatrix();
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
scene.add(keyLight.target);
const practiceField = createWorld(scene); // small placeholder ground while Candy Island loads

const player = new THREE.Group();
scene.add(player);
let character = null;
let visual = null; // wrapper group the animator moves; the GLB inside stays untouched
let animator = null;
let fallback = false;
let walkTime = 0;
let islandReady = false;
let candyTrail = null;
let checkpoints = null;
let snapCamera = false;
player.visible = false;
const loadingEl = document.querySelector('#loading');
const selectionEl = document.querySelector('#character-select');
const selectionStatus = document.querySelector('#selection-status');
const completionEl = document.querySelector('#candy-completion');
function showCandyCompletion() {
  if (!completionEl || completionEl.classList.contains('visible')) return;
  completionEl.classList.add('visible');
  completionEl.setAttribute('aria-hidden', 'false');
  sfx.complete();
}

// Sound. Browsers keep audio locked until the player interacts, so it is unlocked on the first
// click, tap or key press (cheap to call again, so the listeners simply stay). Music starts then.
['pointerdown', 'keydown', 'touchend'].forEach((type) => window.addEventListener(type, unlockAudio, { passive: true }));
startMusic();
const muteButton = document.querySelector('#mute-toggle');
function renderMuteButton() {
  if (!muteButton) return;
  const muted = isMuted();
  muteButton.textContent = muted ? '🔇' : '🔊';
  muteButton.setAttribute('aria-pressed', String(muted));
  muteButton.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
}
renderMuteButton();
onMuteChange(renderMuteButton);
muteButton?.addEventListener('click', () => toggleMuted());

// Restart the adventure from character selection, clearing progress and explicitly
// forcing the next page load through character selection.
document.querySelector('#restart-game')?.addEventListener('click', () => {
  const confirmed = window.confirm('Restart your adventure? Your candies, checkpoints and character choice will reset.');
  if (!confirmed) return;
  try {
    localStorage.removeItem('sweetopia.progress');
    localStorage.removeItem(SAVED_CHARACTER_KEY);
  } catch { /* the session marker below is an additional selection safeguard */ }
  try { sessionStorage.setItem(RESTART_SELECTION_KEY, '1'); } catch { /* best-effort fallback */ }
  window.location.reload();
});

// Short on-screen messages (goal, controls, checkpoints). They are queued so several in a
// row show one after another instead of overwriting each other.
const toastEl = document.querySelector('#toast');
const toastQueue = [];
let toastBusy = false;
function showToast(message, duration = 3400) {
  if (!toastEl) return;
  if (toastQueue.length >= 3) toastQueue.shift(); // never build up a long backlog
  toastQueue.push({ message, duration });
  if (!toastBusy) nextToast();
}
function nextToast() {
  const next = toastQueue.shift();
  if (!next) { toastBusy = false; return; }
  toastBusy = true;
  toastEl.textContent = next.message;
  toastEl.classList.add('visible');
  setTimeout(() => {
    toastEl.classList.remove('visible');
    setTimeout(nextToast, 350); // let the fade-out finish before the next message
  }, next.duration);
}
// Tell the player what to do once they are standing in the world (character chosen AND island loaded).
let introShown = false;
function maybeShowIntro() {
  if (introShown || !islandReady || !player.visible) return;
  introShown = true;
  const total = candyTrail ? candyTrail.total : 13;
  const found = candyTrail ? candyTrail.collected : 0;
  if (candyTrail && found >= total) {
    showToast('Welcome back, Candy Island champion! 🍬 ' + found + ' / ' + total, 3600);
  } else if (found > 0 || (checkpoints && checkpoints.currentIndex > 0)) {
    // Returning player with saved progress: a short welcome instead of the full intro.
    showToast('Welcome back! 🍬 ' + found + ' / ' + total + ' candies collected', 3600);
  } else {
    showToast('🍬 Collect all ' + total + ' candies along the sparkly trail!', 4200);
    showToast(
      window.matchMedia('(pointer:coarse)').matches
        ? 'Joystick to move · drag to look · tap ↑ to jump'
        : 'WASD to move · drag the mouse to look · Space to jump',
      4200
    );
  }
}
const loader = new GLTFLoader();
const characterChoices = [
  { id: 'cat', file: 'cute_cat.glb', canvas: '#preview-cat' },
  { id: 'bunny', file: 'cute_bunny.glb', canvas: '#preview-bunny' },
  { id: 'bear', file: 'cute_bear.glb', canvas: '#preview-bear' }
];
// Remember the last character for ordinary return visits. Pressing Restart clears this
// preference and sets a one-time session flag so the next load always shows character selection.
const SAVED_CHARACTER_KEY = 'sweetopia.character';
const RESTART_SELECTION_KEY = 'sweetopia.forceCharacterSelection';
function readSavedCharacter() {
  try { return localStorage.getItem(SAVED_CHARACTER_KEY); } catch { return null; }
}
function saveCharacter(id) {
  try { localStorage.setItem(SAVED_CHARACTER_KEY, id); } catch { /* choice lasts this visit only */ }
}
function fitModel(model) {
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 2.15 / Math.max(size.y, 0.001);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.traverse((part) => { if (part.isMesh) { part.castShadow = true; part.receiveShadow = true; [].concat(part.material || []).forEach((material) => { material.side = THREE.DoubleSide; }); } });
}
// The preview cards show a still picture, so they are drawn once. A single shared off-screen
// WebGL renderer renders each character and copies the result into the card's plain 2D canvas;
// the renderer (and its GPU context) is released as soon as selection is over. This replaces
// three always-running renderers, which wasted GPU time and WebGL contexts.
let previewRenderer = null;
function renderPreview(canvas, sourceModel) {
  if (!previewRenderer) {
    previewRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); previewRenderer.setSize(190, 190, false);
    previewRenderer.outputColorSpace = THREE.SRGBColorSpace; previewRenderer.toneMapping = THREE.ACESFilmicToneMapping; previewRenderer.toneMappingExposure = 1.12;
  }
  const previewScene = new THREE.Scene();
  previewScene.add(new THREE.HemisphereLight(0xffeff8, 0x55416e, 2.2));
  const light = new THREE.DirectionalLight(0xffffff, 2.4); light.position.set(-3, 5, 5); previewScene.add(light);
  previewScene.add(sourceModel.clone(true));
  const previewCamera = new THREE.PerspectiveCamera(34, 1, 0.1, 30); previewCamera.position.set(0, 1.25, 4.7); previewCamera.lookAt(0, 0.92, 0);
  previewRenderer.render(previewScene, previewCamera);
  const source = previewRenderer.domElement; // copy in the same task, before the browser clears the frame
  canvas.width = source.width; canvas.height = source.height;
  canvas.getContext('2d')?.drawImage(source, 0, 0);
}
function releasePreviewRenderer() {
  if (!previewRenderer) return;
  previewRenderer.dispose(); previewRenderer.forceContextLoss(); previewRenderer = null;
}
function startGame(choice) {
  if (!choice.model) return;
  if (visual) player.remove(visual);
  character = choice.model.clone(true);
  visual = new THREE.Group(); visual.add(character); player.add(visual);
  // The bear asset faces the opposite local direction from the cat and bunny.
  // Compensate at the visual wrapper so the original GLB stays untouched.
  animator = createCharacterAnimator(visual); fallback = Boolean(choice.isFallback);
  // Start at the latest checkpoint reached (the spawn point for a new player).
  const start = islandReady && checkpoints ? checkpoints.respawnPosition : null;
  if (start) { player.position.set(start.x, start.y, start.z); snapCamera = true; }
  else player.position.set(islandReady ? SPAWN.x : 0, GROUND_Y, islandReady ? SPAWN.z : 2.2);
  player.rotation.set(0, 0, 0); player.visible = true;
  selectionEl.classList.add('hidden'); loadingEl.classList.add('hidden');
  maybeShowIntro();
}
function loadChoice(choice, { preview = true } = {}) {
  return new Promise((resolve) => {
    const url = import.meta.env.BASE_URL + 'models/' + choice.file;
    loader.load(url, (gltf) => {
      // Someone already picked a character while this one was still downloading: discard it.
      if (character) { resolve({ choice, ok: false }); return; }
      choice.model = gltf.scene; stripExtraParts(choice.model, choice.id); fitModel(choice.model);
      const canvas = preview && document.querySelector(choice.canvas); if (canvas) renderPreview(canvas, choice.model);
      const button = document.querySelector('[data-character="' + choice.id + '"]'); if (button) button.disabled = false;
      resolve({ choice, ok: true });
    }, undefined, (error) => {
      console.warn('Could not load ' + url, error);
      if (character) { resolve({ choice, ok: false }); return; } // a character is already in play
      if (choice.id === 'cat') {
        choice.model = createCat(); fitModel(choice.model); choice.isFallback = true;
        const canvas = preview && document.querySelector(choice.canvas); if (canvas) renderPreview(canvas, choice.model);
        const button = document.querySelector('[data-character="' + choice.id + '"]'); if (button) button.disabled = false;
      } else { const button = document.querySelector('[data-character="' + choice.id + '"]'); if (button) button.disabled = true; }
      resolve({ choice, ok: false });
    });
  });
}
document.querySelector('#continue-exploring')?.addEventListener('click', () => {
  completionEl?.classList.remove('visible');
  completionEl?.setAttribute('aria-hidden', 'true');
});
document.querySelectorAll('[data-character]').forEach((button) => button.addEventListener('click', () => {
  const choice = characterChoices.find((item) => item.id === button.dataset.character);
  if (character || !choice?.model) return; // already playing: the choice is final
  saveCharacter(choice.id); startGame(choice); sfx.select();
  // The other characters are no longer needed: free the preview renderer and drop their models.
  releasePreviewRenderer();
  characterChoices.forEach((item) => { if (item !== choice) item.model = null; });
}));

// First-time players and players who pressed Restart load all three characters for selection.
// Ordinary returning visits load only the previously chosen character.
function showSelection() {
  selectionEl.classList.remove('hidden');
  Promise.all(characterChoices.map((choice) => loadChoice(choice))).then((results) => {
    releasePreviewRenderer();
    if (character) return; // already picked while the others were still loading
    const available = results.filter((result) => result.choice.model).length;
    selectionStatus.textContent = available === 3 ? 'Choose your little adventurer' : 'Some characters could not load. Choose an available friend.';
    selectionEl.classList.add('ready'); loadingEl.textContent = 'Choose your Sweetopia character ✨';
  });
}
let forceCharacterSelection = false;
try {
  forceCharacterSelection = sessionStorage.getItem(RESTART_SELECTION_KEY) === '1';
  sessionStorage.removeItem(RESTART_SELECTION_KEY);
} catch { /* localStorage removal remains the fallback */ }
const savedChoice = forceCharacterSelection ? null : characterChoices.find((item) => item.id === readSavedCharacter());
if (savedChoice) {
  selectionEl.classList.add('hidden');
  loadingEl.textContent = 'Loading your adventurer…';
  loadChoice(savedChoice, { preview: false }).then(() => {
    if (savedChoice.model) startGame(savedChoice);
    else showSelection(); // their model could not load: fall back to the selection screen
  });
} else {
  showSelection();
}
player.position.set(0, GROUND_Y, 2.2);
const keys = { forward: false, back: false, left: false, right: false, jump: false, run: false, lookLeft: false, lookRight: false };
const keyMap = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'run', ShiftRight: 'run', KeyQ: 'lookLeft', KeyE: 'lookRight' };
window.addEventListener('keydown', (event) => {
  if (event.code === 'KeyM' && !event.repeat) { toggleMuted(); return; }
  const control = keyMap[event.code];
  if (control) { keys[control] = true; event.preventDefault(); }
});
window.addEventListener('keyup', (event) => {
  const control = keyMap[event.code];
  if (control) keys[control] = false;
});
window.addEventListener('blur', () => Object.keys(keys).forEach((key) => { keys[key] = false; }));

// Dynamic joystick appears under the first touch on the left side.
const joystick = document.createElement('div');
joystick.className = 'floating-joystick';
joystick.innerHTML = '<div class="joystick-ring"><div class="joystick-knob"></div></div>';
document.querySelector('#app').appendChild(joystick);
const knob = joystick.querySelector('.joystick-knob');
const stick = { active: false, pointerId: null, x: 0, y: 0, dx: 0, dy: 0 };
let lookPointer = null;
let lastLookX = 0;
let lastLookY = 0;
let cameraYaw = 0;
// Soft-follow camera: remember which way the character last travelled, and pause the
// automatic recentering for a moment after the player looks around by hand.
let playerFacingYaw = 0;
let manualCameraHold = 0;
let cameraPitch = 0.16;
let jumpQueued = false;
function hideStick() {
  stick.active = false; stick.pointerId = null; stick.dx = 0; stick.dy = 0;
  joystick.classList.remove('visible');
  knob.style.transform = 'translate(0px, 0px)';
}
function moveStick(event) {
  const dx = event.clientX - stick.x;
  const dy = event.clientY - stick.y;
  const length = Math.hypot(dx, dy);
  const ratio = length > 48 ? 48 / length : 1;
  const x = dx * ratio; const y = dy * ratio;
  stick.dx = x / 48; stick.dy = y / 48;
  knob.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
}
renderer.domElement.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse') {
    // Desktop: hold the left or right mouse button and drag to look around.
    if (event.button !== 0 && event.button !== 2) return;
    lookPointer = event.pointerId; lastLookX = event.clientX; lastLookY = event.clientY;
    renderer.domElement.setPointerCapture(event.pointerId);
    renderer.domElement.classList.add('looking');
    return;
  }
  event.preventDefault();
  if (event.clientX < window.innerWidth * 0.52 && !stick.active) {
    stick.active = true; stick.pointerId = event.pointerId;
    const appBounds = document.querySelector('#app').getBoundingClientRect();
    const stickInset = 60;
    stick.x = Math.max(appBounds.left + stickInset, Math.min(event.clientX, appBounds.right - stickInset));
    stick.y = Math.max(appBounds.top + stickInset, Math.min(event.clientY, appBounds.bottom - stickInset));
    joystick.style.left = stick.x + 'px'; joystick.style.top = stick.y + 'px';
    joystick.classList.add('visible');
    moveStick(event);
  } else {
    lookPointer = event.pointerId; lastLookX = event.clientX; lastLookY = event.clientY;
  }
});
renderer.domElement.addEventListener('pointermove', (event) => {
  if (stick.active && event.pointerId === stick.pointerId) {
    event.preventDefault(); moveStick(event);
  } else if (event.pointerId === lookPointer) {
    const dx = event.clientX - lastLookX; const dy = event.clientY - lastLookY;
    cameraYaw -= dx * 0.006;
    manualCameraHold = 2.5; // mouse or touch look pauses auto-recentering
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.004, -0.05, 0.72);
    lastLookX = event.clientX; lastLookY = event.clientY;
  }
});
function releasePointer(event) {
  if (event.pointerId === stick.pointerId) hideStick();
  if (event.pointerId === lookPointer) { lookPointer = null; renderer.domElement.classList.remove('looking'); }
}
renderer.domElement.addEventListener('pointerup', releasePointer);
renderer.domElement.addEventListener('pointercancel', releasePointer);
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
const mobileJumpButton = document.querySelector('#mobile-jump');
mobileJumpButton?.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  jumpQueued = true;
  mobileJumpButton.classList.add('pressed');
});
const releaseMobileJump = () => mobileJumpButton?.classList.remove('pressed');
mobileJumpButton?.addEventListener('pointerup', releaseMobileJump);
mobileJumpButton?.addEventListener('pointercancel', releaseMobileJump);
mobileJumpButton?.addEventListener('pointerleave', releaseMobileJump);

const clock = new THREE.Clock();
let verticalSpeed = 0;
let grounded = true;
let landingTimer = 0;
const cameraPosition = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

// Candy Island. Until it has loaded (or if it fails) the player stays on the small
// practice field with the simple round boundary.
loadIsland((event) => {
  if (event.lengthComputable && event.total > 0) {
    const percent = Math.min(99, Math.round((100 * event.loaded) / event.total));
    loadingEl.textContent = 'Loading Candy Island… ' + percent + '%';
  }
}).then((island) => {
  scene.add(island);
  createObbyCourse(scene).catch((error) => {
    console.warn('Could not load Candy Island obby assets. The main island remains playable.', error);
  });
  const saved = getProgress();
  candyTrail = createCandyTrail(scene, document.querySelector('#candy-count'), showCandyCompletion, {
    initialCollected: saved.candies,
    onCollect: (indices) => { saveCandies(indices); sfx.candy(indices.length); }
  });
  checkpoints = createCheckpoints(scene, document.querySelector('#checkpoint-status'), {
    startIndex: saved.checkpoint,
    onReach: (index) => { saveCheckpoint(index); sfx.checkpoint(); }
  });
  scene.remove(practiceField);
  scene.fog.near = 45;
  scene.fog.far = 140;
  const start = checkpoints.respawnPosition; // the latest saved checkpoint (the spawn point when new)
  player.position.set(start.x, start.y, start.z);
  verticalSpeed = 0;
  grounded = true;
  snapCamera = true;
  islandReady = true;
  loadingEl.textContent = 'Candy Island is ready ✨';
  maybeShowIntro();
}, (error) => {
  console.warn('Could not load public/models/candy_island.glb. Staying on the practice field.', error);
  loadingEl.textContent = 'Candy Island could not load. Using the practice field for now.';
});

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.04);
  const time = clock.elapsedTime;
  // Q / E turn the camera left / right (desktop keyboard alternative to mouse-drag look).
  // Holding either key also pauses the automatic recentering below.
  const lookKeys = Number(keys.lookLeft) - Number(keys.lookRight);
  cameraYaw += lookKeys * 1.9 * delta;
  if (lookKeys !== 0) manualCameraHold = 2.5;
  const forward = Number(keys.forward) + Math.max(0, -stick.dy);
  const backward = Number(keys.back) + Math.max(0, stick.dy);
  const left = Number(keys.left) + Math.max(0, -stick.dx);
  const right = Number(keys.right) + Math.max(0, stick.dx);
  const moveX = right - left; const moveZ = backward - forward;
  const moving = Math.hypot(moveX, moveZ) > 0.12;
  const running = moving && (keys.run || Math.hypot(stick.dx, stick.dy) > 0.82);
  let moveDirection = null;
  if (moving) {
    const local = new THREE.Vector3(moveX, 0, moveZ).normalize();
    const direction = new THREE.Vector3(
      local.x * Math.cos(cameraYaw) + local.z * Math.sin(cameraYaw),
      0,
      -local.x * Math.sin(cameraYaw) + local.z * Math.cos(cameraYaw)
    );
    moveDirection = direction;
    // Remember the last travel heading so the camera can ease back behind it when input stops.
    playerFacingYaw = Math.atan2(-direction.x, -direction.z);
    // The visual animator faces the actual world-space movement direction.
    // Do not rotate the parent by cameraYaw as that would rotate the heading twice.
    const step = (running ? 6.1 : 4.1) * delta;
    if (islandReady) {
      // Resolve obby sides first, then the island's baked-in collision grid.
      const allowed = { x: player.position.x, y: player.position.y, z: player.position.z };
      moveWithPlatformCollision(allowed, direction.x * step, direction.z * step);
      moveWithCollision(
        player.position,
        allowed.x - player.position.x,
        allowed.z - player.position.z
      );
    }
    else player.position.addScaledVector(direction, step);
    walkTime += delta * (running ? 13 : 10);}
  if (!islandReady) {
    const distance = Math.hypot(player.position.x, player.position.z);
    if (distance > 6.7) { player.position.x *= 6.7 / distance; player.position.z *= 6.7 / distance; }
  }
  if ((keys.jump || jumpQueued) && grounded) { verticalSpeed = 6.2; grounded = false; if (player.visible) sfx.jump(); }
  jumpQueued = false;
  const previousY = player.position.y;
  const previousX = player.position.x;
  const previousZ = player.position.z;
  verticalSpeed -= 15 * delta;
  player.position.y += verticalSpeed * delta;

  // Elevated obby surfaces catch the player only when descending through
  // their top. Staying inside a platform footprint keeps the player grounded.
  const platformLanding = verticalSpeed <= 0
    ? findPlatformLanding(previousY, player.position.y, player.position.x, player.position.z, 0.48, previousX, previousZ)
    : null;
  const platformSupport = platformLanding || findPlatformSupport(
    player.position.x, player.position.z, player.position.y
  );

  if (platformSupport) {
    if (!grounded) { landingTimer = 0.22; sfx.land(Math.min(1, -verticalSpeed / 12)); }
    player.position.y = platformSupport.topY;
    verticalSpeed = 0;
    grounded = true;
  } else {
    const onIslandGround = !islandReady || !isOffIsland(player.position.x, player.position.z);
    if (onIslandGround && player.position.y <= GROUND_Y) {
      if (!grounded) { landingTimer = 0.22; sfx.land(Math.min(1, -verticalSpeed / 12)); }
      player.position.y = GROUND_Y;
      verticalSpeed = 0;
      grounded = true;
    } else {
      grounded = false;
    }
  }

  if (islandReady && player.visible && checkpoints) {
    const reached = checkpoints.update(player.position, grounded, time);
    if (reached) {
      showToast(
        '✦ Checkpoint ' + (reached.index + 1) + ' reached!' + (reached.index === 1 ? ' If you fall, you restart here.' : ''),
        reached.index === 1 ? 3800 : 2200
      );
    }
    // Falling below the island returns the player to their latest reached marker.
    if (player.position.y < GROUND_Y - 10) {
      const respawn = checkpoints.respawnPosition;
      player.position.set(respawn.x, respawn.y, respawn.z);
      verticalSpeed = 0;
      grounded = true;
      landingTimer = 0;
      snapCamera = true;
      showToast('Whoops! Back to checkpoint ' + (checkpoints.currentIndex + 1) + ' ✦', 2200);
      sfx.respawn();
    }
  }
  if (landingTimer > 0) landingTimer = Math.max(0, landingTimer - delta);
  if (islandReady && player.visible && candyTrail) candyTrail.update(player.position, time);
  if (animator) animator.update(delta, time, { moveDirection, moving, running, grounded, verticalSpeed });
  if (fallback && character && character.userData.legs) {
    character.userData.legs.forEach(({ mesh, phase }) => {
      mesh.position.y = 0.19 + (moving ? Math.abs(Math.sin(walkTime + phase)) * 0.12 : 0);
    });
    character.userData.tail.rotation.z = -0.45 + Math.sin(time * 2.2) * 0.12;
  }
  keyLight.position.copy(player.position).add(keyLightOffset);
  keyLight.target.position.copy(player.position);
  // Keep the camera behind the character while moving, not just after movement stops.
  // Mouse, touch and Q/E look remain in control briefly before the camera eases back.
  manualCameraHold = Math.max(0, manualCameraHold - delta);
  if (moving && manualCameraHold <= 0) {
    const yawDelta = Math.atan2(
      Math.sin(playerFacingYaw - cameraYaw),
      Math.cos(playerFacingYaw - cameraYaw)
    );
    // Follow the current travel heading smoothly, including full turns.
    cameraYaw += yawDelta * (1 - Math.exp(-4.2 * delta));
  } else if (!moving && manualCameraHold <= 0) {
    const yawDelta = Math.atan2(
      Math.sin(playerFacingYaw - cameraYaw),
      Math.cos(playerFacingYaw - cameraYaw)
    );
    // When idle, recenter gently without forcing a large camera swing.
    if (Math.abs(yawDelta) < 1.4) cameraYaw += yawDelta * (1 - Math.exp(-2.2 * delta));
  }
  // Camera sits behind the player, but is pulled in when a prop is in the way.
  const behindWanted = 7.4;
  const backX = Math.sin(cameraYaw);
  const backZ = Math.cos(cameraYaw);
  let behind = behindWanted;
  if (islandReady) {
    const clear = freeDistance(player.position.x, player.position.z, backX, backZ, behindWanted);
    if (clear < behindWanted) behind = Math.max(1.8, clear - 0.5);
  }
  cameraPosition.set(
    player.position.x + backX * behind,
    player.position.y + 2.5 + cameraPitch * 2,
    player.position.z + backZ * behind
  );
  if (snapCamera) { camera.position.copy(cameraPosition); snapCamera = false; }
  else camera.position.lerp(cameraPosition, 1 - Math.exp(-5 * delta));
  lookTarget.set(player.position.x, player.position.y + 0.85, player.position.z);
  camera.lookAt(lookTarget);
  renderer.render(scene, camera);
});

const rotateNotice = document.querySelector('#rotate-notice');
const updateOrientation = () => { rotateNotice.hidden = window.innerWidth >= window.innerHeight; };
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateOrientation();
});
updateOrientation();
