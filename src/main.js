import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import './style.css';
import { createWorld } from './game/World.js';
import { createCat } from './game/Cat.js';

const mount = document.querySelector('#scene');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x39244f);
scene.fog = new THREE.Fog(0x39244f, 16, 42);
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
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
keyLight.position.set(-4, 8, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
Object.assign(keyLight.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
keyLight.shadow.camera.updateProjectionMatrix();
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
createWorld(scene);

const player = new THREE.Group();
scene.add(player);
let character = null;
let fallback = true;
let walkTime = 0;

// The GLB bundles the cat with three separate strawberry meshes (named below)
// sitting beside it. They are removed before measuring so the cat is sized and
// centred on its own.
const STRAWBERRY_NODES = ['Object_3', 'Object_5', 'Object_7'];
// The cat model faces +Z (paws at +Z, tail at -Z). If it ever walks backwards,
// set this to Math.PI.
const FACING_OFFSET = 0;

function removeStrawberries(model) {
  STRAWBERRY_NODES.forEach((name) => {
    const node = model.getObjectByName(name);
    if (node && node.parent) node.parent.remove(node);
  });
}
function fitModel(model) {
  // Preserve the GLB's original orientation; only measure and scale it.
  removeStrawberries(model);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = 2.15 / Math.max(size.y, 0.001);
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
function useFallbackCat() {
  if (character) player.remove(character);
  character = createCat();
  player.add(character);
  fallback = true;
}
useFallbackCat();
const modelUrl = import.meta.env.BASE_URL + 'models/cute_cat_with_strawberries.glb';
new GLTFLoader().load(modelUrl, (gltf) => {
  if (character) player.remove(character);
  character = gltf.scene;
  // Use the original GLB as-is: no rig edits, axis conversion, or model rotation.
  fitModel(character);
  player.add(character);
  fallback = false;
  const loading = document.querySelector('#loading');
  loading.textContent = 'Your Sweetopia cat is ready! ✨';
  setTimeout(() => loading.classList.add('hidden'), 1500);
}, undefined, (error) => {
  console.warn('Could not load public/models/cute_cat_with_strawberries.glb. Using the built-in cat instead.', error);
  const loading = document.querySelector('#loading');
  loading.textContent = 'Using the little placeholder cat for now';
  setTimeout(() => loading.classList.add('hidden'), 4500);
});
player.position.set(0, -1.4, 2.2);

const keys = { forward: false, back: false, left: false, right: false, jump: false, run: false };
const keyMap = { KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'run', ShiftRight: 'run' };
window.addEventListener('keydown', (event) => {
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
    player.position.addScaledVector(direction, (running ? 6.1 : 4.1) * delta);
    walkTime += delta * (running ? 13 : 10);
    // Turn the cat (shortest way round) to face where it is heading.
    const targetYaw = Math.atan2(direction.x, direction.z) + FACING_OFFSET;
    const yawDiff = Math.atan2(Math.sin(targetYaw - player.rotation.y), Math.cos(targetYaw - player.rotation.y));
    player.rotation.y += yawDiff * (1 - Math.exp(-14 * delta));
  }
  const distance = Math.hypot(player.position.x, player.position.z);
  if (distance > 6.7) { player.position.x *= 6.7 / distance; player.position.z *= 6.7 / distance; }
  if ((keys.jump || jumpQueued) && grounded) { verticalSpeed = 6.2; grounded = false; }
  jumpQueued = false;
  verticalSpeed -= 15 * delta;
  player.position.y += verticalSpeed * delta;
  if (player.position.y <= -1.4) {
    if (!grounded) landingTimer = 0.22;
    player.position.y = -1.4;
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
  const behind = 7.4;
  cameraPosition.set(
    player.position.x + Math.sin(cameraYaw) * behind,
    player.position.y + 2.5 + cameraPitch * 2,
    player.position.z + Math.cos(cameraYaw) * behind
  );
  camera.position.lerp(cameraPosition, 1 - Math.exp(-5 * delta));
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
