import * as THREE from 'three';

export function createCat() {
  const root = new THREE.Group();
  const cream = new THREE.MeshStandardMaterial({ color: 0xffd9b5, roughness: 0.78 });
  const warm = new THREE.MeshStandardMaterial({ color: 0xf4b98f, roughness: 0.8 });
  const pink = new THREE.MeshStandardMaterial({ color: 0xf28fb5, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x49334d, roughness: 0.55 });
  const white = new THREE.MeshStandardMaterial({ color: 0xfffbf5, roughness: 0.45 });

  const sphere = (parent, material, position, scale, geometry = [0.5, 24, 18]) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(...geometry), material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };

  // Soft, round body and oversized friendly head.
  sphere(root, warm, [0, 0.58, 0], [0.48, 0.57, 0.42]);
  sphere(root, cream, [0, 1.28, 0.13], [0.61, 0.56, 0.52]);

  // Ears: tapered cones with little pink inner ears.
  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 24), cream);
    ear.position.set(side * 0.39, 1.76, 0.12);
    ear.rotation.z = side * -0.22;
    ear.castShadow = true;
    root.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.34, 20), pink);
    inner.position.set(side * 0.39, 1.77, 0.285);
    inner.rotation.z = side * -0.22;
    root.add(inner);
  });

  // Eyes, tiny nose and soft cheeks face toward +Z.
  [-1, 1].forEach((side) => {
    sphere(root, white, [side * 0.235, 1.34, 0.575], [0.105, 0.14, 0.045]);
    sphere(root, dark, [side * 0.235, 1.33, 0.615], [0.052, 0.09, 0.025]);
    sphere(root, pink, [side * 0.39, 1.12, 0.55], [0.105, 0.055, 0.025]);
  });
  sphere(root, pink, [0, 1.17, 0.625], [0.075, 0.052, 0.04]);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20, Math.PI), dark);
  smile.position.set(0, 1.095, 0.62);
  smile.rotation.z = Math.PI;
  root.add(smile);

  // Four little legs, animated as pairs while walking.
  const legs = [];
  [-1, 1].forEach((side) => {
    [-1, 1].forEach((front) => {
      const leg = sphere(root, warm, [side * 0.27, 0.19, front * 0.25], [0.16, 0.25, 0.16]);
      legs.push({ mesh: leg, phase: (side * front) > 0 ? 0 : Math.PI });
    });
  });

  // Curled tail.
  const tail = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.09, 12, 28, Math.PI * 1.5), warm);
  tail.position.set(0, 0.7, -0.43);
  tail.rotation.set(0.4, 0, -0.45);
  tail.castShadow = true;
  root.add(tail);

  root.userData.legs = legs;
  root.userData.tail = tail;
  return root;
}
