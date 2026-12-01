// Ember Isle world generation: one seeded island, tiles + resource entities.
import { mulberry32, noise2, clamp, dist2 } from './random.js';

export const TILE = 48;
export const SIZE = 84; // tiles per side
export const WORLD = SIZE * TILE;

export const T_GRASS = 0;
export const T_SAND = 1;
export const T_WATER = 2;
export const T_DIRT = 3;

export function genWorld(seed) {
  const rng = mulberry32(seed);
  const tiles = new Uint8Array(SIZE * SIZE);
  const cx = SIZE / 2, cy = SIZE / 2;
  const isleR = 33; // island radius in tiles
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x - cx, dy = y - cy;
      const r = Math.sqrt(dx * dx + dy * dy) + (noise2(x * 0.12, y * 0.12, seed) - 0.5) * 5;
      let t = T_GRASS;
      if (r > isleR) t = T_WATER;
      else if (r > isleR - 2.6) t = T_SAND;
      else if (noise2(x * 0.25 + 40, y * 0.25 + 40, seed + 7) > 0.68) t = T_DIRT;
      tiles[y * SIZE + x] = t;
    }
  }

  const trees = [];
  const rocks = [];
  const bushes = [];
  const flowers = [];
  const tufts = [];
  const far = (x, y, list, d) => list.every((e) => dist2(x, y, e.x, e.y) > d * d);

  // Forest patches: noise decides the woods.
  let guard = 0;
  while (trees.length < 230 && guard++ < 6000) {
    const x = 3 + rng() * (WORLD - 6);
    const y = 3 + rng() * (WORLD - 6);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tiles[ty * SIZE + tx] !== T_GRASS) continue;
    const dC = Math.sqrt(dist2(x, y, WORLD / 2, WORLD / 2));
    if (dC < 170) continue; // keep the landing clearing open
    if (noise2(x * 0.012, y * 0.012, seed + 3) < 0.52) continue;
    if (!far(x, y, trees, 52)) continue;
    trees.push({
      x, y, kind: rng() < 0.55 ? 'pine' : 'oak',
      hp: 3, maxHp: 3, sway: rng() * Math.PI * 2, shake: 0,
      size: 0.85 + rng() * 0.4,
    });
  }
  guard = 0;
  while (rocks.length < 64 && guard++ < 4000) {
    const x = 3 + rng() * (WORLD - 6);
    const y = 3 + rng() * (WORLD - 6);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tiles[ty * SIZE + tx] === T_WATER) continue;
    if (!far(x, y, rocks, 70) || !far(x, y, trees, 60)) continue;
    rocks.push({ x, y, hp: 4, maxHp: 4, shake: 0, size: 0.8 + rng() * 0.5 });
  }
  guard = 0;
  while (bushes.length < 54 && guard++ < 4000) {
    const x = 3 + rng() * (WORLD - 6);
    const y = 3 + rng() * (WORLD - 6);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tiles[ty * SIZE + tx] !== T_GRASS) continue;
    if (!far(x, y, bushes, 90) || !far(x, y, trees, 55)) continue;
    bushes.push({ x, y, hp: 2, maxHp: 2, berries: 3, shake: 0 });
  }
  guard = 0;
  while (flowers.length < 130 && guard++ < 3000) {
    const x = 3 + rng() * (WORLD - 6);
    const y = 3 + rng() * (WORLD - 6);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tiles[ty * SIZE + tx] !== T_GRASS) continue;
    flowers.push({ x, y, color: ['#ff8fb2', '#ffd94d', '#c9a7ff', '#ff9d5c'][Math.floor(rng() * 4)], ph: rng() * 6 });
  }
  guard = 0;
  while (tufts.length < 320 && guard++ < 4000) {
    const x = 3 + rng() * (WORLD - 6);
    const y = 3 + rng() * (WORLD - 6);
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (tiles[ty * SIZE + tx] !== T_GRASS) continue;
    tufts.push({ x, y, ph: rng() * 6, s: 0.7 + rng() * 0.7 });
  }

  return {
    seed, tiles, trees, rocks, bushes, flowers, tufts,
    spawn: { x: WORLD / 2, y: WORLD / 2 + 40 },
  };
}

export function tileAt(world, wx, wy) {
  const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
  if (tx < 0 || ty < 0 || tx >= SIZE || ty >= SIZE) return T_WATER;
  return world.tiles[ty * SIZE + tx];
}

export function isWalkable(world, wx, wy) {
  return tileAt(world, wx, wy) !== T_WATER;
}

// Nearest resource within range of (x, y), or null. Trees/rocks/bushes.
export function nearestResource(world, x, y, range) {
  let best = null, bd = range * range;
  const consider = (list, kind) => {
    for (const e of list) {
      const d = dist2(x, y, e.x, e.y);
      if (d < bd) { bd = d; best = { e, kind }; }
    }
  };
  consider(world.trees, 'tree');
  consider(world.rocks, 'rock');
  consider(world.bushes, 'bush');
  return best;
}

export function clampToWorld(x, y, r) {
  return {
    x: clamp(x, TILE + r, WORLD - TILE - r),
    y: clamp(y, TILE + r, WORLD - TILE - r),
  };
}
