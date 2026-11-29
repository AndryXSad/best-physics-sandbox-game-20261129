// Tumbleworks — physics.js: a small Verlet point-mass engine.
// Bodies are built from particles joined by distance constraints; a beam or
// block is four corner particles plus edge and diagonal constraints, a ball
// or wheel is one particle with a radius. Constraints snap when strained
// past their break limit, which is what makes towers collapse.

function createWorld() {
  return {
    particles: [],   // {x,y,px,py,r,invM,pinned,body}
    constraints: [], // {a,b,rest,stiff,break,strain,dead,kind}
    bodies: [],      // {id,kind,material,pts,cons,angle,extra}
    fx: [],          // transient effects: dust, sparks, smoke, popups
    ground: [{ x0: 0, x1: WORLD_W }], // ground segments (gap = pit)
    nextBodyId: 1,
    rng: mulberry32(1234),
  };
}

function worldAddParticle(world, x, y, r, invM, body) {
  const p = { x, y, px: x, py: y, r, invM, pinned: false, body: body || null };
  world.particles.push(p);
  return p;
}

function worldAddConstraint(world, a, b, stiff, breakStrain, kind, restOverride) {
  const rest = restOverride != null ? restOverride : hyp(a.x - b.x, a.y - b.y);
  const c = { a, b, rest, stiff, break: breakStrain, strain: 0, dead: false, kind: kind || 'link' };
  world.constraints.push(c);
  return c;
}

// One fixed physics step: integrate, relax constraints, collide.
function worldStep(world, dt) {
  const g = GRAVITY * G.gravityDir;
  const damp = 0.999;
  const windAcc = G.wind * 260;
  for (const p of world.particles) {
    if (p.pinned || p.invM === 0) { p.px = p.x; p.py = p.y; continue; }
    const vx = (p.x - p.px) * damp;
    const vy = (p.y - p.py) * damp;
    p.px = p.x; p.py = p.y;
    p.x += vx + windAcc * dt * dt;
    p.y += vy + g * dt * dt;
    // Balloon lift.
    if (p.body && p.body.kind === 'balloon') p.y -= 0.85 * GRAVITY * dt * dt;
  }
  // Relax constraints several times for stiffness.
  for (let iter = 0; iter < 6; iter++) {
    for (const c of world.constraints) {
      if (c.dead) continue;
      const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
      const d = hyp(dx, dy) || 0.0001;
      const diff = (d - c.rest) / d;
      const w1 = c.a.invM, w2 = c.b.invM, wsum = w1 + w2;
      if (wsum === 0) continue;
      const ox = dx * diff * c.stiff, oy = dy * diff * c.stiff;
      c.a.x += ox * (w1 / wsum);
      c.a.y += oy * (w1 / wsum);
      c.b.x -= ox * (w2 / wsum);
      c.b.y -= oy * (w2 / wsum);
      c.strain = Math.abs(d - c.rest) / c.rest;
    }
  }
  // Snap over-strained constraints (only once per step, after relaxing).
  for (const c of world.constraints) {
    if (c.dead || c.break <= 0) continue;
    if (c.strain > c.break) {
      c.dead = true;
      const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
      spawnFx(world, 'snap', mx, my, c.kind === 'rope' ? '#d9c08a' : '#e0aa68');
      if (typeof Sfx !== 'undefined') Sfx.snap();
    }
  }
  collideParticles(world);
  collideEdges(world);
  collideGround(world);
  // Remove particles that fell into the pit (below the screen).
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    if (p.y - p.r > WORLD_H + 40) {
      if (p.body) detachParticle(world, p);
      world.particles.splice(i, 1);
    }
  }
  // Drop dead bodies and dead constraints.
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.pts.length === 0 || b.pts.every((p) => world.particles.indexOf(p) === -1)) {
      world.bodies.splice(i, 1);
    }
  }
  for (let i = world.constraints.length - 1; i >= 0; i--) {
    if (world.constraints[i].dead) world.constraints.splice(i, 1);
  }
  // Effects age.
  for (let i = world.fx.length - 1; i >= 0; i--) {
    const f = world.fx[i];
    f.life -= dt;
    f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt;
    if (f.life <= 0) world.fx.splice(i, 1);
  }
}

