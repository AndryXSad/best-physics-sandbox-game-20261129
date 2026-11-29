// Tumbleworks — a physics sandbox game. config.js: world constants, part
// definitions, palette, helpers and the shared game state object G.
// Plain classic script, no imports, no network.

// Logical world size (the canvas is always 1280x720 inside).
const WORLD_W = 1280;
const WORLD_H = 720;
const GROUND_Y = 660;
const GRAVITY = 1400; // px / s^2, applied to every free particle
const STEP = 1 / 60; // fixed physics timestep
const MAX_BODIES = 140;
const MAX_PARTICLES = 900;

// Colours.
const PALETTE = {
  skyTop: '#7ec8f7',
  skyMid: '#bfe6fb',
  skyBot: '#ffe9c4',
  hillFar: '#9fd08a',
  hillNear: '#7cb96a',
  groundTop: '#69a84f',
  groundDirt: '#8a5a33',
  groundDark: '#6e4525',
  wood: '#c98f4e',
  woodDark: '#a06a2e',
  woodLight: '#e0aa68',
  steel: '#9aa7b4',
  steelDark: '#6e7d8c',
  steelLight: '#c3ced8',
  ball: '#e4572e',
  wheel: '#3d405b',
  wheelHub: '#f2c14e',
  rope: '#d9c08a',
  balloon: '#ef476f',
  bomb: '#22242a',
  anchor: '#f2c14e',
  ink: '#22303c',
  panel: 'rgba(18, 32, 44, 0.82)',
  accent: '#ffb703',
};

// Part catalogue, in toolbar order. key = keyboard shortcut, tool = mouse tool id.
const PART_DEFS = [
  { id: 'beamWood', name: 'Wood Beam', key: '1', kind: 'beam', material: 'wood', w: 120, h: 14, color: PALETTE.wood, hint: 'Light, snaps under strain' },
  { id: 'beamSteel', name: 'Steel Beam', key: '2', kind: 'beam', material: 'steel', w: 120, h: 14, color: PALETTE.steel, hint: 'Heavy, almost unbreakable' },
  { id: 'blockWood', name: 'Wood Block', key: '3', kind: 'block', material: 'wood', w: 56, h: 56, color: PALETTE.wood, hint: 'Stacking block' },
  { id: 'ball', name: 'Ball', key: '4', kind: 'ball', material: 'rubber', r: 18, color: PALETTE.ball, hint: 'Bouncy, rolls downhill' },
  { id: 'wheel', name: 'Wheel', key: '5', kind: 'wheel', material: 'rubber', r: 26, color: PALETTE.wheel, hint: 'Rolls — build a car!' },
  { id: 'rope', name: 'Rope', key: '6', kind: 'rope', material: 'rope', color: PALETTE.rope, hint: 'Drag from one part to another' },
  { id: 'balloon', name: 'Balloon', key: '7', kind: 'balloon', material: 'cloth', r: 22, color: PALETTE.balloon, hint: 'Lifts what it is tied to' },
  { id: 'bomb', name: 'Bomb', key: '8', kind: 'bomb', material: 'iron', r: 14, color: PALETTE.bomb, hint: 'Click it to detonate' },
  { id: 'anchor', name: 'Anchor Pin', key: '9', kind: 'anchor', material: 'steel', color: PALETTE.anchor, hint: 'Pins a part in place' },
  { id: 'grab', name: 'Grab', key: 'G', kind: 'grab', material: '', color: '#ffffff', hint: 'Drag parts around live' },
  { id: 'erase', name: 'Eraser', key: '0', kind: 'erase', material: '', color: '#ffffff', hint: 'Click a part to remove it' },
];

// Deterministic RNG (mulberry32) so screenshot scenes reproduce.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hyp(x, y) { return Math.sqrt(x * x + y * y); }

// Shared mutable game state, filled in by main.js and read by every module.
var G = {
  world: null,          // physics world (see physics.js)
  tool: 'beamWood',     // selected toolbar part id
  mode: 'free',         // challenge id: free | tower | bridge | demo
  running: true,        // physics running (Space toggles)
  speed: 1,             // 1 or 0.4 (slow motion)
  gravityDir: 1,        // 1 down, -1 up (G flips)
  wind: 0,              // -1 .. 1, slider
  sound: true,
  score: 0,
  stars: 0,
  partsPlaced: 0,
  shake: 0,             // screen shake magnitude, decays
  time: 0,              // seconds since load
  steps: 0,             // physics steps taken
  freezeAtStep: -1,     // screenshot mode: pause when steps reach this
  shot: null,           // ?shot=1..4 scene preset
  seed: 1,
  toast: '',
  toastUntil: 0,
  challengeState: null, // per-challenge runtime state
  mouse: { x: 0, y: 0, down: false, worldX: 0, worldY: 0 },
};
