// =====================================================
// LOCKED IN - a dark maze escape game
// =====================================================

// ---------- 1. SETUP ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const TILE = 40; // size of one square in pixels

// Every level gets a brand-new random maze. # = wall, . = floor, E = exit door
const COLS = 21;
const ROWS = 15;
const MAX_LEVEL = 5;
let MAP = [];
let level = 1;
canvas.width = COLS * TILE;
canvas.height = ROWS * TILE;

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = list[i];
    list[i] = list[j];
    list[j] = temp;
  }
  return list;
}

// Random maze: "recursive backtracker" (depth-first search that carves corridors)
function generateMaze() {
  const grid = [];
  for (let r = 0; r < ROWS; r++) grid.push(new Array(COLS).fill("#"));

  const stack = [[1, 1]];
  grid[1][1] = ".";
  while (stack.length > 0) {
    const c = stack[stack.length - 1][0];
    const r = stack[stack.length - 1][1];
    const options = shuffle([[2, 0], [-2, 0], [0, 2], [0, -2]]).filter(function (d) {
      const nc = c + d[0];
      const nr = r + d[1];
      return nc > 0 && nc < COLS - 1 && nr > 0 && nr < ROWS - 1 && grid[nr][nc] === "#";
    });
    if (options.length === 0) {
      stack.pop(); // dead end, go back
      continue;
    }
    const d = options[0];
    grid[r + d[1] / 2][c + d[0] / 2] = "."; // knock down the wall between
    grid[r + d[1]][c + d[0]] = ".";
    stack.push([c + d[0], r + d[1]]);
  }

  // Knock down a few extra walls so there are loops to run around
  for (let i = 0; i < 32; i++) {
    const r = 1 + Math.floor(Math.random() * (ROWS - 2));
    const c = 1 + Math.floor(Math.random() * (COLS - 2));
    if (grid[r][c] === "#" && (r + c) % 2 === 1) grid[r][c] = ".";
  }

  grid[ROWS - 2][COLS - 1] = "E"; // exit door in the bottom-right wall
  return grid.map(function (row) { return row.join(""); });
}

// How many steps from (startCol, startRow) to every floor tile
function distancesFrom(startCol, startRow) {
  const dist = [];
  for (let r = 0; r < ROWS; r++) dist.push(new Array(COLS).fill(-1));
  dist[startRow][startCol] = 0;
  const queue = [[startCol, startRow]];
  while (queue.length > 0) {
    const cur = queue.shift();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < dirs.length; i++) {
      const nc = cur[0] + dirs[i][0];
      const nr = cur[1] + dirs[i][1];
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      if (MAP[nr][nc] !== "." || dist[nr][nc] !== -1) continue;
      dist[nr][nc] = dist[cur[1]][cur[0]] + 1;
      queue.push([nc, nr]);
    }
  }
  return dist;
}

// Build a new level: maze, player, key and monster
function buildLevel() {
  MAP = generateMaze();
  const fromStart = distancesFrom(1, 1);
  const fromExit = distancesFrom(COLS - 2, ROWS - 2);

  // The key goes where it is far from both the start and the exit
  let keyCell = [1, 1];
  let bestScore = -1;
  const farCells = [];
  for (let r = 1; r < ROWS - 1; r += 2) {
    for (let c = 1; c < COLS - 1; c += 2) {
      // Skip dead ends: a key you can be trapped behind would be unfair
      let openSides = 0;
      if (MAP[r][c + 1] === ".") openSides++;
      if (MAP[r][c - 1] === ".") openSides++;
      if (MAP[r + 1][c] === ".") openSides++;
      if (MAP[r - 1][c] === ".") openSides++;
      const score = openSides >= 3 ? Math.min(fromStart[r][c], fromExit[r][c]) : -1;
      if (score > bestScore) { bestScore = score; keyCell = [c, r]; }
      if (fromStart[r][c] >= 16) farCells.push([c, r]);
    }
  }
  const monsterCell = farCells.length > 0
    ? farCells[Math.floor(Math.random() * farCells.length)]
    : [COLS - 2, ROWS - 2];

  player = { x: 1.5 * TILE, y: 1.5 * TILE, r: 11, speed: 150 };
  monster = { x: (monsterCell[0] + 0.5) * TILE, y: (monsterCell[1] + 0.5) * TILE, r: 13, speed: 70 };
  keyItem = { x: (keyCell[0] + 0.5) * TILE, y: (keyCell[1] + 0.5) * TILE, r: 8, taken: false };
  hasKey = false;
  levelTime = 0;
  heartbeatClock = 0;
}

