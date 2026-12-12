// player-controls.js — movement that answers at once.
// WASD/arrows glide the cartographer with wall sliding (never a grid
// hop), Shift sprints on a stamina bar, and a mouse click charts a
// route: breadth-first pathfinding walks you there until you steer.
// Tools live on F (lantern flare), C (compass route) and B (breadcrumbs).

import { findPath } from './maze-generator.js';

export function createInput() {
  return {
    keys: new Set(),
    mouseX: 0, mouseY: 0, mouseDown: false,
    clickedCell: null,
  };
}

export function attachInput(canvas, input, handlers) {
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
      event.preventDefault();
    }
    if (!event.repeat) handlers.onKeyDown(key, event);
    input.keys.add(key);
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => input.keys.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((event.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((event.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (event) => {
    input.mouseDown = true;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    handlers.onClick(x, y);
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });
}

export function readMoveVector(input) {
  let dx = 0, dy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) dx -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) dx += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) dy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) dy += 1;
  const len = Math.hypot(dx, dy);
  return len ? { dx: dx / len, dy: dy / len, moving: true } : { dx: 0, dy: 0, moving: false };
}

export function wantsSprint(input) {
  return input.keys.has('shift');
}

// Circle-vs-walls collision: try each axis separately so the player
// slides along a corridor wall instead of sticking to it. Walls are
// cell edges; the circle may not cross a closed edge of its own cell
// or poke through the corner of a neighbouring one.
export function moveWithWallSliding(maze, body, vx, vy, dt) {
  const radius = 0.3;
  let bumped = false;
  const tryAxis = (nx, ny) => {
    if (collides(maze, nx, ny, radius)) { bumped = true; return false; }
    body.x = nx; body.y = ny; return true;
  };
  if (vx !== 0) tryAxis(body.x + vx * dt, body.y);
  if (vy !== 0) tryAxis(body.x, body.y + vy * dt);
  return bumped;
}

function collides(maze, x, y, radius) {
  const cx = Math.floor(x), cy = Math.floor(y);
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return true;
  const cell = maze.cells[cy * maze.cols + cx];
  const localX = x - cx, localY = y - cy;
  if (cell.walls.w && localX < radius) return true;
  if (cell.walls.e && localX > 1 - radius) return true;
  if (cell.walls.n && localY < radius) return true;
  if (cell.walls.s && localY > 1 - radius) return true;
  // Corner guard: when close to two edges, the diagonal cell's walls
  // decide whether the shoulder clips through.
  const nearW = localX < radius, nearE = localX > 1 - radius;
  const nearN = localY < radius, nearS = localY > 1 - radius;
  if ((nearW || nearE) && (nearN || nearS)) {
    const dx = nearW ? -1 : 1, dy = nearN ? -1 : 1;
    const diag = maze.cells[(cy + dy) * maze.cols + (cx + dx)];
    const sideX = maze.cells[cy * maze.cols + (cx + dx)];
    const sideY = maze.cells[(cy + dy) * maze.cols + cx];
    if (diag && sideX && sideY) {
      const blockedX = dx < 0 ? cell.walls.w : cell.walls.e;
      const blockedY = dy < 0 ? cell.walls.n : cell.walls.s;
      if (!blockedX && !blockedY) {
        const diagBlocked = dx < 0 ? diag.walls.e : diag.walls.w;
        const diagBlockedY = dy < 0 ? diag.walls.s : diag.walls.n;
        if (diagBlocked && diagBlockedY) return true;
      }
    }
  }
  return false;
}

// Click-to-walk: chart a corridor route to the clicked cell. Steering
// with the keyboard cancels the chart instantly — the mouse assists,
// it never fights you.
export function chartRouteTo(maze, player, cellX, cellY) {
  if (cellX < 0 || cellY < 0 || cellX >= maze.cols || cellY >= maze.rows) return [];
  const path = findPath(maze, Math.floor(player.x), Math.floor(player.y), cellX, cellY);
  return path.slice(1).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 }));
}

export function followChartedRoute(game, dt) {
  const waypoint = game.chartedRoute[0];
  if (!waypoint) return false;
  const dx = waypoint.x - game.player.x;
  const dy = waypoint.y - game.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.08) { game.chartedRoute.shift(); return game.chartedRoute.length > 0; }
  const speed = game.playerSpeed * (game.sprinting ? 1.45 : 1);
  moveWithWallSliding(game.maze, game.player, (dx / dist) * speed, (dy / dist) * speed, dt);
  game.player.facing = Math.atan2(dy, dx);
  return true;
}
