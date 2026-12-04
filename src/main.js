import * as THREE from 'three';
import './style.css';
import { createWorld } from './game/World.js';

const mount = document.querySelector('#scene');
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x39244f, 12, 32);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 4.2, 13);
camera.lookAt(0, 0.5, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
mount.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffe8f4, 0x55416e, 2.1));
const keyLight = new THREE.DirectionalLight(0xfff0d9, 2.4);
keyLight.position.set(-4, 8, 5);
scene.add(keyLight);

createWorld(scene);

const orbs = [];
const colors = [0xffd66b, 0xf7a9d0, 0xb8a7f5, 0xa8e6cf];
for (let i = 0; i < 18; i += 1) {
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.08 + Math.random() * 0.12, 12, 10),
    new THREE.MeshBasicMaterial({ color: colors[i % colors.length] })
  );
  orb.position.set((Math.random() - 0.5) * 18, Math.random() * 6 - 1, -2 - Math.random() * 10);
  scene.add(orb);
  orbs.push({ mesh: orb, offset: Math.random() * Math.PI * 2, speed: 0.4 + Math.random() * 0.5 });
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const time = clock.getElapsedTime();
  orbs.forEach(({ mesh, offset, speed }) => {
    mesh.position.y = mesh.userData.baseY ?? (mesh.userData.baseY = mesh.position.y);
    mesh.position.y = mesh.userData.baseY + Math.sin(time * speed + offset) * 0.16;
    mesh.rotation.y += 0.002;
  });
  camera.position.x = Math.sin(time * 0.12) * 0.28;
  camera.lookAt(0, 0.4, 0);
  renderer.render(scene, camera);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});
