// Rectangular walkable surfaces used by Candy Island's elevated obby.
// Bounds are world-space X/Z coordinates; topY is the exact standing height.
export const platformSurfaces = [];

export function registerPlatformSurface({ minX, maxX, minZ, maxZ, topY, baseY = topY - 0.5, id }) {
  const values = [minX, maxX, minZ, maxZ, topY, baseY];
  if (!values.every(Number.isFinite) || minX >= maxX || minZ >= maxZ) {
    throw new TypeError('A platform needs finite, ordered X/Z bounds and a finite topY.');
  }

  const surface = { minX, maxX, minZ, maxZ, topY, baseY, id };
  platformSurfaces.push(surface);

  return () => {
    const index = platformSurfaces.indexOf(surface);
    if (index !== -1) platformSurfaces.splice(index, 1);
  };
}

function overlapsPlayer(surface, x, z, radius) {
  const closestX = Math.max(surface.minX, Math.min(x, surface.maxX));
  const closestZ = Math.max(surface.minZ, Math.min(z, surface.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz <= radius * radius;
}

// Find a platform crossed while descending. The player must pass from above
// its top to at/below it during this frame, preventing upward-side snapping.
export function findPlatformLanding(previousY, nextY, x, z, radius = 0.48, previousX = x, previousZ = z) {
  if (nextY > previousY) return null;

  // Sample the horizontal travel segment as well as the final position. This
  // prevents a fast fall + diagonal run from skipping a narrow platform.
  const travel = Math.hypot(x - previousX, z - previousZ);
  const samples = Math.max(1, Math.ceil(travel / Math.max(radius * 0.45, 0.12)));
  let landing = null;
  for (const surface of platformSurfaces) {
    if (previousY < surface.topY || nextY > surface.topY) continue;
    let crossedFootprint = false;
    for (let sample = 0; sample <= samples; sample += 1) {
      const t = sample / samples;
      const sampleX = previousX + (x - previousX) * t;
      const sampleZ = previousZ + (z - previousZ) * t;
      if (overlapsPlayer(surface, sampleX, sampleZ, radius)) {
        crossedFootprint = true;
        break;
      }
    }
    if (crossedFootprint && (!landing || surface.topY > landing.topY)) landing = surface;
  }
  return landing;
}

// Keep the player grounded while they remain on a platform. Leaving its
// footprint immediately removes support so gravity can take over.
export function findPlatformSupport(x, z, playerY, radius = 0.48, tolerance = 0.12) {
  let support = null;
  for (const surface of platformSurfaces) {
    if (Math.abs(playerY - surface.topY) > tolerance) continue;
    if (!overlapsPlayer(surface, x, z, radius)) continue;
    if (!support || surface.topY > support.topY) support = surface;
  }
  return support;
}


// Block horizontal movement against the vertical sides of registered obby
// pieces, while allowing the player to walk freely once standing on top.
function circleOverlapsRect(x, z, radius, surface) {
  const closestX = Math.max(surface.minX, Math.min(x, surface.maxX));
  const closestZ = Math.max(surface.minZ, Math.min(z, surface.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

export function moveWithPlatformCollision(position, dx, dz, radius = 0.5, playerHeight = 2.15) {
  const hitsSide = (x, z) => platformSurfaces.some((surface) => {
    const intersectsHeight = position.y < surface.topY - 0.12
      && position.y + playerHeight > surface.baseY + 0.05;
    return intersectsHeight && circleOverlapsRect(x, z, radius, surface);
  });

  // Substep movement so a fast frame cannot tunnel through a thin platform side.
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / Math.max(radius * 0.4, 0.1)));
  const stepX = dx / steps;
  const stepZ = dz / steps;
  for (let step = 0; step < steps; step += 1) {
    if (!hitsSide(position.x + stepX, position.z)) position.x += stepX;
    if (!hitsSide(position.x, position.z + stepZ)) position.z += stepZ;
  }
}
