// Walking collision for Candy Island, built from the grid in islandGrid.js
// (see tools/make_island_collision.py). Pure maths: no Three.js needed.
import grid from './islandGrid.js';

export const PLAYER_RADIUS = 0.5;
// Start a few steps before the first collectible so a new player can orient
// themselves before approaching it. Keep the checkpoint spawn in sync with this point.
export const SPAWN = { x: grid.spawn.x - 3.25, z: grid.spawn.z };

const { cell, x0, z0, nx, nz } = grid;
const blocked = grid.rows.map((row) => Uint8Array.from(row, (ch) => (ch === '1' ? 1 : 0)));

// Flood-fill blocked cells connected to the grid perimeter. These cells are the
// outside/void around the island; internal blocked cells remain solid obstacles.
const voidCells = Array.from({ length: nz }, () => new Uint8Array(nx));
const queue = [];
const addVoid = (ix, iz) => {
  if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return;
  if (blocked[iz][ix] !== 1 || voidCells[iz][ix]) return;
  voidCells[iz][ix] = 1;
  queue.push([ix, iz]);
};
for (let ix = 0; ix < nx; ix += 1) {
  addVoid(ix, 0);
  addVoid(ix, nz - 1);
}
for (let iz = 0; iz < nz; iz += 1) {
  addVoid(0, iz);
  addVoid(nx - 1, iz);
}
for (let head = 0; head < queue.length; head += 1) {
  const [ix, iz] = queue[head];
  addVoid(ix - 1, iz);
  addVoid(ix + 1, iz);
  addVoid(ix, iz - 1);
  addVoid(ix, iz + 1);
}

function cellBlocked(ix, iz) {
  if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return true;
  return blocked[iz][ix] === 1;
}

export function isOffIsland(x, z) {
  const ix = Math.floor((x - x0) / cell);
  const iz = Math.floor((z - z0) / cell);
  return ix < 0 || iz < 0 || ix >= nx || iz >= nz || voidCells[iz][ix] === 1;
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
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz || blocked[iz][ix] !== 1 || voidCells[iz][ix]) continue;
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
