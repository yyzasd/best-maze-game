// main.js — Lantern Deep: the cartographer's descent.
// Five procedurally carved mazes, one lantern, a parchment map that
// inks itself as you walk, brass keys for the gold gate, tools that
// change the route, sentries that make a wrong turn cost, and every
// run timed and counted against par. This file owns game state and
// flow; drawing, input, fog, sentries and sound live in their own.

import { DIFFICULTIES, LEVELS, formatClock, levelByIndex, scoreForRun, starsForRun } from './levels.js';
import { findPath, generateMaze, hashSeed } from './maze-generator.js';
import { createFog, dropBreadcrumb, mappedPercent, revealAround } from './fog-and-map.js';
import { createSentries, updateSentries } from './sentries.js';
import {
  attachInput, chartRouteTo, createInput, followChartedRoute,
  moveWithWallSliding, readMoveVector, wantsSprint,
} from './player-controls.js';
import { LanternAudio } from './audio-synth.js';
import { LAYOUT, addFloatingText, drawScene, pixelToCell, spawnParticles } from './render-maze.js';
import { drawHud, panelButtons } from './hud.js';
import { drawParchmentMap } from './fog-and-map.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const fixedSeed = params.get('seed');

class LanternDeep {
  constructor() {
    this.audio = new LanternAudio();
    this.input = createInput();
    this.difficultyId = 'cartographer';
    this.baseSeed = fixedSeed ? hashSeed(fixedSeed) : (Math.random() * 2 ** 31) >>> 0;
    this.runNumber = 0;
    this.totalScore = 0;
    this.levelIndex = 0;
    this.mode = 'menu';
    this.time = 0;
    this.shotMode = false;
    this.hoverX = -1;
    this.hoverY = -1;
    this.hoverCell = null;
    this.loadLevel(0);
    this.mode = 'menu';
  }

  get difficulty() { return DIFFICULTIES[this.difficultyId]; }
  get level() { return levelByIndex(this.levelIndex); }
  get palette() { return this.level.palette; }
  get lightRadius() {
    return this.difficulty.fogRadius * (this.flareFor > 0 ? 1.95 : 1);
  }
  get playerSpeed() { return 3.45; }

  loadLevel(index) {
    this.levelIndex = index;
    const level = this.level;
    const seed = (this.baseSeed + this.runNumber * 7919 + index * 104729) >>> 0;
    this.maze = generateMaze(level, seed);
    this.fog = createFog(this.maze);
    this.player = {
      x: this.maze.start.x + 0.5, y: this.maze.start.y + 0.5,
      facing: 0, moving: false,
    };
    this.sentries = createSentries(this.maze, this.difficulty.sentrySpeed, seed);
    this.runSeconds = 0;
    this.steps = 0;
    this.distanceWalked = 0;
    this.stepSoundAt = 0;
    this.keysHeld = 0;
    this.gemsHeld = 0;
    this.maxHearts = this.difficulty.hearts;
    this.hearts = this.maxHearts;
    this.stamina = 1;
    this.sprinting = false;
    this.oilCharges = 1;
    this.compassCharges = 1;
    this.showTrail = true;
    this.flareFor = 0;
    this.compassFor = 0;
    this.compassRoute = [];
    this.chartedRoute = [];
    this.particles = [];
    this.floatingTexts = [];
    this.invulnerableFor = 0;
    this.hurtFlash = 0;
    this.bannerFor = 3.4;
    this.lockedMessageAt = -10;
    this.lastResult = null;
    this.resultBanked = false;
    revealAround(this.fog, this.maze, this.player.x, this.player.y, this.lightRadius);
    dropBreadcrumb(this.fog, this.maze, this.player.x, this.player.y);
  }

  startRun() {
    this.audio.ensureStarted();
    this.audio.uiClick();
    if (!fixedSeed && this.mode !== 'menu') this.runNumber++;
    this.totalScore = 0;
    this.loadLevel(0);
    this.mode = 'playing';
  }

  liveScore() {
    if (this.lastResult && this.mode !== 'playing') return this.lastResult.score;
    return scoreForRun(this.level, this.difficulty, {
      seconds: this.runSeconds, gems: this.gemsHeld,
      heartsLeft: this.hearts, keysHeld: this.keysHeld,
    }).total;
  }

