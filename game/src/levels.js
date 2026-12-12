// levels.js — the five descents of Lantern Deep: size, locks, sentries,
// par times and a palette per depth, plus the three difficulty paces.
// Harder for a reason: each depth adds a mechanic, not just more cells —
// first a locked gate, then sentries, then a darker lantern, then all three.

export const DIFFICULTIES = {
  wanderer: {
    label: 'WANDERER', blurb: 'Wide lantern, slow sentries, gentle scoring.',
    fogRadius: 3.4, sentrySpeed: 1.15, scoreMult: 1, hearts: 4,
  },
  cartographer: {
    label: 'CARTOGRAPHER', blurb: 'The intended descent. Map honestly, spend tools well.',
    fogRadius: 2.7, sentrySpeed: 1.55, scoreMult: 1.5, hearts: 3,
  },
  delver: {
    label: 'DELVER', blurb: 'A candle-end of light, quick sentries, double score.',
    fogRadius: 2.05, sentrySpeed: 2.0, scoreMult: 2.25, hearts: 3,
  },
};

export const LEVELS = [
  {
    name: 'I · Ember Hollow', cols: 15, rows: 11, keys: 0, sentries: 0,
    gems: 6, oil: 2, compass: 2, braid: 0.10, parSeconds: 75,
    lesson: 'Follow the lantern. The gate glows gold — reach it.',
    palette: {
      bg: '#17100d', floor: '#2b1d16', floorAlt: '#332218', wall: '#8a5a34',
      wallTop: '#c98a4b', fog: '#0d0906', accent: '#ffb454', ink: '#f3e2c7',
      mapPaper: '#e8d5ae', mapInk: '#5a3d22', glow: '#ffd98a',
    },
  },
  {
    name: 'II · Verdigris Vaults', cols: 19, rows: 13, keys: 1, sentries: 1,
    gems: 8, oil: 2, compass: 2, braid: 0.12, parSeconds: 110,
    lesson: 'The gate is locked. Find the brass key first — mind the sentry.',
    palette: {
      bg: '#0b1614', floor: '#16302a', floorAlt: '#1b3a32', wall: '#2f7d6b',
      wallTop: '#57b89b', fog: '#060f0d', accent: '#6fe3c1', ink: '#d9f2e7',
      mapPaper: '#dfe8c8', mapInk: '#2c4a3a', glow: '#ffe08a',
    },
  },
  {
    name: 'III · The Violet Deep', cols: 23, rows: 15, keys: 2, sentries: 2,
    gems: 10, oil: 3, compass: 2, braid: 0.14, parSeconds: 150,
    lesson: 'Two locks, two sentries. A compass charge paints the true route.',
    palette: {
      bg: '#140f22', floor: '#241a3d', floorAlt: '#2c2049', wall: '#5b4396',
      wallTop: '#8d6fd1', fog: '#0a0716', accent: '#c4a5ff', ink: '#ece4ff',
      mapPaper: '#e6dcf2', mapInk: '#46336e', glow: '#ffd98a',
    },
  },
  {
    name: 'IV · Frost Archive', cols: 27, rows: 17, keys: 2, sentries: 3,
    gems: 12, oil: 3, compass: 3, braid: 0.16, parSeconds: 190,
    lesson: 'Cold stacks, thin light. Burn oil to see the dead ends coming.',
    palette: {
      bg: '#0a1420', floor: '#16283c', floorAlt: '#1c3149', wall: '#3d6b96',
      wallTop: '#79aed6', fog: '#050b13', accent: '#9fd8ff', ink: '#e2f1ff',
      mapPaper: '#dde9f0', mapInk: '#2c4a63', glow: '#ffe08a',
    },
  },
  {
    name: 'V · The Gilded Abyss', cols: 31, rows: 19, keys: 3, sentries: 4,
    gems: 14, oil: 4, compass: 3, braid: 0.18, parSeconds: 240,
    lesson: 'Three locks at the bottom of the world. Spend everything.',
    palette: {
      bg: '#191106', floor: '#33230d', floorAlt: '#3f2c11', wall: '#9a741f',
      wallTop: '#e0b84e', fog: '#100a03', accent: '#ffd35c', ink: '#fff0c9',
      mapPaper: '#f0e2b8', mapInk: '#6b5016', glow: '#fff3b0',
    },
  },
];

export function levelByIndex(index) {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, index))];
}

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Score for a finished depth: a base for escaping, a bonus that decays
// every second past par (a wrong turn literally costs points), gems and
// spare hearts on top, all scaled by the difficulty pace.
export function scoreForRun(level, difficulty, run) {
  const overPar = Math.max(0, run.seconds - level.parSeconds);
  const timeBonus = Math.max(0, 900 - overPar * 6 - Math.floor(run.seconds) * 2);
  const parts = {
    escape: 1000,
    timeBonus,
    gems: run.gems * 120,
    hearts: run.heartsLeft * 150,
    keys: run.keysHeld * 100,
  };
  const raw = Object.values(parts).reduce((a, b) => a + b, 0);
  return { parts, total: Math.round(raw * difficulty.scoreMult) };
}

export function starsForRun(level, run) {
  if (run.seconds <= level.parSeconds && run.heartsLeft >= 2) return 3;
  if (run.seconds <= level.parSeconds * 1.6) return 2;
  return 1;
}
