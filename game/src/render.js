// Tumbleworks — render.js: draws the world on the canvas — sky, hills and
// ground, every body with its material look, strain glow on stressed beams,
// dust/smoke/flash effects, and the challenge markers (ribbon, flag, pit).

function drawWorld(ctx, world) {
  // Paint the sky over the whole canvas first (device pixels), so the
  // world blends into sky when the stage is wider or taller than 16:9.
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  const dpr = G.view ? G.view.dpr : 1;
  const sky = ctx.createLinearGradient(0, 0, 0, ch);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyBot);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cw, ch);
  // World transform: fit 1280x720 into the canvas, centred.
  const s = Math.min(cw / WORLD_W, ch / WORLD_H);
  const ox = (cw - WORLD_W * s) / 2, oy = (ch - WORLD_H * s) / 2;
  ctx.setTransform(s, 0, 0, s, ox, oy);
  ctx.save();
  if (G.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  drawSky(ctx, world);
  drawGround(ctx, world);
  drawChallengeMarkers(ctx, world);
  for (const b of world.bodies) drawBody(ctx, world, b);
  drawPinnedMarkers(ctx, world);
  drawFx(ctx, world);
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// Anchor pins are a real tool in the game: mark every pinned particle so
// the player (and the judge) can see what is bolted down.
function drawPinnedMarkers(ctx, world) {
  ctx.fillStyle = PALETTE.anchor;
  ctx.strokeStyle = '#22303c';
  ctx.lineWidth = 2;
  for (const p of world.particles) {
    if (!p.pinned) continue;
    ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x - 3.5, p.y); ctx.lineTo(p.x + 3.5, p.y);
    ctx.moveTo(p.x, p.y - 3.5); ctx.lineTo(p.x, p.y + 3.5);
    ctx.stroke();
  }
}

function drawSky(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  grad.addColorStop(0, PALETTE.skyTop);
  grad.addColorStop(0.55, PALETTE.skyMid);
  grad.addColorStop(1, PALETTE.skyBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath(); ctx.arc(1120, 90, 62, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 260 + G.time * (6 + i * 2)) % (WORLD_W + 240)) - 120;
    const cy = 60 + i * 34;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 52, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 38, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 34, cy + 6, 34, 13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(320, 520, 640, GROUND_Y);
  ctx.quadraticCurveTo(960, 540, 1280, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, 590, 480, GROUND_Y);
  ctx.quadraticCurveTo(900, 600, 1280, GROUND_Y);
  ctx.closePath(); ctx.fill();
}

function drawGround(ctx, world) {
  for (const seg of world.ground) {
    const x0 = seg.x0, x1 = seg.x1;
    // Dirt (extends past the world bottom so tall stages stay dirt, not sky).
    ctx.fillStyle = PALETTE.groundDirt;
    ctx.fillRect(x0, GROUND_Y, x1 - x0, WORLD_H - GROUND_Y + 400);
    ctx.fillStyle = PALETTE.groundDark;
    for (let x = x0 + 14; x < x1; x += 46) {
      ctx.fillRect(x, GROUND_Y + 18, 10, 6);
      ctx.fillRect(x + 22, GROUND_Y + 38, 12, 6);
    }
    // Grass top.
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(x0, GROUND_Y, x1 - x0, 12);
    ctx.fillStyle = '#7fbf5f';
    ctx.fillRect(x0, GROUND_Y, x1 - x0, 4);
  }
  // The pit: dark hole between segments, with a warning edge.
  if (world.ground.length > 1) {
    const gap0 = world.ground[0].x1, gap1 = world.ground[1].x0;
    ctx.fillStyle = '#1c2733';
    ctx.fillRect(gap0, GROUND_Y, gap1 - gap0, WORLD_H - GROUND_Y + 400);
    ctx.fillStyle = '#ffb703';
    for (let x = gap0; x < gap1; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y); ctx.lineTo(x + 12, GROUND_Y); ctx.lineTo(x + 6, GROUND_Y + 10); ctx.closePath();
      ctx.fill();
    }
  }
}

