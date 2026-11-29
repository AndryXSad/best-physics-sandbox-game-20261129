// Tumbleworks — parts.js: factories that turn a toolbar choice into a body
// (particles + constraints) inside the physics world.

function bodyCenter(b) {
  let x = 0, y = 0;
  for (const p of b.pts) { x += p.x; y += p.y; }
  return { x: x / Math.max(1, b.pts.length), y: y / Math.max(1, b.pts.length) };
}

function bodyTopY(b) {
  let top = Infinity;
  for (const p of b.pts) top = Math.min(top, p.y - p.r);
  return top;
}

function bodyIsGone(world, b) {
  return world.bodies.indexOf(b) === -1;
}

// A rectangle (beam or block) from four corner particles.
function spawnRect(world, cx, cy, w, h, angle, kind, material) {
  const hw = w / 2, hh = h / 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const body = { id: world.nextBodyId++, kind, material, pts: [], cons: [], w, h, angle, spin: 0 };
  const heavy = material === 'steel';
  for (const [lx, ly] of corners) {
    const x = cx + lx * cos - ly * sin;
    const y = cy + lx * sin + ly * cos;
    body.pts.push(worldAddParticle(world, x, y, 4, heavy ? 0.55 : 1, body));
  }
  const [p0, p1, p2, p3] = body.pts;
  const stiff = 1;
  const brk = material === 'steel' ? 1.2 : 0.22; // wood snaps, steel holds
  const edges = [[p0, p1], [p1, p2], [p2, p3], [p3, p0], [p0, p2], [p1, p3]];
  for (const [a, b] of edges) {
    const c = worldAddConstraint(world, a, b, stiff, brk, kind);
    body.cons.push(c);
  }
  world.bodies.push(body);
  joinTouchingRects(world, body);
  return body;
}

// Snap-joints: when a beam or block is placed touching another beam or
// block, join their nearby corners so structures hold together instead of
// sliding apart. This is what makes towers stand and bridges span.
function joinTouchingRects(world, body) {
  if (world.constraints.length > 2000) return;
  for (const p of body.pts) {
    for (const other of world.bodies) {
      if (other === body || (other.kind !== 'beam' && other.kind !== 'block')) continue;
      for (const q of other.pts) {
        const d = hyp(p.x - q.x, p.y - q.y);
        if (d > 14) continue;
        let exists = false;
        for (const c of world.constraints) {
          if ((c.a === p && c.b === q) || (c.a === q && c.b === p)) { exists = true; break; }
        }
        if (exists) continue;
        // Rest at the collision distance (8 px for r=4 corners), never
        // shorter: a joint that wants its ends closer than the collision
        // pushes them apart fights the collision and shakes the tower down.
        // Joints are tough (they only yield to bombs and the Eraser) so a
        // tower the player builds actually stands; the beams themselves
        // still snap under strain.
        const weakWood = body.material === 'wood' || other.material === 'wood';
        const c = worldAddConstraint(world, p, q, 1, weakWood ? 0.8 : 1.2, 'joint', Math.max(d, 8));
        body.cons.push(c);
        other.cons.push(c);
      }
    }
  }
}

function spawnBeam(world, x, y, angle, material) {
  return spawnRect(world, x, y, 120, 14, angle || 0, 'beam', material || 'wood');
}

function spawnBlock(world, x, y, material) {
  return spawnRect(world, x, y, 56, 56, 0, 'block', material || 'wood');
}

// A single-particle circle: ball, wheel or bomb.
function spawnCircle(world, x, y, r, kind, material, invM) {
  const body = { id: world.nextBodyId++, kind, material, pts: [], cons: [], r, angle: 0, spin: 0, fuse: -1 };
  const p = worldAddParticle(world, x, y, r, invM == null ? 1 : invM, body);
  body.pts.push(p);
  world.bodies.push(body);
  return body;
}

function spawnBall(world, x, y) {
  return spawnCircle(world, x, y, 18, 'ball', 'rubber', 0.9);
}

function spawnWheel(world, x, y) {
  return spawnCircle(world, x, y, 26, 'wheel', 'rubber', 0.8);
}

function spawnBomb(world, x, y) {
  const b = spawnCircle(world, x, y, 14, 'bomb', 'iron', 0.7);
  b.fuse = 1.4; // seconds until it blows on its own
  return b;
}

// A balloon: one light particle that pulls upward, tied by a string to the
// nearest body particle underneath it.
function spawnBalloon(world, x, y) {
  const body = { id: world.nextBodyId++, kind: 'balloon', material: 'cloth', pts: [], cons: [], r: 22, angle: 0, spin: 0 };
  const p = worldAddParticle(world, x, y, 22, 0.9, body);
  body.pts.push(p);
  world.bodies.push(body);
  // Tie the string to the closest particle of another body below.
  let best = null, bestD = 130;
  for (const q of world.particles) {
    if (q === p || !q.body || q.body === body) continue;
    const d = hyp(q.x - x, q.y - y);
    if (q.y > y && d < bestD) { best = q; bestD = d; }
  }
  if (best) {
    const c = worldAddConstraint(world, p, best, 0.9, 0.6, 'string');
    body.cons.push(c);
    body.tiedTo = best.body;
  }
  return body;
}

// A rope: a chain of small particles from (ax,ay) to (bx,by).
function spawnRope(world, ax, ay, bx, by) {
  const len = hyp(bx - ax, by - ay);
  const segs = Math.max(2, Math.min(10, Math.round(len / 26)));
  const body = { id: world.nextBodyId++, kind: 'rope', material: 'rope', pts: [], cons: [], angle: 0, spin: 0 };
  let prev = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = worldAddParticle(world, lerp(ax, bx, t), lerp(ay, by, t), 3, 1, body);
    body.pts.push(p);
    if (prev) {
      const c = worldAddConstraint(world, prev, p, 1, 0.5, 'rope');
      body.cons.push(c);
    }
    prev = p;
  }
  world.bodies.push(body);
  return body;
}

// Remove a whole body (particles, constraints, list entry).
function removeBody(world, body) {
  for (const c of body.cons) c.dead = true;
  for (const p of world.particles) {
    if (p.body === body) {
      for (const c of world.constraints) {
        if (c.a === p || c.b === p) c.dead = true;
      }
    }
  }
  world.particles = world.particles.filter((p) => p.body !== body);
  world.constraints = world.constraints.filter((c) => !c.dead);
  const i = world.bodies.indexOf(body);
  if (i !== -1) world.bodies.splice(i, 1);
}

// Nearest body whose any particle is within `radius` of (x, y).
function pickBody(world, x, y, radius) {
  let best = null, bestD = radius;
  for (const b of world.bodies) {
    for (const p of b.pts) {
      const d = hyp(p.x - x, p.y - y) - p.r;
      if (d < bestD) { best = b; bestD = d; }
    }
  }
  return best;
}

// Nearest particle of any body within `radius` of (x, y).
function pickParticle(world, x, y, radius) {
  let best = null, bestD = radius;
  for (const p of world.particles) {
    const d = hyp(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}
