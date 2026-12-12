// hud.js — everything around the maze: the timed-and-counted top bar
// (clock, steps, keys, gems, score, hearts), the tool belt and legend
// in the sidebar, and the menu / pause / finish panels. A run is always
// timed and counted, and the counters never leave the screen.

import { DIFFICULTIES, formatClock } from './levels.js';
import { mappedPercent, roundRect } from './fog-and-map.js';
import { LAYOUT, drawBrassKey, drawCompassRose, hexToRgba } from './render-maze.js';

const SERIF = 'Georgia, "Times New Roman", serif';

export function drawHud(ctx, game) {
  drawTopBar(ctx, game);
  drawToolsPanel(ctx, game);
  drawLegendPanel(ctx, game);
  if (game.bannerFor > 0 && game.mode === 'playing') drawLevelBanner(ctx, game);
  if (game.mode === 'menu') drawMenu(ctx, game);
  if (game.mode === 'paused') drawPausePanel(ctx, game);
  if (game.mode === 'levelComplete') drawFinishPanel(ctx, game, false);
  if (game.mode === 'won') drawFinishPanel(ctx, game, true);
  if (game.mode === 'gameOver') drawGameOverPanel(ctx, game);
}

function panel(ctx, box, palette, alpha = 0.92) {
  ctx.save();
  ctx.fillStyle = `rgba(12,9,7,${alpha})`;
  roundRect(ctx, box.x, box.y, box.w, box.h, 12);
  ctx.fill();
  ctx.strokeStyle = hexToRgba(palette.accent, 0.55);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawTopBar(ctx, game) {
  const { palette } = game;
  ctx.fillStyle = 'rgba(8,6,5,0.94)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.topBar.h);
  ctx.fillStyle = hexToRgba(palette.accent, 0.85);
  ctx.fillRect(0, LAYOUT.topBar.h - 2, LAYOUT.width, 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.glow;
  ctx.font = `900 25px ${SERIF}`;
  ctx.fillText('LANTERN DEEP', 22, 30);
  ctx.font = `italic 14px ${SERIF}`;
  ctx.fillStyle = palette.ink;
  ctx.fillText(game.level.name, 22, 53);

  const overPar = game.runSeconds > game.level.parSeconds;
  const stats = [
    { label: 'TIME', value: formatClock(game.runSeconds), warn: overPar,
      sub: `par ${formatClock(game.level.parSeconds)}` },
    { label: 'STEPS', value: String(game.steps), sub: `route ${game.maze.solutionLength}` },
    { label: 'KEYS', value: `${game.keysHeld}/${game.maze.keys.length}`,
      sub: game.keysHeld >= game.maze.keys.length ? 'gate open' : 'gate locked' },
    { label: 'GEMS', value: `${game.gemsHeld}/${game.maze.gems.length}`, sub: 'dead-end pay' },
    { label: 'MAP', value: `${mappedPercent(game.fog, game.maze)}%`, sub: 'inked' },
    { label: 'SCORE', value: String(game.liveScore()), sub: game.difficulty.label.toLowerCase() },
  ];
  let x = 330;
  for (const stat of stats) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `700 10px ${SERIF}`;
    ctx.fillText(stat.label, x, 20);
    ctx.fillStyle = stat.warn ? '#ff8a7a' : '#fff8ea';
    ctx.font = `900 24px ${SERIF}`;
    ctx.fillText(stat.value, x, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = `italic 11px ${SERIF}`;
    ctx.fillText(stat.sub, x, 60);
    x += stat.label === 'SCORE' ? 118 : 104;
  }
  // Hearts and stamina at the far right.
  for (let i = 0; i < game.maxHearts; i++) {
    drawHeart(ctx, 1150 + i * 30, 26, 11, i < game.hearts);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `700 10px ${SERIF}`;
  ctx.fillText('STAMINA · SHIFT', 1150, 50);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 1150, 54, 108, 7, 3);
  ctx.fill();
  ctx.fillStyle = game.stamina > 0.25 ? '#7ee8a2' : '#ff8a7a';
  roundRect(ctx, 1150, 54, 108 * Math.max(0, Math.min(1, game.stamina)), 7, 3);
  ctx.fill();
}

export function drawHeart(ctx, x, y, r, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? '#ff5a6e' : 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.25, -r * 0.1, -r * 0.62, -r * 1.05, 0, -r * 0.38);
  ctx.bezierCurveTo(r * 0.62, -r * 1.05, r * 1.25, -r * 0.1, 0, r * 0.85);
  ctx.fill();
  ctx.restore();
}

function drawToolsPanel(ctx, game) {
  const box = LAYOUT.toolsBox;
  panel(ctx, box, game.palette);
  ctx.textAlign = 'left';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 15px ${SERIF}`;
  ctx.fillText('TOOL BELT — tools change the route', box.x + 16, box.y + 26);
  const rows = [
    {
      key: 'F', name: 'Lantern flare', count: game.oilCharges,
      note: 'burn oil: light swells, map inks wider',
      active: game.flareFor > 0, icon: (x, y) => drawOilIcon(ctx, x, y),
    },
    {
      key: 'C', name: 'Compass route', count: game.compassCharges,
      note: 'paints the true route to key or gate',
      active: game.compassFor > 0,
      icon: (x, y) => drawCompassRose(ctx, x, y, 13, game.time),
    },
    {
      key: 'B', name: 'Breadcrumb trail', count: game.showTrail ? 'on' : 'off',
      note: 'your own path, dotted on maze and map',
      active: game.showTrail, icon: (x, y) => drawTrailIcon(ctx, x, y),
    },
  ];
  rows.forEach((row, i) => {
    const y = box.y + 58 + i * 34;
    if (row.active) {
      ctx.fillStyle = hexToRgba(game.palette.accent, 0.18);
      roundRect(ctx, box.x + 10, y - 20, box.w - 20, 30, 8);
      ctx.fill();
    }
    row.icon(box.x + 30, y - 5);
    ctx.fillStyle = '#fff8ea';
    ctx.font = `700 15px ${SERIF}`;
    ctx.fillText(row.name, box.x + 52, y);
    ctx.fillStyle = game.palette.accent;
    ctx.font = `900 15px ${SERIF}`;
    ctx.textAlign = 'right';
    ctx.fillText(`× ${row.count}  [${row.key}]`, box.x + box.w - 16, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `italic 11.5px ${SERIF}`;
    ctx.fillText(row.note, box.x + 52, y + 14);
  });
}

function drawOilIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ff9a3c';
  roundRect(ctx, -7, -2, 14, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#7a4a16';
  ctx.fillRect(-3, -11, 6, 9);
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.ellipse(0, 6, 3.4, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTrailIcon(ctx, x, y) {
  ctx.fillStyle = '#ffbe6e';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(x - 12 + i * 8, y + Math.sin(i * 1.6) * 5, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLegendPanel(ctx, game) {
  const box = LAYOUT.legendBox;
  panel(ctx, box, game.palette);
  ctx.textAlign = 'left';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 15px ${SERIF}`;
  ctx.fillText('HOW TO DESCEND', box.x + 16, box.y + 26);
  ctx.font = `14px ${SERIF}`;
  ctx.fillStyle = 'rgba(255,248,234,0.88)';
  const lines = [
    'WASD / arrows — walk · Shift — sprint',
    'Click a cell — chart a route and walk it',
    'F flare · C compass · B breadcrumbs',
    'P pause · M mute · R restart depth',
    'Sentries cost a heart and 5 seconds.',
    'Every second past par drains the bonus.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, box.x + 16, box.y + 52 + i * 19));
}

function drawLevelBanner(ctx, game) {
  const alpha = Math.min(1, game.bannerFor / 0.8);
  ctx.save();
  ctx.globalAlpha = alpha;
  const box = { x: 262, y: 96, w: 460, h: 74 };
  panel(ctx, box, game.palette, 0.88);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 24px ${SERIF}`;
  ctx.fillText(game.level.name.toUpperCase(), box.x + box.w / 2, box.y + 32);
  ctx.fillStyle = 'rgba(255,248,234,0.9)';
  ctx.font = `italic 14.5px ${SERIF}`;
  ctx.fillText(game.level.lesson, box.x + box.w / 2, box.y + 56);
  ctx.restore();
}

// Clickable regions, shared by drawing and input so they never drift.
export function menuButtons(game) {
  const buttons = [];
  Object.keys(DIFFICULTIES).forEach((id, i) => {
    buttons.push({ id: `difficulty:${id}`, x: 402, y: 398 + i * 46, w: 476, h: 38 });
  });
  buttons.push({ id: 'start', x: 520, y: 548, w: 240, h: 52 });
  return buttons;
}

export function panelButtons(game) {
  if (game.mode === 'menu') return menuButtons(game);
  if (game.mode === 'levelComplete') {
    return [
      { id: 'next', x: 465, y: 528, w: 350, h: 50 },
      { id: 'menu', x: 465, y: 588, w: 350, h: 38 },
    ];
  }
  if (game.mode === 'won' || game.mode === 'gameOver') {
    return [
      { id: 'restart-run', x: 465, y: 528, w: 350, h: 50 },
      { id: 'menu', x: 465, y: 588, w: 350, h: 38 },
    ];
  }
  if (game.mode === 'paused') {
    return [
      { id: 'resume', x: 520, y: 400, w: 240, h: 48 },
      { id: 'restart', x: 520, y: 458, w: 240, h: 42 },
      { id: 'menu', x: 520, y: 510, w: 240, h: 42 },
    ];
  }
  return [];
}

function drawButton(ctx, game, button, label, primary = false) {
  const hover = game.hoverX >= button.x && game.hoverX <= button.x + button.w
    && game.hoverY >= button.y && game.hoverY <= button.y + button.h;
  ctx.save();
  ctx.fillStyle = primary
    ? (hover ? '#ffd35c' : '#ffb454')
    : (hover ? 'rgba(255,248,234,0.22)' : 'rgba(255,248,234,0.10)');
  roundRect(ctx, button.x, button.y, button.w, button.h, 10);
  ctx.fill();
  ctx.strokeStyle = primary ? '#8a5a00' : hexToRgba(game.palette.accent, 0.7);
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = primary ? '#3a2400' : '#fff8ea';
  ctx.font = `900 ${primary ? 20 : 16}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText(label, button.x + button.w / 2, button.y + button.h / 2 + 7);
  ctx.restore();
}

function dimBehindPanel(ctx) {
  ctx.fillStyle = 'rgba(4,3,2,0.62)';
  ctx.fillRect(0, 0, LAYOUT.width, LAYOUT.height);
}

function drawMenu(ctx, game) {
  dimBehindPanel(ctx);
  const box = { x: 352, y: 92, w: 576, h: 536 };
  panel(ctx, box, game.palette, 0.96);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 52px ${SERIF}`;
  ctx.fillText('LANTERN DEEP', 640, 168);
  ctx.font = `italic 16px ${SERIF}`;
  ctx.fillStyle = game.palette.ink;
  ctx.fillText('The Cartographer’s Descent — five mazes, one lantern, a map you ink.', 640, 198);
  ctx.font = `15.5px ${SERIF}`;
  ctx.fillStyle = 'rgba(255,248,234,0.9)';
  const intro = [
    'Descend through five procedurally carved depths. The gold gate is',
    'always charted; the corridors to it are not. Collect brass keys to',
    'unlock it, gems from dead ends, and spend lantern oil and compass',
    'charges to change your route. Sentries patrol the dark — a touch',
    'costs a heart and five seconds. Every run is timed and counted:',
    'beat par, waste no steps, and ink the whole map.',
  ];
  intro.forEach((line, i) => ctx.fillText(line, 640, 234 + i * 22));
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 15px ${SERIF}`;
  ctx.fillText('CHOOSE YOUR PACE', 640, 386);
  for (const button of menuButtons(game)) {
    if (button.id.startsWith('difficulty:')) {
      const id = button.id.split(':')[1];
      const diff = DIFFICULTIES[id];
      const selected = game.difficultyId === id;
      ctx.save();
      ctx.fillStyle = selected ? hexToRgba(game.palette.accent, 0.30) : 'rgba(255,248,234,0.07)';
      roundRect(ctx, button.x, button.y, button.w, button.h, 9);
      ctx.fill();
      ctx.strokeStyle = selected ? game.palette.accent : 'rgba(255,248,234,0.25)';
      ctx.lineWidth = selected ? 2.2 : 1.2;
      ctx.stroke();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff8ea';
      ctx.font = `900 16px ${SERIF}`;
      ctx.fillText(diff.label, button.x + 18, button.y + 24);
      ctx.font = `italic 13px ${SERIF}`;
      ctx.fillStyle = 'rgba(255,248,234,0.75)';
      ctx.fillText(diff.blurb, button.x + 178, button.y + 24);
      ctx.restore();
    } else {
      drawButton(ctx, game, button, 'BEGIN THE DESCENT', true);
    }
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,248,234,0.6)';
  ctx.font = `13px ${SERIF}`;
  ctx.fillText('WASD / arrows walk · click charts a route · F flare · C compass · Enter starts', 640, 622);
}

function drawPausePanel(ctx, game) {
  dimBehindPanel(ctx);
  const box = { x: 440, y: 240, w: 400, h: 330 };
  panel(ctx, box, game.palette, 0.96);
  ctx.textAlign = 'center';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 36px ${SERIF}`;
  ctx.fillText('LANTERN HELD', 640, 306);
  ctx.font = `italic 15px ${SERIF}`;
  ctx.fillStyle = game.palette.ink;
  ctx.fillText(`${game.level.name} · ${formatClock(game.runSeconds)} · ${game.steps} steps`, 640, 336);
  const labels = { resume: 'RESUME (P)', restart: 'RESTART DEPTH (R)', menu: 'BACK TO MENU' };
  for (const button of panelButtons(game)) {
    drawButton(ctx, game, button, labels[button.id], button.id === 'resume');
  }
}

function drawStars(ctx, cx, y, stars) {
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 64;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = i < stars ? '#ffcf3f' : 'rgba(255,255,255,0.16)';
    ctx.strokeStyle = i < stars ? '#8a5a00' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let p = 0; p < 10; p++) {
      const angle = -Math.PI / 2 + (p * Math.PI) / 5;
      const r = p % 2 === 0 ? 26 : 11;
      const px = Math.cos(angle) * r, py = Math.sin(angle) * r;
      if (p === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawFinishPanel(ctx, game, finalWin) {
  dimBehindPanel(ctx);
  const box = { x: 372, y: 118, w: 536, h: 522 };
  panel(ctx, box, game.palette, 0.97);
  const result = game.lastResult;
  ctx.textAlign = 'center';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 40px ${SERIF}`;
  ctx.fillText(finalWin ? 'THE DEEP, CHARTED' : 'GATE REACHED', 640, 182);
  ctx.font = `italic 16px ${SERIF}`;
  ctx.fillStyle = game.palette.ink;
  ctx.fillText(finalWin
    ? 'All five depths inked. The map is yours.'
    : `${game.level.name} complete — the stair down is open.`, 640, 210);
  drawStars(ctx, 640, 252, result.stars);
  const rows = [
    ['Time', `${formatClock(result.seconds)}  (par ${formatClock(game.level.parSeconds)})`],
    ['Steps walked', `${result.steps}  ·  true route ${game.maze.solutionLength}`],
    ['Keys turned', `${result.keysHeld}/${game.maze.keys.length}`],
    ['Gems from dead ends', `${result.gems}/${game.maze.gems.length}`],
    ['Map inked', `${result.mapped}%`],
    ['Hearts kept', `${result.heartsLeft}`],
  ];
  ctx.font = `16px ${SERIF}`;
  rows.forEach(([label, value], i) => {
    const y = 306 + i * 30;
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,248,234,0.72)';
    ctx.fillText(label, 452, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff8ea';
    ctx.font = `700 16px ${SERIF}`;
    ctx.fillText(value, 828, y);
    ctx.font = `16px ${SERIF}`;
  });
  ctx.strokeStyle = hexToRgba(game.palette.accent, 0.6);
  ctx.beginPath();
  ctx.moveTo(452, 474);
  ctx.lineTo(828, 474);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = game.palette.glow;
  ctx.font = `900 19px ${SERIF}`;
  ctx.fillText(finalWin ? 'TOTAL SCORE' : 'DEPTH SCORE', 452, 504);
  ctx.textAlign = 'right';
  ctx.fillText(String(finalWin ? game.totalScore : result.score), 828, 504);
  const labels = { next: 'DESCEND FURTHER (ENTER)', 'restart-run': 'DESCEND AGAIN', menu: 'BACK TO MENU' };
  for (const button of panelButtons(game)) {
    drawButton(ctx, game, button, labels[button.id], button.id !== 'menu');
  }
  drawBrassKey(ctx, 452, 170, 34, game.time);
  drawBrassKey(ctx, 828, 170, 34, game.time + 2);
}

function drawGameOverPanel(ctx, game) {
  dimBehindPanel(ctx);
  const box = { x: 392, y: 150, w: 496, h: 490 };
  panel(ctx, box, game.palette, 0.97);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = `900 40px ${SERIF}`;
  ctx.fillText('THE LANTERN DIES', 640, 222);
  ctx.font = `italic 16px ${SERIF}`;
  ctx.fillStyle = game.palette.ink;
  ctx.fillText(`The sentries of ${game.level.name} keep their secret — this time.`, 640, 254);
  ctx.font = `16px ${SERIF}`;
  ctx.fillStyle = 'rgba(255,248,234,0.9)';
  const lines = [
    `Survived ${formatClock(game.runSeconds)} · ${game.steps} steps`,
    `Map inked ${mappedPercent(game.fog, game.maze)}% · gems ${game.gemsHeld}/${game.maze.gems.length}`,
    `Score banked so far: ${game.totalScore}`,
    '',
    'Tip: burn a flare before a blind junction,',
    'and let a compass charge argue with your gut.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 306 + i * 28));
  const labels = { 'restart-run': 'LIGHT IT AGAIN (ENTER)', menu: 'BACK TO MENU' };
  for (const button of panelButtons(game)) {
    drawButton(ctx, game, button, labels[button.id], button.id !== 'menu');
  }
}