// Page elements we update
const timeEl = document.getElementById("time");
const keyEl = document.getElementById("keyStatus");
const bestEl = document.getElementById("best");
const messageEl = document.getElementById("message");
const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayText = document.getElementById("overlayText");
const startBtn = document.getElementById("startBtn");
const muteBtn = document.getElementById("muteBtn");
const levelEl = document.getElementById("level");

// ---------- 2. GAME STATE ----------
let state = "menu"; // "menu", "playing", "won" or "lost"
let player, monster, keyItem;
let hasKey = false;
let elapsed = 0; // survival time in seconds
let heartbeatClock = 0;
let lastTime = 0;
let paused = false;
let levelTime = 0; // seconds spent on this level
let muted = false;
const pressed = {}; // which keys are held down right now

// ---------- 3. SOUND (made with code, no files needed) ----------
let audioCtx;
function beep(freq, duration, type, volume) {
  if (muted) return;
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    // if sound fails, the game still works
  }
}

function soundKey() {
  beep(600, 0.15, "sine", 0.2);
  setTimeout(function () { beep(900, 0.25, "sine", 0.2); }, 120);
}
function soundWin() {
  beep(500, 0.2, "sine", 0.25);
  setTimeout(function () { beep(700, 0.2, "sine", 0.25); }, 200);
  setTimeout(function () { beep(1000, 0.4, "sine", 0.25); }, 400);
}
function soundLose() {
  beep(200, 0.5, "sawtooth", 0.3);
  setTimeout(function () { beep(90, 1, "sawtooth", 0.35); }, 350);
}

// ---------- 4. BEST TIME (saved in the browser) ----------
function loadBest() {
  try {
    const saved = localStorage.getItem("lockedInBest");
    return saved ? parseFloat(saved) : null;
  } catch (e) {
    return null;
  }
}
function saveBest(seconds) {
  try {
    localStorage.setItem("lockedInBest", String(seconds));
  } catch (e) {
    // ignore: saving is optional
  }
}
function showBest() {
  const best = loadBest();
  bestEl.textContent = best === null ? "none yet" : best.toFixed(1) + "s";
}

// ---------- 5. WALLS AND MOVEMENT ----------
function isWall(px, py) {
  const col = Math.floor(px / TILE);
  const row = Math.floor(py / TILE);
  if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return true;
  const tile = MAP[row][col];
  if (tile === "#") return true;
  if (tile === "E" && !hasKey) return true; // the door is locked
  return false;
}

// Can a circle with radius r stand at (x, y)? We check its 4 corners.
function canStand(x, y, r) {
  return !isWall(x - r, y - r) && !isWall(x + r, y - r) &&
         !isWall(x - r, y + r) && !isWall(x + r, y + r);
}

// Move one axis at a time so the player slides along walls
function move(entity, dx, dy) {
  if (canStand(entity.x + dx, entity.y, entity.r)) entity.x += dx;
  if (canStand(entity.x, entity.y + dy, entity.r)) entity.y += dy;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// ---------- 6. MONSTER BRAIN (BFS pathfinding) ----------
// BFS explores the maze tile by tile outward from the monster until it
// reaches the player. Then we walk backwards to find the FIRST step to take.
function nextStepToward(fromCol, fromRow, toCol, toRow) {
  if (fromCol === toCol && fromRow === toRow) return null;

  const queue = [[fromCol, fromRow]];
  const cameFrom = {};
  cameFrom[fromCol + "," + fromRow] = null;

  while (queue.length > 0) {
    const current = queue.shift();
    const c = current[0];
    const r = current[1];
    if (c === toCol && r === toRow) break;

    const neighbours = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < neighbours.length; i++) {
      const nc = c + neighbours[i][0];
      const nr = r + neighbours[i][1];
      if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
      if (MAP[nr][nc] !== ".") continue; // walls and the door block it
      const id = nc + "," + nr;
      if (id in cameFrom) continue; // already visited
      cameFrom[id] = [c, r];
      queue.push([nc, nr]);
    }
  }

  const targetId = toCol + "," + toRow;
  if (!(targetId in cameFrom)) return null; // no path found

  // Walk backwards from the player until we reach the monster's tile
  let step = [toCol, toRow];
  let previous = cameFrom[targetId];
  while (previous && !(previous[0] === fromCol && previous[1] === fromRow)) {
    step = previous;
    previous = cameFrom[step[0] + "," + step[1]];
  }
  return step;
}

