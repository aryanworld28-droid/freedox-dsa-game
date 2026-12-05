// Explicit Stack Data Structure (LIFO)
class Stack {
  constructor() {
    this.items = [];
  }
  push(element) {
    this.items.push(element);
  }
  pop() {
    return this.items.pop();
  }
  peek() {
    return this.items[this.items.length - 1];
  }
  isEmpty() {
    return this.items.length === 0;
  }
  toArray() {
    return [...this.items];
  }
}

const GRID_SIZE = 6;
const START = { x: 0, y: 0 }; // Bottom-left: A (0,0)
const EXIT = { x: GRID_SIZE - 1, y: GRID_SIZE - 1 }; // Top-right: B (5,5)

// DOM Elements
const mazeContainer = document.getElementById("mazeContainer");
const pathSvg = document.getElementById("pathSvg");
const spiderEl = document.getElementById("spider");
const stackListEl = document.getElementById("stackList");
const statusBadge = document.getElementById("statusBadge");
const movesCountEl = document.getElementById("movesCount");
const deadEndsCountEl = document.getElementById("deadEndsCount");
const winBanner = document.getElementById("winBanner");
const winSummary = document.getElementById("winSummary");
const finalPathText = document.getElementById("finalPathText");

const stepBtn = document.getElementById("stepBtn");
const autoBtn = document.getElementById("autoBtn");
const resetBtn = document.getElementById("resetBtn");
const newMazeBtn = document.getElementById("newMazeBtn");

// Game State
let maze = [];
let stack = new Stack();
let visited = [];
let deadEnds = [];
let totalMoves = 0;
let deadEndCount = 0;
let finished = false;
let autoTimer = null;

// Generate a solvable 6x6 maze using randomized DFS
function generateMaze() {
  maze = Array.from({ length: GRID_SIZE }, (_, x) =>
    Array.from({ length: GRID_SIZE }, (_, y) => ({
      x,
      y,
      walls: { top: true, right: true, bottom: true, left: true },
      genVisited: false,
    }))
  );

  const genStack = [];
  let current = maze[0][0];
  current.genVisited = true;
  genStack.push(current);

  while (genStack.length > 0) {
    current = genStack[genStack.length - 1];
    const neighbors = getUnvisitedGenNeighbors(current);

    if (neighbors.length > 0) {
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      removeWallBetween(current, next);
      next.genVisited = true;
      genStack.push(next);
    } else {
      genStack.pop();
    }
  }
}

function getUnvisitedGenNeighbors(cell) {
  const list = [];
  const { x, y } = cell;
  if (y + 1 < GRID_SIZE && !maze[x][y + 1].genVisited) list.push(maze[x][y + 1]);
  if (x + 1 < GRID_SIZE && !maze[x + 1][y].genVisited) list.push(maze[x + 1][y]);
  if (y - 1 >= 0 && !maze[x][y - 1].genVisited) list.push(maze[x][y - 1]);
  if (x - 1 >= 0 && !maze[x - 1][y].genVisited) list.push(maze[x - 1][y]);
  return list;
}

function removeWallBetween(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 1) {
    a.walls.right = false;
    b.walls.left = false;
  } else if (dx === -1) {
    a.walls.left = false;
    b.walls.right = false;
  } else if (dy === 1) {
    a.walls.top = false;
    b.walls.bottom = false;
  } else if (dy === -1) {
    a.walls.bottom = false;
    b.walls.top = false;
  }
}

// Render Maze Grid (y = GRID_SIZE - 1 at top, y = 0 at bottom)
function renderMazeGrid() {
  // Remove old cells while keeping SVG and spider
  mazeContainer.querySelectorAll(".cell").forEach((el) => el.remove());

  for (let y = GRID_SIZE - 1; y >= 0; y--) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const cellData = maze[x][y];
      const div = document.createElement("div");
      div.className = "cell";
      div.id = `cell-${x}-${y}`;

      if (cellData.walls.top) div.classList.add("wall-top");
      if (cellData.walls.right) div.classList.add("wall-right");
      if (cellData.walls.bottom) div.classList.add("wall-bottom");
      if (cellData.walls.left) div.classList.add("wall-left");

      if (x === START.x && y === START.y) {
        div.innerHTML = `<div class="marker marker-start">A</div>`;
      } else if (x === EXIT.x && y === EXIT.y) {
        div.innerHTML = `<div class="marker marker-end">B</div>`;
      }

      const coord = document.createElement("span");
      coord.className = "cell-coord";
      coord.textContent = `(${x},${y})`;
      div.appendChild(coord);

      mazeContainer.appendChild(div);
    }
  }
}

// Reset Spider & Stack State on the Current Maze
function resetGame() {
  stopAutoSolve();
  stack = new Stack();
  visited = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  deadEnds = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  totalMoves = 0;
  deadEndCount = 0;
  finished = false;

  winBanner.classList.add("hidden");

  // Push Start Cell A (0,0) onto the stack
  visited[START.x][START.y] = true;
  stack.push({ x: START.x, y: START.y });

  setStatus("PUSH A (0,0): Start!", "push");
  updateUI();
}

