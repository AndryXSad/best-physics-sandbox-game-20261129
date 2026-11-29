// Tumbleworks — main.js: boot, game loop, toolbar/mode UI, HUD updates,
// ghost placement preview, bomb fuses, and the ?shot= scene presets used
// for the entry screenshots (real renders of this game's own code).

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let lastT = 0;
let acc = 0;

function boot() {
  const params = new URLSearchParams(location.search);
  G.shot = params.get('shot');
  G.seed = Number(params.get('seed') || 1);
  G.world = createWorld();
  G.world.rng = mulberry32(1000 + G.seed);
  buildToolbar();
  buildModeButtons();
  wireControls();
  initTools(canvas);
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  if (G.shot) {
    buildShotScene(G.shot);
  } else {
    setChallenge('free');
  }
  updateHud();
  requestAnimationFrame(loop);
  // Expose a tiny handle for the playtest driver and the curious.
  window.Tumbleworks = { G, state: debugState };
}

function debugState() {
  const w = G.world;
  return {
    mode: G.mode, tool: G.tool, running: G.running, steps: G.steps,
    bodies: w.bodies.length, particles: w.particles.length,
    constraints: w.constraints.length, score: G.score, stars: G.stars,
    progress: G.challengeState ? G.challengeState.progress : 0,
    done: G.challengeState ? G.challengeState.done : false,
    view: G.view || null,
    errors: window.__twErrors || [],
  };
}

function loop(t) {
  requestAnimationFrame(loop);
  const dtMs = Math.min(100, t - (lastT || t));
  lastT = t;
  G.time += dtMs / 1000;
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dtMs * 0.03);
  const frozen = G.freezeAtStep > 0 && G.steps >= G.freezeAtStep;
  if (G.running && !frozen) {
    acc += (dtMs / 1000) * G.speed;
    let n = 0;
    while (acc >= STEP && n < 5) {
      stepGame(STEP);
      acc -= STEP;
      n++;
    }
    if (n === 5) acc = 0;
  }
  drawWorld(ctx, G.world);
  drawGhost(ctx);
  updateHud();
  if (G.toast && performance.now() > G.toastUntil) {
    const el = document.getElementById('toast');
    if (el) el.style.opacity = '0';
    G.toast = '';
  }
}

function stepGame(dt) {
  const world = G.world;
  worldStep(world, dt);
  G.steps++;
  // Bomb fuses tick down and blow.
  for (const b of [...world.bodies]) {
    if (b.kind === 'bomb' && b.fuse > 0) {
      b.fuse -= dt;
      if (b.fuse <= 0) detonateBomb(world, b);
    }
  }
  challengeUpdate(world, dt);
}

// ---- UI: toolbar, modes, controls ---------------------------------------

function buildToolbar() {
  const bar = document.getElementById('toolbar');
  for (const def of PART_DEFS) {
    const btn = document.createElement('button');
    btn.dataset.tool = def.id;
    btn.title = def.name + ' — ' + def.hint;
    btn.innerHTML = `<span class="swatch" style="background:${def.color}"></span>` +
      `<span class="tname">${def.name}</span><span class="tkey">${def.key}</span>`;
    btn.addEventListener('click', () => selectTool(def.id));
    bar.appendChild(btn);
  }
  selectTool('beamWood');
}

function buildModeButtons() {
  const box = document.getElementById('modes');
  for (const [id, c] of Object.entries(CHALLENGES)) {
    const btn = document.createElement('button');
    btn.dataset.mode = id;
    btn.textContent = c.name;
    btn.addEventListener('click', () => {
      document.querySelectorAll('#modes button').forEach((b) => b.classList.toggle('selected', b === btn));
      setChallenge(id);
      updateHud();
    });
    box.appendChild(btn);
  }
  box.querySelector('[data-mode="free"]').classList.add('selected');
}

function wireControls() {
  document.getElementById('btnPause').addEventListener('click', togglePause);
  document.getElementById('btnSlow').addEventListener('click', toggleSlowMo);
  document.getElementById('btnGravity').addEventListener('click', () => {
    G.gravityDir *= -1;
    showToast(G.gravityDir === 1 ? 'Gravity: down.' : 'Gravity: UP! Everything floats.');
    updateHud();
  });
  document.getElementById('btnSound').addEventListener('click', toggleSound);
  document.getElementById('btnReset').addEventListener('click', resetWorld);
  document.getElementById('btnClear').addEventListener('click', clearWorld);
  document.getElementById('btnHelp').addEventListener('click', toggleHelp);
  document.getElementById('btnRoll').addEventListener('click', rollBridgeBall);
  const wind = document.getElementById('wind');
  wind.addEventListener('input', () => {
    G.wind = Number(wind.value);
    document.getElementById('windVal').textContent = G.wind === 0 ? 'calm' : (G.wind > 0 ? '→ ' + G.wind.toFixed(1) : '← ' + Math.abs(G.wind).toFixed(1));
  });
  document.getElementById('helpClose').addEventListener('click', toggleHelp);
}