function updateMonster(dt) {
  if (levelTime < Math.max(2, 5 - level)) return; // a short head start

  // The monster gets faster the longer you survive (but never faster than you)
  monster.speed = Math.min(55 + level * 8 + levelTime * (0.8 + level * 0.15), 88 + level * 7);

  const monsterCol = Math.floor(monster.x / TILE);
  const monsterRow = Math.floor(monster.y / TILE);
  const playerCol = Math.floor(player.x / TILE);
  const playerRow = Math.floor(player.y / TILE);

  let targetX = player.x;
  let targetY = player.y;
  const step = nextStepToward(monsterCol, monsterRow, playerCol, playerRow);
  if (step) {
    targetX = (step[0] + 0.5) * TILE;
    targetY = (step[1] + 0.5) * TILE;
  }

  const dist = Math.hypot(targetX - monster.x, targetY - monster.y);
  if (dist > 1) {
    const stepSize = Math.min(monster.speed * dt, dist);
    monster.x += (targetX - monster.x) / dist * stepSize;
    monster.y += (targetY - monster.y) / dist * stepSize;
  }
}

// ---------- 7. START, WIN, LOSE ----------
function setMessage(text) {
  messageEl.textContent = text;
}

function startGame() {
  if (state === "playing") return;
  paused = false;
  level = 1;
  elapsed = 0;
  levelEl.textContent = "1";
  buildLevel();
  keyEl.textContent = "not found";
  timeEl.textContent = "0.0";
  setMessage("Find the key. Don't let it catch you.");
  overlay.classList.add("hidden");
  startBtn.blur();
  state = "playing";
}

function endGame(won) {
  state = won ? "won" : "lost";
  overlay.classList.remove("hidden");
  const seconds = elapsed.toFixed(1);

  if (won) {
    soundWin();
    overlayTitle.textContent = "You escaped";
    overlayText.textContent = "You beat all " + MAX_LEVEL + " levels in " + seconds + " seconds.";
    const best = loadBest();
    if (best === null || elapsed < best) {
      saveBest(elapsed);
      overlayText.textContent += " New best time!";
    }
    showBest();
  } else {
    soundLose();
    overlayTitle.textContent = "It got you";
    overlayText.textContent = "You reached level " + level + " and survived " + seconds + " seconds.";
  }
  startBtn.textContent = "Play again";
}

// ---------- 8. UPDATE (runs every frame) ----------
function update(dt) {
  if (state !== "playing" || paused) return;
  elapsed += dt;
  levelTime += dt;
  timeEl.textContent = elapsed.toFixed(1);

  // Player movement
  let dx = 0;
  let dy = 0;
  if (pressed["w"] || pressed["arrowup"]) dy -= 1;
  if (pressed["s"] || pressed["arrowdown"]) dy += 1;
  if (pressed["a"] || pressed["arrowleft"]) dx -= 1;
  if (pressed["d"] || pressed["arrowright"]) dx += 1;
  if (dx !== 0 || dy !== 0) {
    const length = Math.hypot(dx, dy); // so diagonals aren't faster
    move(player, dx / length * player.speed * dt, dy / length * player.speed * dt);
  }

  // Pick up the key
  if (!keyItem.taken && distance(player, keyItem) < player.r + keyItem.r + 6) {
    keyItem.taken = true;
    hasKey = true;
    keyEl.textContent = "found";
    setMessage("You found the key. Now reach the exit door.");
    soundKey();
  }

  // Locked door hint
  const doorSpot = { x: (COLS - 0.5) * TILE, y: (ROWS - 1.5) * TILE };
  if (!hasKey && distance(player, doorSpot) < 50) {
    setMessage("The exit is locked. Find the key first.");
  }

  // Reached the open door?
  const col = Math.floor(player.x / TILE);
  const row = Math.floor(player.y / TILE);
  if (MAP[row][col] === "E" && hasKey) {
    if (level >= MAX_LEVEL) {
      endGame(true);
      return;
    }
    level++;
    levelEl.textContent = level;
    buildLevel();
    keyEl.textContent = "not found";
    setMessage("Level " + level + ". The monster is faster now. Find the key.");
    soundKey();
    return;
  }

  // Monster
  updateMonster(dt);
  const monsterDist = distance(player, monster);
  if (monsterDist < player.r + monster.r - 4) {
    endGame(false);
    return;
  }

  // Heartbeat gets faster when the monster is close
  heartbeatClock -= dt;
  if (heartbeatClock <= 0 && monsterDist < 260 && levelTime > 2) {
    beep(60, 0.15, "sine", 0.5);
    setTimeout(function () { beep(50, 0.15, "sine", 0.4); }, 160);
    heartbeatClock = 0.35 + (monsterDist / 260) * 0.9;
  }
}

