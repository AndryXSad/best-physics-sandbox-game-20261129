// Tumbleworks — tools.js: mouse and keyboard interaction. Click to place a
// part, drag for ropes, drag live bodies with Grab, click a bomb to blow it,
// click a part with the Eraser to remove it. Placement snaps to 10 px and
// beams rotate with the mouse wheel.

const Tools = {
  angle: 0,            // beam placement angle (mouse wheel)
  ropeStart: null,     // {x, y} world point where a rope drag began
  grabbed: null,       // particle currently held by the Grab tool
  hoverBody: null,     // body under the cursor (for ghost + highlight)
};

function initTools(canvas) {
  canvas.addEventListener('mousedown', (e) => onPointerDown(canvas, e));
  canvas.addEventListener('mousemove', (e) => onPointerMove(canvas, e));
  canvas.addEventListener('mouseup', (e) => onPointerUp(canvas, e));
  canvas.addEventListener('mouseleave', () => { Tools.grabbed = null; Tools.ropeStart = null; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    Tools.angle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 12;
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', onKeyDown);
}

function toWorld(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const v = G.view || { s: rect.width / WORLD_W, ox: 0, oy: 0 };
  return {
    x: (clientX - rect.left - v.ox) / v.s,
    y: (clientY - rect.top - v.oy) / v.s,
  };
}

function snap(v) { return Math.round(v / 10) * 10; }

function onPointerDown(canvas, e) {
  Sfx.ensure();
  const w = toWorld(canvas, e.clientX, e.clientY);
  G.mouse.down = true;
  G.mouse.worldX = w.x; G.mouse.worldY = w.y;
  const world = G.world;
  const tool = G.tool;
  if (tool === 'grab') {
    const p = pickParticle(world, w.x, w.y, 46);
    if (p && !p.pinned) Tools.grabbed = p;
    return;
  }
  if (tool === 'erase') {
    const b = pickBody(world, w.x, w.y, 40);
    if (b) { removeBody(world, b); Sfx.click(); }
    return;
  }
  if (tool === 'anchor') {
    const p = pickParticle(world, w.x, w.y, 40);
    if (p) { p.pinned = !p.pinned; p.invM = p.pinned ? 0 : 1; Sfx.click(); showToast(p.pinned ? 'Pinned in place.' : 'Pin released.'); }
    return;
  }
  if (tool === 'rope') {
    Tools.ropeStart = { x: w.x, y: w.y };
    return;
  }
  if (tool === 'bomb') {
    // Clicking near a live bomb detonates it at once.
    const b = pickBody(world, w.x, w.y, 40);
    if (b && b.kind === 'bomb') { detonateBomb(world, b); return; }
  }
  placePart(world, tool, snap(w.x), snap(w.y));
}

function onPointerMove(canvas, e) {
  const w = toWorld(canvas, e.clientX, e.clientY);
  G.mouse.worldX = w.x; G.mouse.worldY = w.y;
  G.mouse.x = e.clientX; G.mouse.y = e.clientY;
  const world = G.world;
  Tools.hoverBody = pickBody(world, w.x, w.y, 40);
  if (Tools.grabbed) {
    // Spring the held particle toward the cursor.
    const p = Tools.grabbed;
    p.x += (w.x - p.x) * 0.45;
    p.y += (w.y - p.y) * 0.45;
    p.px = p.x; p.py = p.y;
  }
}

function onPointerUp(canvas, e) {
  G.mouse.down = false;
  const world = G.world;
  if (Tools.grabbed) { Tools.grabbed = null; return; }
  if (Tools.ropeStart) {
    const w = toWorld(canvas, e.clientX, e.clientY);
    const a = Tools.ropeStart;
    if (hyp(w.x - a.x, w.y - a.y) > 40) {
      // Only rope between two real parts: anchor ends to nearest particles.
      const pa = pickParticle(world, a.x, a.y, 50);
      const pb = pickParticle(world, w.x, w.y, 50);
      if (pa && pb && pa !== pb) {
        spawnRope(world, pa.x, pa.y, pb.x, pb.y);
        G.partsPlaced++;
        Sfx.place();
      } else {
        showToast('Rope needs two parts to tie to.');
      }
    }
    Tools.ropeStart = null;
  }
}

function placePart(world, tool, x, y) {
  if (world.bodies.length >= MAX_BODIES) { showToast('Part limit reached — erase something first!'); return; }
  let body = null;
  if (tool === 'beamWood') body = spawnBeam(world, x, y, Tools.angle, 'wood');
  else if (tool === 'beamSteel') body = spawnBeam(world, x, y, Tools.angle, 'steel');
  else if (tool === 'blockWood') body = spawnBlock(world, x, y, 'wood');
  else if (tool === 'ball') body = spawnBall(world, x, y);
  else if (tool === 'wheel') body = spawnWheel(world, x, y);
  else if (tool === 'balloon') body = spawnBalloon(world, x, y);
  else if (tool === 'bomb') body = spawnBomb(world, x, y);
  if (body) {
    G.partsPlaced++;
    Sfx.place();
  }
}

function detonateBomb(world, bomb) {
  const c = bodyCenter(bomb);
  removeBody(world, bomb);
  worldExplode(world, c.x, c.y, 170, 520);
}

function onKeyDown(e) {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
  const k = e.key.toLowerCase();
  const def = PART_DEFS.find((d) => d.key.toLowerCase() === k);
  if (def) { selectTool(def.id); return; }
  if (k === ' ') { e.preventDefault(); togglePause(); }
  else if (k === 'r') resetWorld();
  else if (k === 'c') clearWorld();
  else if (k === 'm') toggleSound();
  else if (k === 'h') toggleHelp();
  else if (k === 'l') toggleSlowMo();
  else if (k === 'g' && G.tool !== 'grab') { /* G is the grab tool already */ }
}

function selectTool(id) {
  G.tool = id;
  document.querySelectorAll('#toolbar button').forEach((b) => {
    b.classList.toggle('selected', b.dataset.tool === id);
  });
  const def = PART_DEFS.find((d) => d.id === id);
  if (def) showToast(def.name + ' — ' + def.hint);
  Sfx.click();
}