function detachParticle(world, p) {
  for (const c of world.constraints) {
    if (c.a === p || c.b === p) c.dead = true;
  }
  if (p.body) {
    const idx = p.body.pts.indexOf(p);
    if (idx !== -1) p.body.pts.splice(idx, 1);
  }
}

// ---- Collision: spatial hash grid -------------------------------------
// Particle-particle checks and particle-vs-edge checks both run through
// one grid per step, so neither is O(n^2).

const GRID_CELL = 64;

function gridKey(cx, cy) { return cx + ',' + cy; }

function buildGrid(world) {
  const grid = new Map();
  const ps = world.particles;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const k = gridKey(Math.floor(p.x / GRID_CELL), Math.floor(p.y / GRID_CELL));
    let arr = grid.get(k);
    if (!arr) { arr = []; grid.set(k, arr); }
    arr.push(i);
  }
  return grid;
}

// Circle-vs-circle and particle-vs-particle collisions (grid broadphase).
function collideParticles(world) {
  const ps = world.particles;
  const grid = buildGrid(world);
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    const cx = Math.floor(a.x / GRID_CELL), cy = Math.floor(a.y / GRID_CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const cell = grid.get(gridKey(gx, gy));
        if (!cell) continue;
        for (const j of cell) {
          if (j <= i) continue;
          const b = ps[j];
          if (a.body === b.body && a.body !== null) continue; // same body: constraints handle it
          collidePair(a, b);
        }
      }
    }
  }
}

function collidePair(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const min = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2);
  const push = (min - d) / d * 0.5;
  const w1 = a.invM, w2 = b.invM, wsum = w1 + w2;
  if (wsum === 0) return;
  a.x -= dx * push * 2 * (w1 / wsum);
  a.y -= dy * push * 2 * (w1 / wsum);
  b.x += dx * push * 2 * (w2 / wsum);
  b.y += dy * push * 2 * (w2 / wsum);
  // Tangential friction: bleed off the relative sliding velocity so
  // stacked blocks grip instead of sliding off each other.
  const nx = dx / d, ny = dy / d;
  const tx = -ny, ty = nx;
  const vax = a.x - a.px, vay = a.y - a.py;
  const vbx = b.x - b.px, vby = b.y - b.py;
  const vt = (vbx - vax) * tx + (vby - vay) * ty;
  const f = 0.3 * vt;
  a.px -= tx * f * (w1 / wsum);
  a.py -= ty * f * (w1 / wsum);
  b.px += tx * f * (w2 / wsum);
  b.py += ty * f * (w2 / wsum);
}

// Particle-vs-edge collisions: a beam or block is four corner particles,
// which is hollow — a corner from another body can slip between them and
// fall through. Its four edges are solid capsules, so stacked beams and
// blocks rest on each other instead of passing through.
function collideEdges(world) {
  // Index every rect edge into the grid cells its box touches.
  const edgeGrid = new Map();
  const EDGE_R = 3;
  for (const b of world.bodies) {
    if (b.kind !== 'beam' && b.kind !== 'block') continue;
    const pts = b.pts;
    if (pts.length < 4) continue;
    for (let e = 0; e < 4; e++) {
      const p = pts[e], q = pts[(e + 1) % 4];
      const x0 = Math.min(p.x, q.x) - EDGE_R - 4, x1 = Math.max(p.x, q.x) + EDGE_R + 4;
      const y0 = Math.min(p.y, q.y) - EDGE_R - 4, y1 = Math.max(p.y, q.y) + EDGE_R + 4;
      for (let gx = Math.floor(x0 / GRID_CELL); gx <= Math.floor(x1 / GRID_CELL); gx++) {
        for (let gy = Math.floor(y0 / GRID_CELL); gy <= Math.floor(y1 / GRID_CELL); gy++) {
          const k = gridKey(gx, gy);
          let arr = edgeGrid.get(k);
          if (!arr) { arr = []; edgeGrid.set(k, arr); }
          arr.push([p, q, b]);
        }
      }
    }
  }
  if (edgeGrid.size === 0) return;
  for (const p of world.particles) {
    const cell = edgeGrid.get(gridKey(Math.floor(p.x / GRID_CELL), Math.floor(p.y / GRID_CELL)));
    if (!cell) continue;
    for (const [a, b, body] of cell) {
      if (p.body === body) continue;
      collideParticleEdge(p, a, b);
    }
  }
}

