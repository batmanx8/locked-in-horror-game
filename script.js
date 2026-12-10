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
  const shortcutCount = Math.max(4, 24 - level * 4);
  for (let i = 0; i < shortcutCount; i++) {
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
  monster = { x: (monsterCell[0] + 0.5) * TILE, y: (monsterCell[1] + 0.5) * TILE, r: 13, speed: 70, mode: "STALKING", lungeClock: 0, lungeTime: 0 };
  keyItem = { x: (keyCell[0] + 0.5) * TILE, y: (keyCell[1] + 0.5) * TILE, r: 8, taken: false };

  // Place two reachable diary pages away from the start, key and exit.
  const clueCandidates = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (MAP[r][c] !== "." || fromStart[r][c] < 5 || fromExit[r][c] < 4) continue;
      if (Math.hypot(c - keyCell[0], r - keyCell[1]) < 3) continue;
      clueCandidates.push([c, r]);
    }
  }
  const levelStories = CLUE_STORIES.slice((level - 1) * 2, level * 2)
    .filter(function (story) {
      return !cluesFound.some(function (found) { return found.title === story.title; });
    });
  clueItems = shuffle(clueCandidates).slice(0, levelStories.length).map(function (cell, index) {
    const story = levelStories[index];
    return { x: (cell[0] + 0.5) * TILE, y: (cell[1] + 0.5) * TILE,
      floor: level, title: story.title, text: story.text, taken: false };
  });

  hasKey = false;
  levelTime = 0;
  heartbeatClock = 0;

  // A fresh randomized three-digit code is assembled from ordered fragments.
  puzzleCode = Array.from({ length: 3 }, function () { return String(1 + Math.floor(Math.random() * 9)); }).join("");
  foundDigits = [null, null, null];
  puzzleAttempts = 0;
  const occupied = clueItems.map(function (item) { return [Math.floor(item.x / TILE), Math.floor(item.y / TILE)]; });
  const fragmentCells = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (MAP[r][c] !== "." || fromStart[r][c] < 5) continue;
      if (Math.hypot(c - keyCell[0], r - keyCell[1]) < 2) continue;
      if (occupied.some(function (cell) { return cell[0] === c && cell[1] === r; })) continue;
      fragmentCells.push([c, r]);
    }
  }
  shuffle(fragmentCells);
  puzzleFragments = fragmentCells.slice(0, 3).map(function (cell, index) {
    return { x: (cell[0] + 0.5) * TILE, y: (cell[1] + 0.5) * TILE, order: index + 1, digit: Number(puzzleCode[index]), taken: false };
  });
  updateFragmentStatus();

  // Hiding places are placed on reachable, unoccupied floor tiles.
  hiddenState = false;
  distractionCharges = 2;
  noiseTarget = null;
  noiseTimer = 0;
  const occupiedForHiding = clueItems.concat(puzzleFragments).map(function (item) {
    return [Math.floor(item.x / TILE), Math.floor(item.y / TILE)];
  });
  const hidingCandidates = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (MAP[r][c] !== "." || fromStart[r][c] < 4) continue;
      if (c === keyCell[0] && r === keyCell[1]) continue;
      if (occupiedForHiding.some(function (cell) { return cell[0] === c && cell[1] === r; })) continue;
      hidingCandidates.push([c, r]);
    }
  }
  hideSpots = shuffle(hidingCandidates).slice(0, 3).map(function (cell) {
    return { x: (cell[0] + 0.5) * TILE, y: (cell[1] + 0.5) * TILE };
  });
  const distractionStatusEl = document.getElementById("distractionStatus");
  if (distractionStatusEl) distractionStatusEl.textContent = String(distractionCharges);
}

