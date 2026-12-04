import * as THREE from 'three';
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
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffe8f4, 0x55416e, 2.1));
const keyLight = new THREE.DirectionalLight(0xfff0d9, 2.4);
keyLight.position.set(-4, 8, 5);
scene.add(keyLight);

createWorld(scene);
const cat = createCat();
cat.position.set(0, -1.4, 2.2);
scene.add(cat);

const controls = { forward: false, back: false, left: false, right: false, jump: false };
const keyMap = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'jump'
};
window.addEventListener('keydown', (event) => {
  const control = keyMap[event.code];
  if (control) { controls[control] = true; event.preventDefault(); }
});
window.addEventListener('keyup', (event) => {
  const control = keyMap[event.code];
  if (control) controls[control] = false;
});
window.addEventListener('blur', () => Object.keys(controls).forEach((key) => { controls[key] = false; }));

document.querySelectorAll('[data-control]').forEach((button) => {
  const control = button.dataset.control;
  const press = (event) => { event.preventDefault(); controls[control] = true; button.classList.add('pressed'); };
  const release = (event) => { event.preventDefault(); controls[control] = false; button.classList.remove('pressed'); };
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());
});

const clock = new THREE.Clock();
const velocity = new THREE.Vector3();
let verticalSpeed = 0;
let grounded = true;
let walkTime = 0;
const cameraTarget = new THREE.Vector3();

renderer.setAnimationLoop(() => {
  const delta = Math.min(clock.getDelta(), 0.04);
  const time = clock.elapsedTime;
  const direction = new THREE.Vector3(
    Number(controls.right) - Number(controls.left),
    0,
    Number(controls.back) - Number(controls.forward)
  );
  if (direction.lengthSq() > 0) {
    direction.normalize();
    cat.position.addScaledVector(direction, 4.1 * delta);
    cat.rotation.y = Math.atan2(direction.x, direction.z);
    walkTime += delta * 11;
  }

  // Keep the first prototype on the island while we build proper platform physics.
  const distance = Math.hypot(cat.position.x, cat.position.z);
  if (distance > 6.7) {
    cat.position.x *= 6.7 / distance;
    cat.position.z *= 6.7 / distance;
  }

  if (controls.jump && grounded) {
    verticalSpeed = 6.2;
    grounded = false;
  }
  verticalSpeed -= 15 * delta;
  cat.position.y += verticalSpeed * delta;
  if (cat.position.y <= -1.4) {
    cat.position.y = -1.4;
    verticalSpeed = 0;
    grounded = true;
  }

  cat.userData.legs.forEach(({ mesh, phase }) => {
    mesh.position.y = 0.19 + (direction.lengthSq() > 0 ? Math.abs(Math.sin(walkTime + phase)) * 0.12 : 0);
  });
  cat.userData.tail.rotation.z = -0.45 + Math.sin(time * 2.2) * 0.12;

  cameraTarget.set(cat.position.x * 0.35, 0.5, cat.position.z - 5.8);
  camera.position.lerp(new THREE.Vector3(cat.position.x * 0.35, 2.8, cat.position.z + 7.4), 1 - Math.exp(-4 * delta));
  camera.lookAt(cat.position.x * 0.35, 0.45, cat.position.z - 1.2);
  renderer.render(scene, camera);
});

const rotateNotice = document.querySelector('#rotate-notice');
const updateOrientation = () => {
  rotateNotice.hidden = window.innerWidth >= window.innerHeight;
};
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  updateOrientation();
});
updateOrientation();
