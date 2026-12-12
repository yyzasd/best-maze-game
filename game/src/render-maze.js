// render-maze.js — drawing the descent. The whole maze is always in
// frame (walls and corridors read instantly), lantern light decides how
// much of it is truly seen, and the gold gate stays findable at a glance
// in every palette. Explored stone stays lit; the unknown is silhouette.

import { cellIndex } from './maze-generator.js';
import { drawGateStar, roundRect } from './fog-and-map.js';
import { drawSentry } from './sentries.js';

export const LAYOUT = {
  width: 1280, height: 720,
  topBar: { x: 0, y: 0, w: 1280, h: 66 },
  mazeBox: { x: 22, y: 82, w: 902, h: 616 },
  sidebar: { x: 940, y: 82, w: 318, h: 616 },
  mapBox: { x: 940, y: 82, w: 318, h: 292 },
  toolsBox: { x: 940, y: 386, w: 318, h: 150 },
  legendBox: { x: 940, y: 548, w: 318, h: 150 },
};

export function mazeGeometry(maze) {
  const box = LAYOUT.mazeBox;
  const cell = Math.min(box.w / maze.cols, box.h / maze.rows);
  return {
    cell,
    ox: box.x + (box.w - cell * maze.cols) / 2,
    oy: box.y + (box.h - cell * maze.rows) / 2,
    w: cell * maze.cols, h: cell * maze.rows,
  };
}

export function pixelToCell(maze, px, py) {
  const g = mazeGeometry(maze);
  return { x: Math.floor((px - g.ox) / g.cell), y: Math.floor((py - g.oy) / g.cell), geo: g };
}

export function drawScene(ctx, game) {
  const { palette } = game;
  const bg = ctx.createLinearGradient(0, 0, 0, LAYOUT.height);
  bg.addColorStop(0, palette.bg);
  bg.addColorStop(1, '#050403');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  drawBackdropGlow(ctx, game);
  const geo = mazeGeometry(game.maze);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = palette.fog;
  roundRect(ctx, geo.ox - 10, geo.oy - 10, geo.w + 20, geo.h + 20, 14);
  ctx.fill();
  ctx.restore();
  drawFloors(ctx, game, geo);
  drawTrailAndRoutes(ctx, game, geo);
  drawPickups(ctx, game, geo);
  drawExitGate(ctx, game, geo);
  drawWalls(ctx, game, geo);
  drawLanternLight(ctx, game, geo);
  for (const sentry of game.sentries) {
    ctx.save();
    ctx.translate(geo.ox + sentry.x * geo.cell, geo.oy + sentry.y * geo.cell);
    drawSentry(ctx, sentry, geo.cell, game.time);
    ctx.restore();
  }
  drawCartographer(ctx, game, geo);
  drawParticles(ctx, game, geo);
  drawFloatingTexts(ctx, game, geo);
  if (game.hoverCell && game.mode === 'playing') drawHoverCell(ctx, game, geo);
  if (game.hurtFlash > 0) {
    ctx.fillStyle = `rgba(200,30,40,${game.hurtFlash * 0.28})`;
    ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
  }
}

function drawBackdropGlow(ctx, game) {
  const glow = ctx.createRadialGradient(470, 380, 60, 470, 380, 640);
  glow.addColorStop(0, hexToRgba(game.palette.accent, 0.14));
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
}