  // ---- tools: each one changes which route is worth taking ----
  burnFlare(free = false) {
    if (this.flareFor > 0) return;
    if (!free) {
      if (this.oilCharges <= 0) {
        addFloatingText(this, this.player.x, this.player.y - 0.9, 'NO OIL LEFT', '#ff8a7a');
        return;
      }
      this.oilCharges--;
      this.audio.flare();
    }
    this.flareFor = 6;
    revealAround(this.fog, this.maze, this.player.x, this.player.y, this.lightRadius);
    spawnParticles(this, this.player.x, this.player.y, '#ffb454', 22, 2.6);
  }

  useCompass(free = false) {
    if (!free) {
      if (this.compassCharges <= 0) {
        addFloatingText(this, this.player.x, this.player.y - 0.9, 'NO COMPASS CHARGE', '#ff8a7a');
        return;
      }
      this.compassCharges--;
      this.audio.compassPing();
    }
    const needKey = this.keysHeld < this.maze.keys.length;
    const target = needKey
      ? this.nearestUntakenKey()
      : this.maze.exit;
    this.compassRoute = findPath(
      this.maze, Math.floor(this.player.x), Math.floor(this.player.y), target.x, target.y,
    ).slice(1);
    this.compassFor = 7;
    if (!free) {
      addFloatingText(this, this.player.x, this.player.y - 0.9,
        needKey ? 'COMPASS → KEY' : 'COMPASS → GATE', '#ffd35c');
    }
  }

  nearestUntakenKey() {
    let best = this.maze.exit, bestLen = Infinity;
    for (const key of this.maze.keys) {
      if (key.taken) continue;
      const len = findPath(this.maze, Math.floor(this.player.x), Math.floor(this.player.y),
        key.x, key.y).length;
      if (len < bestLen) { bestLen = len; best = key; }
    }
    return best;
  }

  onSentryContact(sentry) {
    this.hearts--;
    this.runSeconds += 5;
    this.invulnerableFor = 2.2;
    this.hurtFlash = 1;
    this.chartedRoute = [];
    const dx = this.player.x - sentry.x, dy = this.player.y - sentry.y;
    const len = Math.hypot(dx, dy) || 1;
    moveWithWallSliding(this.maze, this.player, (dx / len) * 6, (dy / len) * 6, 0.16);
    spawnParticles(this, this.player.x, this.player.y, '#ff5a6e', 24, 2.8);
    addFloatingText(this, this.player.x, this.player.y - 1, 'SENTRY! −1 HEART · +5s', '#ff8a7a');
    this.audio.sentrySting();
    if (this.hearts <= 0) {
      this.mode = 'gameOver';
      this.audio.gameOver();
    }
  }

  finishLevel(staged = false) {
    const run = {
      seconds: this.runSeconds, steps: this.steps, gems: this.gemsHeld,
      heartsLeft: Math.max(0, this.hearts), keysHeld: this.keysHeld,
    };
    const { total } = scoreForRun(this.level, this.difficulty, run);
    this.lastResult = {
      ...run, score: total, stars: starsForRun(this.level, run),
      mapped: mappedPercent(this.fog, this.maze),
    };
    if (!this.resultBanked) {
      this.totalScore += total;
      this.resultBanked = true;
    }
    this.mode = this.levelIndex >= LEVELS.length - 1 ? 'won' : 'levelComplete';
    if (!staged) {
      this.audio.gateOpens();
      this.audio.levelComplete();
    }
    spawnParticles(this, this.maze.exit.x + 0.5, this.maze.exit.y + 0.5, '#ffcf3f', 46, 3.2);
  }

  nextLevel() {
    this.audio.uiClick();
    this.loadLevel(Math.min(LEVELS.length - 1, this.levelIndex + 1));
    this.mode = 'playing';
  }

