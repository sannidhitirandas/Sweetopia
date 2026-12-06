import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';
import { createWorld } from './game/World.js';
import { createCat } from './game/Cat.js';
import { CHARACTERS, getCharacter, loadSavedCharacterId, saveCharacterId } from './game/characters.js';
import { createCharacterSelect } from './game/CharacterSelect.js';
import { loadIsland, GROUND_Y } from './game/Island.js';
import { moveWithCollision, freeDistance, SPAWN } from './game/IslandCollision.js';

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
player.visible = false; // shown once a character has been picked
scene.add(player);
let character = null;
let fallback = true;
let walkTime = 0;
let facingOffset = 0; // per-character extra turn; see `facing` in characters.js
const gltfLoader = new GLTFLoader();
const loadedCharacters = new Map(); // id -> prepared model, so switching back is instant

function applyKeep(model, names) {
  const keepSet = new Set();
  names.forEach((name) => {
    const node = model.getObjectByName(name);
    if (!node) return;
    node.traverse((part) => keepSet.add(part));
    for (let up = node.parent; up; up = up.parent) keepSet.add(up);
  });
  if (!keepSet.size) return; // none of the names were found: keep everything rather than an empty model
  const drop = [];
  model.traverse((part) => { if (!keepSet.has(part)) drop.push(part); });
  drop.forEach((part) => { if (part.parent) part.parent.remove(part); });
}
function fitModel(model, def) {
  // Preserve the GLB's original orientation; only trim extras, measure and scale it.
  if (def.keep) applyKeep(model, def.keep);
  def.remove.forEach((name) => {
    const node = model.getObjectByName(name);
    if (node && node.parent) node.parent.remove(node);
  });
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = def.height / Math.max(size.y, 0.001);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
  model.traverse((part) => {
    if (part.isMesh) {
      part.castShadow = true;
      part.receiveShadow = true;
      [].concat(part.material || []).forEach((material) => { material.side = THREE.DoubleSide; });
    }
  });
}
function showCharacter(model, offset, isFallback) {
  if (character) player.remove(character);
  character = model;
  player.add(character);
  fallback = isFallback;
  facingOffset = offset;
  player.visible = true;
}

// The little status pill at the top. It follows Candy Island's loading and the chosen character's.
const loadingEl = document.querySelector('#loading');
let statusTimer = 0;
let islandState = null; // null = still loading, true = loaded, false = failed
let pendingName = null; // name of the character being loaded right now
let failedName = null; // a character that could not load (placeholder or previous one stays)
let currentId = null;
let currentName = null;
let loadToken = 0;
function setStatus(text, hideAfter) {
  clearTimeout(statusTimer);
  loadingEl.textContent = text;
  loadingEl.classList.remove('hidden');
  if (hideAfter) statusTimer = setTimeout(() => loadingEl.classList.add('hidden'), hideAfter);
}
function updateStatus() {
  if (pendingName) return setStatus('Loading ' + pendingName + '…');
  if (failedName) {
    const note = currentName ? 'Could not load ' + failedName + ', so you are still ' + currentName : 'Could not load ' + failedName + ', so here is a placeholder cat';
    return setStatus(note, 4500);
  }
  if (currentId === null) {
    if (islandState === false) setStatus('Candy Island could not load, so here is the practice field for now', 4500);
    else if (islandState) setStatus('Candy Island is ready. Pick your friend!', 3000);
    return;
  }
  if (islandState === null) return setStatus('Loading Candy Island…');
  if (islandState) return setStatus('Welcome to Candy Island! ✨', 1500);
  return setStatus('Candy Island could not load, so here is the practice field for now', 4500);
}

function chooseCharacter(def) {
  saveCharacterId(def.id);
  if (def.id === currentId) { failedName = null; updateStatus(); return; }
  const token = ++loadToken;
  failedName = null;
  const cached = loadedCharacters.get(def.id);
  if (cached) {
    showCharacter(cached, def.facing, false);
    currentId = def.id; currentName = def.name; pendingName = null;
    updateStatus();
    return;
  }
  pendingName = def.name;
  updateStatus();
  const url = import.meta.env.BASE_URL + 'models/' + def.file;
  gltfLoader.load(url, (gltf) => {
    const model = gltf.scene;
    fitModel(model, def);
    loadedCharacters.set(def.id, model);
    if (token !== loadToken) return; // the player has already picked someone else
    showCharacter(model, def.facing, false);
    currentId = def.id; currentName = def.name; pendingName = null;
    updateStatus();
  }, undefined, (error) => {
    console.warn('Could not load public/models/' + def.file + '.', error);
    if (token !== loadToken) return;
    pendingName = null;
    failedName = def.name;
    if (currentId === null) { showCharacter(createCat(), 0, true); currentId = 'placeholder'; currentName = 'the placeholder cat'; }
    updateStatus();
  });
}

const select = createCharacterSelect({
  characters: CHARACTERS,
  baseUrl: import.meta.env.BASE_URL,
  lastId: loadSavedCharacterId(),
  onChoose: chooseCharacter,
  onOpen: () => {
    Object.keys(keys).forEach((key) => { keys[key] = false; }); // stop walking while the menu is open
    hideStick();
    lookPointer = null;
  },
});
document.querySelector('#change-character').addEventListener('click', () => select.open());
player.position.set(0, GROUND_Y, 2.2);

