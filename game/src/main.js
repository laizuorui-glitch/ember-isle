// Ember Isle — game state, loop and rules. Plain ES modules, no dependencies.
import { genWorld, tileAt, isWalkable, nearestResource, clampToWorld, TILE, WORLD } from './world.js';
import { render, HOTBAR } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';
import { clamp, dist2 } from './random.js';
import { VIEW_W, VIEW_H, DAY_LEN, BUILDINGS } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function newGame(seed) {
  const world = genWorld(seed);
  return {
    seed, world,
    mode: 'title', // title | play | over | paused
    showHelp: false,
    time: 0, dayT: 0.06, day: 1,
    player: {
      x: world.spawn.x, y: world.spawn.y, r: 16,
      hp: 100, hunger: 100, face: -Math.PI / 2,
      swing: 0, swingCd: 0, eatCd: 0, hurtCd: 0,
      moving: false, stepPh: 0,
      inv: { wood: 0, stone: 0, berry: 2, meat: 0, fiber: 0 },
    },
    wolves: [], builds: [], drops: [], parts: [], floats: [], toasts: [],
    cam: { x: world.spawn.x, y: world.spawn.y },
    buildMode: false, buildSel: 0, ghostOk: false, ghost: null,
    spawnT: 0, shake: 0, flash: 0, muted: false,
    stats: { gathered: 0, built: 0, kills: 0, eaten: 0 },
    shot: null, elapsed: 0,
  };
}

const params = new URLSearchParams(location.search);
const seed = parseInt(params.get('seed') || '7', 10) || 7;
const shotName = params.get('shot');
let G = newGame(seed);
const input = createInput(canvas);
const audio = createAudio(() => G.muted);

if (shotName) {
  stageShot(G, shotName);
  G.mode = 'play';
}

export function daylight(g) {
  const p = g.dayT;
  if (p >= 0.55) return 0;
  const s = Math.sin((p / 0.55) * Math.PI);
  return clamp(s * 1.15, 0, 1);
}
export function isNight(g) { return daylight(g) < 0.25; }
export function clockString(g) {
  const mins = Math.floor(360 + g.dayT * 1440) % 1440;
  const h = Math.floor(mins / 60), m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toast(g, text) {
  g.toasts.push({ text, t: 0 });
  if (g.toasts.length > 4) g.toasts.shift();
}
function floatText(g, x, y, text, color) {
  g.floats.push({ x, y, text, color: color || '#fff', t: 0 });
}
function burst(g, x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = (speed || 90) * (0.4 + Math.random() * 0.8);
    g.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, t: 0, life: 0.5 + Math.random() * 0.4, color, size: 2 + Math.random() * 3 });
  }
}
function canAfford(g, cost) {
  return Object.entries(cost).every(([k, v]) => g.player.inv[k] >= v);
}
function payCost(g, cost) {
  for (const [k, v] of Object.entries(cost)) g.player.inv[k] -= v;
}