  // ---- per-frame update ----
  update(dt) {
    this.time += dt;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 1.8);
    this.updateParticles(dt);
    if (this.mode !== 'playing') return;
    this.runSeconds += dt;
    this.bannerFor = Math.max(0, this.bannerFor - dt);
    this.invulnerableFor = Math.max(0, this.invulnerableFor - dt);
    this.flareFor = Math.max(0, this.flareFor - dt);
    this.compassFor = Math.max(0, this.compassFor - dt);
    if (this.compassFor === 0) this.compassRoute = [];
    this.updatePlayer(dt);
    updateSentries(this, dt);
    this.collectPickups();
    this.checkGate();
    revealAround(this.fog, this.maze, this.player.x, this.player.y, this.lightRadius);
    dropBreadcrumb(this.fog, this.maze, this.player.x, this.player.y);
  }

  updatePlayer(dt) {
    const beforeX = this.player.x, beforeY = this.player.y;
    const move = readMoveVector(this.input);
    this.sprinting = wantsSprint(this.input) && this.stamina > 0.02 && (move.moving || this.chartedRoute.length);
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - dt * 0.34);
    else this.stamina = Math.min(1, this.stamina + dt * 0.24);
    if (move.moving) {
      this.chartedRoute = [];
      const speed = this.playerSpeed * (this.sprinting ? 1.48 : 1);
      const bumped = moveWithWallSliding(this.maze, this.player, move.dx * speed, move.dy * speed, dt);
      this.player.facing = Math.atan2(move.dy, move.dx);
      if (bumped && this.time - (this.lastBumpAt || 0) > 0.35) {
        this.lastBumpAt = this.time;
        this.audio.bump();
      }
    } else if (this.chartedRoute.length) {
      followChartedRoute(this, dt);
    }
    const travelled = Math.hypot(this.player.x - beforeX, this.player.y - beforeY);
    this.player.moving = travelled > 0.0005;
    this.distanceWalked += travelled;
    this.steps = Math.floor(this.distanceWalked);
    if (this.distanceWalked - this.stepSoundAt > 0.46) {
      this.stepSoundAt = this.distanceWalked;
      if (this.player.moving) this.audio.step(this.sprinting);
    }
  }

  collectPickups() {
    const near = (item) => !item.taken
      && Math.hypot(item.x + 0.5 - this.player.x, item.y + 0.5 - this.player.y) < 0.48;
    for (const key of this.maze.keys) {
      if (!near(key)) continue;
      key.taken = true;
      this.keysHeld++;
      this.audio.pickupKey();
      spawnParticles(this, key.x + 0.5, key.y + 0.5, '#ffcf3f', 24, 2.4);
      const left = this.maze.keys.length - this.keysHeld;
      addFloatingText(this, key.x + 0.5, key.y - 0.3,
        left > 0 ? `BRASS KEY! ${left} TO GO` : 'BRASS KEY! GATE OPEN', '#ffcf3f');
      if (left === 0) this.audio.gateOpens();
    }
    for (const gem of this.maze.gems) {
      if (!near(gem)) continue;
      gem.taken = true;
      this.gemsHeld++;
      this.audio.pickupGem();
      spawnParticles(this, gem.x + 0.5, gem.y + 0.5, '#7ee8fa', 16, 2);
      addFloatingText(this, gem.x + 0.5, gem.y - 0.3, '+120 GEM', '#aef3ff');
    }
    for (const oil of this.maze.oil) {
      if (!near(oil)) continue;
      oil.taken = true;
      this.oilCharges++;
      this.audio.pickupTool();
      addFloatingText(this, oil.x + 0.5, oil.y - 0.3, '+1 LANTERN OIL [F]', '#ffb454');
    }
    for (const compass of this.maze.compass) {
      if (!near(compass)) continue;
      compass.taken = true;
      this.compassCharges++;
      this.audio.pickupTool();
      addFloatingText(this, compass.x + 0.5, compass.y - 0.3, '+1 COMPASS [C]', '#f3e2c7');
    }
  }

  checkGate() {
    const dist = Math.hypot(
      this.maze.exit.x + 0.5 - this.player.x,
      this.maze.exit.y + 0.5 - this.player.y,
    );
    if (dist > 0.5) return;
    if (this.keysHeld >= this.maze.keys.length) {
      this.finishLevel();
    } else if (this.time - this.lockedMessageAt > 2.4) {
      this.lockedMessageAt = this.time;
      this.audio.lockedGate();
      const left = this.maze.keys.length - this.keysHeld;
      addFloatingText(this, this.maze.exit.x + 0.5, this.maze.exit.y - 0.5,
        `LOCKED — ${left} KEY${left > 1 ? 'S' : ''} MISSING`, '#ff8a7a');
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.4 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const ft of this.floatingTexts) {
      ft.y -= dt * 0.55;
      ft.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
  }

  freezeFrame() {
    // Screenshot staging: one honest render of the staged state.
    this.draw();
  }

  draw() {
    drawScene(ctx, this);
    drawParchmentMap(ctx, this, LAYOUT.mapBox);
    drawHud(ctx, this);
  }

  // ---- input routing ----
  onKeyDown(key) {
    this.audio.ensureStarted();
    if (key === 'm') { this.audio.toggleMute(); return; }
    if (this.mode === 'menu') {
      if (key === '1') this.difficultyId = 'wanderer';
      if (key === '2') this.difficultyId = 'cartographer';
      if (key === '3') this.difficultyId = 'delver';
      if (key === 'enter' || key === ' ') this.startRun();
      return;
    }
    if (key === 'p' || key === 'escape') {
      if (this.mode === 'playing') this.mode = 'paused';
      else if (this.mode === 'paused') this.mode = 'playing';
      return;
    }
    if (this.mode === 'levelComplete' && (key === 'enter' || key === ' ')) { this.nextLevel(); return; }
    if ((this.mode === 'won' || this.mode === 'gameOver') && (key === 'enter' || key === ' ')) {
      this.runNumber++;
      this.startRun();
      return;
    }
    if (key === 'r' && (this.mode === 'playing' || this.mode === 'paused')) {
      this.loadLevel(this.levelIndex);
      this.mode = 'playing';
      return;
    }
    if (this.mode !== 'playing') return;
    if (key === 'f') this.burnFlare();
    if (key === 'c') this.useCompass();
    if (key === 'b') this.showTrail = !this.showTrail;
  }

  onClick(x, y) {
    this.audio.ensureStarted();
    this.hoverX = x;
    this.hoverY = y;
    for (const button of panelButtons(this)) {
      if (x < button.x || x > button.x + button.w || y < button.y || y > button.y + button.h) continue;
      if (button.id.startsWith('difficulty:')) {
        this.difficultyId = button.id.split(':')[1];
        this.audio.uiClick();
      } else if (button.id === 'start') this.startRun();
      else if (button.id === 'next') this.nextLevel();
      else if (button.id === 'restart-run') { this.runNumber++; this.startRun(); }
      else if (button.id === 'resume') this.mode = 'playing';
      else if (button.id === 'restart') { this.loadLevel(this.levelIndex); this.mode = 'playing'; }
      else if (button.id === 'menu') { this.loadLevel(0); this.mode = 'menu'; }
      return;
    }
    if (this.mode !== 'playing') return;
    const cell = pixelToCell(this.maze, x, y);
    const route = chartRouteTo(this.maze, this.player, cell.x, cell.y);
    if (route.length) {
      this.chartedRoute = route;
      spawnParticles(this, cell.x + 0.5, cell.y + 0.5, '#fff8ea', 8, 1.2);
    }
  }
}

const game = new LanternDeep();
attachInput(canvas, game.input, {
  onKeyDown: (key) => game.onKeyDown(key),
  onClick: (x, y) => game.onClick(x, y),
});

const shot = params.get('shot');
if (shot) stageShot(game, shot);

let lastTimestamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
  lastTimestamp = now;
  game.hoverX = game.input.mouseX;
  game.hoverY = game.input.mouseY;
  game.hoverCell = pixelToCell(game.maze, game.input.mouseX, game.input.mouseY);
  if (!game.shotMode) game.update(dt);
  game.draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a headless browser.
window.__lanternDeep = {
  game,
  state: () => ({
    mode: game.mode, level: game.levelIndex, seconds: game.runSeconds,
    steps: game.steps, keys: game.keysHeld, hearts: game.hearts,
    mapped: mappedPercent(game.fog, game.maze),
    clock: formatClock(game.runSeconds),
  }),
};