const keys = { forward: false, back: false, left: false, right: false, jump: false, run: false };
const keyMap = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'run', ShiftRight: 'run' };
window.addEventListener('keydown', (event) => {
  if (select.isOpen()) return; // let Space/Enter work on the menu buttons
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
  if (event.pointerType === 'mouse') return;
  event.preventDefault();
  if (event.clientX < window.innerWidth * 0.52 && !stick.active) {
    stick.active = true; stick.pointerId = event.pointerId;
    stick.x = event.clientX; stick.y = event.clientY;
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
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + dy * 0.004, -0.05, 0.72);
    lastLookX = event.clientX; lastLookY = event.clientY;
  }
});
function releasePointer(event) {
  if (event.pointerId === stick.pointerId) hideStick();
  if (event.pointerId === lookPointer) lookPointer = null;
}
renderer.domElement.addEventListener('pointerup', releasePointer);
renderer.domElement.addEventListener('pointercancel', releasePointer);
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());
let lastTap = 0;
renderer.domElement.addEventListener('click', (event) => {
  if (event.pointerType === 'mouse' || event.clientX < window.innerWidth * 0.52) return;
  const now = performance.now();
  if (now - lastTap < 320) jumpQueued = true;
  lastTap = now;
});

const clock = new THREE.Clock();
let verticalSpeed = 0;
let grounded = true;
let landingTimer = 0;
const cameraPosition = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

// Candy Island. Until it has loaded (or if it fails) the player stays on the small
// practice field with the simple round boundary.
let islandReady = false;
let snapCamera = false;
loadIsland((event) => {
  if (islandState === null && !pendingName && event.lengthComputable && event.total > 0) {
    const percent = Math.min(99, Math.round((100 * event.loaded) / event.total));
    setStatus('Loading Candy Island… ' + percent + '%');
  }
}).then((island) => {
  scene.add(island);
  scene.remove(practiceField);
  scene.fog.near = 45;
  scene.fog.far = 140;
  player.position.set(SPAWN.x, GROUND_Y, SPAWN.z);
  verticalSpeed = 0;
  grounded = true;
  snapCamera = true;
  islandReady = true;
  islandState = true;
  updateStatus();
}, (error) => {
  console.warn('Could not load public/models/candy_island.glb. Staying on the practice field.', error);
  islandState = false;
  updateStatus();
});

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.04);
  const time = clock.elapsedTime;
  const forward = Number(keys.forward) + Math.max(0, -stick.dy);
  const backward = Number(keys.back) + Math.max(0, stick.dy);
  const left = Number(keys.left) + Math.max(0, -stick.dx);
  const right = Number(keys.right) + Math.max(0, stick.dx);
  const moveX = right - left; const moveZ = backward - forward;
  const moving = Math.hypot(moveX, moveZ) > 0.12;
  const running = moving && (keys.run || Math.hypot(stick.dx, stick.dy) > 0.82);
  if (moving) {
    const local = new THREE.Vector3(moveX, 0, moveZ).normalize();
    const direction = new THREE.Vector3(
      local.x * Math.cos(cameraYaw) + local.z * Math.sin(cameraYaw),
      0,
      -local.x * Math.sin(cameraYaw) + local.z * Math.cos(cameraYaw)
    );
    const step = (running ? 6.1 : 4.1) * delta;
    if (islandReady) moveWithCollision(player.position, direction.x * step, direction.z * step);
    else player.position.addScaledVector(direction, step);
    walkTime += delta * (running ? 13 : 10);
    // Turn the cat (shortest way round) to face where it is heading.
    const targetYaw = Math.atan2(direction.x, direction.z) + facingOffset;
    const yawDiff = Math.atan2(Math.sin(targetYaw - player.rotation.y), Math.cos(targetYaw - player.rotation.y));
    player.rotation.y += yawDiff * (1 - Math.exp(-14 * delta));
  }
  if (!islandReady) {
    const distance = Math.hypot(player.position.x, player.position.z);
    if (distance > 6.7) { player.position.x *= 6.7 / distance; player.position.z *= 6.7 / distance; }
  }
  if ((keys.jump || jumpQueued) && grounded) { verticalSpeed = 6.2; grounded = false; }
  jumpQueued = false;
  verticalSpeed -= 15 * delta;
  player.position.y += verticalSpeed * delta;
  if (player.position.y <= GROUND_Y) {
    if (!grounded) landingTimer = 0.22;
    player.position.y = GROUND_Y;
    verticalSpeed = 0;
    grounded = true;
  }
  if (landingTimer > 0) landingTimer = Math.max(0, landingTimer - delta);
  if (fallback && character && character.userData.legs) {
    character.userData.legs.forEach(({ mesh, phase }) => {
      mesh.position.y = 0.19 + (moving ? Math.abs(Math.sin(walkTime + phase)) * 0.12 : 0);
    });
    character.userData.tail.rotation.z = -0.45 + Math.sin(time * 2.2) * 0.12;
  }
  keyLight.position.copy(player.position).add(keyLightOffset);
  keyLight.target.position.copy(player.position);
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

// Start on the character menu; the island keeps loading behind it.
select.open();
