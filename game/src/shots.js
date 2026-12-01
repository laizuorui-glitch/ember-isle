// Deterministic staged scenes for screenshots (?shot=<name>&seed=N).
// Each one arranges a real, playable moment: the game is running, not a mock.
import { nearestResource } from './world.js';

function placePlayerNear(g, kind, dist) {
  const p = g.player;
  const hit = nearestResource(g.world, p.x, p.y, 900);
  if (hit && hit.kind === kind) {
    const e = hit.e;
    const a = Math.atan2(p.y - e.y, p.x - e.x);
    p.x = e.x + Math.cos(a) * dist;
    p.y = e.y + Math.sin(a) * dist;
    p.face = Math.atan2(e.y - p.y, e.x - p.x);
    return e;
  }
  return null;
}

function addWolf(g, dx, dy, hp) {
  const p = g.player;
  const w = {
    x: p.x + dx, y: p.y + dy, hp: hp ?? 30, maxHp: 30,
    speed: 140, state: 'chase', atkCd: 0,
    wanderA: Math.atan2(-dy, -dx), flash: 0, hitT: 0, growlT: 0,
    _face: dx >= 0 ? 1 : -1,
  };
  g.wolves.push(w);
  return w;
}

function clearScene(g) {
  g.wolves = [];
  g.builds = [];
  g.drops = [];
  g.floats = [];
  g.toasts = [];
  g.parts = [];
  g.spawnT = 60; // no surprise spawns while the shot is taken
  g.buildMode = false;
  g.showHelp = false;
}

export function stageShot(g, name) {
  const p = g.player;
  clearScene(g);
  // Common: a lived-in survivor, not a fresh spawn.
  p.hp = 100; p.hunger = 100;
  p.inv = { wood: 12, stone: 8, berry: 5, meat: 0, fiber: 4 };
  g.stats = { gathered: 9, built: 2, kills: 0, eaten: 1 };

  if (name === 'day') {
    g.dayT = 0.22; g.day = 1;
    // East shore in frame: the beach and water show at the right edge.
    p.x = g.world.spawn.x + 1000; p.y = g.world.spawn.y + 150;
    const tree = placePlayerNear(g, 'tree', 74);
    if (tree) tree.hp = 1; // one more chop fells it
    p.swing = 0.2; p.swingCd = 0.2;
    p.inv = { wood: 12, stone: 8, berry: 5, meat: 0, fiber: 4 };
    g.drops.push({ kind: 'berry', x: p.x + 90, y: p.y + 55, t: 0 });
    g.drops.push({ kind: 'berry', x: p.x + 120, y: p.y + 30, t: 0 });
    addWolf(g, 330, -190, 30); // a wolf watching from the treeline
  } else if (name === 'night') {
    g.dayT = 0.72; g.day = 2;
    p.hp = 88; p.hunger = 62;
    p.inv = { wood: 15, stone: 9, berry: 4, meat: 2, fiber: 6 };
    g.stats = { gathered: 14, built: 3, kills: 2, eaten: 3 };
    p.x = g.world.spawn.x; p.y = g.world.spawn.y;
    p.face = -Math.PI / 2.4;
    g.builds.push({ kind: 'fire', x: p.x + 70, y: p.y + 46, hp: 40, t: 0 });
    g.builds.push({ kind: 'wall', x: p.x - 60, y: p.y + 90, hp: 60, t: 0 });
    g.builds.push({ kind: 'wall', x: p.x - 110, y: p.y + 30, hp: 60, t: 0 });
    g.builds.push({ kind: 'spike', x: p.x + 130, y: p.y + 110, hp: 40, t: 0 });
    addWolf(g, 250, -120, 18); // wounded, closing in
    addWolf(g, -300, 190, 30);
    addWolf(g, 420, 260, 30);
  } else if (name === 'build') {
    g.dayT = 0.35; g.day = 1;
    p.hp = 100; p.hunger = 78;
    p.inv = { wood: 18, stone: 10, berry: 6, meat: 1, fiber: 7 };
    g.stats = { gathered: 11, built: 4, kills: 0, eaten: 2 };
    p.x = g.world.spawn.x; p.y = g.world.spawn.y;
    p.face = -Math.PI / 2;
    g.builds.push({ kind: 'fire', x: p.x - 90, y: p.y + 60, hp: 40, t: 0 });
    g.builds.push({ kind: 'wall', x: p.x - 140, y: p.y - 10, hp: 60, t: 0 });
    g.builds.push({ kind: 'wall', x: p.x - 140, y: p.y + 40, hp: 60, t: 0 });
    g.builds.push({ kind: 'spike', x: p.x + 40, y: p.y + 120, hp: 40, t: 0 });
    g.buildMode = true; g.buildSel = 1; // wall ghost follows the mouse
    g.ghost = { x: p.x + 130, y: p.y - 60 };
    g.ghostOk = true;
  } else if (name === 'fight') {
    g.dayT = 0.58; g.day = 2;
    p.hp = 74; p.hunger = 55;
    p.inv = { wood: 6, stone: 4, berry: 3, meat: 1, fiber: 2 };
    g.stats = { gathered: 16, built: 3, kills: 1, eaten: 4 };
    p.x = g.world.spawn.x; p.y = g.world.spawn.y;
    const w = addWolf(g, 64, -18, 18);
    p.face = Math.atan2(w.y - p.y, w.x - p.x);
    p.swing = 0.22; p.swingCd = 0.22;
    addWolf(g, -230, 150, 30);
    g.floats.push({ x: w.x, y: w.y - 30, text: '-12', color: '#ff6b5e', t: 0.25 });
  } else {
    g.dayT = 0.25; g.day = 1;
  }
  // Snap the camera onto the player so the first frame is already framed.
  g.cam.x = p.x;
  g.cam.y = p.y;
  g.shot = name;
}