// Find an accessible, unvisited neighbor for DFS
function findNextNeighbor(cell) {
  const { x, y } = cell;
  const walls = maze[x][y].walls;

  // Priority order: Up, Right, Down, Left
  const directions = [
    { nx: x, ny: y + 1, blocked: walls.top },
    { nx: x + 1, ny: y, blocked: walls.right },
    { nx: x, ny: y - 1, blocked: walls.bottom },
    { nx: x - 1, ny: y, blocked: walls.left },
  ];

  for (const dir of directions) {
    if (
      !dir.blocked &&
      dir.nx >= 0 &&
      dir.nx < GRID_SIZE &&
      dir.ny >= 0 &&
      dir.ny < GRID_SIZE &&
      !visited[dir.nx][dir.ny]
    ) {
      return { x: dir.nx, y: dir.ny };
    }
  }
  return null;
}

// Execute One DFS Step (PUSH or POP)
function stepDFS() {
  if (finished || stack.isEmpty()) return;

  const current = stack.peek();
  const next = findNextNeighbor(current);

  if (next) {
    // Move forward & PUSH onto stack
    visited[next.x][next.y] = true;
    stack.push(next);
    totalMoves++;
    setStatus(`PUSH (${next.x},${next.y}): moving forward`, "push");

    // Check if spider reached Exit B
    if (next.x === EXIT.x && next.y === EXIT.y) {
      finished = true;
      stopAutoSolve();
      setStatus(`REACHED B (${EXIT.x},${EXIT.y})! FREE!`, "win");
      showWinScreen();
    }
  } else {
    // Dead end: POP from stack & backtrack
    const popped = stack.pop();
    deadEnds[popped.x][popped.y] = true;
    deadEndCount++;
    totalMoves++;
    setStatus(`POP (${popped.x},${popped.y}): dead end`, "pop");
  }

  updateUI();
}

// Update Maze Highlights, Spider Position, Path Line, and Stack UI
function updateUI() {
  const stackItems = stack.toArray();
  const stackSet = new Set(stackItems.map((c) => `${c.x},${c.y}`));

  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      const cellEl = document.getElementById(`cell-${x}-${y}`);
      if (!cellEl) continue;
      cellEl.classList.toggle("in-stack", stackSet.has(`${x},${y}`));
      cellEl.classList.toggle("dead-end", deadEnds[x][y]);
    }
  }

  // Move Spider to TOP of Stack
  const top = stack.peek();
  if (top) {
    const leftPct = (top.x / GRID_SIZE) * 100;
    const topPct = ((GRID_SIZE - 1 - top.y) / GRID_SIZE) * 100;
    spiderEl.style.left = `${leftPct}%`;
    spiderEl.style.top = `${topPct}%`;
  }

  // Draw Dashed Path Line
  drawPath(stackItems);

  // Render Stack Panel
  stackListEl.innerHTML = "";
  stackItems.forEach((cell, index) => {
    const item = document.createElement("div");
    item.className = "stack-item";
    if (index === stackItems.length - 1) item.classList.add("top");

    const label =
      cell.x === START.x && cell.y === START.y
        ? `A (${cell.x},${cell.y})`
        : cell.x === EXIT.x && cell.y === EXIT.y
        ? `B (${cell.x},${cell.y})`
        : `(${cell.x},${cell.y})`;

    item.textContent = label;
    stackListEl.appendChild(item);
  });

  movesCountEl.textContent = totalMoves;
  deadEndsCountEl.textContent = deadEndCount;
}

function drawPath(points) {
  pathSvg.innerHTML = "";
  if (points.length < 2) return;

  const polyline = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  const svgPoints = points
    .map((p) => {
      const cx = ((p.x + 0.5) / GRID_SIZE) * 100;
      const cy = ((GRID_SIZE - 1 - p.y + 0.5) / GRID_SIZE) * 100;
      return `${cx},${cy}`;
    })
    .join(" ");

  polyline.setAttribute("points", svgPoints);
  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke", "#f97316");
  polyline.setAttribute("stroke-width", "1.6");
  polyline.setAttribute("stroke-dasharray", "3,2");
  polyline.setAttribute("stroke-linecap", "round");
  polyline.setAttribute("stroke-linejoin", "round");

  pathSvg.setAttribute("viewBox", "0 0 100 100");
  pathSvg.appendChild(polyline);
}

function setStatus(text, type) {
  statusBadge.textContent = text;
  statusBadge.className = `status-badge ${type}`;
}

function showWinScreen() {
  const pathStr = stack
    .toArray()
    .map((c) => `(${c.x},${c.y})`)
    .join(" → ");
  winSummary.textContent = `Total Moves: ${totalMoves} | Dead Ends Popped: ${deadEndCount} | Final Path Length: ${stack.toArray().length} cells`;
  finalPathText.textContent = `Final Path: ${pathStr}`;
  winBanner.classList.remove("hidden");
}

function toggleAutoSolve() {
  if (finished) return;
  if (autoTimer) {
    stopAutoSolve();
  } else {
    autoBtn.textContent = "PAUSE";
    autoTimer = setInterval(stepDFS, 320);
  }
}

function stopAutoSolve() {
  if (autoTimer) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
  autoBtn.textContent = "AUTO SOLVE";
}

// Button Listeners
stepBtn.addEventListener("click", () => {
  stopAutoSolve();
  stepDFS();
});
autoBtn.addEventListener("click", toggleAutoSolve);
resetBtn.addEventListener("click", resetGame);
newMazeBtn.addEventListener("click", () => {
  generateMaze();
  renderMazeGrid();
  resetGame();
});

// Initialize on Page Load
generateMaze();
renderMazeGrid();
resetGame();