// Page elements we update
const clueCountEl = document.getElementById("clueCount");
const clueListEl = document.getElementById("clueList");
const inventoryHintEl = document.getElementById("inventoryHint");
const CLUE_STORIES = [
  { title: "The First Night", text: "I heard footsteps above me. The house has no second floor." },
  { title: "A Warning", text: "Mother said never to follow the red lights. They lead somewhere hungry." },
  { title: "The Caretaker", text: "The caretaker locked every door from the outside. He was afraid of what lived here." },
  { title: "Missing", text: "There were five of us when we arrived. I can only remember four names." },
  { title: "The Basement", text: "Something scratches beneath the floorboards whenever the clock stops." },
  { title: "The Key", text: "The brass key opens the front gate. It does not open the door behind you." },
  { title: "The Portrait", text: "The eyes in the hallway portrait follow the sound of your breathing." },
  { title: "The Experiment", text: "They called it a cure. The screams started after the first successful test." },
  { title: "The Truth", text: "The monster was not brought into the house. It was made here." },
  { title: "Last Page", text: "If you are reading this, it has already learned your name. RUN." }
];
let clueItems = [];
let cluesFound = [];
function renderInventory() {
  clueCountEl.textContent = cluesFound.length + " / " + CLUE_STORIES.length;
  inventoryHintEl.textContent = cluesFound.length === 0
    ? "Search the mansion for hidden diary pages."
    : cluesFound.length === CLUE_STORIES.length
      ? "Every page recovered. The mansion's secret is yours."
      : "Diary pages recovered. Keep searching...";
  clueListEl.innerHTML = "";
  cluesFound.forEach(function (clue) {
    const item = document.createElement("li");
    item.innerHTML = "<span>FLOOR " + clue.floor + " · " + clue.title + "</span>" + clue.text;
    clueListEl.appendChild(item);
  });
}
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
const threatEl = document.getElementById("threatStatus");
const fragmentStatusEl = document.getElementById("fragmentStatus");
const puzzlePanel = document.getElementById("puzzlePanel");
const codeInput = document.getElementById("codeInput");
const puzzleFeedback = document.getElementById("puzzleFeedback");
const fragmentCluesEl = document.getElementById("fragmentClues");

// ---------- 2. GAME STATE ----------
let state = "menu"; // "menu", "playing", "won" or "lost"
let player, monster, keyItem;
let hasKey = false;
let puzzleFragments = [];
let puzzleCode = "";
let foundDigits = [null, null, null];
let puzzleAttempts = 0;
let hideSpots = [];
let hiddenState = false;
let distractionCharges = 2;
let noiseTarget = null;
let noiseTimer = 0;
let facing = { x: 1, y: 0 };
let lastSeenPlayer = { x: 1.5 * TILE, y: 1.5 * TILE };
let elapsed = 0; // survival time in seconds
let heartbeatClock = 0;
let lastTime = 0;
let paused = false;
let levelTime = 0; // seconds spent on this level
let muted = false;
const pressed = {}; // which keys are held down right now

// ---------- 3. SOUND (made with code, no files needed) ----------
let audioCtx;
let masterGain;
let ambientGain;
let proximityGain;
let ambientOscillators = [];
let proximityOscillator;
let footstepClock = 0;
let wasRaging = false;

function initAudio() {
  if (audioCtx) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  audioCtx = new AudioContextClass();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = muted ? 0 : 1;
  masterGain.connect(audioCtx.destination);

  ambientGain = audioCtx.createGain();
  ambientGain.gain.value = 0;
  ambientGain.connect(masterGain);
  [48, 72].forEach(function (frequency, index) {
    const osc = audioCtx.createOscillator();
    const tone = audioCtx.createGain();
    osc.type = index === 0 ? "sine" : "triangle";
    osc.frequency.value = frequency;
    tone.gain.value = index === 0 ? 0.65 : 0.16;
    osc.connect(tone);
    tone.connect(ambientGain);
    osc.start();
    ambientOscillators.push(osc);
  });

  proximityOscillator = audioCtx.createOscillator();
  proximityGain = audioCtx.createGain();
  proximityOscillator.type = "sawtooth";
  proximityOscillator.frequency.value = 58;
  proximityGain.gain.value = 0;
  proximityOscillator.connect(proximityGain);
  proximityGain.connect(masterGain);
  proximityOscillator.start();
}