export function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function drawFloors(ctx, game, geo) {
  const { maze, fog, palette } = game;
  for (const cell of maze.cells) {
    const explored = fog.explored[cellIndex(maze, cell.x, cell.y)];
    const x = geo.ox + cell.x * geo.cell, y = geo.oy + cell.y * geo.cell;
    if (explored) {
      ctx.fillStyle = (cell.x + cell.y) % 2 ? palette.floor : palette.floorAlt;
    } else {
      ctx.fillStyle = palette.fog;
    }
    ctx.fillRect(x, y, geo.cell + 0.5, geo.cell + 0.5);
    if (explored && geo.cell > 24) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      ctx.fillRect(x + 2, y + 2, geo.cell - 4, 2);
    }
  }
  // Entrance marker: the stair you came down.
  const sx = geo.ox + (maze.start.x + 0.5) * geo.cell;
  const sy = geo.oy + (maze.start.y + 0.5) * geo.cell;
  ctx.strokeStyle = hexToRgba(palette.accent, 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sx, sy, geo.cell * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = hexToRgba(palette.accent, 0.9);
  ctx.font = `700 ${Math.max(9, geo.cell * 0.24)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillText('IN', sx, sy + geo.cell * 0.09);
}

function drawWalls(ctx, game, geo) {
  const { maze, fog, palette } = game;
  const passes = [
    { exploredOnly: false, colour: hexToRgba(palette.wall, 0.30), width: 0.20 },
    { exploredOnly: true, colour: palette.wall, width: 0.24 },
    { exploredOnly: true, colour: palette.wallTop, width: 0.09 },
  ];
  for (const pass of passes) {
    ctx.strokeStyle = pass.colour;
    ctx.lineWidth = Math.max(2, geo.cell * pass.width);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const cell of maze.cells) {
      const explored = fog.explored[cellIndex(maze, cell.x, cell.y)];
      if (pass.exploredOnly !== Boolean(explored)) continue;
      const x = geo.ox + cell.x * geo.cell, y = geo.oy + cell.y * geo.cell;
      const c = geo.cell;
      if (cell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + c, y); }
      if (cell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + c); }
      if (cell.y === maze.rows - 1 && cell.walls.s) { ctx.moveTo(x, y + c); ctx.lineTo(x + c, y + c); }
      if (cell.x === maze.cols - 1 && cell.walls.e) { ctx.moveTo(x + c, y); ctx.lineTo(x + c, y + c); }
    }
    ctx.stroke();
  }
}

function drawTrailAndRoutes(ctx, game, geo) {
  if (game.showTrail) {
    ctx.fillStyle = 'rgba(255,190,110,0.55)';
    for (const crumb of game.fog.breadcrumbs) {
      ctx.beginPath();
      ctx.arc(geo.ox + crumb.x * geo.cell, geo.oy + crumb.y * geo.cell,
        Math.max(1.6, geo.cell * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (game.compassRoute.length && game.compassFor > 0) {
    const alpha = Math.min(1, game.compassFor / 1.2);
    ctx.strokeStyle = `rgba(255,211,92,${0.55 * alpha})`;
    ctx.lineWidth = Math.max(2, geo.cell * 0.07);
    ctx.setLineDash([2, geo.cell * 0.34]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(geo.ox + game.player.x * geo.cell, geo.oy + game.player.y * geo.cell);
    for (const cell of game.compassRoute) {
      ctx.lineTo(geo.ox + (cell.x + 0.5) * geo.cell, geo.oy + (cell.y + 0.5) * geo.cell);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(255,233,168,${0.95 * alpha})`;
    game.compassRoute.forEach((cell, i) => {
      if (i % 3 !== 2) return;
      const r = Math.max(1.8, geo.cell * (0.055 + 0.02 * Math.sin(game.time * 6 - i * 0.7)));
      ctx.beginPath();
      ctx.arc(geo.ox + (cell.x + 0.5) * geo.cell, geo.oy + (cell.y + 0.5) * geo.cell, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (game.chartedRoute.length) {
    ctx.strokeStyle = 'rgba(255,248,234,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.moveTo(geo.ox + game.player.x * geo.cell, geo.oy + game.player.y * geo.cell);
    for (const wp of game.chartedRoute) ctx.lineTo(geo.ox + wp.x * geo.cell, geo.oy + wp.y * geo.cell);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawPickups(ctx, game, geo) {
  const { maze, fog } = game;
  const seen = (item) => fog.explored[cellIndex(maze, item.x, item.y)];
  for (const gem of maze.gems) {
    if (gem.taken || !seen(gem)) continue;
    drawGem(ctx, geo.ox + (gem.x + 0.5) * geo.cell, geo.oy + (gem.y + 0.5) * geo.cell,
      geo.cell * 0.22, game.time + gem.x);
  }
  for (const oil of maze.oil) {
    if (oil.taken || !seen(oil)) continue;
    drawOilFlask(ctx, geo.ox + (oil.x + 0.5) * geo.cell, geo.oy + (oil.y + 0.5) * geo.cell, geo.cell);
  }
  for (const compass of maze.compass) {
    if (compass.taken || !seen(compass)) continue;
    drawCompassRose(ctx, geo.ox + (compass.x + 0.5) * geo.cell,
      geo.oy + (compass.y + 0.5) * geo.cell, geo.cell * 0.3, game.time);
  }
  for (const key of maze.keys) {
    if (key.taken || !seen(key)) continue;
    drawBrassKey(ctx, geo.ox + (key.x + 0.5) * geo.cell, geo.oy + (key.y + 0.5) * geo.cell,
      geo.cell, game.time);
  }
}

export function drawBrassKey(ctx, x, y, cell, time) {
  const bob = Math.sin(time * 3.2 + x * 0.05) * cell * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffcf3f';
  ctx.fillStyle = '#ffcf3f';
  ctx.lineWidth = Math.max(2.4, cell * 0.09);
  ctx.beginPath();
  ctx.arc(-cell * 0.16, 0, cell * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-cell * 0.02, 0);
  ctx.lineTo(cell * 0.3, 0);
  ctx.stroke();
  ctx.fillRect(cell * 0.18, 0, cell * 0.07, cell * 0.16);
  ctx.fillRect(cell * 0.28, 0, cell * 0.07, cell * 0.2);
  ctx.restore();
  const halo = ctx.createRadialGradient(x, y, 2, x, y, cell * 0.55);
  halo.addColorStop(0, 'rgba(255,207,63,0.35)');
  halo.addColorStop(1, 'rgba(255,207,63,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, cell * 0.55, 0, Math.PI * 2);
  ctx.fill();
}

function drawGem(ctx, x, y, r, time) {
  const pulse = 1 + Math.sin(time * 4) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#7ee8fa';
  ctx.strokeStyle = '#e6fbff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.75, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.75, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.38, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawOilFlask(ctx, x, y, cell) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ff9a3c';
  roundRect(ctx, -cell * 0.14, -cell * 0.05, cell * 0.28, cell * 0.34, cell * 0.08);
  ctx.fill();
  ctx.fillStyle = '#7a4a16';
  ctx.fillRect(-cell * 0.06, -cell * 0.22, cell * 0.12, cell * 0.18);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.1, cell * 0.07, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCompassRose(ctx, x, y, r, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 1.4) * 0.25);
  ctx.fillStyle = '#f3e2c7';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a5a34';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8);
  ctx.lineTo(r * 0.22, 0);
  ctx.lineTo(-r * 0.22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#34495e';
  ctx.beginPath();
  ctx.moveTo(0, r * 0.8);
  ctx.lineTo(r * 0.22, 0);
  ctx.lineTo(-r * 0.22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawExitGate(ctx, game, geo) {
  const { maze, palette } = game;
  const x = geo.ox + (maze.exit.x + 0.5) * geo.cell;
  const y = geo.oy + (maze.exit.y + 0.5) * geo.cell;
  const cell = geo.cell;
  const unlocked = game.keysHeld >= maze.keys.length;
  const pulse = 0.75 + Math.sin(game.time * 3.4) * 0.25;
  const halo = ctx.createRadialGradient(x, y, 2, x, y, cell * 1.5);
  halo.addColorStop(0, `rgba(255,211,92,${0.5 * pulse})`);
  halo.addColorStop(1, 'rgba(255,211,92,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Arched gate of light.
  ctx.save();
  ctx.translate(x, y);
  const w = cell * 0.62, h = cell * 0.82;
  const door = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  door.addColorStop(0, unlocked ? '#fff6cf' : '#cbb27a');
  door.addColorStop(1, unlocked ? '#ffb454' : '#8a6d35');
  ctx.fillStyle = door;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2, -h * 0.12);
  ctx.quadraticCurveTo(0, -h * 0.72, w / 2, -h * 0.12);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6b4a00';
  ctx.lineWidth = Math.max(2, cell * 0.06);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(107,74,0,0.55)';
  ctx.lineWidth = Math.max(1.2, cell * 0.03);
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.42);
  ctx.lineTo(0, h / 2);
  ctx.stroke();
  if (!unlocked) {
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = Math.max(2.4, cell * 0.08);
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.18);
    ctx.lineTo(w / 2, h * 0.22);
    ctx.moveTo(w / 2, -h * 0.18);
    ctx.lineTo(-w / 2, h * 0.22);
    ctx.stroke();
    ctx.fillStyle = '#2c313c';
    roundRect(ctx, -cell * 0.13, -cell * 0.05, cell * 0.26, cell * 0.24, 4);
    ctx.fill();
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath();
    ctx.arc(0, cell * 0.05, cell * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  const starY = Math.max(geo.oy + cell * 0.34, y - cell * 0.62);
  drawGateStar(ctx, x, starY, Math.max(8, cell * 0.3), game.time);
  const label = unlocked ? 'EXIT' : `EXIT · ${game.keysHeld}/${maze.keys.length} KEYS`;
  ctx.font = `900 ${Math.max(11, cell * 0.34)}px Georgia, serif`;
  const labelW = ctx.measureText(label).width + 16;
  const labelX = Math.max(geo.ox + labelW / 2, Math.min(geo.ox + geo.w - labelW / 2, x));
  const labelY = maze.exit.y >= maze.rows - 1 ? y - cell * 0.98 : y + cell * 0.78;
  ctx.fillStyle = 'rgba(10,7,3,0.82)';
  roundRect(ctx, labelX - labelW / 2, labelY - cell * 0.3, labelW, cell * 0.44, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,211,92,0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = palette.glow;
  ctx.textAlign = 'center';
  ctx.fillText(label, labelX, labelY + cell * 0.04);
}

function drawLanternLight(ctx, game, geo) {
  const px = geo.ox + game.player.x * geo.cell;
  const py = geo.oy + game.player.y * geo.cell;
  const flicker = 1 + Math.sin(game.time * 11) * 0.02 + Math.sin(game.time * 23) * 0.015;
  const radius = game.lightRadius * geo.cell * flicker;
  const light = ctx.createRadialGradient(px, py, radius * 0.15, px, py, radius);
  light.addColorStop(0, 'rgba(255,214,140,0.30)');
  light.addColorStop(0.55, 'rgba(255,190,110,0.13)');
  light.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(px, py, radius, 0, Math.PI * 2);
  ctx.fill();
  if (game.flareFor > 0) {
    ctx.strokeStyle = `rgba(255,220,150,${Math.min(0.8, game.flareFor)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px, py, radius * (1.04 - game.flareFor * 0.1), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawCartographer(ctx, game, geo) {
  const { player } = game;
  const x = geo.ox + player.x * geo.cell;
  const y = geo.oy + player.y * geo.cell;
  const cell = geo.cell;
  const blink = game.invulnerableFor > 0 && Math.floor(game.time * 12) % 2 === 0;
  ctx.save();
  ctx.translate(x, y);
  if (blink) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.36, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = player.moving ? Math.abs(Math.sin(game.time * 10)) * cell * 0.045 : 0;
  ctx.translate(0, -bob);
  // Cloak, scarf, wide-brim hat: a silhouette that reads at any size.
  const cloak = ctx.createLinearGradient(0, -cell * 0.3, 0, cell * 0.38);
  cloak.addColorStop(0, '#2a9d8f');
  cloak.addColorStop(1, '#14524b');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -cell * 0.3);
  ctx.quadraticCurveTo(cell * 0.34, -cell * 0.05, cell * 0.3, cell * 0.38);
  ctx.quadraticCurveTo(0, cell * 0.26, -cell * 0.3, cell * 0.38);
  ctx.quadraticCurveTo(-cell * 0.34, -cell * 0.05, 0, -cell * 0.3);
  ctx.fill();
  ctx.fillStyle = '#e76f51';
  ctx.beginPath();
  ctx.ellipse(0, -cell * 0.16, cell * 0.2, cell * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -cell * 0.3, cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2a';
  ctx.beginPath();
  ctx.ellipse(0, -cell * 0.42, cell * 0.3, cell * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();
  roundRect(ctx, -cell * 0.17, -cell * 0.62, cell * 0.34, cell * 0.22, cell * 0.07);
  ctx.fill();
  ctx.fillStyle = '#e76f51';
  ctx.fillRect(-cell * 0.17, -cell * 0.46, cell * 0.34, cell * 0.07);
  // The lantern itself, swung toward facing.
  const lx = Math.cos(player.facing) * cell * 0.42;
  const ly = cell * 0.02 + Math.sin(player.facing) * cell * 0.2;
  ctx.strokeStyle = '#3a2a16';
  ctx.lineWidth = Math.max(2, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(cell * 0.18, -cell * 0.05);
  ctx.lineTo(lx, ly - cell * 0.14);
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.42);
  lampGlow.addColorStop(0, 'rgba(255,240,190,0.95)');
  lampGlow.addColorStop(0.35, 'rgba(255,200,100,0.55)');
  lampGlow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath();
  ctx.arc(lx, ly, cell * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  roundRect(ctx, lx - cell * 0.1, ly - cell * 0.14, cell * 0.2, cell * 0.28, 3);
  ctx.fill();
  ctx.strokeStyle = '#6b4a16';
  ctx.lineWidth = Math.max(1.6, cell * 0.04);
  ctx.stroke();
  ctx.restore();
  // Direction tick so facing reads in a still frame.
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(player.facing);
  ctx.fillStyle = 'rgba(255,248,234,0.9)';
  ctx.beginPath();
  ctx.moveTo(cell * 0.52, 0);
  ctx.lineTo(cell * 0.38, -cell * 0.09);
  ctx.lineTo(cell * 0.38, cell * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function spawnParticles(game, x, y, colour, count = 16, speed = 2.2) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    game.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.6,
      life: 0.7 + Math.random() * 0.6, maxLife: 1.3, colour,
      size: 0.05 + Math.random() * 0.07,
    });
  }
}

function drawParticles(ctx, game, geo) {
  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(geo.ox + p.x * geo.cell, geo.oy + p.y * geo.cell,
      Math.max(1.6, p.size * geo.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function addFloatingText(game, x, y, text, colour = '#fff3b0') {
  game.floatingTexts.push({ x, y, text, colour, life: 1.6 });
}

function drawFloatingTexts(ctx, game, geo) {
  ctx.textAlign = 'center';
  for (const ft of game.floatingTexts) {
    ctx.globalAlpha = Math.min(1, ft.life);
    ctx.fillStyle = ft.colour;
    ctx.font = `900 ${Math.max(14, geo.cell * 0.42)}px Georgia, serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 5;
    const textW = ctx.measureText(ft.text).width;
    const tx = Math.max(geo.ox + textW / 2 + 6,
      Math.min(geo.ox + geo.w - textW / 2 - 6, geo.ox + ft.x * geo.cell));
    const ty = Math.max(geo.oy + 20, geo.oy + ft.y * geo.cell);
    ctx.fillText(ft.text, tx, ty);
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

function drawHoverCell(ctx, game, geo) {
  const { x, y } = game.hoverCell;
  if (x < 0 || y < 0 || x >= game.maze.cols || y >= game.maze.rows) return;
  ctx.strokeStyle = 'rgba(255,248,234,0.75)';
  ctx.lineWidth = 2;
  roundRect(ctx, geo.ox + x * geo.cell + 2, geo.oy + y * geo.cell + 2,
    geo.cell - 4, geo.cell - 4, 5);
  ctx.stroke();
}
