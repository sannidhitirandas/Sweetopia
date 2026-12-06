import * as THREE from 'three';

// The supplied Sketchfab model is Z-up. Sweetopia uses Three.js Y-up.
// These names are the three separate strawberry meshes in this exact GLB.
const STRAWBERRY_MESHES = ['Object_3', 'Object_5', 'Object_7'];
const PAW_MESH = 'Object_11';
const TAIL_MESH = 'Object_9';

function splitPawsBySide(geometry) {
  const source = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const position = source.getAttribute('position');
  const attributes = Object.entries(source.attributes);
  const parts = [{}, {}];
  for (const [name] of attributes) {
    parts[0][name] = [];
    parts[1][name] = [];
  }

  for (let vertex = 0; vertex < position.count; vertex += 3) {
    const centerX = (position.getX(vertex) + position.getX(vertex + 1) + position.getX(vertex + 2)) / 3;
    const side = centerX < 0 ? 0 : 1;
    for (let corner = 0; corner < 3; corner += 1) {
      const index = vertex + corner;
      for (const [name, attribute] of attributes) {
        const start = index * attribute.itemSize;
        for (let component = 0; component < attribute.itemSize; component += 1) {
          parts[side][name].push(attribute.array[start + component]);
        }
      }
    }
  }

  return parts.map((part) => {
    const result = new THREE.BufferGeometry();
    for (const [name, attribute] of attributes) {
      const data = part[name];
      result.setAttribute(name, new THREE.BufferAttribute(new attribute.array.constructor(data), attribute.itemSize, attribute.normalized));
    }
    result.computeBoundingBox();
    result.computeBoundingSphere();
    return result;
  });
}

function addAnimatedPaws(model, rig) {
  const original = model.getObjectByName(PAW_MESH);
  if (!original?.isMesh || !original.geometry?.getAttribute('position')) return;

  const pawGeometries = splitPawsBySide(original.geometry);
  const parent = original.parent;
  parent.remove(original);

  pawGeometries.forEach((geometry, sideIndex) => {
    const bounds = geometry.boundingBox;
    const centerX = (bounds.min.x + bounds.max.x) * 0.5;
    const centerY = (bounds.min.y + bounds.max.y) * 0.5;
    const topZ = bounds.max.z;
    const isLeft = sideIndex === 0;

    // Rebase the original paw geometry around a pivot at the top of the leg.
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i += 1) {
      position.setXYZ(i, position.getX(i) - centerX, position.getY(i) - centerY, position.getZ(i) - topZ);
    }
    position.needsUpdate = true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    // The original pair becomes the front legs. Matching copies form the rear pair.
    [
      { front: true, depthOffset: 0 },
      { front: false, depthOffset: 0.78 }
    ].forEach(({ front, depthOffset }) => {
      const pivot = new THREE.Group();
      pivot.position.set(centerX, centerY + depthOffset, topZ);
      const paw = new THREE.Mesh(geometry.clone(), original.material);
      paw.castShadow = true;
      paw.receiveShadow = true;
      pivot.add(paw);
      parent.add(pivot);
      rig.legs.push({
        pivot,
        front,
        phase: (isLeft === front) ? 0 : Math.PI
      });
    });
  });
}

export function prepareCatRig(model) {
  const rig = { model, legs: [], tail: model.getObjectByName(TAIL_MESH) };

  // Remove only the three known strawberry meshes; all original cat meshes remain.
  for (const name of STRAWBERRY_MESHES) {
    const berry = model.getObjectByName(name);
    if (berry?.parent) berry.parent.remove(berry);
  }

  // Split the model's original two front paws and reuse their exact geometry for four legs.
  addAnimatedPaws(model, rig);

  // Convert the original Z-up model into the game's Y-up coordinate system.
  model.rotation.x = -Math.PI / 2;
  model.updateMatrixWorld(true);
  return rig;
}

export function updateCatRig(rig, { delta, time, moving, running, grounded, landing }) {
  const frequency = running ? 13 : 9;
  const stride = running ? 0.43 : 0.25;

  for (const leg of rig.legs) {
    let target = moving ? Math.sin(time * frequency + leg.phase) * stride : 0;
    if (!grounded) target = leg.front ? -0.42 : 0.38;
    if (landing) target = leg.front ? 0.16 : -0.16;
    leg.pivot.rotation.x = THREE.MathUtils.damp(leg.pivot.rotation.x, target, 13, delta);
  }

  if (rig.tail) {
    rig.tail.rotation.z = Math.sin(time * 2.15) * (moving ? 0.15 : 0.1);
  }

  // A small whole-character breathing/bounce effect keeps idle from looking frozen.
  const idleBob = grounded && !moving ? Math.sin(time * 2.1) * 0.012 : 0;
  rig.model.position.y = rig.baseY + idleBob;
}

export function setCatRigBase(rig) {
  rig.baseY = rig.model.position.y;
}