function collideParticleEdge(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  if (len2 === 0) return;
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = a.x + abx * t, cy = a.y + aby * t;
  const dx = p.x - cx, dy = p.y - cy;
  const min = p.r + 3;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min) return;
  let d = Math.sqrt(d2);
  let nx, ny;
  if (d < 0.001) { nx = -aby / Math.sqrt(len2); ny = abx / Math.sqrt(len2); d = 0.001; }
  else { nx = dx / d; ny = dy / d; }
  const push = min - d;
  // Push the particle out; push the edge endpoints in, split by position
  // along the edge and by inverse mass, so a beam resting on another beam
  // presses it down instead of hovering.
  const wP = p.invM;
  const wA = a.invM * (1 - t), wB = b.invM * t;
  const wsum = wP + wA + wB;
  if (wsum === 0) return;
  p.x += nx * push * (wP / wsum);
  p.y += ny * push * (wP / wsum);
  a.x -= nx * push * (wA / wsum);
  a.y -= ny * push * (wA / wsum);
  b.x -= nx * push * (wB / wsum);
  b.y -= ny * push * (wB / wsum);
}

// Ground segments, side walls and ceiling.
function collideGround(world) {
  for (const p of world.particles) {
    if (p.invM === 0) continue;
    // Side walls.
    if (p.x - p.r < 0) { p.x = p.r; }
    if (p.x + p.r > WORLD_W) { p.x = WORLD_W - p.r; }
    if (p.y - p.r < 0) { p.y = p.r; }
    // Ground segments (top surface only; the gap is a pit).
    for (const seg of world.ground) {
      if (p.x >= seg.x0 && p.x <= seg.x1 && p.y + p.r > GROUND_Y) {
        const vy = p.y - p.py;
        p.y = GROUND_Y - p.r;
        p.py = p.y + vy * 0.25; // small bounce, mostly friction
        p.px = p.x - (p.x - p.px) * 0.55; // ground friction: keep 55% of horizontal speed, same direction
        if (Math.abs(vy) > 260) {
          spawnFx(world, 'dust', p.x, GROUND_Y, '#cbb28a');
          if (typeof Sfx !== 'undefined') Sfx.thud(Math.min(1, Math.abs(vy) / 900));
        }
      }
    }
  }
}

// Detonate a bomb: radial impulse, break nearby constraints, shake, smoke.
function worldExplode(world, x, y, radius, power) {
  for (const p of world.particles) {
    if (p.invM === 0) continue;
    const dx = p.x - x, dy = p.y - y;
    const d = hyp(dx, dy);
    if (d < radius && d > 0.01) {
      const f = (1 - d / radius) * power;
      p.px -= (dx / d) * f * 0.016;
      p.py -= (dy / d) * f * 0.016;
    }
  }
  for (const c of world.constraints) {
    if (c.dead) continue;
    const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2;
    if (hyp(mx - x, my - y) < radius * 0.8) c.dead = true;
  }
  for (let i = 0; i < 26; i++) {
    const a = world.rng() * Math.PI * 2, sp = 60 + world.rng() * 320;
    world.fx.push({ kind: 'smoke', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: 0.7 + world.rng() * 0.6, max: 1.3, color: i % 3 === 0 ? '#ff9f1c' : '#5a5a5a', size: 5 + world.rng() * 9 });
  }
  spawnFx(world, 'flash', x, y, '#ffd166');
  G.shake = 14;
  if (typeof Sfx !== 'undefined') Sfx.boom();
}

// Small transient effect helpers.
function spawnFx(world, kind, x, y, color) {
  const n = kind === 'dust' ? 6 : kind === 'snap' ? 5 : 1;
  for (let i = 0; i < n; i++) {
    const a = world.rng() * Math.PI * 2, sp = 30 + world.rng() * 120;
    world.fx.push({ kind, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.4 + world.rng() * 0.35, max: 0.75, color, size: 2 + world.rng() * 4 });
  }
}