function togglePause() {
  G.running = !G.running;
  updateHud();
}
function toggleSlowMo() {
  G.speed = G.speed === 1 ? 0.4 : 1;
  updateHud();
}
function toggleSound() {
  G.sound = !G.sound;
  updateHud();
}
function toggleHelp() {
  document.getElementById('help').classList.toggle('hidden');
}
function resetWorld() {
  setChallenge(G.mode);
  G.partsPlaced = 0;
  updateHud();
}
function clearWorld() {
  const mode = G.mode;
  setChallenge(mode);
  G.partsPlaced = 0;
  showToast('Cleared. Build something new!');
  updateHud();
}

function updateHud() {
  document.getElementById('btnPause').textContent = G.running ? '⏸ Pause' : '▶ Play';
  document.getElementById('btnSlow').textContent = G.speed === 1 ? 'Slow-mo: off' : 'Slow-mo: on';
  document.getElementById('btnGravity').textContent = G.gravityDir === 1 ? 'Gravity ↓' : 'Gravity ↑';
  document.getElementById('btnSound').textContent = G.sound ? 'Sound: on' : 'Sound: off';
  document.getElementById('btnRoll').style.display = G.mode === 'bridge' ? '' : 'none';
  document.getElementById('statParts').textContent = 'Parts: ' + G.world.bodies.length + ' / ' + MAX_BODIES;
  document.getElementById('statScore').textContent = 'Score: ' + G.score;
  document.getElementById('statStars').textContent = '★'.repeat(G.stars) + '☆'.repeat(3 - G.stars);
  updateChallengeCard();
}

function updateChallengeCard() {
  const cs = G.challengeState;
  const card = document.getElementById('challenge');
  if (!cs) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  document.getElementById('chName').textContent = CHALLENGES[G.mode].name;
  document.getElementById('chGoal').textContent = CHALLENGES[G.mode].goal;
  document.getElementById('chBar').style.width = Math.round((cs.progress || 0) * 100) + '%';
  document.getElementById('chMsg').textContent = cs.done ? cs.message : (G.mode === 'demo' ? 'Bombs left: ' + (cs.bombsLeft ?? 3) : '');
}

function fitCanvas() {
  // The canvas fills the whole stage; the world is fitted into it each
  // frame (see drawWorld), so the game looks right at any window size.
  const stage = document.getElementById('stage');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(320, Math.floor(stage.clientWidth * dpr));
  canvas.height = Math.max(240, Math.floor(stage.clientHeight * dpr));
  canvas.style.width = stage.clientWidth + 'px';
  canvas.style.height = stage.clientHeight + 'px';
  const s = Math.min(stage.clientWidth / WORLD_W, stage.clientHeight / WORLD_H);
  G.view = {
    dpr,
    s,
    ox: (stage.clientWidth - WORLD_W * s) / 2,
    oy: (stage.clientHeight - WORLD_H * s) / 2,
  };
}

// Ghost preview of the part under the cursor.
function drawGhost(ctx) {
  const v = G.view;
  if (!v) return;
  ctx.save();
  ctx.setTransform(v.s * v.dpr, 0, 0, v.s * v.dpr, v.ox * v.dpr, v.oy * v.dpr);
  drawGhostInWorld(ctx);
  ctx.restore();
}

