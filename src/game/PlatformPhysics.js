// Rectangular walkable surfaces used by Candy Island's elevated obby.
// Bounds are world-space X/Z coordinates; topY is the exact standing height.
export const platformSurfaces = [];

export function registerPlatformSurface({ minX, maxX, minZ, maxZ, topY, id }) {
  const values = [minX, maxX, minZ, maxZ, topY];
  if (!values.every(Number.isFinite) || minX >= maxX || minZ >= maxZ) {
    throw new TypeError('A platform needs finite, ordered X/Z bounds and a finite topY.');
  }

  const surface = { minX, maxX, minZ, maxZ, topY, id };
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
export function findPlatformLanding(previousY, nextY, x, z, radius = 0.35) {
  if (nextY > previousY) return null;

  let landing = null;
  for (const surface of platformSurfaces) {
    if (previousY < surface.topY || nextY > surface.topY) continue;
    if (!overlapsPlayer(surface, x, z, radius)) continue;
    if (!landing || surface.topY > landing.topY) landing = surface;
  }
  return landing;
}

// Keep the player grounded while they remain on a platform. Leaving its
// footprint immediately removes support so gravity can take over.
export function findPlatformSupport(x, z, playerY, radius = 0.35, tolerance = 0.08) {
  let support = null;
  for (const surface of platformSurfaces) {
    if (Math.abs(playerY - surface.topY) > tolerance) continue;
    if (!overlapsPlayer(surface, x, z, radius)) continue;
    if (!support || surface.topY > support.topY) support = surface;
  }
  return support;
}
