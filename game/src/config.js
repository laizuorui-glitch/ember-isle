// Shared constants. No imports: every module reads these, so this file
// must never import main.js (that would be a circular import).
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const DAY_LEN = 180; // seconds per full day+night

export const BUILDINGS = [
  { id: 'fire', name: 'Campfire', key: '1', cost: { wood: 5, stone: 3 }, desc: 'Light & warmth — heals you nearby' },
  { id: 'wall', name: 'Wood Wall', key: '2', cost: { wood: 3 }, desc: 'Blocks wolves' },
  { id: 'spike', name: 'Spike Trap', key: '3', cost: { wood: 2, stone: 2 }, desc: 'Wounds wolves that step on it' },
];
