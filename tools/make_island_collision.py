#!/usr/bin/env python3
"""Builds src/game/islandGrid.js: a coarse top-down collision grid for Candy Island.

Candy Island (public/models/candy_island.glb) is a flat slab covered with props
(trees, buildings...). The game walks the player on the slab and uses this grid to
stop them walking through props or off the edge.

How it works:
  * the slab is found from its material (SLAB_MATERIAL): its top face gives the
    ground height and the walkable rectangle;
  * every other triangle is sampled; a grid cell is "blocked" if any sample lies in
    the height band the cat's body occupies (BAND, metres above ground, in game units);
  * cells outside the slab (minus a small margin) are blocked too;
  * a spawn point is chosen in the largest connected open area, near the centre.

Re-run this whenever the island model or ISLAND_SCALE changes:
    python3 tools/make_island_collision.py public/models/candy_island.glb --scale 2
Needs numpy.
"""
import argparse
import json
import struct
from collections import deque

import numpy as np

SLAB_MATERIAL = 'Material.024'   # the flat ground slab in candy_island.glb
BAND = (0.7, 2.2)                # blocking height band above ground (game units)
CELL = 0.5                       # grid cell size (game units)
EDGE_MARGIN = 0.3                # keep this far in from the slab edge
SPAWN_SEARCH_RADIUS = 12.0       # look for the spawn this close to the centre

COMPONENT_TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16,
                   5123: np.uint16, 5125: np.uint32, 5126: np.float32}
COMPONENT_COUNTS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    data = open(path, 'rb').read()
    offset, doc, bin_offset = 12, None, None
    while offset < len(data):
        length, kind = struct.unpack('<II', data[offset:offset + 8])
        if kind == 0x4E4F534A:
            doc = json.loads(data[offset + 8:offset + 8 + length])
        elif kind == 0x004E4942:
            bin_offset = offset + 8
        offset += 8 + length
    return data, doc, bin_offset


def read_accessor(data, doc, bin_offset, index):
    acc = doc['accessors'][index]
    view = doc['bufferViews'][acc['bufferView']]
    dtype = np.dtype(COMPONENT_TYPES[acc['componentType']])
    comps = COMPONENT_COUNTS[acc['type']]
    start = bin_offset + view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    stride = view.get('byteStride') or dtype.itemsize * comps
    if stride == dtype.itemsize * comps:
        return np.frombuffer(data, dtype=dtype, count=acc['count'] * comps,
                             offset=start).reshape(acc['count'], comps)
    raw = np.frombuffer(data, dtype=np.uint8, count=stride * acc['count'],
                        offset=start).reshape(acc['count'], stride)
    return raw[:, :dtype.itemsize * comps].copy().view(dtype).reshape(acc['count'], comps)


def node_matrix(node):
    if 'matrix' in node:
        return np.array(node['matrix']).reshape(4, 4).T
    t = node.get('translation', [0, 0, 0])
    s = node.get('scale', [1, 1, 1])
    x, y, z, w = node.get('rotation', [0, 0, 0, 1])
    rot = np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    m = np.eye(4)
    m[:3, :3] = rot * np.array(s)
    m[:3, 3] = t
    return m


def world_triangles(path):
    """Returns (triangles[N,3,3] in scene space, material index per triangle, doc)."""
    data, doc, bin_offset = read_glb(path)
    tris, mats = [], []

    def walk(i, parent):
        node = doc['nodes'][i]
        m = parent @ node_matrix(node)
        if 'mesh' in node:
            for prim in doc['meshes'][node['mesh']]['primitives']:
                pos = read_accessor(data, doc, bin_offset, prim['attributes']['POSITION']).astype(np.float64)
                if 'indices' in prim:
                    idx = read_accessor(data, doc, bin_offset, prim['indices'])[:, 0].astype(np.int64)
                else:
                    idx = np.arange(len(pos))
                world = (m[:3, :3] @ pos.T).T + m[:3, 3]
                t = world[idx.reshape(-1, 3)]
                tris.append(t)
                mats.append(np.full(len(t), prim.get('material', -1)))
        for child in node.get('children', []):
            walk(child, m)

    for root in doc['scenes'][0]['nodes']:
        walk(root, np.eye(4))
    return np.concatenate(tris), np.concatenate(mats), doc


def dilate(blocked, k):
    out = blocked.copy()
    for dz in range(-k, k + 1):
        for dx in range(-k, k + 1):
            out |= np.roll(np.roll(blocked, dz, 0), dx, 1)
    return out


def components(free):
    nz, nx = free.shape
    label = np.zeros(free.shape, int)
    count = 0
    sizes = {}
    for r in range(nz):
        for c in range(nx):
            if free[r, c] and not label[r, c]:
                count += 1
                label[r, c] = count
                q = deque([(r, c)])
                n = 1
                while q:
                    rr, cc = q.popleft()
                    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        r2, c2 = rr + dr, cc + dc
                        if 0 <= r2 < nz and 0 <= c2 < nx and free[r2, c2] and not label[r2, c2]:
                            label[r2, c2] = count
                            q.append((r2, c2))
                            n += 1
                sizes[count] = n
    return label, sizes