function resumeAudio() {
  try {
    initAudio();
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) {
    // Audio is optional; gameplay must continue if the browser blocks it.
  }
}

function updateHorrorAudio(dt, monsterDist, moving) {
  if (!audioCtx || !masterGain || !ambientGain) return;
  const active = state === "playing" && !paused && !muted;
  const targetAmbient = active ? 0.10 : 0;
  ambientGain.gain.setTargetAtTime(targetAmbient, audioCtx.currentTime, 0.35);

  if (proximityGain) {
    const danger = active ? Math.max(0, 1 - monsterDist / 300) : 0;
    proximityGain.gain.setTargetAtTime(danger * 0.045, audioCtx.currentTime, 0.12);
    proximityOscillator.frequency.setTargetAtTime(48 + danger * 38, audioCtx.currentTime, 0.15);
  }

  if (!active) {
    footstepClock = 0;
    wasRaging = false;
    return;
  }

  if (moving) {
    footstepClock -= dt;
    if (footstepClock <= 0) {
      beep(105 + Math.random() * 25, 0.045, "triangle", 0.045);
      footstepClock = 0.28;
    }
  } else {
    footstepClock = 0;
  }

  const raging = monster && monster.mode === "RAGE";
  if (raging && !wasRaging) soundRage();
  wasRaging = raging;
}

function soundRage() {
  beep(170, 0.32, "sawtooth", 0.16);
  setTimeout(function () { beep(82, 0.48, "sawtooth", 0.18); }, 100);
}

function soundFloor() {
  beep(330, 0.16, "sine", 0.12);
  setTimeout(function () { beep(220, 0.28, "triangle", 0.12); }, 150);
}

