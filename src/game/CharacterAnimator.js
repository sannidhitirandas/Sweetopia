import * as THREE from 'three';

// The character GLBs have no skeleton or animation clips, so every character gets
// the same procedural motion applied to a wrapper group around the untouched model:
// turn to face the heading, hop/waddle while walking, lean when running,
// stretch in the air, squash on landing and a soft idle breath.
// The wrapper's origin is the character's feet, so scaling and tilting pivot there.

const FACING_OFFSET = 0; // models face +Z; set to Math.PI if one ever walks backwards
const LAND_TIME = 0.22;
const damp = (current, target, rate, delta) => current + (target - current) * (1 - Math.exp(-rate * delta));
const shortestAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createCharacterAnimator(visual, facingOffset = 0) {
  visual.rotation.order = 'YXZ';
  const s = { yaw: 0, phase: 0, bob: 0, pitch: 0, roll: 0, stretch: 0, landTimer: 0, wasGrounded: true };

  return {
    update(delta, time, { moveDirection, moving, running, grounded, verticalSpeed }) {
      if (moveDirection) {
        const targetYaw = Math.atan2(moveDirection.x, moveDirection.z) + facingOffset;
        s.yaw += shortestAngle(targetYaw - s.yaw) * (1 - Math.exp(-14 * delta));
      }
      if (grounded && !s.wasGrounded) s.landTimer = LAND_TIME;
      s.wasGrounded = grounded;
      s.landTimer = Math.max(0, s.landTimer - delta);

      const walking = moving && grounded;
      if (walking) s.phase += delta * (running ? 13 : 10);

      let bob = 0;
      let roll = 0;
      let pitch = 0;
      let stretch = 0;
      if (!grounded) {
        stretch = THREE.MathUtils.clamp(verticalSpeed * 0.018, -0.07, 0.12);
        pitch = moving ? 0.12 : 0;
      } else if (walking) {
        bob = Math.abs(Math.sin(s.phase)) * (running ? 0.11 : 0.07);
        roll = Math.sin(s.phase) * (running ? 0.07 : 0.1);
        pitch = running ? 0.17 : 0.05;
        stretch = Math.sin(s.phase * 2) * 0.025;
      } else {
        roll = Math.sin(time * 1.3) * 0.015;
        stretch = Math.sin(time * 2.2) * 0.012;
      }
      if (s.landTimer > 0) stretch = -0.16 * Math.sin(Math.PI * (1 - s.landTimer / LAND_TIME));

      s.bob = damp(s.bob, bob, 20, delta);
      s.roll = damp(s.roll, roll, 18, delta);
      s.pitch = damp(s.pitch, pitch, 12, delta);
      s.stretch = damp(s.stretch, stretch, 22, delta);

      const height = 1 + s.stretch;
      const width = 1 / Math.sqrt(height); // keep volume roughly constant
      visual.rotation.set(s.pitch, s.yaw, s.roll);
      visual.scale.set(width, height, width);
      visual.position.y = s.bob;
    }
  };
}