function swingAxe(g) {
  const p = g.player;
  if (p.swingCd > 0) return;
  p.swingCd = 0.42; p.swing = 0.28;
  const ax = p.x + Math.cos(p.face) * 52;
  const ay = p.y + Math.sin(p.face) * 52;
  audio.chop();
  // Wolves first (closest within 92).
  let wBest = null, wD = 92 * 92;
  for (const w of g.wolves) {
    const d = dist2(p.x, p.y, w.x, w.y);
    if (d < wD) { wD = d; wBest = w; }
  }
  if (wBest) {
    wBest.hp -= 12; wBest.flash = 0.18; wBest.hitT = 0.25;
    const kb = 26;
    wBest.x += Math.cos(p.face) * kb; wBest.y += Math.sin(p.face) * kb;
    floatText(g, wBest.x, wBest.y - 26, '-12', '#ff6b5e');
    burst(g, wBest.x, wBest.y, 10, '#ff8a7a', 120);
    g.shake = Math.max(g.shake, 3);
    if (wBest.hp <= 0) killWolf(g, wBest);
    return;
  }
  const hit = nearestResource(g.world, ax, ay, 78);
  if (!hit) return;
  const { e, kind } = hit;
  e.hp -= 1; e.shake = 0.3;
  burst(g, e.x, e.y - 10, 6, kind === 'tree' ? '#7ec850' : kind === 'rock' ? '#b8c0cc' : '#ff8fb2', 70);
  if (e.hp > 0) return;
  if (kind === 'tree') {
    const wood = 2 + Math.floor(Math.random() * 2);
    p.inv.wood += wood; p.inv.fiber += 1;
    floatText(g, e.x, e.y - 30, `+${wood} Wood  +1 Fiber`, '#ffd94d');
    g.world.trees.splice(g.world.trees.indexOf(e), 1);
    burst(g, e.x, e.y, 16, '#7ec850', 130);
  } else if (kind === 'rock') {
    const stone = 2 + Math.floor(Math.random() * 2);
    p.inv.stone += stone;
    floatText(g, e.x, e.y - 30, `+${stone} Stone`, '#cfd8e3');
    g.world.rocks.splice(g.world.rocks.indexOf(e), 1);
    burst(g, e.x, e.y, 14, '#b8c0cc', 120);
  } else {
    p.inv.berry += 3; p.inv.fiber += 1;
    floatText(g, e.x, e.y - 30, '+3 Berries  +1 Fiber', '#ff8fb2');
    g.world.bushes.splice(g.world.bushes.indexOf(e), 1);
    burst(g, e.x, e.y, 14, '#ff8fb2', 110);
  }
  g.stats.gathered++;
  audio.pickup();
}

function killWolf(g, w) {
  g.wolves.splice(g.wolves.indexOf(w), 1);
  g.stats.kills++;
  g.drops.push({ kind: 'meat', x: w.x, y: w.y, t: 0 });
  burst(g, w.x, w.y, 18, '#8a93a6', 150);
  floatText(g, w.x, w.y - 30, 'Wolf down! +1 Meat', '#ffd94d');
  audio.wolfDie();
  if (g.stats.kills === 1) toast(g, 'Wolf slain — take its meat (walk over it)');
}

function spawnWolf(g) {
  const p = g.player;
  for (let tries = 0; tries < 12; tries++) {
    const a = Math.random() * Math.PI * 2;
    const d = 620 + Math.random() * 160;
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (!isWalkable(g.world, x, y)) continue;
    g.wolves.push({ x, y, hp: 30, maxHp: 30, speed: 138 + Math.random() * 22, state: 'chase', atkCd: 0, wanderA: Math.random() * Math.PI * 2, flash: 0, hitT: 0, growlT: 0 });
    return;
  }
}

