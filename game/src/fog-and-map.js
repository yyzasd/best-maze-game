// fog-and-map.js — the cartographer's promise: the map fills as you go.
// Cells inside lantern light are explored for good; the parchment map in
// the sidebar inks in every corridor you have actually seen, marks keys
// and the gate once sighted, and keeps your breadcrumb trail. Unexplored
// maze stays a faint silhouette so the shape reads but the route is earned.

import { cellIndex } from './maze-generator.js';

export function createFog(maze) {
  return {
    explored: new Uint8Array(maze.cols * maze.rows),
    exploredCount: 0,
    breadcrumbs: [],
    lastCrumbCell: -1,
    seenGate: false,
    seenKeys: new Set(),
  };
}

// Reveal every cell whose centre falls inside the lantern radius.
// Returns how many cells were newly inked (drives the map counter).
export function revealAround(fog, maze, px, py, radius) {
  let fresh = 0;
  const x0 = Math.max(0, Math.floor(px - radius - 1));
  const x1 = Math.min(maze.cols - 1, Math.ceil(px + radius + 1));
  const y0 = Math.max(0, Math.floor(py - radius - 1));
  const y1 = Math.min(maze.rows - 1, Math.ceil(py + radius + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - px, dy = y + 0.5 - py;
      if (dx * dx + dy * dy > radius * radius) continue;
      const i = cellIndex(maze, x, y);
      if (!fog.explored[i]) { fog.explored[i] = 1; fog.exploredCount++; fresh++; }
    }
  }
  if (fog.explored[cellIndex(maze, maze.exit.x, maze.exit.y)]) fog.seenGate = true;
  maze.keys.forEach((key, i) => {
    if (fog.explored[cellIndex(maze, key.x, key.y)]) fog.seenKeys.add(i);
  });
  return fresh;
}

export function dropBreadcrumb(fog, maze, px, py) {
  const cx = Math.floor(px), cy = Math.floor(py);
  const i = cellIndex(maze, cx, cy);
  if (i === fog.lastCrumbCell) return;
  fog.lastCrumbCell = i;
  fog.breadcrumbs.push({ x: px, y: py, age: 0 });
  if (fog.breadcrumbs.length > 900) fog.breadcrumbs.shift();
}

export function mappedPercent(fog, maze) {
  return Math.round((fog.exploredCount / (maze.cols * maze.rows)) * 100);
}

// The parchment map: explored corridors inked on paper, walls as strokes,
// the gate a gold star, sighted keys as brass dots, you as a red pin.
export function drawParchmentMap(ctx, game, box) {
  const { maze, fog, player, palette } = game;
  ctx.save();
  ctx.fillStyle = palette.mapPaper;
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,60,30,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const pad = 12;
  const cell = Math.min((box.w - pad * 2) / maze.cols, (box.h - pad * 2 - 18) / maze.rows);
  const ox = box.x + (box.w - cell * maze.cols) / 2;
  const oy = box.y + 24 + (box.h - 24 - pad - cell * maze.rows) / 2;
  ctx.fillStyle = palette.mapInk;
  ctx.font = '700 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('CARTOGRAPHER’S MAP', box.x + 14, box.y + 18);
  ctx.textAlign = 'right';
  ctx.fillText(`${mappedPercent(fog, maze)}% inked`, box.x + box.w - 14, box.y + 18);

  for (const c of maze.cells) {
    if (!fog.explored[cellIndex(maze, c.x, c.y)]) continue;
    ctx.fillStyle = 'rgba(255,252,240,0.85)';
    ctx.fillRect(ox + c.x * cell, oy + c.y * cell, cell, cell);
  }
  ctx.strokeStyle = palette.mapInk;
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!fog.explored[cellIndex(maze, c.x, c.y)]) continue;
    const x = ox + c.x * cell, y = oy + c.y * cell;
    if (c.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + cell, y); }
    if (c.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + cell); }
    if (c.y === maze.rows - 1 && c.walls.s) { ctx.moveTo(x, y + cell); ctx.lineTo(x + cell, y + cell); }
    if (c.x === maze.cols - 1 && c.walls.e) { ctx.moveTo(x + cell, y); ctx.lineTo(x + cell, y + cell); }
  }
  ctx.stroke();

  if (game.showTrail) {
    ctx.fillStyle = 'rgba(178,84,40,0.75)';
    for (const crumb of fog.breadcrumbs) {
      ctx.beginPath();
      ctx.arc(ox + crumb.x * cell, oy + crumb.y * cell, Math.max(1.2, cell * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  maze.keys.forEach((key, i) => {
    if (key.taken || !fog.seenKeys.has(i)) return;
    drawMapPin(ctx, ox + (key.x + 0.5) * cell, oy + (key.y + 0.5) * cell, cell * 0.34, '#b8860b');
  });
  // The gate beacon is always charted: a way out worth finding, kept
  // findable by the palette even before the corridor to it is inked.
  drawGateStar(ctx, ox + (maze.exit.x + 0.5) * cell, oy + (maze.exit.y + 0.5) * cell,
    Math.max(6, cell * 0.55), game.time);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.arc(ox + player.x * cell, oy + player.y * cell, Math.max(3, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff8ea';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

export function drawGateStar(ctx, x, y, r, time) {
  const pulse = 1 + Math.sin(time * 4) * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffcf3f';
  ctx.strokeStyle = '#8a5a00';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(angle) * rad, py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawMapPin(ctx, x, y, r, colour) {
  ctx.save();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff8ea';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
