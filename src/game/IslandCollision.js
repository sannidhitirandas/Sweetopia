// Walking collision for Candy Island, built from the grid in islandGrid.js
// (see tools/make_island_collision.py). Pure maths: no Three.js needed.
import grid from './islandGrid.js';

export const PLAYER_RADIUS = 0.5;
export const SPAWN = grid.spawn;

const { cell, x0, z0, nx, nz } = grid;
const blocked = grid.rows.map((row) => Uint8Array.from(row, (ch) => (ch === '1' ? 1 : 0)));

function cellBlocked(ix, iz) {
  if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return true;
  return blocked[iz][ix] === 1;
}

export function isOutsideGrid(x, z) {
  const ix = Math.floor((x - x0) / cell);
  const iz = Math.floor((z - z0) / cell);
  return ix < 0 || iz < 0 || ix >= nx || iz >= nz;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// True if a circle touches any blocked cell, including the void beyond the island.
export function circleHitsWall(x, z, radius = PLAYER_RADIUS) {
  const ixMin = Math.floor((x - radius - x0) / cell);
  const ixMax = Math.floor((x + radius - x0) / cell);
  const izMin = Math.floor((z - radius - z0) / cell);
  const izMax = Math.floor((z + radius - z0) / cell);
  for (let iz = izMin; iz <= izMax; iz += 1) {
    for (let ix = ixMin; ix <= ixMax; ix += 1) {
      if (!cellBlocked(ix, iz)) continue;
      const left = x0 + ix * cell;
      const top = z0 + iz * cell;
      const dx = x - clamp(x, left, left + cell);
      const dz = z - clamp(z, top, top + cell);
      if (dx * dx + dz * dz < radius * radius) return true;
    }
  }
  return false;
}

// Internal island obstacles stop the player, but the outer edge is a real drop-off.
// This lets the player walk off the island and trigger the fall/respawn system.
function circleHitsObstacle(x, z, radius = PLAYER_RADIUS) {
  const ixMin = Math.floor((x - radius - x0) / cell);
  const ixMax = Math.floor((x + radius - x0) / cell);
  const izMin = Math.floor((z - radius - z0) / cell);
  const izMax = Math.floor((z + radius - z0) / cell);
  for (let iz = izMin; iz <= izMax; iz += 1) {
    for (let ix = ixMin; ix <= ixMax; ix += 1) {
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz || blocked[iz][ix] !== 1) continue;
      const left = x0 + ix * cell;
      const top = z0 + iz * cell;
      const dx = x - clamp(x, left, left + cell);
      const dz = z - clamp(z, top, top + cell);
      if (dx * dx + dz * dz < radius * radius) return true;
    }
  }
  return false;
}

// Moves pos ({x, z}) by (dx, dz), sliding along island obstacles.
export function moveWithCollision(pos, dx, dz, radius = PLAYER_RADIUS) {
  if (circleHitsObstacle(pos.x, pos.z, radius)) {
    pos.x += dx;
    pos.z += dz;
    return;
  }
  if (!circleHitsObstacle(pos.x + dx, pos.z, radius)) pos.x += dx;
  if (!circleHitsObstacle(pos.x, pos.z + dz, radius)) pos.z += dz;
}

// How far you can look from (x, z) along the unit direction before the first wall.
export function freeDistance(x, z, dirX, dirZ, maxDist, step = 0.2) {
  const steps = Math.ceil(maxDist / step);
  for (let i = 1; i <= steps; i += 1) {
    const d = Math.min(i * step, maxDist);
    if (cellBlocked(Math.floor((x + dirX * d - x0) / cell), Math.floor((z + dirZ * d - z0) / cell))) {
      return (i - 1) * step;
    }
  }
  return maxDist;
}