function drawGhostInWorld(ctx) {
  const tool = G.tool;
  if (!['beamWood', 'beamSteel', 'blockWood', 'ball', 'wheel', 'balloon', 'bomb'].includes(tool)) {
    if (Tools.ropeStart) {
      ctx.strokeStyle = 'rgba(217,192,138,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(Tools.ropeStart.x, Tools.ropeStart.y);
      ctx.lineTo(G.mouse.worldX, G.mouse.worldY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    return;
  }
  const x = snap(G.mouse.worldX), y = snap(G.mouse.worldY);
  const def = PART_DEFS.find((d) => d.id === tool);
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.fillStyle = def.color;
  ctx.strokeStyle = '#22303c';
  ctx.lineWidth = 2;
  if (tool === 'ball' || tool === 'wheel' || tool === 'balloon' || tool === 'bomb') {
    ctx.beginPath(); ctx.arc(x, y, def.r || 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (tool === 'blockWood') {
    ctx.fillRect(x - 28, y - 28, 56, 56);
    ctx.strokeRect(x - 28, y - 28, 56, 56);
  } else {
    ctx.translate(x, y); ctx.rotate(Tools.angle);
    ctx.fillRect(-60, -7, 120, 14);
    ctx.strokeRect(-60, -7, 120, 14);
  }
  ctx.restore();
}

// ---- Screenshot scene presets (?shot=1..4) ------------------------------
// Each builds a scene with the game's own spawn functions, runs the physics
// a fixed number of steps, then freezes — a real render of the game code.

// Pin a particle in place (as the Anchor Pin tool does).
function pinParticle(p) { p.pinned = true; p.invM = 0; }

function buildShotScene(shot) {
  const world = G.world;
  if (shot === '1') {
    // Cover: bridge mid-build over the gap, tower on the left, car + ball.
    setChallenge('bridge');
    const w = G.world;
    const b1 = spawnBeam(w, 430, 620, 0.12, 'wood');
    spawnBeam(w, 545, 628, -0.06, 'wood');
    spawnBeam(w, 660, 622, 0.08, 'wood');
    const b4 = spawnBeam(w, 770, 630, -0.1, 'steel');
    pinParticle(b1.pts[0]); pinParticle(b1.pts[3]); // bridge anchored both ends
    pinParticle(b4.pts[1]); pinParticle(b4.pts[2]);
    const t1 = spawnBlock(w, 300, GROUND_Y - 28, 'wood');
    spawnBlock(w, 300, GROUND_Y - 84, 'wood');
    spawnBlock(w, 356, GROUND_Y - 28, 'wood');
    spawnBeam(w, 328, GROUND_Y - 112, 0, 'wood');
    spawnBlock(w, 300, GROUND_Y - 140, 'wood');
    spawnBlock(w, 356, GROUND_Y - 140, 'wood');
    spawnBeam(w, 328, GROUND_Y - 168, 0, 'steel');
    pinParticle(t1.pts[2]); pinParticle(t1.pts[3]);
    spawnBall(w, 250, 300);
    spawnWheel(w, 180, GROUND_Y - 26);
    spawnWheel(w, 260, GROUND_Y - 26);
    spawnBeam(w, 220, GROUND_Y - 52, 0, 'wood');
    spawnBalloon(w, 900, 260);
    spawnBlock(w, 905, 380, 'wood');
    selectTool('beamWood');
    G.mouse.worldX = 640; G.mouse.worldY = 560;
    hideToast();
    G.freezeAtStep = 250;
  } else if (shot === '2') {
    // Mid-collapse: demolition tower with a bomb going off at its base.
    setChallenge('demo');
    const w = G.world;
    const bomb = spawnBomb(w, 940, GROUND_Y - 14);
    bomb.fuse = 0.6;
    spawnBeam(w, 700, 500, 0.3, 'wood');
    spawnBall(w, 620, 420);
    G.challengeState.bombsLeft = 2;
    G.freezeAtStep = 95; // debris still mid-air
  } else if (shot === '3') {
    // Build toolbar in action: a half-built car + ghost beam preview.
    setChallenge('free');
    const w = G.world;
    spawnWheel(w, 480, GROUND_Y - 26);
    spawnWheel(w, 600, GROUND_Y - 26);
    spawnBeam(w, 540, GROUND_Y - 52, 0, 'steel');
    spawnBlock(w, 540, GROUND_Y - 90, 'wood');
    spawnBall(w, 820, 300);
    spawnBeam(w, 820, 420, 0.5, 'wood');
    // A second little build on the right so the scene fills the frame.
    spawnBlock(w, 1000, GROUND_Y - 28, 'wood');
    spawnBlock(w, 1000, GROUND_Y - 84, 'wood');
    spawnBalloon(w, 1000, 420);
    selectTool('beamWood');
    Tools.angle = -0.35;
    G.mouse.worldX = 700; G.mouse.worldY = 420;
    hideToast();
    G.freezeAtStep = 30;
  } else if (shot === '4') {
    // Challenge complete: tower past the ribbon, stars + confetti.
    // A real truss, not a solid stack: steel floors every 58 px with one
    // diagonal wood beam per bay (zigzag), so every bay is a triangle.
    // The bottom floor is pinned at both ends.
    setChallenge('tower');
    const w = G.world;
    for (const b of [...w.bodies]) removeBody(w, b); // drop the starter blocks
    let y = GROUND_Y - 7;
    let dir = 1;
    for (let i = 0; i < 9; i++) {
      const floor = spawnBeam(w, 348, y, 0, 'steel');
      // Bolt the truss down at the bottom, middle and top: a tall column
      // of hinged joints leans, so the Anchor Pin tool holds it true.
      if (i === 0 || i === 4 || i === 8) {
        pinParticle(floor.pts[0]); pinParticle(floor.pts[1]);
        pinParticle(floor.pts[2]); pinParticle(floor.pts[3]);
      }
      if (i < 8) {
        // Diagonal across the 112 x 44 bay below this floor: its length is
        // ~120, the beam's own length, so its ends land on the floor below.
        spawnBeam(w, 348, y - 29, dir * 0.374, 'wood');
        dir = -dir;
      }
      y -= 58;
    }
    spawnBall(w, 348, 141);
    spawnBall(w, 348, 141);
    G.challengeState.holdT = 3.6; // almost there — it completes live
    G.freezeAtStep = 150; // confetti from the win is still falling
  }
  updateHud();
}

// Hide the toast pill (screenshot scenes 1 and 3 do not need the tool hint).
function hideToast() {
  G.toast = '';
  const el = document.getElementById('toast');
  if (el) el.style.opacity = '0';
}

// Track uncaught errors so the playtest can fail loudly.
window.addEventListener('error', (e) => {
  (window.__twErrors = window.__twErrors || []).push(String(e.message));
});

boot();
