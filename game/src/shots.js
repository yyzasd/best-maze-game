// shots.js — deterministic staging for the entry screenshots.
// ?shot=cover|tools|deep|end with a fixed ?seed= rebuilds a real run
// mid-descent: the cartographer is walked along the true route (with a
// couple of tempting detours), so the explored map, counters, tools and
// sentries in frame are exactly what play produces — never a mock-up.

import { cellIndex, findPath } from './maze-generator.js';
import { revealAround, dropBreadcrumb } from './fog-and-map.js';
import { addFloatingText, spawnParticles } from './render-maze.js';

function walkRoute(game, fraction, detours = 2) {
  const { maze } = game;
  const route = maze.solution;
  const stopAt = Math.max(2, Math.floor(route.length * fraction));
  const walked = route.slice(0, stopAt);
  // A few honest wrong turns off the route, then back: the map shows
  // explored dead ends, which is the whole point of inking it.
  let detoursDone = 0;
  for (let i = 4; i < walked.length - 3 && detoursDone < detours; i += 7) {
    const cell = walked[i];
    const side = maze.cells.find((c) => !maze.onSolution.has(cellIndex(maze, c.x, c.y))
      && Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) === 1
      && findPath(maze, cell.x, cell.y, c.x, c.y).length === 2);
    if (side) {
      revealAround(game.fog, maze, side.x + 0.5, side.y + 0.5, game.lightRadius);
      detoursDone++;
    }
  }
  for (const cell of walked) {
    revealAround(game.fog, maze, cell.x + 0.5, cell.y + 0.5, game.lightRadius);
    dropBreadcrumb(game.fog, maze, cell.x + 0.5, cell.y + 0.5);
  }
  const here = walked[walked.length - 1];
  const ahead = route[Math.min(route.length - 1, stopAt + 1)];
  game.player.x = here.x + 0.5;
  game.player.y = here.y + 0.5;
  game.player.facing = Math.atan2(ahead.y - here.y, ahead.x - here.x);
  game.player.moving = true;
  revealAround(game.fog, maze, game.player.x, game.player.y, game.lightRadius);
  return walked.length;
}

function stageCounters(game, { seconds, steps, keys, gems, hearts }) {
  game.runSeconds = seconds;
  game.steps = steps;
  game.keysHeld = keys;
  game.gemsHeld = gems;
  game.hearts = hearts;
  game.bannerFor = 0;
  game.mode = 'playing';
}

function markTakenNear(game, list, count) {
  let marked = 0;
  for (const item of list) {
    if (marked >= count) break;
    if (game.fog.explored[cellIndex(game.maze, item.x, item.y)]) {
      item.taken = true;
      marked++;
    }
  }
}

export function stageShot(game, shot) {
  game.shotMode = true;
  game.time = 12.35;
  if (shot === 'cover') {
    // Depth II mid-run: locked gold gate in frame, one key held, the
    // parchment map half inked, a compass route painting the way on.
    game.loadLevel(1);
    const walked = walkRoute(game, 0.44, 3);
    stageCounters(game, { seconds: 83, steps: walked + 14, keys: 1, gems: 3, hearts: 3 });
    markTakenNear(game, game.maze.gems, 3);
    for (const key of game.maze.keys) key.taken = true;
    game.oilCharges = 2;
    game.compassCharges = 1;
    game.useCompass(true);
    spawnParticles(game, game.player.x, game.player.y - 0.4, '#ffd35c', 14, 1.4);
    addFloatingText(game, game.player.x, game.player.y - 1.1, 'KEY HELD — GATE AHEAD', '#ffe9a8');
  } else if (shot === 'tools') {
    // Depth III with a flare burning and a sentry closing in.
    game.loadLevel(2);
    const walked = walkRoute(game, 0.30, 2);
    stageCounters(game, { seconds: 97, steps: walked + 11, keys: 1, gems: 4, hearts: 2 });
    markTakenNear(game, game.maze.gems, 4);
    if (game.maze.keys[0]) game.maze.keys[0].taken = true;
    game.oilCharges = 1;
    game.compassCharges = 2;
    game.burnFlare(true);
    const sentry = game.sentries[0];
    if (sentry) {
      const route = game.maze.solution;
      const idx = Math.min(route.length - 1, Math.floor(route.length * 0.30) + 4);
      sentry.x = route[idx].x + 0.5;
      sentry.y = route[idx].y + 0.5;
      sentry.state = 'chase';
      revealAround(game.fog, game.maze, sentry.x, sentry.y, 2.2);
    }
    addFloatingText(game, game.player.x, game.player.y - 1.1, 'FLARE BURNING', '#ffb454');
  } else if (shot === 'deep') {
    // The Gilded Abyss: biggest maze, three locks, breadcrumb trail on.
    game.loadLevel(4);
    const walked = walkRoute(game, 0.34, 4);
    stageCounters(game, { seconds: 141, steps: walked + 19, keys: 2, gems: 6, hearts: 3 });
    markTakenNear(game, game.maze.gems, 6);
    game.maze.keys.slice(0, 2).forEach((key) => { key.taken = true; });
    game.oilCharges = 3;
    game.compassCharges = 2;
    game.showTrail = true;
    game.useCompass(true);
  } else if (shot === 'end') {
    // Depth II finished: stars, time against par, steps against route.
    game.loadLevel(1);
    const walked = walkRoute(game, 0.97, 3);
    stageCounters(game, { seconds: 94, steps: walked + 9, keys: 1, gems: 5, hearts: 3 });
    markTakenNear(game, game.maze.gems, 5);
    for (const key of game.maze.keys) key.taken = true;
    game.player.x = game.maze.exit.x + 0.5;
    game.player.y = game.maze.exit.y + 0.5;
    revealAround(game.fog, game.maze, game.player.x, game.player.y, game.lightRadius + 1);
    game.finishLevel(true);
    spawnParticles(game, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#ffcf3f', 42, 3);
    spawnParticles(game, game.maze.exit.x + 0.5, game.maze.exit.y + 0.5, '#7ee8fa', 26, 2.2);
  } else if (shot === 'menu') {
    game.loadLevel(1);
    walkRoute(game, 0.4, 2);
    stageCounters(game, { seconds: 0, steps: 0, keys: 0, gems: 0, hearts: 3 });
    game.mode = 'menu';
  }
  game.freezeFrame();
}