// ---------- 9. DRAW (runs every frame) ----------
function draw() {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!player) return;

  // Danger: 0 = monster far away, 1 = right next to you
  const near = state === "playing" ? Math.max(0, 1 - distance(player, monster) / 200) : 0;
  ctx.save();
  ctx.translate((Math.random() - 0.5) * near * 8, (Math.random() - 0.5) * near * 8); // screen shake

  // Maze tiles
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const tile = MAP[row][col];
      if (tile === "#") {
        ctx.fillStyle = "#2c2832";
      } else if (tile === "E") {
        ctx.fillStyle = hasKey ? "#6b8f3a" : "#6a3b1a";
      } else {
        ctx.fillStyle = "#15131a";
      }
      ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
    }
  }

  // Key
  if (!keyItem.taken) {
    ctx.fillStyle = "#e6b422";
    ctx.beginPath();
    ctx.arc(keyItem.x, keyItem.y, keyItem.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Monster (dark body, glowing red eyes)
  ctx.fillStyle = "#2a0505";
  ctx.beginPath();
  ctx.arc(monster.x, monster.y, monster.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff2a2a";
  ctx.beginPath();
  ctx.arc(monster.x - 5, monster.y - 3, 3, 0, Math.PI * 2);
  ctx.arc(monster.x + 5, monster.y - 3, 3, 0, Math.PI * 2);
  ctx.fill();

  // Player
  ctx.fillStyle = "#e8e0d0";
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
  ctx.fill();

  // DARKNESS: a black layer with a soft hole around the player.
  let radius = Math.max(100, 160 - level * 10) + Math.sin(performance.now() / 90) * 4; // tiny flicker
  if (Math.random() < 0.01) radius -= 40;                  // random flicker
  if (state === "playing" && distance(player, monster) < 160) radius -= 30; // fear
  const dark = ctx.createRadialGradient(player.x, player.y, 10, player.x, player.y, radius);
  dark.addColorStop(0, "rgba(0, 0, 0, 0)");
  dark.addColorStop(0.6, "rgba(0, 0, 0, 0.2)");
  dark.addColorStop(1, "rgba(0, 0, 0, 0.97)");
  ctx.fillStyle = dark;
  ctx.fillRect(-20, -20, canvas.width + 40, canvas.height + 40);
  ctx.restore();

  // Red vignette that grows as the monster gets close
  if (near > 0) {
    const w = canvas.width, h = canvas.height;
    const red = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, h * 0.9);
    red.addColorStop(0, "rgba(140, 0, 0, 0)");
    red.addColorStop(1, "rgba(140, 0, 0, " + (near * 0.55) + ")");
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, w, h);
  }

  // Pause screen
  if (paused) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#d8d0c2";
    ctx.font = "40px Georgia";
    ctx.textAlign = "center";
    ctx.fillText("Paused. Press P to continue", canvas.width / 2, canvas.height / 2);
  }
}

// ---------- 10. GAME LOOP ----------
function loop(time) {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

// ---------- 11. CONTROLS ----------
function togglePause() {
  if (state === "playing") paused = !paused;
}
function toggleMute() {
  muted = !muted;
  muteBtn.textContent = "Sound: " + (muted ? "off" : "on");
  muteBtn.blur();
}
muteBtn.addEventListener("click", toggleMute);
document.addEventListener("visibilitychange", function () {
  if (document.hidden && state === "playing") paused = true; // auto-pause
});

// On-screen buttons for phones
document.querySelectorAll("#touch button").forEach(function (b) {
  const k = b.dataset.key;
  b.addEventListener("pointerdown", function (e) {
    e.preventDefault();
    pressed[k] = true;
    if (state !== "playing") startGame();
  });
  b.addEventListener("pointerup", function () { pressed[k] = false; });
  b.addEventListener("pointerleave", function () { pressed[k] = false; });
});

window.addEventListener("keydown", function (e) {
  const k = e.key.toLowerCase();
  pressed[k] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    e.preventDefault(); // stop the page from scrolling
  }
  if (k === "p" || k === "escape") togglePause();
  if (k === "m") toggleMute();
  if (state !== "playing" && (k === "enter" || k === " ")) {
    startGame();
  }
});

window.addEventListener("keyup", function (e) {
  pressed[e.key.toLowerCase()] = false;
});

window.addEventListener("blur", function () {
  for (const k in pressed) pressed[k] = false;
});

startBtn.addEventListener("click", startGame);

// ---------- 12. START ----------
showBest();
requestAnimationFrame(function (time) {
  lastTime = time;
  loop(time);
});