function nearestFire(g, x, y, r) {
  let best = null, bd = r * r;
  for (const b of g.builds) {
    if (b.kind !== 'fire') continue;
    const d = dist2(x, y, b.x, b.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function collideCircleRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh);
  const dx = cx - nx, dy = cy - ny;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return null;
  const d = Math.sqrt(d2) || 0.001;
  return { x: (dx / d) * (r - d), y: (dy / d) * (r - d) };
}

function update(g, dt) {
  const p = g.player;
  g.elapsed += dt;
  if (g.mode !== 'play') return;

  // --- clock ---
  g.time += dt;
  g.dayT += dt / DAY_LEN;
  if (g.dayT >= 1) {
    g.dayT -= 1; g.day++;
    toast(g, `Day ${g.day} — you survived the night`);
    audio.chime();
  }

  // --- input: move ---
  let mx = 0, my = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;
  const moving = mx !== 0 || my !== 0;
  p.moving = moving;
  if (moving) {
    const len = Math.hypot(mx, my);
    const sp = 188;
    let nx = p.x + (mx / len) * sp * dt;
    let ny = p.y + (my / len) * sp * dt;
    if (!isWalkable(g.world, nx, p.y)) nx = p.x;
    if (!isWalkable(g.world, p.x, ny)) ny = p.y;
    p.x = nx; p.y = ny;
    p.face = Math.atan2(input.mouse.wy - p.y, input.mouse.wx - p.x);
    p.stepPh += dt * 11;
  } else {
    p.face = Math.atan2(input.mouse.wy - p.y, input.mouse.wx - p.x);
  }
  // keep out of water edge + world bounds
  const cl = clampToWorld(p.x, p.y, p.r + 4);
  p.x = cl.x; p.y = cl.y;
  // solid resources + walls
  const solids = [];
  for (const t of g.world.trees) solids.push({ x: t.x, y: t.y, r: 15 * t.size });
  for (const r of g.world.rocks) solids.push({ x: r.x, y: r.y, r: 17 * r.size });
  for (const b of g.builds) if (b.kind === 'wall') solids.push({ rect: true, x: b.x - 23, y: b.y - 23, w: 46, h: 46 });
  for (const s of solids) {
    if (s.rect) {
      const push = collideCircleRect(p.x, p.y, p.r, s.x, s.y, s.w, s.h);
      if (push) { p.x += push.x; p.y += push.y; }
    } else {
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      const min = p.r + s.r;
      if (d < min && d > 0.01) { p.x += ((p.x - s.x) / d) * (min - d); p.y += ((p.y - s.y) / d) * (min - d); }
    }
  }

  // --- timers ---
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.swing = Math.max(0, p.swing - dt);
  p.eatCd = Math.max(0, p.eatCd - dt);
  p.hurtCd = Math.max(0, p.hurtCd - dt);
  g.shake = Math.max(0, g.shake - dt * 14);
  g.flash = Math.max(0, g.flash - dt * 2);

  // --- hunger / health ---
  p.hunger = Math.max(0, p.hunger - (100 / 480) * dt);
  if (p.hunger <= 0) p.hp -= 2 * dt;
  const fireNear = nearestFire(g, p.x, p.y, 150);
  if (fireNear && p.hp < 100) p.hp = Math.min(100, p.hp + 2.5 * dt);
  if (p.hp <= 0) {
    p.hp = 0; g.mode = 'over';
    audio.gameOver();
    return;
  }

  // --- hotbar clicks (eat straight from the backpack) ---
  if (input.clicked && !g.buildMode) {
    for (let i = 0; i < 5; i++) {
      const sx = HOTBAR.x + i * 56, sy = HOTBAR.y;
      if (input.mouse.sx >= sx && input.mouse.sx <= sx + HOTBAR.slot && input.mouse.sy >= sy && input.mouse.sy <= sy + HOTBAR.slot) {
        if (i === 2) input.ateBerry = true;
        if (i === 3) input.ateMeat = true;
        input._suppressSwing = true;
      }
    }
  }
  if (!input.mouse.down) input._suppressSwing = false;

  // --- eat ---
  if ((input.pressed.has('KeyE') || input.ateBerry) && p.eatCd <= 0) {
    input.ateBerry = false;
    if (p.inv.berry > 0) {
      p.inv.berry--; p.hunger = Math.min(100, p.hunger + 22); p.hp = Math.min(100, p.hp + 4);
      p.eatCd = 0.8; g.stats.eaten++;
      floatText(g, p.x, p.y - 30, '+22 Hunger', '#ff9d5c');
      audio.eat();
    } else toast(g, 'No berries — chop a berry bush');
  }
  if ((input.pressed.has('KeyQ') || input.ateMeat) && p.eatCd <= 0) {
    input.ateMeat = false;
    if (p.inv.meat > 0) {
      p.inv.meat--; p.hunger = Math.min(100, p.hunger + 30); p.hp = Math.min(100, p.hp + 6);
      p.eatCd = 0.8; g.stats.eaten++;
      floatText(g, p.x, p.y - 30, '+30 Hunger', '#ff9d5c');
      audio.eat();
    } else toast(g, 'No meat — slay a wolf');
  }

  // --- build mode ---
  if (input.pressed.has('KeyB')) g.buildMode = !g.buildMode;
  for (let i = 0; i < 3; i++) {
    if (input.pressed.has(`Digit${i + 1}`)) { g.buildSel = i; g.buildMode = true; }
  }
  if (input.pressed.has('Escape')) { g.buildMode = false; g.showHelp = false; }
  if (g.buildMode) {
    const b = BUILDINGS[g.buildSel];
    const gx = Math.round(input.mouse.wx / 24) * 24;
    const gy = Math.round(input.mouse.wy / 24) * 24;
    const dPlayer = Math.hypot(gx - p.x, gy - p.y);
    let ok = dPlayer < 230 && canAfford(g, b.cost) && isWalkable(g.world, gx, gy);
    if (ok) {
      for (const o of g.builds) if (Math.hypot(o.x - gx, o.y - gy) < 48) ok = false;
      for (const t of g.world.trees) if (Math.hypot(t.x - gx, t.y - gy) < 46) ok = false;
      for (const r of g.world.rocks) if (Math.hypot(r.x - gx, r.y - gy) < 46) ok = false;
    }
    g.ghostOk = ok; g.ghost = { x: gx, y: gy };
    if (input.clicked && ok) {
      payCost(g, b.cost);
      g.builds.push({ kind: b.id, x: gx, y: gy, hp: b.id === 'wall' ? 60 : 40, t: 0 });
      g.stats.built++;
      floatText(g, gx, gy - 26, `${b.name} built!`, '#8be28b');
      burst(g, gx, gy, 10, '#ffd94d', 90);
      audio.place();
      if (b.id === 'fire') toast(g, 'Campfire lit — its light keeps wolves back');
    }
  }

  // --- attack: Space always swings the axe (even while placing buildings);
  // mouse click swings only outside build mode (there it places instead).
  if (!input._suppressSwing && (input.keys.has('Space') || (!g.buildMode && input.mouse.down))) swingAxe(g);

  // --- drops (magnet + collect) ---
  for (const d of g.drops) {
    d.t += dt;
    const dd = Math.hypot(p.x - d.x, p.y - d.y);
    if (dd < 90) { d.x += ((p.x - d.x) / (dd || 1)) * 130 * dt; d.y += ((p.y - d.y) / (dd || 1)) * 130 * dt; }
    if (dd < 24) {
      if (d.kind === 'meat') { p.inv.meat++; floatText(g, p.x, p.y - 30, '+1 Meat', '#ff9d5c'); }
      else { p.inv.berry++; floatText(g, p.x, p.y - 30, '+1 Berry', '#ff8fb2'); }
      audio.pickup();
      g.drops.splice(g.drops.indexOf(d), 1);
    }
  }

  // --- wolves ---
  const night = isNight(g);
  g.spawnT -= dt;
  const cap = Math.min(2 + g.day, 6);
  if (night && g.spawnT <= 0 && g.wolves.length < cap) {
    spawnWolf(g);
    g.spawnT = 7;
  }
  for (const w of g.wolves) {
    w.flash = Math.max(0, w.flash - dt);
    w.hitT = Math.max(0, w.hitT - dt);
    w.atkCd = Math.max(0, w.atkCd - dt);
    const dp = Math.hypot(p.x - w.x, p.y - w.y);
    const aggro = night ? 430 : 200;
    const fire = nearestFire(g, w.x, w.y, 170);
    const playerByFire = fire && Math.hypot(p.x - fire.x, p.y - fire.y) < 175;
    let tx = p.x, ty = p.y, sp = w.speed;
    if (dp > aggro || (fire && !playerByFire)) {
      // wander / keep away from the fire
      w.wanderA += (Math.random() - 0.5) * dt * 2;
      tx = w.x + Math.cos(w.wanderA) * 100;
      ty = w.y + Math.sin(w.wanderA) * 100;
      sp = w.speed * 0.45;
      if (fire && !playerByFire) { tx = w.x + (w.x - fire.x); ty = w.y + (w.y - fire.y); sp = w.speed * 0.7; }
    }
    const dx = tx - w.x, dy = ty - w.y;
    const dl = Math.hypot(dx, dy) || 1;
    if (Math.abs(dx) > 4) w._face = dx >= 0 ? 1 : -1;
    let nx = w.x + (dx / dl) * sp * dt;
    let ny = w.y + (dy / dl) * sp * dt;
    if (!isWalkable(g.world, nx, w.y)) nx = w.x;
    if (!isWalkable(g.world, w.x, ny)) ny = w.y;
    w.x = nx; w.y = ny;
    // walls block wolves
    for (const b of g.builds) {
      if (b.kind !== 'wall') continue;
      const push = collideCircleRect(w.x, w.y, 15, b.x - 23, b.y - 23, 46, 46);
      if (push) { w.x += push.x; w.y += push.y; }
    }
    // spikes hurt wolves
    for (const b of g.builds) {
      if (b.kind !== 'spike' || b.hp <= 0) continue;
      if (Math.hypot(w.x - b.x, w.y - b.y) < 30) {
        w.hp -= 6 * dt; w.flash = Math.max(w.flash, 0.1);
        if (w.hp <= 0) { killWolf(g, w); break; }
      }
    }
    if (dp < 36 && w.atkCd <= 0) {
      w.atkCd = 1.1;
      p.hp -= 8; p.hurtCd = 0.4; g.shake = Math.max(g.shake, 5); g.flash = 0.35;
      floatText(g, p.x, p.y - 30, '-8', '#ff6b5e');
      burst(g, p.x, p.y, 8, '#ff6b5e', 110);
      audio.hurt();
      if (p.hp <= 0) { p.hp = 0; g.mode = 'over'; audio.gameOver(); return; }
    }
  }

  // --- particles / floats / toasts ---
  for (const pt of g.parts) {
    pt.t += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt;
    if (pt.t > pt.life) g.parts.splice(g.parts.indexOf(pt), 1);
  }
  for (const f of g.floats) { f.t += dt; f.y -= 34 * dt; if (f.t > 1.1) g.floats.splice(g.floats.indexOf(f), 1); }
  for (const t of g.toasts) { t.t += dt; if (t.t > 4) g.toasts.splice(g.toasts.indexOf(t), 1); }

  // resource shake decay
  for (const list of [g.world.trees, g.world.rocks, g.world.bushes]) {
    for (const e of list) e.shake = Math.max(0, (e.shake || 0) - dt);
  }

  // --- camera ---
  const tx = clamp(p.x, VIEW_W / 2, WORLD - VIEW_W / 2);
  const ty = clamp(p.y, VIEW_H / 2, WORLD - VIEW_H / 2);
  g.cam.x += (tx - g.cam.x) * Math.min(1, dt * 5);
  g.cam.y += (ty - g.cam.y) * Math.min(1, dt * 5);

  // --- pause / help / mute keys ---
  if (input.pressed.has('KeyP')) g.mode = 'paused';
  if (input.pressed.has('KeyH')) g.showHelp = !g.showHelp;
  if (input.pressed.has('KeyM')) { g.muted = !g.muted; toast(g, g.muted ? 'Sound off' : 'Sound on'); }
}

function updateTitle(g, dt) {
  // Slow cinematic pan over the island behind the title.
  g.time += dt;
  g.cam.x = WORLD / 2 + Math.cos(g.time * 0.07) * 420;
  g.cam.y = WORLD / 2 + Math.sin(g.time * 0.05) * 300;
  if (input.clicked || input.pressed.has('Enter')) {
    g.mode = 'play';
    audio.unlock();
    audio.chime();
    toast(g, 'Chop trees, mine stone, pick berries — survive the night');
  }
}

function updateOver(g) {
  if (input.clicked || input.pressed.has('KeyR') || input.pressed.has('Enter')) {
    const keepSeed = g.seed;
    G = newGame(keepSeed === 7 ? Math.floor(Math.random() * 1e9) : keepSeed);
    G.mode = 'play';
    window.__game = G;
  }
}

function frame(t) {
  requestAnimationFrame(frame);
  const now = t / 1000;
  frame.last = frame.last || now;
  let dt = Math.min(0.05, now - frame.last);
  frame.last = now;
  input.beginFrame(G);
  if (G.mode === 'title') updateTitle(G, dt);
  else if (G.mode === 'play') update(G, dt);
  else if (G.mode === 'over') updateOver(G);
  else if (G.mode === 'paused') {
    if (input.pressed.has('KeyP') || input.pressed.has('Escape')) G.mode = 'play';
  }
  if (G.mode === 'paused' && input.pressed.has('KeyM')) { G.muted = !G.muted; }
  render(ctx, G, input);
  input.endFrame();
}

window.__game = G;
window.__restart = () => { G = newGame(Math.floor(Math.random() * 1e9)); G.mode = 'play'; window.__game = G; };
requestAnimationFrame(frame);
