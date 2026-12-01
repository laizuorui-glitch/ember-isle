// Ember Isle — all drawing: island, lighting, entities, HUD, overlays.
import { VIEW_W, VIEW_H, BUILDINGS } from './config.js';
import { daylight, isNight, clockString } from './main.js';
import { TILE, SIZE, WORLD, T_GRASS, T_SAND, T_WATER, T_DIRT } from './world.js';
import { clamp, lerp } from './random.js';

export const HOTBAR = { x: VIEW_W / 2 - 5 * 56 / 2, y: VIEW_H - 78, slot: 48, gap: 8 };

const GRASS_A = '#69a84f', GRASS_B = '#5d9c46', GRASS_C = '#77b25a';
const SAND = '#e0c98f', SAND_D = '#d3b878';
const WATER_A = '#3f7fb8', WATER_B = '#35719f', WATER_L = '#7fb8dd';
const DIRT = '#8a6b48';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, alpha) {
  ctx.fillStyle = `rgba(12, 18, 26, ${alpha ?? 0.72})`;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}
function bar(ctx, x, y, w, h, frac, c1, c2, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0.01) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    rr(ctx, x + 1.5, y + 1.5, Math.max(h - 3, (w - 3) * frac), h - 3, (h - 3) / 2); ctx.fill();
  }
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  }
}
function text(ctx, s, x, y, size, color, align, weight) {
  ctx.fillStyle = color;
  ctx.font = `${weight || 'bold'} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function drawIcon(ctx, kind, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'wood') {
    ctx.fillStyle = '#8a5a2b'; rr(ctx, -s * 0.5, -s * 0.22, s, s * 0.44, s * 0.2); ctx.fill();
    ctx.fillStyle = '#c89b62'; ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.22, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6b4420'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.12, 0, 7); ctx.stroke();
  } else if (kind === 'stone') {
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath(); ctx.moveTo(-s * 0.4, s * 0.28); ctx.lineTo(-s * 0.42, -s * 0.1); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.42, -s * 0.12); ctx.lineTo(s * 0.4, s * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.28); ctx.lineTo(0, -s * 0.42); ctx.lineTo(s * 0.2, -s * 0.2); ctx.lineTo(-s * 0.05, -s * 0.12); ctx.closePath(); ctx.fill();
  } else if (kind === 'berry') {
    ctx.fillStyle = '#e2457c';
    for (const [dx, dy] of [[-0.22, 0.1], [0.22, 0.08], [0, -0.28]]) {
      ctx.beginPath(); ctx.arc(dx * s, dy * s, s * 0.24, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#7ec850';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.42, s * 0.3, s * 0.12, -0.4, 0, 7); ctx.fill();
  } else if (kind === 'meat') {
    ctx.fillStyle = '#b06a3b';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.42, s * 0.3, -0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8dcc8'; ctx.lineWidth = s * 0.14; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.32, s * 0.22); ctx.lineTo(s * 0.52, s * 0.42); ctx.stroke();
  } else if (kind === 'fiber') {
    ctx.strokeStyle = '#a8e063'; ctx.lineWidth = s * 0.12; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * s * 0.2 - s * 0.1, s * 0.4); ctx.quadraticCurveTo(i * s * 0.28, 0, i * s * 0.12, -s * 0.42); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 0.9 + t.sway) * 0.03 + (t.shake > 0 ? Math.sin(time * 40) * t.shake * 0.12 : 0);
  const shx = t.shake > 0 ? Math.sin(time * 45) * t.shake * 5 : 0;
  const s = t.size;
  ctx.save();
  ctx.translate(t.x + shx, t.y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 6, 26 * s, 9 * s, 0, 0, 7); ctx.fill();
  ctx.rotate(sway);
  if (t.kind === 'pine') {
    ctx.fillStyle = '#6b4420';
    ctx.fillRect(-3.5 * s, -6, 7 * s, 14);
    const layers = [[-30, -8, 60, 34], [-24, -34, 48, 32], [-17, -58, 34, 30]];
    const cols = ['#2e6b34', '#35823c', '#3f9a46'];
    layers.forEach(([x, y, w, h], i) => {
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(x * s, y + h);
      ctx.lineTo(0, y - 6);
      ctx.lineTo((x + w) * s, y + h);
      ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(-8 * s, -52); ctx.lineTo(0, -64); ctx.lineTo(8 * s, -52); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#6b4420';
    ctx.fillRect(-4 * s, -14, 8 * s, 22);
    ctx.fillStyle = '#4c8a3f';
    ctx.beginPath(); ctx.arc(-16 * s, -26 * s, 17 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(15 * s, -24 * s, 18 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -40 * s, 21 * s, 0, 7); ctx.fill();
    ctx.fillStyle = '#5da34c';
    ctx.beginPath(); ctx.arc(-8 * s, -46 * s, 12 * s, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(10 * s, -34 * s, 10 * s, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(-6 * s, -48 * s, 7 * s, 0, 7); ctx.fill();
  }
  if (t.hp < t.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, -16, -74 * s, 32, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    rr(ctx, -15, -73 * s, 30 * (t.hp / t.maxHp), 3, 1.5); ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, r, time) {
  const shx = r.shake > 0 ? Math.sin(time * 45) * r.shake * 4 : 0;
  const s = r.size;
  ctx.save();
  ctx.translate(r.x + shx, r.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(0, 8, 24 * s, 8 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8b98a5';
  ctx.beginPath();
  ctx.moveTo(-22 * s, 8); ctx.lineTo(-18 * s, -14); ctx.lineTo(-4 * s, -24); ctx.lineTo(14 * s, -18); ctx.lineTo(22 * s, 2); ctx.lineTo(16 * s, 10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aab6c2';
  ctx.beginPath(); ctx.moveTo(-18 * s, -14); ctx.lineTo(-4 * s, -24); ctx.lineTo(8 * s, -16); ctx.lineTo(-2 * s, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(-10 * s, -20); ctx.lineTo(-4 * s, -24); ctx.lineTo(0, -18); ctx.closePath(); ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, -16, -32 * s, 32, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    rr(ctx, -15, -31 * s, 30 * (r.hp / r.maxHp), 3, 1.5); ctx.fill();
  }
  ctx.restore();
}

function drawBush(ctx, b, time) {
  const shx = b.shake > 0 ? Math.sin(time * 45) * b.shake * 4 : 0;
  ctx.save();
  ctx.translate(b.x + shx, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 5, 20, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#3f7d33';
  ctx.beginPath(); ctx.arc(-11, -6, 11, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -5, 12, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -14, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#57a047';
  ctx.beginPath(); ctx.arc(-4, -16, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#e2457c';
  for (let i = 0; i < b.berries; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.6;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 11, -10 + Math.sin(a) * 7, 3.4, 0, 7); ctx.fill();
  }
  if (b.hp < b.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    rr(ctx, -14, -30, 28, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ffd94d';
    rr(ctx, -13, -29, 26 * (b.hp / b.maxHp), 3, 1.5); ctx.fill();
  }
  ctx.restore();
}

function drawWolf(ctx, w, time) {
  const moving = w.state === 'chase';
  const bob = moving ? Math.sin(time * 12 + w.x) * 2 : Math.sin(time * 2 + w.x) * 0.8;
  const dir = w._face || 1;
  ctx.save();
  ctx.translate(w.x, w.y + bob * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(0, 8, 22, 7, 0, 0, 7); ctx.fill();
  if (w.flash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 60);
  // tail
  ctx.strokeStyle = '#6e7686'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-18 * dir, -4); ctx.quadraticCurveTo(-30 * dir, -8 + bob, -26 * dir, 4); ctx.stroke();
  // legs
  ctx.strokeStyle = '#5d6472'; ctx.lineWidth = 4;
  const lp = moving ? Math.sin(time * 14) * 5 : 0;
  for (const [lx, ph] of [[-12, 0], [-4, 1], [6, 0], [13, 1]]) {
    ctx.beginPath(); ctx.moveTo(lx * dir, 0); ctx.lineTo(lx * dir + (ph ? lp : -lp), 8); ctx.stroke();
  }
  // body
  ctx.fillStyle = '#7d8595';
  ctx.beginPath(); ctx.ellipse(0, -4, 21, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8d95a5';
  ctx.beginPath(); ctx.ellipse(2, -8, 16, 8, 0, 0, 7); ctx.fill();
  // head
  ctx.fillStyle = '#7d8595';
  ctx.beginPath(); ctx.arc(19 * dir, -12, 10, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(13 * dir, -20); ctx.lineTo(16 * dir, -28); ctx.lineTo(20 * dir, -20); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(21 * dir, -20); ctx.lineTo(24 * dir, -28); ctx.lineTo(27 * dir, -19); ctx.closePath(); ctx.fill();
  // snout + eye
  ctx.fillStyle = '#5d6472';
  ctx.beginPath(); ctx.ellipse(27 * dir, -10, 6, 4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff5340';
  ctx.beginPath(); ctx.arc(21 * dir, -14, 2.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#1c2027';
  ctx.beginPath(); ctx.arc(29 * dir, -10, 1.6, 0, 7); ctx.fill();
  ctx.restore();
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, w.x - 18, w.y - 40, 36, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#ff6b5e';
    rr(ctx, w.x - 17, w.y - 39, 34 * (w.hp / w.maxHp), 3, 1.5); ctx.fill();
  }
}

function drawPlayer(ctx, p, time, g) {
  const bob = p.moving ? Math.sin(p.stepPh) * 2.2 : Math.sin(time * 2) * 0.8;
  const hurt = p.hurtCd > 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.25);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(0, 10, 16, 6, 0, 0, 7); ctx.fill();
  // legs
  ctx.strokeStyle = '#3d2f23'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const lp = p.moving ? Math.sin(p.stepPh) * 5 : 0;
  ctx.beginPath(); ctx.moveTo(-4, 2); ctx.lineTo(-4 + lp, 10); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 2); ctx.lineTo(4 - lp, 10); ctx.stroke();
  // body (tunic)
  ctx.fillStyle = hurt ? '#c94f43' : '#2e7d6b';
  rr(ctx, -11, -12, 22, 17, 7); ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-11, -2, 22, 3);
  // head
  ctx.fillStyle = '#f0c08c';
  ctx.beginPath(); ctx.arc(0, -19, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  ctx.beginPath(); ctx.arc(0, -21, 9.5, Math.PI, 0); ctx.fill();
  ctx.fillRect(-9.5, -22, 19, 3);
  // eyes toward facing
  const ex = Math.cos(p.face) * 3, ey = Math.sin(p.face) * 2;
  ctx.fillStyle = '#1c2027';
  ctx.beginPath(); ctx.arc(-3 + ex, -19 + ey, 1.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(3.5 + ex, -19 + ey, 1.6, 0, 7); ctx.fill();
  // axe (rotates with swing)
  const swingA = p.swing > 0 ? (1 - p.swing / 0.28) * 1.9 - 0.9 : -0.5;
  const aa = p.face + swingA;
  ctx.save();
  ctx.translate(Math.cos(p.face) * 12, -4 + Math.sin(p.face) * 6);
  ctx.rotate(aa);
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(20, 0); ctx.stroke();
  ctx.fillStyle = '#b8c0cc';
  ctx.beginPath(); ctx.moveTo(20, -6); ctx.lineTo(28, 0); ctx.lineTo(20, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // swing arc
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 52, p.face - 0.9, p.face + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFire(ctx, b, time) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(0, 6, 26, 9, 0, 0, 7); ctx.fill();
  // stone ring
  ctx.fillStyle = '#8b98a5';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 20, Math.sin(a) * 13 + 2, 5, 0, 7); ctx.fill();
  }
  // logs
  ctx.strokeStyle = '#6b4420'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-12, 4); ctx.lineTo(12, -2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, 4); ctx.lineTo(-12, -2); ctx.stroke();
  // flame (flicker)
  const f = 1 + Math.sin(time * 11 + b.x) * 0.12 + Math.sin(time * 23) * 0.06;
  const flame = (s, c) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-9 * s, 2);
    ctx.quadraticCurveTo(-11 * s, -12 * s * f, 0, -24 * s * f);
    ctx.quadraticCurveTo(11 * s, -12 * s * f, 9 * s, 2);
    ctx.closePath(); ctx.fill();
  };
  flame(1, '#e8641f');
  flame(0.68, '#f5a623');
  flame(0.38, '#ffe08a');
  ctx.restore();
}

function drawBuild(ctx, b, time) {
  if (b.kind === 'fire') { drawFire(ctx, b, time); return; }
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(0, 20, 24, 8, 0, 0, 7); ctx.fill();
  if (b.kind === 'wall') {
    ctx.fillStyle = '#8a5a2b';
    rr(ctx, -23, -24, 46, 44, 4); ctx.fill();
    ctx.fillStyle = '#a9743c';
    for (let i = 0; i < 3; i++) ctx.fillRect(-23, -24 + i * 15, 46, 5);
    ctx.strokeStyle = '#5d3a17'; ctx.lineWidth = 2;
    rr(ctx, -23, -24, 46, 44, 4); ctx.stroke();
    ctx.fillStyle = '#c89b62';
    ctx.fillRect(-23, -27, 46, 5);
  } else {
    // spike trap
    ctx.fillStyle = '#7a5230';
    rr(ctx, -20, -16, 40, 36, 5); ctx.fill();
    ctx.fillStyle = '#d7dde5';
    for (const [dx, dy] of [[-12, -8], [0, -12], [12, -8], [-6, 6], [8, 6]]) {
      ctx.beginPath(); ctx.moveTo(dx - 5, dy + 8); ctx.lineTo(dx, dy - 8); ctx.lineTo(dx + 5, dy + 8); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawDrop(ctx, d, time) {
  const bob = Math.sin(time * 5 + d.x) * 2;
  ctx.save();
  ctx.translate(d.x, d.y + bob);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fill();
  if (d.kind === 'meat') drawIcon(ctx, 'meat', 0, 0, 26);
  else drawIcon(ctx, 'berry', 0, 0, 26);
  ctx.restore();
}

export function render(ctx, g, input) {
  const time = g.elapsed;
  const dl = daylight(g);
  const night = isNight(g);
  const cam = g.cam;
  const ox = cam.x - VIEW_W / 2, oy = cam.y - VIEW_H / 2;
  const shx = g.shake ? (Math.random() - 0.5) * g.shake : 0;
  const shy = g.shake ? (Math.random() - 0.5) * g.shake : 0;

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(-ox + shx, -oy + shy);

  // ---- ground ----
  const x0 = Math.max(0, Math.floor(ox / TILE)), x1 = Math.min(SIZE - 1, Math.ceil((ox + VIEW_W) / TILE));
  const y0 = Math.max(0, Math.floor(oy / TILE)), y1 = Math.min(SIZE - 1, Math.ceil((oy + VIEW_H) / TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = g.world.tiles[ty * SIZE + tx];
      const px = tx * TILE, py = ty * TILE;
      if (t === T_WATER) {
        ctx.fillStyle = ((tx + ty) % 2 === 0) ? WATER_A : WATER_B;
        ctx.fillRect(px, py, TILE, TILE);
        // moving sparkle
        const sp = Math.sin(time * 1.4 + tx * 1.7 + ty * 2.3) * 0.5 + 0.5;
        ctx.fillStyle = `rgba(255,255,255,${0.05 + sp * 0.08})`;
        ctx.fillRect(px + 8 + sp * 20, py + 10 + sp * 18, 10, 2);
      } else if (t === T_SAND) {
        ctx.fillStyle = ((tx + ty) % 2 === 0) ? SAND : SAND_D;
        ctx.fillRect(px, py, TILE, TILE);
      } else if (t === T_DIRT) {
        ctx.fillStyle = DIRT;
        ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(px + 6, py + 12, 14, 5);
        ctx.fillRect(px + 26, py + 28, 12, 4);
      } else {
        const v = ((tx * 7 + ty * 13) % 3);
        ctx.fillStyle = v === 0 ? GRASS_A : v === 1 ? GRASS_B : GRASS_C;
        ctx.fillRect(px, py, TILE, TILE);
      }
    }
  }
  // shoreline foam
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (g.world.tiles[ty * SIZE + tx] !== T_WATER) continue;
      const wob = Math.sin(time * 1.8 + (tx + ty) * 1.3) * 2;
      if (ty > 0 && g.world.tiles[(ty - 1) * SIZE + tx] !== T_WATER) {
        ctx.beginPath(); ctx.moveTo(tx * TILE, ty * TILE + wob); ctx.lineTo(tx * TILE + TILE, ty * TILE + wob); ctx.stroke();
      }
      if (tx > 0 && g.world.tiles[ty * SIZE + tx - 1] !== T_WATER) {
        ctx.beginPath(); ctx.moveTo(tx * TILE + wob, ty * TILE); ctx.lineTo(tx * TILE + wob, ty * TILE + TILE); ctx.stroke();
      }
    }
  }
  // flowers + tufts
  for (const f of g.world.flowers) {
    if (f.x < ox - 20 || f.x > ox + VIEW_W + 20 || f.y < oy - 20 || f.y > oy + VIEW_H + 20) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(f.x, f.y, 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff8d0';
    ctx.beginPath(); ctx.arc(f.x, f.y, 1.4, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(38, 84, 32, 0.55)';
  ctx.lineWidth = 1.6;
  for (const t of g.world.tufts) {
    if (t.x < ox - 20 || t.x > ox + VIEW_W + 20 || t.y < oy - 20 || t.y > oy + VIEW_H + 20) continue;
    const sw = Math.sin(time * 1.5 + t.ph) * 2;
    ctx.beginPath();
    ctx.moveTo(t.x - 4 * t.s, t.y); ctx.quadraticCurveTo(t.x - 5 * t.s + sw, t.y - 9 * t.s, t.x - 3 * t.s + sw, t.y - 12 * t.s);
    ctx.moveTo(t.x, t.y); ctx.quadraticCurveTo(t.x + sw, t.y - 10 * t.s, t.x + sw, t.y - 14 * t.s);
    ctx.moveTo(t.x + 4 * t.s, t.y); ctx.quadraticCurveTo(t.x + 5 * t.s + sw, t.y - 9 * t.s, t.x + 3 * t.s + sw, t.y - 12 * t.s);
    ctx.stroke();
  }

  // ---- y-sorted entities ----
  const draws = [];
  for (const b of g.world.bushes) draws.push({ y: b.y, f: () => drawBush(ctx, b, time) });
  for (const r of g.world.rocks) draws.push({ y: r.y, f: () => drawRock(ctx, r, time) });
  for (const b of g.builds) draws.push({ y: b.y + 4, f: () => drawBuild(ctx, b, time) });
  for (const d of g.drops) draws.push({ y: d.y, f: () => drawDrop(ctx, d, time) });
  for (const w of g.wolves) draws.push({ y: w.y, f: () => drawWolf(ctx, w, time) });
  for (const t of g.world.trees) draws.push({ y: t.y, f: () => drawTree(ctx, t, time) });
  draws.push({ y: g.player.y, f: () => drawPlayer(ctx, g.player, time, g) });
  draws.sort((a, b) => a.y - b.y);
  for (const d of draws) d.f();

  // particles
  for (const pt of g.parts) {
    const a = 1 - pt.t / pt.life;
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  // floating texts
  for (const f of g.floats) {
    ctx.globalAlpha = 1 - f.t / 1.1;
    text(ctx, f.text, f.x, f.y, 15, f.color, 'center');
    ctx.globalAlpha = 1;
  }

  // build ghost
  if (g.buildMode && g.ghost) {
    const b = BUILDINGS[g.buildSel];
    ctx.save();
    ctx.globalAlpha = 0.75;
    if (b.id === 'fire') drawFire(ctx, { x: g.ghost.x, y: g.ghost.y, t: 0 }, time);
    else drawBuild(ctx, { kind: b.id, x: g.ghost.x, y: g.ghost.y, hp: 60, t: 0 }, time);
    ctx.restore();
    ctx.strokeStyle = g.ghostOk ? '#7dffa8' : '#ff6b5e';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.arc(g.ghost.x, g.ghost.y, 30, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
    // range ring
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(g.player.x, g.player.y, 230, 0, 7); ctx.stroke();
  }
  ctx.restore();

  // ---- drifting clouds (day) ----
  if (dl > 0.4) {
    ctx.fillStyle = `rgba(255,255,255,${0.05 * dl})`;
    for (let i = 0; i < 4; i++) {
      const cx = ((time * 12 * (1 + i * 0.3) + i * 420) % (VIEW_W + 400)) - 200;
      const cy = 60 + i * 90;
      ctx.beginPath(); ctx.ellipse(cx, cy, 150, 26, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx + 90, cy + 12, 100, 20, 0, 0, 7); ctx.fill();
    }
  }

  // ---- night lighting ----
  if (dl < 0.98) {
    const dark = (1 - dl) * 0.8;
    const lc = document.createElement('canvas');
    lc.width = VIEW_W; lc.height = VIEW_H;
    const lctx = lc.getContext('2d');
    lctx.fillStyle = `rgba(7, 11, 34, ${dark})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (wx, wy, r, a) => {
      const sx = wx - ox, sy = wy - oy;
      const grd = lctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
      grd.addColorStop(0, `rgba(0,0,0,${a})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grd;
      lctx.beginPath(); lctx.arc(sx, sy, r, 0, 7); lctx.fill();
    };
    hole(g.player.x, g.player.y, 210, 0.9);
    for (const b of g.builds) if (b.kind === 'fire') hole(b.x, b.y, 300, 0.95);
    ctx.drawImage(lc, 0, 0);
    // warm fire glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of g.builds) {
      if (b.kind !== 'fire') continue;
      const sx = b.x - ox, sy = b.y - oy;
      const fl = 0.10 + Math.sin(time * 9 + b.x) * 0.03;
      const grd = ctx.createRadialGradient(sx, sy, 10, sx, sy, 250);
      grd.addColorStop(0, `rgba(255,150,50,${fl})`);
      grd.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = grd;
      ctx.beginPath(); ctx.arc(sx, sy, 250, 0, 7); ctx.fill();
    }
    ctx.restore();
    // fireflies
    if (night) {
      for (let i = 0; i < 26; i++) {
        const fx = ((i * 197.3 + time * (12 + i * 2)) % (VIEW_W + 80)) - 40;
        const fy = 120 + ((i * 311.7) % 560) + Math.sin(time * 0.8 + i) * 18;
        const tw = 0.25 + 0.55 * Math.abs(Math.sin(time * 1.6 + i * 2.4));
        ctx.fillStyle = `rgba(190, 255, 130, ${tw})`;
        ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 7); ctx.fill();
      }
    }
  }
  // dawn/dusk tint
  if (dl > 0 && dl < 0.55 && g.dayT < 0.55) {
    const warm = (0.55 - dl) * 0.35;
    ctx.fillStyle = g.dayT < 0.1 ? `rgba(255,150,80,${warm})` : `rgba(255,110,90,${warm * 0.8})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  // hurt flash + vignette
  if (g.flash > 0) {
    ctx.fillStyle = `rgba(200,30,20,${g.flash * 0.28})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (g.mode !== 'title') drawHUD(ctx, g, input);
  if (g.mode === 'title') drawTitle(ctx, g);
  if (g.mode === 'over') drawGameOver(ctx, g);
  if (g.mode === 'paused') drawPaused(ctx, g);
  if (g.showHelp && g.mode === 'play') drawHelp(ctx, g);
}

function drawHUD(ctx, g, input) {
  const p = g.player;
  // top-left: vitals
  panel(ctx, 16, 14, 268, 74, 0.72);
  text(ctx, '❤', 30, 38, 15, '#ff6b5e');
  bar(ctx, 52, 26, 210, 16, p.hp / 100, '#ff7a6b', '#d63c2f', `HP  ${Math.ceil(p.hp)}`);
  text(ctx, '🍖', 30, 66, 15, '#ff9d5c');
  bar(ctx, 52, 54, 210, 16, p.hunger / 100, '#ffb347', '#e07b1f', `Food  ${Math.ceil(p.hunger)}`);
  // top-center: day + clock
  panel(ctx, VIEW_W / 2 - 110, 14, 220, 52, 0.72);
  const dl = daylight(g);
  const sun = dl > 0.6 ? '☀' : dl > 0.15 ? '🌤' : '🌙';
  text(ctx, `Day ${g.day}   ${sun} ${clockString(g)}`, VIEW_W / 2, 32, 17, '#fff', 'center');
  text(ctx, isNight(g) ? 'Night — wolves hunt' : dl < 0.5 ? 'Dusk — get to your fire' : 'Daylight — gather & build', VIEW_W / 2, 53, 11, isNight(g) ? '#ffb3a6' : '#ffe9a8', 'center');
  // top-right: stats
  panel(ctx, VIEW_W - 196, 14, 180, 52, 0.72);
  text(ctx, `🐺 slain ${g.stats.kills}    🌲 ${g.stats.gathered}`, VIEW_W - 106, 32, 14, '#fff', 'center');
  text(ctx, `🔨 built ${g.stats.built}    🍽 eaten ${g.stats.eaten}`, VIEW_W - 106, 53, 11, '#cfe3ff', 'center');

  // hotbar
  const slots = [
    { kind: 'wood', n: p.inv.wood },
    { kind: 'stone', n: p.inv.stone },
    { kind: 'berry', n: p.inv.berry, eat: 'E' },
    { kind: 'meat', n: p.inv.meat, eat: 'Q' },
    { kind: 'fiber', n: p.inv.fiber },
  ];
  panel(ctx, HOTBAR.x - 10, HOTBAR.y - 10, 5 * 56 + 10, 68, 0.72);
  slots.forEach((s, i) => {
    const x = HOTBAR.x + i * 56, y = HOTBAR.y;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rr(ctx, x, y, HOTBAR.slot, HOTBAR.slot, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1; ctx.stroke();
    drawIcon(ctx, s.kind, x + 24, y + 22, 30);
    text(ctx, String(s.n), x + 42, y + 42, 14, '#fff', 'right');
    if (s.eat) text(ctx, s.eat, x + 8, y + 9, 9, '#ffd94d', 'center');
  });
  text(ctx, 'Backpack — click food to eat', HOTBAR.x + 5 * 56 / 2, HOTBAR.y - 22, 11, 'rgba(255,255,255,0.75)', 'center');

  // build menu (bottom-right)
  const bx = VIEW_W - 232, by = VIEW_H - 148;
  panel(ctx, bx, by, 216, 132, 0.72);
  text(ctx, 'Build  [B]', bx + 12, by + 16, 13, '#ffd94d');
  BUILDINGS.forEach((b, i) => {
    const y = by + 34 + i * 32;
    const afford = Object.entries(b.cost).every(([k, v]) => p.inv[k] >= v);
    const sel = g.buildMode && g.buildSel === i;
    if (sel) {
      ctx.fillStyle = 'rgba(255,217,77,0.18)';
      rr(ctx, bx + 6, y - 13, 204, 28, 6); ctx.fill();
    }
    text(ctx, `${b.key}`, bx + 16, y, 13, sel ? '#ffd94d' : '#fff', 'left');
    text(ctx, b.name, bx + 34, y, 13, afford ? '#fff' : '#ff9a8a', 'left');
    const cost = Object.entries(b.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    text(ctx, cost, bx + 204, y, 11, afford ? '#cfe3ff' : '#ff9a8a', 'right');
  });
  if (g.buildMode) {
    const b = BUILDINGS[g.buildSel];
    text(ctx, g.ghostOk ? `Placing ${b.name} — click to build, right-click to cancel` : `${b.name}: need ${Object.entries(b.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} or a clear spot`, VIEW_W / 2, HOTBAR.y - 40, 13, g.ghostOk ? '#7dffa8' : '#ffb3a6', 'center');
  } else {
    text(ctx, 'WASD move · click / Space chop & fight · E eat berry · 1/2/3 build · H help', VIEW_W / 2, HOTBAR.y - 40, 12, 'rgba(255,255,255,0.65)', 'center');
  }

  // toasts
  g.toasts.forEach((t, i) => {
    const a = t.t > 3.2 ? (4 - t.t) / 0.8 : 1;
    ctx.globalAlpha = clamp(a, 0, 1);
    panel(ctx, VIEW_W / 2 - 190, 84 + i * 34, 380, 28, 0.66);
    text(ctx, t.text, VIEW_W / 2, 84 + i * 34 + 14, 13, '#fff', 'center');
    ctx.globalAlpha = 1;
  });

  // low vitals warning
  if (p.hp <= 30 && g.mode === 'play') {
    const a = 0.5 + 0.5 * Math.sin(g.elapsed * 5);
    text(ctx, '⚠ LOW HEALTH — eat or reach your campfire', VIEW_W / 2, 132, 14, `rgba(255,107,94,${a})`, 'center');
  }
  if (p.hunger <= 20 && g.mode === 'play') {
    text(ctx, '⚠ STARVING — eat berries (E) or meat (Q)', VIEW_W / 2, 154, 14, 'rgba(255,157,92,0.9)', 'center');
  }
}

function drawTitle(ctx, g) {
  ctx.fillStyle = 'rgba(6,10,20,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  text(ctx, '🔥', cx, 168, 64, '#fff', 'center');
  text(ctx, 'EMBER ISLE', cx, 248, 72, '#ffd94d', 'center');
  text(ctx, 'a tiny survival game', cx, 296, 20, '#ffe9a8', 'center');
  ctx.strokeStyle = 'rgba(255,217,77,0.6)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - 190, 322); ctx.lineTo(cx + 190, 322); ctx.stroke();
  text(ctx, 'Shipwrecked on a wild isle. Chop wood, mine stone, pick berries.', cx, 352, 16, '#fff', 'center');
  text(ctx, 'Raise a campfire before dark — the wolves come out at night.', cx, 378, 16, '#fff', 'center');
  panel(ctx, cx - 250, 412, 500, 148, 0.78);
  text(ctx, 'WASD / arrows — move        Mouse — aim', cx, 438, 15, '#dfe9ff', 'center');
  text(ctx, 'Click / Space — chop, mine & fight', cx, 466, 15, '#dfe9ff', 'center');
  text(ctx, 'E — eat berries    Q — eat meat', cx, 494, 15, '#dfe9ff', 'center');
  text(ctx, '1 / 2 / 3 — campfire · wall · spike trap    B — build mode', cx, 522, 15, '#dfe9ff', 'center');
  text(ctx, 'P — pause    M — mute    H — help', cx, 548, 15, '#dfe9ff', 'center');
  const pulse = 0.65 + 0.35 * Math.sin(g.elapsed * 3);
  text(ctx, '▶  CLICK OR PRESS ENTER TO BEGIN', cx, 622, 22, `rgba(255,217,77,${pulse})`, 'center');
  text(ctx, 'Survive as many days as you can. Your fire is your friend.', cx, 668, 13, 'rgba(255,255,255,0.6)', 'center');
}

function drawGameOver(ctx, g) {
  ctx.fillStyle = 'rgba(10,4,6,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = VIEW_W / 2;
  text(ctx, '☠', cx, 190, 56, '#ff6b5e', 'center');
  text(ctx, 'THE ISLE CLAIMS YOU', cx, 258, 44, '#ff8a7a', 'center');
  text(ctx, `You survived ${g.day} day${g.day === 1 ? '' : 's'} on Ember Isle`, cx, 308, 18, '#fff', 'center');
  panel(ctx, cx - 210, 336, 420, 150, 0.8);
  text(ctx, `🌲 Gathered   ${g.stats.gathered}`, cx, 364, 16, '#dfe9ff', 'center');
  text(ctx, `🐺 Wolves slain   ${g.stats.kills}`, cx, 394, 16, '#dfe9ff', 'center');
  text(ctx, `🔨 Built   ${g.stats.built}        🍽 Eaten   ${g.stats.eaten}`, cx, 424, 16, '#dfe9ff', 'center');
  text(ctx, `Final hour: Day ${g.day}, ${clockString(g)}`, cx, 454, 14, '#ffe9a8', 'center');
  const pulse = 0.65 + 0.35 * Math.sin(g.elapsed * 3);
  text(ctx, '↻  PRESS R OR CLICK TO TRY AGAIN', cx, 548, 20, `rgba(255,217,77,${pulse})`, 'center');
}

function drawPaused(ctx, g) {
  ctx.fillStyle = 'rgba(6,10,20,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, '⏸  PAUSED', VIEW_W / 2, VIEW_H / 2 - 10, 40, '#fff', 'center');
  text(ctx, 'Press P or Esc to continue — the wolves wait for no one', VIEW_W / 2, VIEW_H / 2 + 36, 15, '#cfe3ff', 'center');
}

function drawHelp(ctx, g) {
  panel(ctx, VIEW_W / 2 - 260, 150, 520, 330, 0.88);
  const cx = VIEW_W / 2;
  text(ctx, 'How to survive', cx, 178, 20, '#ffd94d', 'center');
  const lines = [
    'Move with WASD or arrow keys. Your axe follows the mouse.',
    'Hold click / Space next to a tree, rock or bush to gather it.',
    'Berries restore hunger (E). Wolf meat restores more (Q).',
    'Press 1 / 2 / 3, then click to build: campfire, wall, spike trap.',
    'Campfire light keeps wolves back and slowly heals you.',
    'Hunger drains over time. At zero hunger, your health drains.',
    'Wolves hunt at night. Your axe hurts them — spikes hurt more.',
    'Walls block wolves. Spikes wound them. Fire scares them.',
    'Survive as many days as you can. Good luck, castaway.',
  ];
  lines.forEach((l, i) => text(ctx, l, cx, 212 + i * 28, 14, '#eef3ff', 'center'));
  text(ctx, 'Press H or Esc to close', cx, 212 + lines.length * 28 + 6, 13, '#ffd94d', 'center');
}