function beep(freq, duration, type, volume) {
  if (muted) return;
  try {
    initAudio();
    if (!audioCtx || !masterGain) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(masterGain);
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
  const playerDistance = distance(player, monster);
  const graceTime = Math.max(1.5, 5 - level * 0.65);

  // Three behaviour states: a brief stalk, a calculated hunt, then a rage rush.
  if (levelTime < graceTime) {
    monster.mode = "STALKING";
    monster.speed = 0;
    return;
  }

  const baseSpeed = Math.min(
    58 + level * 9 + levelTime * (0.65 + level * 0.12),
    91 + level * 9
  );
  monster.mode = playerDistance < 135 ? "RAGE" : "HUNTING";
  monster.speed = monster.mode === "RAGE" ? baseSpeed * 1.28 : baseSpeed;

  // On later floors, the monster occasionally surges forward when it gets close.
  monster.lungeClock -= dt;
  monster.lungeTime = Math.max(0, monster.lungeTime - dt);
  if (playerDistance < 185 && monster.lungeClock <= 0) {
    monster.lungeClock = Math.max(1.1, 2.8 - level * 0.28);
    monster.lungeTime = 0.45;
  }
  if (monster.lungeTime > 0) monster.speed *= 1.22;

  const monsterCol = Math.floor(monster.x / TILE);
  const monsterRow = Math.floor(monster.y / TILE);
  const playerCol = Math.floor(player.x / TILE);
  const playerRow = Math.floor(player.y / TILE);

  let targetX = hiddenState ? lastSeenPlayer.x : player.x;
  let targetY = hiddenState ? lastSeenPlayer.y : player.y;
  if (noiseTarget && noiseTimer > 0) {
    targetX = noiseTarget.x;
    targetY = noiseTarget.y;
  }
  const targetCol = Math.floor(targetX / TILE);
  const targetRow = Math.floor(targetY / TILE);
  const step = nextStepToward(monsterCol, monsterRow, targetCol, targetRow);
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
  if (state === "lost") { retryLevel(); return; }
  if (state === "playing") return;
  resumeAudio();
  paused = false;
  level = 1;
  elapsed = 0;
  cluesFound = [];
  renderInventory();
  levelEl.textContent = "1";
  threatEl.textContent = "STALKING";
  threatEl.className = "threat-stalking";
  buildLevel();
  keyEl.textContent = "not found";
  timeEl.textContent = "0.0";
  setMessage("Find the key. Don't let it catch you.");
  overlay.classList.remove("result-screen");
  overlay.classList.add("hidden");
  startBtn.blur();
  state = "playing";
}

function retryLevel() {
  resumeAudio();
  paused = false;
  puzzlePanel.classList.add("hidden");
  buildLevel();
  state = "playing";
  keyEl.textContent = "not found";
  threatEl.textContent = "STALKING";
  threatEl.className = "threat-stalking";
  setMessage("Floor " + level + " restarted. Your recovered story pages remain.");
  overlay.classList.add("hidden");
  overlay.classList.remove("result-screen");
  startBtn.textContent = "ENTER THE HOUSE";
}

function endGame(won) {
  state = won ? "won" : "lost";
  paused = false;
  puzzlePanel.classList.add("hidden");
  overlay.classList.add("result-screen");
  overlay.classList.remove("hidden");
  const seconds = elapsed.toFixed(1);

  if (won) {
    soundWin();
    const recovered = cluesFound.length;
    let endingTitle = "THE HOUSE WINS";
    let endingText = "You escaped, but the truth stayed buried. The mansion is still waiting.";
    if (recovered === 10) {
      endingTitle = "TRUE ENDING";
      endingText = "Every page recovered. You expose the experiment, discover what the monster was, and break the house's hold.";
    } else if (recovered >= 8) {
      endingTitle = "SECRET ENDING";
      endingText = "The missing pages reveal the caretaker's secret. You escape knowing what happened here.";
    } else if (recovered >= 4) {
      endingTitle = "ESCAPE ENDING";
      endingText = "You make it outside with enough evidence to understand part of the nightmare.";
    }
    overlayTitle.textContent = endingTitle;
    overlayText.textContent = endingText + " Floors cleared: " + MAX_LEVEL + ". Time: " + seconds + "s. Evidence: " + recovered + "/10.";
    const best = loadBest();
    if (best === null || elapsed < best) {
      saveBest(elapsed);
      overlayText.textContent += " New best time!";
    }
    showBest();
    startBtn.textContent = "Play again";
  } else {
    soundLose();
    overlayTitle.textContent = "IT FOUND YOU";
    overlayText.textContent = "You were caught on floor " + level + ". Your collected story pages remain. Retry this floor and search for a safer route.";
    startBtn.textContent = "Retry this floor";
  }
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
  const moving = dx !== 0 || dy !== 0;
  if (moving && !hiddenState) {
    const length = Math.hypot(dx, dy); // so diagonals aren't faster
    facing = { x: dx / length, y: dy / length };
    move(player, dx / length * player.speed * dt, dy / length * player.speed * dt);
  }

  // A thrown distraction creates a temporary sound target for the monster.
  if (noiseTimer > 0) noiseTimer = Math.max(0, noiseTimer - dt);
  if (noiseTimer === 0) noiseTarget = null;

  // Pick up the key
  if (!keyItem.taken && distance(player, keyItem) < player.r + keyItem.r + 6) {
    keyItem.taken = true;
    hasKey = true;
    keyEl.textContent = "found";
    setMessage("You found the key. Now reach the exit door.");
    soundKey();
  }

  // Collect hidden diary pages.
  for (let i = 0; i < clueItems.length; i++) {
    const clue = clueItems[i];
    if (!clue.taken && distance(player, clue) < player.r + 13) {
      clue.taken = true;
      cluesFound.push(clue);
      renderInventory();
      setMessage("Diary page: " + clue.title + " — " + clue.text);
      beep(740, 0.18, "triangle", 0.18);
      break;
    }
  }

  // Collect numbered cipher fragments. Their labels establish the correct order.
  for (let i = 0; i < puzzleFragments.length; i++) {
    const fragment = puzzleFragments[i];
    if (!fragment.taken && distance(player, fragment) < player.r + 13) {
      fragment.taken = true;
      foundDigits[fragment.order - 1] = fragment.digit;
      updateFragmentStatus();
      setMessage("Fragment " + fragment.order + " recovered: " + fragment.digit + ". Remember it!");
      beep(820, 0.14, "triangle", 0.16);
      break;
    }
  }

  // Locked door hint
  const doorSpot = { x: (COLS - 0.5) * TILE, y: (ROWS - 1.5) * TILE };
  if (!hasKey && distance(player, doorSpot) < 50) {
    setMessage("The exit is locked. Find the key first.");
  }

  // The exit requires the physical key and all three ordered cipher fragments.
  const col = Math.floor(player.x / TILE);
  const row = Math.floor(player.y / TILE);
  if (MAP[row][col] === "E" && hasKey) {
    if (foundDigits.some(function (digit) { return digit === null; })) {
      setMessage("The keypad is dark. Search for all three numbered fragments.");
    } else {
      openPuzzlePanel();
      return;
    }
  }

  // Monster
  updateMonster(dt);
  threatEl.textContent = monster.mode;
  threatEl.className = "threat-" + monster.mode.toLowerCase();
  const monsterDist = distance(player, monster);
  updateHorrorAudio(dt, monsterDist, moving);
  if (monsterDist < player.r + monster.r - 4 || (hiddenState && monsterDist < 48)) {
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

function updateFragmentStatus() {
  if (fragmentStatusEl) fragmentStatusEl.textContent = foundDigits.filter(function (digit) { return digit !== null; }).length + " / 3 found";
}

function openPuzzlePanel() {
  paused = true;
  puzzlePanel.classList.remove("hidden");
  puzzleFeedback.textContent = "Enter the digits in fragment order: 1, 2, 3.";
  fragmentCluesEl.textContent = "All three fragments recovered. Enter the digits by fragment label: 1, then 2, then 3. The house will not repeat the numbers.";
  codeInput.value = "";
  codeInput.focus();
}

function closePuzzlePanel() {
  puzzlePanel.classList.add("hidden");
  paused = false;
  player.x = (COLS - 1.5) * TILE;
  setMessage("The exit waits. Check your fragments and try again.");
}

function submitExitCode() {
  const attempt = codeInput.value.trim();
  if (!/^\\d{3}$/.test(attempt)) { puzzleFeedback.textContent = "Enter exactly three digits."; return; }
  if (attempt !== puzzleCode) {
    puzzleAttempts++;
    puzzleFeedback.textContent = puzzleAttempts >= 3 ? "Still incorrect. Recheck the fragment order. The house is listening." : "Incorrect sequence. Look at the fragments again.";
    codeInput.select();
    return;
  }
  puzzlePanel.classList.add("hidden");
  paused = false;
  if (level >= MAX_LEVEL) { endGame(true); return; }
  level++;
  levelEl.textContent = String(level);
  buildLevel();
  threatEl.textContent = "STALKING";
  threatEl.className = "threat-stalking";
  keyEl.textContent = "not found";
  setMessage("Floor " + level + ": fewer shortcuts. The house is learning.");
  soundFloor();
}

// ---------- 9. DRAW (runs every frame) ----------
// ---------- 9. DRAW (pixel-art renderer) ----------
const PIXEL_PLAYER = [
  "....1111....",
  "...122221...",
  "...122221...",
  "....3333....",
  "..44455444..",
  "..44455444..",
  "...444444...",
  "...66..66...",
  "...66..66..."
];
const PIXEL_MONSTER = [
  "..111....111..",
  ".12221..12221.",
  "12222211222221",
  "12233333333221",
  "12323333332321",
  "12222222222221",
  ".122222222221.",
  "..1122222211..",
  "...11....11..."
];
function pixelBlock(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}
function drawPixelSprite(pattern, x, y, scale, palette, bob) {
  const offsetY = bob || 0;
  for (let row = 0; row < pattern.length; row++) {
    for (let col = 0; col < pattern[row].length; col++) {
      const code = pattern[row][col];
      if (code !== "." && palette[code]) {
        pixelBlock(x + col * scale, y + row * scale + offsetY, scale, scale, palette[code]);
      }
    }
  }
}
function drawFloor(col, row) {
  const x = col * TILE, y = row * TILE;
  pixelBlock(x, y, TILE, TILE, "#17131b");
  pixelBlock(x + 2, y + 2, TILE - 4, TILE - 4, "#1c1720");
  if ((col + row) % 3 === 0) pixelBlock(x + 8, y + 9, 3, 3, "#29202a");
  if ((col * 7 + row * 3) % 5 === 0) pixelBlock(x + 27, y + 28, 4, 2, "#100d14");
  pixelBlock(x, y + TILE - 2, TILE, 2, "#100d14");
}
function drawWall(col, row) {
  const x = col * TILE, y = row * TILE;
  pixelBlock(x, y, TILE, TILE, "#302632");
  pixelBlock(x + 2, y + 2, TILE - 4, TILE - 4, "#493541");
  pixelBlock(x + 3, y + 3, TILE - 6, 4, "#62424a");
  pixelBlock(x + 3, y + 8, 2, TILE - 11, "#241b27");
  pixelBlock(x + 7, y + 12, 10, 2, "#352631");
  if ((col + row) % 2 === 0) {
    pixelBlock(x + 24, y + 18, 7, 2, "#30232e");
    pixelBlock(x + 29, y + 20, 2, 6, "#30232e");
  }
  pixelBlock(x + 3, y + TILE - 4, TILE - 6, 2, "#211923");
}
function drawKey() {
  const x = Math.round(keyItem.x), y = Math.round(keyItem.y);
  pixelBlock(x - 3, y - 10, 7, 7, "#f8d66b");
  pixelBlock(x - 1, y - 8, 3, 3, "#17131b");
  pixelBlock(x - 1, y - 3, 4, 15, "#e7b94d");
  pixelBlock(x + 2, y + 5, 7, 3, "#e7b94d");
  pixelBlock(x + 5, y + 8, 4, 3, "#e7b94d");
  pixelBlock(x - 3, y + 10, 8, 3, "#a86c35");
}
function drawClue(clue) {
  const x = Math.round(clue.x), y = Math.round(clue.y);
  // A small glowing paper page with a red wax mark.
  pixelBlock(x - 8, y - 10, 16, 20, "#bba98e");
  pixelBlock(x - 6, y - 8, 12, 16, "#e2d2b5");
  pixelBlock(x - 4, y - 4, 8, 1, "#796b62");
  pixelBlock(x - 4, y, 7, 1, "#796b62");
  pixelBlock(x - 4, y + 4, 5, 1, "#796b62");
  pixelBlock(x + 2, y + 5, 4, 4, "#a93645");
}
function drawFragment(fragment) {
  const x = Math.round(fragment.x), y = Math.round(fragment.y);
  pixelBlock(x - 8, y - 9, 16, 18, "#29202e");
  pixelBlock(x - 6, y - 7, 12, 14, "#d6b96f");
  pixelBlock(x - 4, y - 5, 8, 10, "#30202a");
  ctx.fillStyle = "#f5df9a";
  ctx.font = "bold 10px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.fillText(String(fragment.order), x, y + 4);
}
function drawDoor() {
  const x = (COLS - 1) * TILE, y = (ROWS - 2) * TILE;
  pixelBlock(x + 5, y + 3, 30, 36, hasKey ? "#547d46" : "#6d3036");
  pixelBlock(x + 9, y + 6, 22, 30, hasKey ? "#83a85a" : "#a44a45");
  pixelBlock(x + 13, y + 10, 14, 22, hasKey ? "#355a3c" : "#54242f");
  pixelBlock(x + 25, y + 21, 3, 3, "#f1c66b");
  pixelBlock(x + 3, y + 1, 34, 3, "#b18a70");
}
function draw() {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#08070b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!player || !monster || !keyItem || !MAP.length) return;

  const danger = state === "playing" ? Math.max(0, 1 - distance(player, monster) / 220) : 0;
  const now = performance.now();
  const playerBob = state === "playing" && (pressed.w || pressed.a || pressed.s || pressed.d ||
    pressed.arrowup || pressed.arrowdown || pressed.arrowleft || pressed.arrowright)
    ? Math.round(Math.sin(now / 65) * 2) : 0;
  const monsterBob = Math.round(Math.sin(now / 115) * 2);

  ctx.save();
  if (danger > 0.05) {
    ctx.translate(Math.round((Math.random() - .5) * danger * 5), Math.round((Math.random() - .5) * danger * 5));
  }

  // Tile-by-tile pixel-art mansion.
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (MAP[row][col] === "#") drawWall(col, row);
      else drawFloor(col, row);
    }
  }

  // Exit door, collectible key, player and creature.
  drawDoor();
  if (!keyItem.taken) drawKey();
  clueItems.forEach(function (clue) {
    if (!clue.taken) drawClue(clue);
  });
  puzzleFragments.forEach(function (fragment) {
    if (!fragment.taken) drawFragment(fragment);
  });

  const mx = Math.round(monster.x - 15);
  const my = Math.round(monster.y - 18);
  drawPixelSprite(PIXEL_MONSTER, mx, my + monsterBob, 2,
    { "1": "#160b13", "2": "#641d2b", "3": "#e04450" });
  pixelBlock(monster.x - 8, monster.y - 5 + monsterBob, 4, 3, "#ff4b52");
  pixelBlock(monster.x + 4, monster.y - 5 + monsterBob, 4, 3, "#ff4b52");

  const px = Math.round(player.x - 12);
  const py = Math.round(player.y - 18);
  if (!hiddenState) {
    drawPixelSprite(PIXEL_PLAYER, px, py + playerBob, 2,
      { "1": "#211923", "2": "#d7bba0", "3": "#9b3944", "4": "#52677a", "5": "#e8d7bd", "6": "#29232e" });
  } else {
    pixelBlock(player.x - 10, player.y - 14, 20, 28, "#18231d");
    pixelBlock(player.x - 7, player.y - 10, 14, 20, "#26332c");
  }

  // Flashlight darkness with a pixelated edge.
  let radius = Math.max(105, 172 - level * 11) + Math.sin(now / 95) * 5;
  if (Math.random() < 0.008) radius -= 34;
  if (state === "playing" && distance(player, monster) < 155) radius -= 24;
  const dark = ctx.createRadialGradient(player.x, player.y, 12, player.x, player.y, radius);
  dark.addColorStop(0, "rgba(0,0,0,0)");
  dark.addColorStop(.55, "rgba(0,0,0,.12)");
  dark.addColorStop(1, "rgba(0,0,0,.96)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Hiding lockers are drawn after the darkness overlay so players can spot them.
  hideSpots.forEach(function (spot) {
    pixelBlock(spot.x - 15, spot.y - 19, 30, 38, "#d0a65d");
    pixelBlock(spot.x - 12, spot.y - 16, 24, 32, "#344c3b");
    pixelBlock(spot.x - 8, spot.y - 12, 16, 24, "#17251d");
    pixelBlock(spot.x + 5, spot.y - 2, 3, 5, "#f4d58a");
    ctx.strokeStyle = "#f1c66b";
    ctx.lineWidth = 2;
    ctx.strokeRect(spot.x - 14, spot.y - 18, 28, 36);
    ctx.fillStyle = "#f5d58b";
    ctx.font = "bold 8px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText("HIDE", spot.x, spot.y - 23);
  });

  // A small warm flashlight core.
  const glow = ctx.createRadialGradient(player.x, player.y, 3, player.x, player.y, 70);
  glow.addColorStop(0, "rgba(255,220,157,.08)");
  glow.addColorStop(1, "rgba(255,220,157,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  // Danger vignette.
  if (danger > 0) {
    const red = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 90,
      canvas.width / 2, canvas.height / 2, canvas.height * .85);
    red.addColorStop(0, "rgba(125,0,20,0)");
    red.addColorStop(1, "rgba(170,15,35," + (danger * .48) + ")");
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Pause screen remains part of the existing game flow.
  if (paused) {
    ctx.fillStyle = "rgba(0,0,0,.78)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#f0d8c4";
    ctx.font = "bold 26px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PAUSED", canvas.width / 2, canvas.height / 2 - 8);
    ctx.font = "13px 'Courier New', monospace";
    ctx.fillStyle = "#b99da5";
    ctx.fillText("PRESS P TO CONTINUE", canvas.width / 2, canvas.height / 2 + 22);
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
function toggleHiding() {
  if (hiddenState) {
    hiddenState = false;
    setMessage("You leave the hiding place. Move carefully.");
    return;
  }
  let nearest = null;
  let nearestDistance = Infinity;
  hideSpots.forEach(function (spot) {
    const d = distance(player, spot);
    if (d < nearestDistance) { nearestDistance = d; nearest = spot; }
  });
  if (!nearest || nearestDistance > 34) {
    setMessage("Find a marked locker or wardrobe first.");
    return;
  }
  if (distance(player, monster) < 150) {
    setMessage("Too close! The monster saw you. Find another hiding moment.");
    return;
  }
  lastSeenPlayer = { x: player.x, y: player.y };
  hiddenState = true;
  setMessage("Hidden. Stay quiet. Press F to leave.");
}

function throwDistraction() {
  if (hiddenState) { setMessage("Leave your hiding place before throwing an object."); return; }
  if (distractionCharges <= 0) { setMessage("No distractions left on this floor."); return; }
  let tx = player.x + facing.x * TILE * 4;
  let ty = player.y + facing.y * TILE * 4;
  for (let i = 4; i >= 1; i--) {
    const x = player.x + facing.x * TILE * i;
    const y = player.y + facing.y * TILE * i;
    if (!isWall(x, y)) { tx = x; ty = y; break; }
  }
  noiseTarget = { x: tx, y: ty };
  noiseTimer = 4.5;
  distractionCharges--;
  const distractionStatusEl = document.getElementById("distractionStatus");
  if (distractionStatusEl) distractionStatusEl.textContent = String(distractionCharges);
  beep(980, 0.12, "triangle", 0.18);
  setMessage("Distraction thrown. The monster is investigating the sound. " + distractionCharges + " left.");
}

function toggleMute() {
  muted = !muted;
  if (audioCtx && masterGain) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 1, audioCtx.currentTime, 0.04);
  }
  muteBtn.textContent = "Sound: " + (muted ? "off" : "on");
  muteBtn.blur();
}
muteBtn.addEventListener("click", toggleMute);
document.addEventListener("visibilitychange", function () {
  if (document.hidden && state === "playing") paused = true; // auto-pause
});

// On-screen buttons for phones
// Dedicated mobile buttons for hiding and distractions (F and G equivalents).
const touchHideBtn = document.getElementById("touchHide");
const touchDistractBtn = document.getElementById("touchDistract");
[touchHideBtn, touchDistractBtn].forEach(function (button) {
  button.addEventListener("pointerdown", function (event) {
    event.preventDefault();
    if (state !== "playing" || paused) return;
    if (button === touchHideBtn) toggleHiding();
    else throwDistraction();
  });
});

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
  if (!e.repeat && state === "playing" && k === "f") toggleHiding();
  if (!e.repeat && state === "playing" && k === "g") throwDistraction();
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

document.getElementById("submitCodeBtn").addEventListener("click", submitExitCode);
document.getElementById("closePuzzleBtn").addEventListener("click", closePuzzlePanel);
codeInput.addEventListener("keydown", function (event) { if (event.key === "Enter") submitExitCode(); });

// ---------- 12. START ----------
showBest();
requestAnimationFrame(function (time) {
  lastTime = time;
  loop(time);
});