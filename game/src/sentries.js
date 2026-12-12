// sentries.js — the wardens of the deep. Each sentry patrols between
// far-apart cells along real corridors; if it sights you within a few
// cells it gives chase along the shortest path, and losing sight sends
// it back to patrol. Contact costs a heart and five seconds of clock —
// a wrong turn into a patrol is a cost you can feel.

import { distanceField, findPath, makeRng } from './maze-generator.js';

export function createSentries(maze, speed, seed) {
  const rng = makeRng(seed ^ 0x5eed);
  return maze.sentrySpawns.map((spawn, i) => ({
    x: spawn.x + 0.5, y: spawn.y + 0.5,
    homeX: spawn.x, homeY: spawn.y,
    speed: speed * (0.92 + i * 0.06),
    path: [], pathStep: 0,
    state: 'patrol', // patrol | chase | return
    sightTimer: 0, repathTimer: rng() * 0.4,
    facing: rng() * Math.PI * 2,
    wobble: rng() * Math.PI * 2,
    rng,
  }));
}

function pickPatrolTarget(maze, sentry) {
  const dist = distanceField(maze, Math.floor(sentry.x), Math.floor(sentry.y));
  const far = maze.cells.filter((c) => {
    const d = dist[c.y * maze.cols + c.x];
    return d >= 7 && d <= 16;
  });
  if (!far.length) return { x: sentry.homeX, y: sentry.homeY };
  const cell = far[Math.floor(sentry.rng() * far.length)];
  return { x: cell.x, y: cell.y };
}

function setPathTo(maze, sentry, tx, ty) {
  sentry.path = findPath(maze, Math.floor(sentry.x), Math.floor(sentry.y), tx, ty)
    .map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 }));
  sentry.pathStep = sentry.path.length > 1 ? 1 : 0;
}

export function updateSentries(game, dt) {
  const { maze, player } = game;
  for (const sentry of game.sentries) {
    sentry.wobble += dt * 6;
    sentry.repathTimer -= dt;
    const dx = player.x - sentry.x, dy = player.y - sentry.y;
    const playerDist = Math.hypot(dx, dy);
    const seesPlayer = playerDist < 3.4 && hasLineOfSight(maze, sentry.x, sentry.y, player.x, player.y);
    if (seesPlayer) {
      sentry.state = 'chase';
      sentry.sightTimer = 2.2;
    } else if (sentry.state === 'chase') {
      sentry.sightTimer -= dt;
      if (sentry.sightTimer <= 0) sentry.state = 'patrol';
    }

    if (sentry.state === 'chase' && sentry.repathTimer <= 0) {
      setPathTo(maze, sentry, Math.floor(player.x), Math.floor(player.y));
      sentry.repathTimer = 0.45;
    }
    if (sentry.state === 'patrol' && sentry.pathStep >= sentry.path.length) {
      const target = pickPatrolTarget(maze, sentry);
      setPathTo(maze, sentry, target.x, target.y);
    }

    const waypoint = sentry.path[sentry.pathStep];
    if (waypoint) {
      const wx = waypoint.x - sentry.x, wy = waypoint.y - sentry.y;
      const dist = Math.hypot(wx, wy);
      const pace = sentry.speed * (sentry.state === 'chase' ? 1.22 : 1);
      if (dist < 0.06) {
        sentry.pathStep++;
      } else {
        sentry.x += (wx / dist) * Math.min(dist, pace * dt);
        sentry.y += (wy / dist) * Math.min(dist, pace * dt);
        sentry.facing = Math.atan2(wy, wx);
      }
    }

    if (playerDist < 0.52 && game.invulnerableFor <= 0 && game.mode === 'playing') {
      game.onSentryContact(sentry);
    }
  }
}

// Sample along the segment; a wall crossing blocks sight. Cheap and
// good enough at these cell counts.
export function hasLineOfSight(maze, x0, y0, x1, y1) {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 6);
  let prevX = Math.floor(x0), prevY = Math.floor(y0);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.floor(x0 + (x1 - x0) * t);
    const cy = Math.floor(y0 + (y1 - y0) * t);
    if (cx === prevX && cy === prevY) continue;
    if (Math.abs(cx - prevX) + Math.abs(cy - prevY) > 1) return false;
    const from = maze.cells[prevY * maze.cols + prevX];
    if (!from) return false;
    if (cx === prevX + 1 && from.walls.e) return false;
    if (cx === prevX - 1 && from.walls.w) return false;
    if (cy === prevY + 1 && from.walls.s) return false;
    if (cy === prevY - 1 && from.walls.n) return false;
    prevX = cx; prevY = cy;
  }
  return true;
}

export function drawSentry(ctx, sentry, cellPx, time) {
  const bob = Math.sin(sentry.wobble) * cellPx * 0.04;
  ctx.save();
  ctx.translate(0, bob);
  // Hooded warden: dark cloak, pale mask, one red eye that flares in chase.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, cellPx * 0.34, cellPx * 0.3, cellPx * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const cloak = ctx.createLinearGradient(0, -cellPx * 0.42, 0, cellPx * 0.36);
  cloak.addColorStop(0, sentry.state === 'chase' ? '#5a1626' : '#2c2438');
  cloak.addColorStop(1, '#120e1c');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -cellPx * 0.44);
  ctx.quadraticCurveTo(cellPx * 0.34, -cellPx * 0.2, cellPx * 0.3, cellPx * 0.36);
  ctx.quadraticCurveTo(0, cellPx * 0.24, -cellPx * 0.3, cellPx * 0.36);
  ctx.quadraticCurveTo(-cellPx * 0.34, -cellPx * 0.2, 0, -cellPx * 0.44);
  ctx.fill();
  ctx.fillStyle = '#e8e0cc';
  ctx.beginPath();
  ctx.ellipse(0, -cellPx * 0.2, cellPx * 0.16, cellPx * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const eyeGlow = sentry.state === 'chase' ? 0.75 + Math.sin(time * 10) * 0.25 : 0.45;
  ctx.fillStyle = `rgba(255,64,64,${eyeGlow})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * cellPx * 0.07, -cellPx * 0.22, cellPx * 0.032, 0, Math.PI * 2);
    ctx.fill();
  }
  if (sentry.state === 'chase') {
    ctx.fillStyle = '#ffdf6b';
    ctx.font = `900 ${Math.round(cellPx * 0.5)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -cellPx * 0.52);
  }
  ctx.restore();
}
