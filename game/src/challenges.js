// Tumbleworks — challenges.js: the four modes. Free Play is open sandbox;
// the other three add a goal, a progress bar and stars, which is what turns
// a toy into a game: build it, break it, improve it.

const CHALLENGES = {
  free: {
    name: 'Free Play',
    goal: 'Build anything. Beams snap when strained — balloons lift, bombs break, gravity flips.',
  },
  tower: {
    name: 'Sky Tower',
    goal: 'Build a tower that reaches the pink ribbon and holds it for 4 seconds. Pin the base, brace with diagonal beams — a loose stack leans and falls.',
  },
  bridge: {
    name: 'Gap Bridge',
    goal: 'Span the pit with beams, then press ROLL BALL. Get the ball to the green flag.',
  },
  demo: {
    name: 'Demolition',
    goal: 'Knock the wooden tower down with 3 bombs. Drop 80% of it to win.',
  },
};

function setChallenge(id) {
  const world = G.world;
  G.mode = id;
  document.querySelectorAll('#modes button').forEach((b) => {
    b.classList.toggle('selected', b.dataset.mode === id);
  });
  G.score = 0;
  G.stars = 0;
  G.challengeState = { done: false, holdT: 0, progress: 0, message: '' };
  // Fresh world per mode so each challenge starts clean.
  const fresh = createWorld();
  fresh.rng = mulberry32(9000 + id.length * 77);
  G.world = fresh;
  if (id === 'bridge') {
    fresh.ground = [{ x0: 0, x1: 520 }, { x0: 760, x1: WORLD_W }];
    G.challengeState.ball = null;
    G.challengeState.rolled = false;
  } else if (id === 'demo') {
    buildDemoTower(fresh);
    G.challengeState.bombsLeft = 3;
    G.challengeState.towerTotal = fresh.bodies.length;
  } else if (id === 'tower') {
    G.challengeState.targetY = 180;
    // A small starter platform to build on.
    spawnBlock(fresh, 300, GROUND_Y - 28, 'wood');
    spawnBlock(fresh, 356, GROUND_Y - 28, 'wood');
  }
  updateChallengeCard();
  showToast(CHALLENGES[id].name + ' — ' + CHALLENGES[id].goal);
}

function buildDemoTower(world) {
  // A wobbly wooden tower on the right side, fun to knock over.
  for (let floor = 0; floor < 4; floor++) {
    const y = GROUND_Y - 28 - floor * 58;
    spawnBlock(world, 950, y, 'wood');
    spawnBlock(world, 1006, y, 'wood');
    if (floor < 3) {
      const beam = spawnBeam(world, 978, y - 34, 0, 'wood');
      void beam;
    }
  }
  spawnBall(world, 978, GROUND_Y - 28 - 4 * 58 - 20);
}

function challengeUpdate(world, dt) {
  const cs = G.challengeState;
  if (!cs || cs.done) return;
  if (G.mode === 'tower') {
    let top = Infinity;
    for (const b of world.bodies) {
      if (b.kind === 'bomb' || b.kind === 'balloon') continue;
      top = Math.min(top, bodyTopY(b));
    }
    const reached = top <= cs.targetY;
    cs.holdT = reached ? cs.holdT + dt : 0;
    cs.progress = clamp(cs.holdT / 4, 0, 1);
    if (cs.holdT >= 4) return challengeWin(world, 'Tower held above the ribbon!');
  }
  if (G.mode === 'bridge' && cs.rolled && cs.ball) {
    const c = bodyCenter(cs.ball);
    cs.progress = clamp((c.x - 430) / (900 - 430), 0, 1);
    if (c.x >= 900 && c.y > GROUND_Y - 40) {
      return challengeWin(world, 'The ball crossed the bridge!');
    }
    if (bodyIsGone(world, cs.ball) || c.y > WORLD_H - 5) {
      cs.rolled = false; cs.ball = null;
      showToast('The ball fell in the pit — rebuild and roll again!');
      updateChallengeCard();
    }
  }
  if (G.mode === 'demo') {
    let fallen = 0;
    for (const b of world.bodies) {
      if (b.kind === 'bomb') continue;
      const c = bodyCenter(b);
      if (c.y > 480 || bodyIsGone(world, b)) fallen++;
    }
    const total = Math.max(1, cs.towerTotal);
    cs.progress = clamp(fallen / (total * 0.8), 0, 1);
    if (fallen >= total * 0.8) return challengeWin(world, 'Tower demolished!');
  }
}

function challengeWin(world, message) {
  const cs = G.challengeState;
  cs.done = true;
  cs.progress = 1;
  const parts = G.partsPlaced;
  G.stars = G.mode === 'tower' ? (parts <= 14 ? 3 : parts <= 22 ? 2 : 1)
    : G.mode === 'bridge' ? (parts <= 8 ? 3 : parts <= 14 ? 2 : 1)
    : G.mode === 'demo' ? ((cs.bombsLeft || 0) >= 2 ? 3 : 2) : 3;
  G.score += 100 * G.stars;
  cs.message = message + '  ' + '★'.repeat(G.stars) + '☆'.repeat(3 - G.stars);
  showToast(cs.message);
  Sfx.win();
  // Confetti burst.
  for (let i = 0; i < 60; i++) {
    const colors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#f78c6b'];
    world.fx.push({
      kind: 'confetti', x: 300 + world.rng() * 680, y: 80 + world.rng() * 120,
      vx: (world.rng() - 0.5) * 260, vy: 40 + world.rng() * 120,
      life: 2.5 + world.rng() * 1.5, max: 4,
      color: colors[Math.floor(world.rng() * colors.length)], size: 4 + world.rng() * 5,
    });
  }
  updateChallengeCard();
}

// Bridge mode: release the ball from the left ramp.
function rollBridgeBall() {
  if (G.mode !== 'bridge') return;
  const cs = G.challengeState;
  if (cs.rolled) return;
  const ball = spawnBall(G.world, 430, GROUND_Y - 120);
  const p = ball.pts[0];
  p.px = p.x - 6; // initial roll to the right
  cs.ball = ball;
  cs.rolled = true;
  Sfx.pop();
  showToast('Ball rolling — good luck!');
  updateChallengeCard();
}

function showToast(text) {
  G.toast = text;
  G.toastUntil = performance.now() + 5200;
  const el = document.getElementById('toast');
  if (el) { el.textContent = text; el.style.opacity = '1'; }
}