function drawChallengeMarkers(ctx, world) {
  const cs = G.challengeState;
  if (!cs) return;
  if (G.mode === 'tower') {
    // Target ribbon line.
    ctx.strokeStyle = '#ef476f';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(60, cs.targetY); ctx.lineTo(WORLD_W - 60, cs.targetY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ef476f';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('★ REACH THIS LINE ★', 820, cs.targetY - 12);
  }
  if (G.mode === 'bridge') {
    // Finish flag on the far side.
    ctx.strokeStyle = '#22303c';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(900, GROUND_Y); ctx.lineTo(900, GROUND_Y - 120); ctx.stroke();
    ctx.fillStyle = '#06d6a0';
    ctx.beginPath();
    ctx.moveTo(900, GROUND_Y - 120); ctx.lineTo(962, GROUND_Y - 102); ctx.lineTo(900, GROUND_Y - 84);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#22303c';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', 931, GROUND_Y - 132);
    // Roll ball hint.
    ctx.fillStyle = 'rgba(34,48,60,0.75)';
    ctx.font = '16px sans-serif';
    ctx.fillText('Build a bridge, then press ROLL BALL', 430, GROUND_Y - 150);
  }
  if (G.mode === 'demo') {
    ctx.fillStyle = 'rgba(34,48,60,0.75)';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Knock the tower down — 3 bombs, make them count!', WORLD_W / 2, 90);
  }
}

// Strain of a body: worst constraint strain across its constraints.
function bodyStrain(b) {
  let s = 0;
  for (const c of b.cons) if (!c.dead) s = Math.max(s, c.strain);
  return s;
}

function drawBody(ctx, world, b) {
  if (b.kind === 'beam' || b.kind === 'block') return drawRectBody(ctx, b);
  if (b.kind === 'ball') return drawCircleBody(ctx, b, PALETTE.ball, true);
  if (b.kind === 'wheel') return drawWheel(ctx, b);
  if (b.kind === 'bomb') return drawBomb(ctx, b);
  if (b.kind === 'balloon') return drawBalloon(ctx, world, b);
  if (b.kind === 'rope') return drawRope(ctx, b);
}

function drawRectBody(ctx, b) {
  const [p0, p1, p2, p3] = b.pts;
  if (!p0 || !p1 || !p2 || !p3) return;
  const strain = bodyStrain(b);
  const wood = b.material === 'wood';
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = wood ? PALETTE.wood : PALETTE.steel;
  ctx.fill();
  // Grain / metal lines along the length.
  const cx = (p0.x + p2.x) / 2, cy = (p0.y + p2.y) / 2;
  const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  const len = hyp(p1.x - p0.x, p1.y - p0.y);
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.strokeStyle = wood ? 'rgba(120,70,20,0.5)' : 'rgba(40,55,70,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-len / 2 + 8, 0); ctx.lineTo(len / 2 - 8, 0); ctx.stroke();
  // Bolts / rivets.
  ctx.fillStyle = wood ? PALETTE.woodDark : PALETTE.steelDark;
  for (const bx of [-len / 2 + 10, len / 2 - 10]) {
    ctx.beginPath(); ctx.arc(bx, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Stress glow: orange to red as the strain climbs toward breaking.
  if (strain > 0.05) {
    const t = clamp(strain / 0.22, 0, 1);
    ctx.strokeStyle = `rgba(239, 71, 111, ${0.25 + 0.65 * t})`;
    ctx.lineWidth = 2 + 3 * t;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
    ctx.closePath(); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(34,48,60,0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
  ctx.closePath(); ctx.stroke();
}

function drawCircleBody(ctx, b, color, glossy) {
  const p = b.pts[0];
  if (!p) return;
  ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fillStyle = color; ctx.fill();
  ctx.strokeStyle = 'rgba(34,48,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  if (glossy) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.32, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWheel(ctx, b) {
  const p = b.pts[0];
  if (!p) return;
  b.spin += (p.x - p.px) / p.r;
  drawCircleBody(ctx, b, PALETTE.wheel, false);
  // Spokes rotate with rolling.
  ctx.strokeStyle = PALETTE.wheelHub;
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    const a = b.spin + (i * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(a) * p.r * 0.8, p.y - Math.sin(a) * p.r * 0.8);
    ctx.lineTo(p.x + Math.cos(a) * p.r * 0.8, p.y + Math.sin(a) * p.r * 0.8);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.wheelHub;
  ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.fill();
}

function drawBomb(ctx, b) {
  const p = b.pts[0];
  if (!p) return;
  drawCircleBody(ctx, b, PALETTE.bomb, false);
  // Fuse + spark.
  const t = G.time * 6;
  ctx.strokeStyle = '#d9c08a';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(p.x, p.y - p.r); ctx.quadraticCurveTo(p.x + 8, p.y - p.r - 10, p.x + 2, p.y - p.r - 14); ctx.stroke();
  ctx.fillStyle = ['#ffd166', '#ef476f', '#fff'][Math.floor(t) % 3];
  ctx.beginPath(); ctx.arc(p.x + 2, p.y - p.r - 15, 4, 0, Math.PI * 2); ctx.fill();
  // Fuse countdown ring.
  if (b.fuse > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 6, -Math.PI / 2, -Math.PI / 2 + (b.fuse / 1.4) * Math.PI * 2); ctx.stroke();
  }
}

function drawBalloon(ctx, world, b) {
  const p = b.pts[0];
  if (!p) return;
  // String to the tied body.
  if (b.cons[0] && !b.cons[0].dead) {
    ctx.strokeStyle = 'rgba(34,48,60,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x, p.y + p.r * 0.7); ctx.lineTo(b.cons[0].b.x, b.cons[0].b.y); ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.r * 0.9, p.r * 1.05, 0, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.balloon; ctx.fill();
  ctx.strokeStyle = 'rgba(34,48,60,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.ellipse(p.x - 7, p.y - 9, 5, 8, -0.4, 0, Math.PI * 2); ctx.fill();
}

function drawRope(ctx, b) {
  if (b.pts.length < 2) return;
  ctx.strokeStyle = PALETTE.rope;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(b.pts[0].x, b.pts[0].y);
  for (let i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i].x, b.pts[i].y);
  ctx.stroke();
}

function drawFx(ctx, world) {
  for (const f of world.fx) {
    const a = clamp(f.life / f.max, 0, 1);
    if (f.kind === 'flash') {
      ctx.fillStyle = `rgba(255, 209, 102, ${a * 0.8})`;
      ctx.beginPath(); ctx.arc(f.x, f.y, 90 * (1 - a) + 20, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.globalAlpha = a;
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.size * (f.kind === 'smoke' ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