def clearance(blocked):
    """Chebyshev distance (in cells) from each cell to the nearest blocked cell."""
    nz, nx = blocked.shape
    dist = np.full(blocked.shape, 10 ** 6, int)
    q = deque()
    for r, c in zip(*np.nonzero(blocked)):
        dist[r, c] = 0
        q.append((r, c))
    while q:
        r, c = q.popleft()
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                r2, c2 = r + dr, c + dc
                if 0 <= r2 < nz and 0 <= c2 < nx and dist[r2, c2] > dist[r, c] + 1:
                    dist[r2, c2] = dist[r, c] + 1
                    q.append((r2, c2))
    return dist


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('glb')
    ap.add_argument('--scale', type=float, default=2.0, help='ISLAND scale used in the game')
    ap.add_argument('--out', default='src/game/islandGrid.js')
    args = ap.parse_args()
    s = args.scale

    tris, mats, doc = world_triangles(args.glb)
    slab_index = next(i for i, m in enumerate(doc['materials']) if m.get('name') == SLAB_MATERIAL)
    slab = tris[mats == slab_index].reshape(-1, 3)
    ground_y = slab[:, 1].max()
    top = slab[slab[:, 1] >= ground_y - 1e-3]
    min_x, max_x = top[:, 0].min(), top[:, 0].max()
    min_z, max_z = top[:, 2].min(), top[:, 2].max()
    cx, cz = (min_x + max_x) / 2, (min_z + max_z) / 2
    half_x, half_z = s * (max_x - min_x) / 2, s * (max_z - min_z) / 2
    print(f'slab top: y={ground_y:.2f}, x[{min_x:.2f},{max_x:.2f}] z[{min_z:.2f},{max_z:.2f}]'
          f' -> half extents {half_x:.1f} x {half_z:.1f} at scale {s}')

    # Everything except the slab, moved so the slab centre is the origin, ground is y=0.
    t = tris[mats != slab_index].copy()
    t[:, :, 0] = s * (t[:, :, 0] - cx)
    t[:, :, 2] = s * (t[:, :, 2] - cz)
    t[:, :, 1] = s * (t[:, :, 1] - ground_y)
    keep = (t[:, :, 1].min(1) <= BAND[1]) & (t[:, :, 1].max(1) >= BAND[0])
    t = t[keep]
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    samples = [t.reshape(-1, 3), t.mean(1), (a + b) / 2, (b + c) / 2, (a + c) / 2]
    for i in np.where(area > 0.03)[0]:
        n = int(np.ceil(np.sqrt(area[i] / 0.02))) + 2
        for u in range(n + 1):
            for v in range(n + 1 - u):
                samples.append(((a[i] * u + b[i] * v + c[i] * (n - u - v)) / n)[None])
    p = np.concatenate(samples)
    p = p[(p[:, 1] >= BAND[0]) & (p[:, 1] <= BAND[1])]

    gx0 = -np.ceil(half_x / CELL + 1) * CELL
    gz0 = -np.ceil(half_z / CELL + 1) * CELL
    nx, nz = int(round(-2 * gx0 / CELL)), int(round(-2 * gz0 / CELL))
    blocked = np.zeros((nz, nx), bool)
    ix = np.floor((p[:, 0] - gx0) / CELL).astype(int)
    iz = np.floor((p[:, 2] - gz0) / CELL).astype(int)
    ok = (ix >= 0) & (ix < nx) & (iz >= 0) & (iz < nz)
    blocked[iz[ok], ix[ok]] = True
    centres_x = gx0 + (np.arange(nx) + 0.5) * CELL
    centres_z = gz0 + (np.arange(nz) + 0.5) * CELL
    gx, gz = np.meshgrid(centres_x, centres_z)
    blocked |= (np.abs(gx) > half_x - EDGE_MARGIN) | (np.abs(gz) > half_z - EDGE_MARGIN)

    free = ~dilate(blocked, 1)           # cells where a cat-sized circle fits
    label, sizes = components(free)
    main_label = max(sizes, key=sizes.get)
    main_area = label == main_label
    dist = clearance(blocked)
    near = np.hypot(gx, gz) <= SPAWN_SEARCH_RADIUS
    cand = np.argwhere(main_area & near)
    best = max(cand, key=lambda rc: (dist[rc[0], rc[1]], -np.hypot(gx[rc[0], rc[1]], gz[rc[0], rc[1]])))
    spawn = (float(gx[best[0], best[1]]), float(gz[best[0], best[1]]))

    print(f'grid {nx} x {nz} cells of {CELL}; blocked {100 * blocked.mean():.0f}%')
    print(f'open area (cat fits): {free.sum()} cells; main connected area {sizes[main_label]} cells'
          f' = {sizes[main_label] * CELL * CELL:.0f} square units')
    print(f'spawn at ({spawn[0]:.2f}, {spawn[1]:.2f}), clearance {dist[best[0], best[1]]} cells')

    rows = [''.join('1' if v else '0' for v in row) for row in blocked]
    out = {
        'scale': s, 'cell': CELL, 'x0': float(gx0), 'z0': float(gz0), 'nx': nx, 'nz': nz,
        'centerX': float(cx), 'centerZ': float(cz), 'groundY': float(ground_y),
        'spawn': {'x': round(spawn[0], 3), 'z': round(spawn[1], 3)},
    }
    with open(args.out, 'w') as f:
        f.write('// Generated by tools/make_island_collision.py. Do not edit by hand.\n')
        f.write('// "1" = blocked cell, "0" = open. rows[iz][ix]; cell (ix, iz) covers\n')
        f.write('// x in [x0 + ix*cell, x0 + (ix+1)*cell), z likewise, in game units.\n')
        f.write('export default {\n')
        for k, v in out.items():
            f.write(f'  {k}: {json.dumps(v)},\n')
        f.write('  rows: [\n')
        for row in rows:
            f.write(f'    "{row}",\n')
        f.write('  ],\n};\n')
    print('wrote', args.out)


if __name__ == '__main__':
    main()
