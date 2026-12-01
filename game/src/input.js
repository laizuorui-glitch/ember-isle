// Keyboard + mouse state, in canvas pixels and world pixels.
import { VIEW_W, VIEW_H } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(), // edge-triggered, cleared each frame
    mouse: { sx: VIEW_W / 2, sy: VIEW_H / 2, wx: 0, wy: 0, down: false },
    clicked: false, // left-button edge this frame
    ateBerry: false,
    ateMeat: false,
    _suppressSwing: false,
    _game: null,
  };

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW_W,
      y: ((e.clientY - r.top) / r.height) * VIEW_H,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      input.keys.add(e.code);
      input.pressed.add(e.code);
    }
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.code));
  window.addEventListener('blur', () => { input.keys.clear(); input.mouse.down = false; });

  canvas.addEventListener('mousemove', (e) => {
    const p = canvasPos(e);
    input.mouse.sx = p.x; input.mouse.sy = p.y;
  });
  canvas.addEventListener('mousedown', (e) => {
    const p = canvasPos(e);
    input.mouse.sx = p.x; input.mouse.sy = p.y;
    if (e.button === 0) { input.mouse.down = true; input.clicked = true; }
    if (e.button === 2) { if (input._game) input._game.buildMode = false; }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Called at the start of each frame: refresh world coords, reset edges.
  input.beginFrame = (g) => {
    input._game = g;
    const cam = g.cam;
    input.mouse.wx = cam.x - VIEW_W / 2 + input.mouse.sx;
    input.mouse.wy = cam.y - VIEW_H / 2 + input.mouse.sy;
  };
  input.endFrame = () => {
    input.pressed.clear();
    input.clicked = false;
    input.ateBerry = false;
    input.ateMeat = false;
  };
  return input;
}
