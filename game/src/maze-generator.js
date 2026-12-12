// maze-generator.js — seeded maze carving for Lantern Deep.
// A recursive backtracker carves a perfect maze, braiding then knocks
// through a few dead ends so routes loop (a wrong turn can be recovered,
// but it still costs time). Breadth-first search measures true distances
// and is reused for key/gem placement, sentry patrols and click-to-walk.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { name: 'east', dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { name: 'south', dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { name: 'west', dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function cellIndex(maze, x, y) { return y * maze.cols + x; }
export function inBounds(maze, x, y) { return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows; }

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    if (cell.walls[dir.wall]) continue;
    const nx = x + dir.dx, ny = y + dir.dy;
    if (inBounds(maze, nx, ny)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

function carvePerfectMaze(cols, rows, rng) {
  const cells = Array.from({ length: cols * rows }, (_, i) => ({
    x: i % cols, y: Math.floor(i / cols),
    walls: { n: true, e: true, s: true, w: true }, visited: false,
  }));
  const maze = { cols, rows, cells };
  const stack = [cells[0]];
  cells[0].visited = true;
  while (stack.length) {
    const current = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = current.x + dir.dx, ny = current.y + dir.dy;
      return inBounds(maze, nx, ny) && !cells[cellIndex(maze, nx, ny)].visited;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const next = cells[cellIndex(maze, current.x + dir.dx, current.y + dir.dy)];
    current.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  return maze;
}

// Knock through walls at a share of dead ends so the maze has loops:
// sentries can be dodged around a block, and a mistake is a detour
// instead of a full backtrack.
function braidDeadEnds(maze, rng, braidShare) {
  for (const cell of maze.cells) {
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length !== 1 || rng() > braidShare) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall]
      && inBounds(maze, cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const dir = closed[Math.floor(rng() * closed.length)];
    const other = maze.cells[cellIndex(maze, cell.x + dir.dx, cell.y + dir.dy)];
    cell.walls[dir.wall] = false;
    other.walls[dir.opposite] = false;
  }
}

export function distanceField(maze, fromX, fromY) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: fromX, y: fromY }];
  dist[cellIndex(maze, fromX, fromY)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    for (const n of openNeighbours(maze, x, y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (dist[i] === -1) { dist[i] = dist[cellIndex(maze, x, y)] + 1; queue.push(n); }
    }
  }
  return dist;
}

export function findPath(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [{ x: fromX, y: fromY }];
  const prev = new Int32Array(maze.cols * maze.rows).fill(-2);
  const queue = [{ x: fromX, y: fromY }];
  prev[cellIndex(maze, fromX, fromY)] = -1;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    if (x === toX && y === toY) break;
    for (const n of openNeighbours(maze, x, y)) {
      const i = cellIndex(maze, n.x, n.y);
      if (prev[i] === -2) { prev[i] = cellIndex(maze, x, y); queue.push(n); }
    }
  }
  let cursor = cellIndex(maze, toX, toY);
  if (prev[cursor] === -2) return [];
  const path = [];
  while (cursor !== -1) {
    path.push({ x: cursor % maze.cols, y: Math.floor(cursor / maze.cols) });
    cursor = prev[cursor];
  }
  return path.reverse();
}

function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}

function pickSpreadOut(maze, rng, count, dist, taken, minDist, spread) {
  const candidates = maze.cells
    .filter((c) => dist[cellIndex(maze, c.x, c.y)] >= minDist && !taken.has(cellIndex(maze, c.x, c.y)))
    .sort(() => rng() - 0.5);
  const chosen = [];
  for (const cell of candidates) {
    if (chosen.length >= count) break;
    if (chosen.some((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < spread)) continue;
    chosen.push(cell);
    taken.add(cellIndex(maze, cell.x, cell.y));
  }
  return chosen.map((c) => ({ x: c.x, y: c.y, taken: false }));
}

// Build one depth: entrance top-left, gate at the truly farthest cell,
// keys pushed off the direct route, gems tucked into dead ends so the
// tempting wrong turn at least pays in score.
export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const maze = carvePerfectMaze(level.cols, level.rows, rng);
  braidDeadEnds(maze, rng, level.braid);
  const start = { x: 0, y: 0 };
  const dist = distanceField(maze, start.x, start.y);
  let exit = start, best = -1;
  for (const cell of maze.cells) {
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    if (d > best) { best = d; exit = { x: cell.x, y: cell.y }; }
  }
  const solution = findPath(maze, start.x, start.y, exit.x, exit.y);
  const onSolution = new Set(solution.map((c) => cellIndex(maze, c.x, c.y)));
  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);

  const keys = pickSpreadOut(maze, rng, level.keys, dist, taken, 6, 5);
  const ends = deadEnds(maze)
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y)) && dist[cellIndex(maze, c.x, c.y)] >= 4)
    .sort(() => rng() - 0.5);
  const gems = [];
  for (const cell of ends) {
    if (gems.length >= level.gems) break;
    gems.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cellIndex(maze, cell.x, cell.y));
  }
  if (gems.length < level.gems) {
    gems.push(...pickSpreadOut(maze, rng, level.gems - gems.length, dist, taken, 5, 3));
  }
  const oil = pickSpreadOut(maze, rng, level.oil, dist, taken, 5, 6);
  const compass = pickSpreadOut(maze, rng, level.compass, dist, taken, 5, 6);
  const sentrySpawns = pickSpreadOut(maze, rng, level.sentries, dist, taken,
    Math.floor(best * 0.45), 7);
  return {
    ...maze, start, exit, solution, solutionLength: best,
    keys, gems, oil, compass, sentrySpawns, onSolution, seed,
  };
}
