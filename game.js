/* ==========================================================================
   BLIND PUPPY AI: SENSORY & REINFORCEMENT LEARNING LAB
   Vanilla HTML5 Canvas + Tabular Q-Learning + Spatial Memory + Web Audio API
   ========================================================================== */

(() => {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. CONSTANTS & CONFIGURATION
  // --------------------------------------------------------------------------
  const GRID_SIZE = 20;
  const NUM_STATES = GRID_SIZE * GRID_SIZE;

  const TILE = {
    FLOOR: 0,
    WALL: 1,
    HOLE: 2,
  };

  const MEMORY = {
    UNKNOWN: 0,
    SAFE: 1,
    WALL: 2,
    HOLE: 3,
    GOAL: 4,
  };

  // Actions: 0 = Up, 1 = Right, 2 = Down, 3 = Left
  const DIRS = [
    { dx: 0, dy: -1, name: "Up", arrow: "↑" },
    { dx: 1, dy: 0, name: "Right", arrow: "→" },
    { dx: 0, dy: 1, name: "Down", arrow: "↓" },
    { dx: -1, dy: 0, name: "Left", arrow: "←" },
  ];

  const SPEED_MODES = [
    { label: "1x", stepMs: 185, warpSteps: 0 },
    { label: "2x", stepMs: 95, warpSteps: 0 },
    { label: "5x", stepMs: 42, warpSteps: 0 },
    { label: "10x", stepMs: 18, warpSteps: 0 },
    { label: "MAX (Warp)", stepMs: 0, warpSteps: 85 },
  ];

  const BUBBLES = {
    explore: ["*sniff sniff*", "Where am I?", "Tap tap...", "Smells tasty!"],
    boop: ["BOOP!", "Oof, wall!", "Noted!", "*bonk*"],
    dodgeHole: ["NOPE!", "Scary hole!", "Dodged it!", "Not today!"],
    fall: ["WHOAAA!", "*splat*", "YIKES!!"],
    confident: ["I GOT THIS!", "BIG BRAIN!", "ZOOMIES!!", "Easy treat!"],
    squirrel: ["SQUIRREL?!", "GET IT!!", "OOOH FLUFFY!"],
    moved: ["HEY! WHO MOVED THIS?!", "WAIT A SEC?!", "NEW WALL?!"],
  };

  // --------------------------------------------------------------------------
  // 2. PROCEDURAL WEB AUDIO SYNTHESIZER (NO EXTERNAL ASSETS)
  // --------------------------------------------------------------------------
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastSfxTime = 0;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
    }

    canPlay(minGapMs = 35) {
      if (!this.enabled) return false;
      this.unlock();
      if (!this.ctx || this.ctx.state !== "running") return false;
      const now = performance.now();
      if (now - this.lastSfxTime < minGapMs) return false;
      this.lastSfxTime = now;
      return true;
    }

    playBoop() {
      if (!this.canPlay(55)) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(58, t + 0.13);

      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    playBark() {
      if (!this.canPlay(90)) return;
      const t = this.ctx.currentTime;
      // Double cheerful puppy yip
      [0, 0.09].forEach((offset, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        const base = idx === 0 ? 440 : 520;
        osc.frequency.setValueAtTime(base, t + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 1.75, t + offset + 0.045);
        osc.frequency.exponentialRampToValueAtTime(base * 0.95, t + offset + 0.08);

        gain.gain.setValueAtTime(0.16, t + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.085);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t + offset);
        osc.stop(t + offset + 0.09);
      });
    }

    playFall() {
      if (!this.canPlay(120)) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(740, t);
      osc.frequency.exponentialRampToValueAtTime(105, t + 0.36);

      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.39);
    }

    playGoal(isZoomies = false) {
      if (!this.canPlay(110)) return;
      const t = this.ctx.currentTime;
      const notes = isZoomies
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = isZoomies ? "triangle" : "sine";
        const start = t + i * 0.055;
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.16, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(start);
        osc.stop(start + 0.19);
      });
    }

    playSquirrel() {
      if (!this.canPlay(80)) return;
      const t = this.ctx.currentTime;
      [0, 0.05, 0.1, 0.15].forEach((off, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(900 + (idx % 2) * 320, t + off);
        gain.gain.setValueAtTime(0.06, t + off);
        gain.gain.exponentialRampToValueAtTime(0.001, t + off + 0.04);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t + off);
        osc.stop(t + off + 0.045);
      });
    }

    playEarthquake() {
      if (!this.canPlay(120)) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(92, t);
      osc.frequency.linearRampToValueAtTime(44, t + 0.32);

      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.35);
    }
  }

  // --------------------------------------------------------------------------
  // 3. GAME & REINFORCEMENT LEARNING STATE
  // --------------------------------------------------------------------------
  const sfx = new SoundFX();

  const state = {
    // Reality Map
    grid: create2DArray(GRID_SIZE, TILE.FLOOR),
    startPos: { x: 2, y: 10 },
    goalPos: { x: 17, y: 10 },

    // Editor
    activeTool: "wall",
    isPointerDown: false,

    // Playback & Timing
    isRunning: true,
    speedIndex: 0, // 0 = 1x
    lastStepTime: 0,
    pauseUntil: 0, // brief pause for fall/celebration animations

    // Puppy Physical & Visual State
    puppy: {
      x: 2,
      y: 10,
      renderX: 2,
      renderY: 10,
      prevX: 2,
      prevY: 10,
      moveProgress: 1,
      facing: 1, // 0:Up, 1:Right, 2:Down, 3:Left
      bumpOffsetX: 0,
      bumpOffsetY: 0,
      fallAnim: 0, // >0 while spinning into a hole
      fallTargetX: 0,
      fallTargetY: 0,
      celebrateAnim: 0,
      stepsSinceBark: 0,
    },

    // Q-Learning & Spatial Memory
    rl: {
      alpha: 0.35,
      gamma: 0.96,
      epsilon: 0.90,
      autoDecay: true,
      scentStrength: 0.28,
      qTable: new Float64Array(NUM_STATES * 4),
      memory: create2DArray(GRID_SIZE, MEMORY.UNKNOWN),
      bumpedEdges: new Uint8Array(NUM_STATES * 4),
      visits: new Uint32Array(NUM_STATES),
      episodeVisits: new Uint16Array(NUM_STATES),
      episodeTrace: [], // [{ state, action }] for eligibility backup
    },

    // Telemetry
    stats: {
      episode: 1,
      wallBoops: 0,
      holesDiscovered: 0,
      currentSteps: 0,
      bestSteps: null,
      cleanStreak: 0,
      episodeHadIncident: false,
      confidence: 0,
      zoomies: false,
      greedyPath: [],
    },

    // Overlays & Inspector
    showHeatmap: false,
    inspectedTile: null, // { x, y }

    // Sensory & Chaos FX
    thoughtBubble: {
      text: "*sniff sniff*",
      expiresAt: performance.now() + 2200,
      mood: "normal",
    },
    barkPulses: [], // [{ x, y, startTime, duration }]
    sonarEchoes: new Map(), // key "x,y" -> expiresAt timestamp
    aromaParticles: [],
    trailParticles: [],
    confetti: [],
    squirrel: null, // { x, y, renderX, renderY, expiresAt, nextHopAt }
    screenShake: 0,
  };

  function create2DArray(size, fillVal) {
    return Array.from({ length: size }, () => new Array(size).fill(fillVal));
  }

  function stateIdx(x, y) {
    return y * GRID_SIZE + x;
  }

  function inBounds(x, y) {
    return x >= 0 && x < GRID_SIZE && y >= 0 && y < GRID_SIZE;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // --------------------------------------------------------------------------
  // 4. MAP PRESETS & BFS SOLVABILITY CHECK
  // --------------------------------------------------------------------------
  function hasSafePath(grid, start, goal) {
    const visited = create2DArray(GRID_SIZE, false);
    const queue = [{ x: start.x, y: start.y }];
    visited[start.y][start.x] = true;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === goal.x && cur.y === goal.y) return true;
      for (const d of DIRS) {
        const nx = cur.x + d.dx;
        const ny = cur.y + d.dy;
        if (
          inBounds(nx, ny) &&
          !visited[ny][nx] &&
          grid[ny][nx] === TILE.FLOOR
        ) {
          visited[ny][nx] = true;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return false;
  }

  function loadGauntletPreset() {
    const g = create2DArray(GRID_SIZE, TILE.FLOOR);
    state.startPos = { x: 2, y: 10 };
    state.goalPos = { x: 17, y: 9 };

    // Outer decorative pillars & S-curve gauntlet walls
    // Wall barrier 1 (x = 6) with upper and lower gaps
    for (let y = 2; y <= 15; y++) {
      if (y !== 4 && y !== 5 && y !== 14) g[y][6] = TILE.WALL;
    }

    // Tempting center shortcut blocked by pitfalls + wall pocket
    g[10][4] = TILE.HOLE;
    g[9][8] = TILE.HOLE;
    g[10][8] = TILE.HOLE;

    // Wall barrier 2 (x = 11) forcing weave through middle/bottom or top arch
    for (let y = 0; y <= 17; y++) {
      if (y !== 8 && y !== 9 && y !== 16 && y !== 17) g[y][11] = TILE.WALL;
    }

    // Pitfall hazards guarding careless turns
    g[3][9] = TILE.HOLE;
    g[6][9] = TILE.HOLE;
    g[12][9] = TILE.HOLE;
    g[15][13] = TILE.HOLE;
    g[7][14] = TILE.HOLE;

    // Final chicane wall (x = 15) before the Golden Bone
    for (let y = 3; y <= 16; y++) {
      if (y !== 6 && y !== 7 && y !== 13 && y !== 14) g[y][15] = TILE.WALL;
    }

    // Extra tactical alcoves
    g[4][13] = TILE.WALL;
    g[5][13] = TILE.WALL;
    g[11][13] = TILE.WALL;
    g[9][16] = TILE.HOLE; // Watch out right in front of the treat!
    g[11][17] = TILE.HOLE;

    g[state.startPos.y][state.startPos.x] = TILE.FLOOR;
    g[state.goalPos.y][state.goalPos.x] = TILE.FLOOR;

    state.grid = g;
    wipeBrainMemory();
    setBubble("*sniff sniff*", "normal", 2200);
  }

  function generateRandomMaze() {
    let attempts = 0;
    while (attempts < 60) {
      attempts++;
      const g = create2DArray(GRID_SIZE, TILE.FLOOR);
      const start = { x: 1 + Math.floor(Math.random() * 2), y: 2 + Math.floor(Math.random() * 16) };
      const goal = { x: 17 + Math.floor(Math.random() * 2), y: 2 + Math.floor(Math.random() * 16) };

      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
          // Keep immediate spawn neighbors mostly clear
          if (Math.abs(x - start.x) + Math.abs(y - start.y) <= 1) continue;

          const r = Math.random();
          if (r < 0.23) {
            g[y][x] = TILE.WALL;
          } else if (r < 0.30) {
            g[y][x] = TILE.HOLE;
          }
        }
      }

      if (hasSafePath(g, start, goal)) {
        state.grid = g;
        state.startPos = start;
        state.goalPos = goal;
        wipeBrainMemory();
        setBubble("New maze?! *sniff*", "normal", 2000);
        return;
      }
    }
  }

  function clearMap() {
    state.grid = create2DArray(GRID_SIZE, TILE.FLOOR);
    respawnPuppyAtStart(false);
    recomputeConfidence();
    updateHUD();
  }

  // --------------------------------------------------------------------------
  // 5. Q-LEARNING & SPATIAL MEMORY ENGINE
  // --------------------------------------------------------------------------
  function wipeBrainMemory() {
    state.rl.qTable.fill(0);
    state.rl.memory = create2DArray(GRID_SIZE, MEMORY.UNKNOWN);
    state.rl.bumpedEdges.fill(0);
    state.rl.visits.fill(0);
    state.rl.episodeVisits.fill(0);
    state.rl.episodeTrace = [];

    if (state.rl.autoDecay) {
      state.rl.epsilon = 0.90;
      syncTuningSliders();
    }

    state.stats.episode = 1;
    state.stats.wallBoops = 0;
    state.stats.holesDiscovered = 0;
    state.stats.currentSteps = 0;
    state.stats.bestSteps = null;
    state.stats.cleanStreak = 0;
    state.stats.episodeHadIncident = false;
    state.stats.confidence = 0;
    state.stats.zoomies = false;
    state.stats.greedyPath = [];

    state.sonarEchoes.clear();
    state.barkPulses = [];
    state.squirrel = null;
    state.confetti = [];

    respawnPuppyAtStart(false);
    // Mark start tile as SAFE in puppy's memory
    state.rl.memory[state.startPos.y][state.startPos.x] = MEMORY.SAFE;
    state.rl.visits[stateIdx(state.startPos.x, state.startPos.y)] = 1;

    setBubble("Where am I?", "normal", 2200);
    updateHUD();
  }

  function respawnPuppyAtStart(incrementEpisode = true) {
    if (incrementEpisode) {
      state.stats.episode++;
    }
    state.stats.currentSteps = 0;
    state.stats.episodeHadIncident = false;
    state.rl.episodeVisits.fill(0);
    state.rl.episodeTrace = [];

    state.puppy.x = state.startPos.x;
    state.puppy.y = state.startPos.y;
    state.puppy.prevX = state.startPos.x;
    state.puppy.prevY = state.startPos.y;
    state.puppy.renderX = state.startPos.x;
    state.puppy.renderY = state.startPos.y;
    state.puppy.moveProgress = 1;
    state.puppy.fallAnim = 0;
    state.puppy.celebrateAnim = 0;
    state.puppy.bumpOffsetX = 0;
    state.puppy.bumpOffsetY = 0;

    const s0 = stateIdx(state.startPos.x, state.startPos.y);
    state.rl.memory[state.startPos.y][state.startPos.x] = MEMORY.SAFE;
    state.rl.visits[s0]++;
    state.rl.episodeVisits[s0] = 1;
  }

  function setBubble(text, mood = "normal", durationMs = 1300) {
    state.thoughtBubble = {
      text,
      mood,
      expiresAt: performance.now() + durationMs,
    };
  }

  function triggerBarkSonar(playSound = true) {
    const px = state.puppy.x;
    const py = state.puppy.y;
    const now = performance.now();

    state.barkPulses.push({
      x: px + 0.5,
      y: py + 0.5,
      startTime: now,
      duration: 950,
    });

    // Light up walls within 3-tile radius on Brain canvas for 1.2s
    // Also notice if a previously remembered wall was cleared!
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 10) continue; // ~3.16 Euclidean radius
        const tx = px + dx;
        const ty = py + dy;
        if (!inBounds(tx, ty)) continue;

        if (state.grid[ty][tx] === TILE.WALL) {
          state.sonarEchoes.set(`${tx},${ty}`, now + 1200);
        } else if (state.rl.memory[ty][tx] === MEMORY.WALL) {
          // Dynamic adaptation via sonar: an old wall disappeared!
          state.rl.memory[ty][tx] = MEMORY.UNKNOWN;
        }
      }
    }

    if (playSound && state.speedIndex < 3) {
      sfx.playBark();
    }
  }

  function maxQAt(sIdx) {
    const base = sIdx * 4;
    let best = -Infinity;
    for (let a = 0; a < 4; a++) {
      const v = state.rl.qTable[base + a];
      if (v > best) best = v;
    }
    return best;
  }

  function chooseAction(px, py) {
    const sIdx = stateIdx(px, py);
    const base = sIdx * 4;

    // 1. SQUIRREL DISTRACTION CHAOS OVERRIDE!
    if (state.squirrel && performance.now() < state.squirrel.expiresAt) {
      let bestDir = 0;
      let bestScore = -Infinity;
      for (let a = 0; a < 4; a++) {
        const nx = px + DIRS[a].dx;
        const ny = py + DIRS[a].dy;
        if (!inBounds(nx, ny)) continue;
        const mem = state.rl.memory[ny][nx];
        // Frantically chase squirrel, only avoiding remembered deadly holes
        if (mem === MEMORY.HOLE) continue;
        const dist =
          Math.abs(nx - state.squirrel.x) + Math.abs(ny - state.squirrel.y);
        const jitter = Math.random() * 0.85;
        const score = -dist + jitter - (mem === MEMORY.WALL ? 2.5 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestDir = a;
        }
      }
      return bestDir;
    }

    // Check if adjacent to any remembered hole (for expressive "NOPE!" bubble)
    let nearKnownHole = false;
    for (let a = 0; a < 4; a++) {
      const nx = px + DIRS[a].dx;
      const ny = py + DIRS[a].dy;
      if (inBounds(nx, ny) && state.rl.memory[ny][nx] === MEMORY.HOLE) {
        nearKnownHole = true;
      }
    }

    const curGoalDist = Math.hypot(
      state.goalPos.x - px,
      state.goalPos.y - py
    );

    // 2. EPSILON-GREEDY EXPLORATION (WITH SPATIAL MEMORY & SCENT GRADIENT)
    if (Math.random() < state.rl.epsilon) {
      const weights = new Float64Array(4);
      let sumW = 0;

      for (let a = 0; a < 4; a++) {
        const nx = px + DIRS[a].dx;
        const ny = py + DIRS[a].dy;

        // Avoid known outer boundary edge boops
        if (!inBounds(nx, ny)) {
          weights[a] = state.rl.bumpedEdges[base + a] ? 0.02 : 0.45;
          sumW += weights[a];
          continue;
        }

        const mem = state.rl.memory[ny][nx];
        let w = 1.0;

        if (mem === MEMORY.HOLE) {
          w = 0.004; // Puppy remembers holes are terrifying!
        } else if (mem === MEMORY.WALL || state.rl.bumpedEdges[base + a]) {
          w = 0.025; // Tiny chance to re-probe in case wall moved
        } else if (mem === MEMORY.GOAL) {
          w = 8.0;
        } else if (mem === MEMORY.UNKNOWN) {
          w = 2.4; // Curiosity pull toward unvisited fog!
        } else {
          // Known safe tile: prefer less-visited tiles in current episode
          const epVis = state.rl.episodeVisits[stateIdx(nx, ny)];
          w = 1.1 / (1 + epVis * 0.75);
        }

        // Nose Scent Heuristic: gentle bias when stepping closer to treat aroma
        if (w > 0.1 && state.rl.scentStrength > 0) {
          const nextDist = Math.hypot(
            state.goalPos.x - nx,
            state.goalPos.y - ny
          );
          if (nextDist < curGoalDist) {
            w *= 1 + state.rl.scentStrength * 1.45;
          }
        }

        weights[a] = w;
        sumW += w;
      }

      let pick = Math.random() * sumW;
      let chosen = 0;
      for (let a = 0; a < 4; a++) {
        pick -= weights[a];
        if (pick <= 0) {
          chosen = a;
          break;
        }
      }

      if (nearKnownHole && Math.random() < 0.35 && state.speedIndex <= 1) {
        const tx = px + DIRS[chosen].dx;
        const ty = py + DIRS[chosen].dy;
        if (!inBounds(tx, ty) || state.rl.memory[ty][tx] !== MEMORY.HOLE) {
          setBubble(pickRandom(BUBBLES.dodgeHole), "warn", 950);
        }
      }
      return chosen;
    }

    // 3. GREEDY Q-POLICY EXPLOITATION
    let bestVal = -Infinity;
    let candidates = [];
    for (let a = 0; a < 4; a++) {
      let q = state.rl.qTable[base + a];
      const nx = px + DIRS[a].dx;
      const ny = py + DIRS[a].dy;
      // Slight tie-breaker / anti-loop nudge during exploitation
      if (inBounds(nx, ny)) {
        const epVis = state.rl.episodeVisits[stateIdx(nx, ny)];
        q -= epVis * 0.35;
      }
      if (q > bestVal + 1e-6) {
        bestVal = q;
        candidates = [a];
      } else if (Math.abs(q - bestVal) <= 1e-6) {
        candidates.push(a);
      }
    }

    const chosen = pickRandom(candidates);
    if (nearKnownHole && Math.random() < 0.25 && state.speedIndex <= 1) {
      const tx = px + DIRS[chosen].dx;
      const ty = py + DIRS[chosen].dy;
      if (inBounds(tx, ty) && state.rl.memory[ty][tx] !== MEMORY.HOLE) {
        setBubble(pickRandom(BUBBLES.dodgeHole), "warn", 900);
      }
    }
    return chosen;
  }

  function penalizeIncomingQ(tx, ty, penaltyValue) {
    for (let d = 0; d < 4; d++) {
      const sx = tx - DIRS[d].dx;
      const sy = ty - DIRS[d].dy;
      if (inBounds(sx, sy)) {
        const idx = stateIdx(sx, sy) * 4 + d;
        state.rl.qTable[idx] = Math.min(state.rl.qTable[idx], penaltyValue);
      }
    }
  }

  function stepSimulation(isWarp = false) {
    const now = performance.now();

    // Expire squirrel if 5s elapsed
    if (state.squirrel && now >= state.squirrel.expiresAt) {
      state.squirrel = null;
      if (!isWarp) setBubble("Wait... back to treat!", "normal", 1100);
    }

    const px = state.puppy.x;
    const py = state.puppy.y;
    const s = stateIdx(px, py);
    const action = chooseAction(px, py);
    const dir = DIRS[action];
    const nx = px + dir.dx;
    const ny = py + dir.dy;

    state.puppy.facing = action;
    state.stats.currentSteps++;
    state.puppy.stepsSinceBark++;

    const { alpha, gamma } = state.rl;
    const qIdx = s * 4 + action;

    // ----------------------------------------------------------------------
    // CASE A: BUMPED INTO WALL OR ARENA BORDER (-15)
    // ----------------------------------------------------------------------
    if (!inBounds(nx, ny) || state.grid[ny][nx] === TILE.WALL) {
      let wasRememberedSafe = false;
      if (inBounds(nx, ny)) {
        const prevMem = state.rl.memory[ny][nx];
        if (prevMem === MEMORY.SAFE || prevMem === MEMORY.GOAL) {
          wasRememberedSafe = true;
        }
        state.rl.memory[ny][nx] = MEMORY.WALL;
        penalizeIncomingQ(nx, ny, -15);
      }
      state.rl.bumpedEdges[qIdx] = 1;

      const reward = -15;
      const maxNext = maxQAt(s);
      const tdTarget = reward + gamma * maxNext;
      state.rl.qTable[qIdx] += alpha * (tdTarget - state.rl.qTable[qIdx]);
      // Ensure Q-value immediately reflects blocked action for dynamic adaptation
      if (state.rl.qTable[qIdx] > -8) state.rl.qTable[qIdx] = -12;

      state.stats.wallBoops++;
      state.stats.episodeHadIncident = true;
      state.stats.cleanStreak = 0;
      state.stats.zoomies = false;

      if (!isWarp) {
        state.puppy.bumpOffsetX = dir.dx * 0.28;
        state.puppy.bumpOffsetY = dir.dy * 0.28;
        state.screenShake = Math.max(state.screenShake, 5);
        sfx.playBoop();
        if (wasRememberedSafe) {
          setBubble(pickRandom(BUBBLES.moved), "alert", 1500);
        } else {
          setBubble(pickRandom(BUBBLES.boop), "warn", 950);
        }
      }

      recomputeConfidence();
      return;
    }

    // ----------------------------------------------------------------------
    // CASE B: FELL INTO A PITFALL HOLE (-80, Episode Reset)
    // ----------------------------------------------------------------------
    if (state.grid[ny][nx] === TILE.HOLE) {
      const prevMem = state.rl.memory[ny][nx];
      const wasRememberedSafe =
        prevMem === MEMORY.SAFE || prevMem === MEMORY.GOAL;

      if (prevMem !== MEMORY.HOLE) {
        state.stats.holesDiscovered++;
      }
      state.rl.memory[ny][nx] = MEMORY.HOLE;

      const reward = -80;
      state.rl.qTable[qIdx] += alpha * (reward - state.rl.qTable[qIdx]);
      penalizeIncomingQ(nx, ny, -65);

      state.stats.episodeHadIncident = true;
      state.stats.cleanStreak = 0;
      state.stats.zoomies = false;

      if (!isWarp && state.speedIndex <= 2) {
        state.puppy.fallAnim = 1.0;
        state.puppy.fallTargetX = nx;
        state.puppy.fallTargetY = ny;
        state.pauseUntil = now + (state.speedIndex === 0 ? 430 : 210);
        sfx.playFall();
        setBubble(
          wasRememberedSafe ? pickRandom(BUBBLES.moved) : pickRandom(BUBBLES.fall),
          "danger",
          1100
        );
      } else {
        respawnPuppyAtStart(true);
      }

      recomputeConfidence();
      return;
    }

    // ----------------------------------------------------------------------
    // CASE C & D: MOVED ONTO SAFE FLOOR OR GOAL TREAT
    // ----------------------------------------------------------------------
    state.puppy.prevX = px;
    state.puppy.prevY = py;
    state.puppy.x = nx;
    state.puppy.y = ny;
    state.puppy.moveProgress = isWarp ? 1 : 0;

    // Clear stale bumped edge if an obstacle was erased here
    state.rl.bumpedEdges[qIdx] = 0;

    const nextS = stateIdx(nx, ny);
    const isFirstEverVisit = state.rl.visits[nextS] === 0;
    state.rl.visits[nextS]++;
    state.rl.episodeVisits[nextS]++;

    state.rl.episodeTrace.push({ state: s, action });

    // Check if puppy caught the Squirrel!
    if (
      state.squirrel &&
      nx === state.squirrel.x &&
      ny === state.squirrel.y
    ) {
      state.squirrel = null;
      if (!isWarp) {
        setBubble("GOTCHA!! *woof*", "happy", 1200);
        triggerBarkSonar(true);
      }
    }

    // CASE C: REACHED THE GOLDEN BONE GOAL (+100)
    if (nx === state.goalPos.x && ny === state.goalPos.y) {
      state.rl.memory[ny][nx] = MEMORY.GOAL;
      const reward = 100;
      state.rl.qTable[qIdx] += alpha * (reward - state.rl.qTable[qIdx]);

      // Eligibility trace backup along this episode's path for crisp value propagation
      backupEpisodeTrace(reward);

      if (
        state.stats.bestSteps === null ||
        state.stats.currentSteps < state.stats.bestSteps
      ) {
        state.stats.bestSteps = state.stats.currentSteps;
      }

      if (!state.stats.episodeHadIncident) {
        state.stats.cleanStreak++;
      } else {
        state.stats.cleanStreak = 1;
      }

      if (state.rl.autoDecay) {
        state.rl.epsilon = Math.max(0.05, state.rl.epsilon * 0.76);
        syncTuningSliders();
      }

      recomputeConfidence();

      const wasZoomies = state.stats.zoomies;
      if (state.stats.cleanStreak >= 3 || state.stats.confidence >= 90) {
        state.stats.zoomies = true;
      }

      if (!isWarp) {
        if (state.stats.zoomies) {
          spawnConfettiBurst(nx + 0.5, ny + 0.5, 38);
          setBubble("ZOOMIES!! ⭐", "zoomies", 1400);
        } else {
          spawnConfettiBurst(nx + 0.5, ny + 0.5, 16);
          setBubble("YUM!! GOLDEN BONE!", "happy", 1200);
        }
        if (state.speedIndex <= 2 || (!wasZoomies && state.stats.zoomies)) {
          sfx.playGoal(state.stats.zoomies);
        }
      }

      if (!isWarp && state.speedIndex <= 1) {
        state.puppy.celebrateAnim = 1.0;
        state.pauseUntil = now + 300;
      } else {
        respawnPuppyAtStart(true);
      }
      return;
    }

    // CASE D: REGULAR SAFE FLOOR TILE (+2 unvisited curiosity, -0.5 visited step)
    const prevMem = state.rl.memory[ny][nx];
    if (prevMem === MEMORY.GOAL) {
      // User moved the treat away from this tile! Overwrite & decay stale high Q
      state.rl.memory[ny][nx] = MEMORY.SAFE;
      state.rl.qTable[qIdx] *= 0.2;
    } else {
      state.rl.memory[ny][nx] = MEMORY.SAFE;
    }

    const loopPenalty =
      state.rl.episodeVisits[nextS] > 2
        ? Math.min(2.5, (state.rl.episodeVisits[nextS] - 2) * 0.35)
        : 0;
    const reward = (isFirstEverVisit ? 2.0 : -0.5) - loopPenalty;

    const maxNext = maxQAt(nextS);
    const tdTarget = reward + gamma * maxNext;
    state.rl.qTable[qIdx] += alpha * (tdTarget - state.rl.qTable[qIdx]);

    // Periodic Bark Sonar Pulse every 8 steps
    if (state.puppy.stepsSinceBark >= 8) {
      state.puppy.stepsSinceBark = 0;
      if (!isWarp) {
        triggerBarkSonar(state.speedIndex <= 1);
      }
    }

    // Expressive thought bubbles while exploring or cruising
    if (!isWarp && now > state.thoughtBubble.expiresAt) {
      if (state.squirrel) {
        setBubble(pickRandom(BUBBLES.squirrel), "alert", 900);
      } else if (state.stats.zoomies || state.stats.confidence >= 85) {
        setBubble(pickRandom(BUBBLES.confident), "zoomies", 1300);
      } else if (isFirstEverVisit && Math.random() < 0.45) {
        setBubble(pickRandom(BUBBLES.explore), "normal", 1100);
      }
    }

    // Zoomies trail particles!
    if (!isWarp && state.stats.zoomies) {
      spawnZoomiesTrail(px + 0.5, py + 0.5);
    }

    // Episode watchdog in case puppy gets boxed in completely
    if (state.stats.currentSteps >= 260) {
      respawnPuppyAtStart(true);
      if (!isWarp) setBubble("Lost scent... retrying!", "warn", 1100);
    }

    if (state.stats.currentSteps % 4 === 0) {
      recomputeConfidence();
    }
  }

  // Backward episodic Q-trace backup along de-looped trajectory
  function backupEpisodeTrace(goalReward = 100) {
    const trace = state.rl.episodeTrace;
    if (trace.length < 2) return;

    // De-loop trace so cycles don't inflate values
    const clean = [];
    const seenIndex = new Map();
    for (const step of trace) {
      if (seenIndex.has(step.state)) {
        const cutIdx = seenIndex.get(step.state);
        while (clean.length > cutIdx) {
          const removed = clean.pop();
          seenIndex.delete(removed.state);
        }
      }
      seenIndex.set(step.state, clean.length);
      clean.push(step);
    }

    const { alpha, gamma } = state.rl;
    let runningReturn = goalReward;
    // Propagate discounted return backward from penultimate step to start
    for (let i = clean.length - 2; i >= 0; i--) {
      const cur = clean[i];
      const nxt = clean[i + 1];
      runningReturn = -0.5 + gamma * Math.max(runningReturn, maxQAt(nxt.state));
      const qIdx = cur.state * 4 + cur.action;
      state.rl.qTable[qIdx] += alpha * (runningReturn - state.rl.qTable[qIdx]);
    }
  }

  // Compute AI Brainpower / Confidence (0% -> 100%) & trace greedy route
  function recomputeConfidence() {
    const path = [];
    const visited = new Set();
    let cx = state.startPos.x;
    let cy = state.startPos.y;
    let reachedGoal = false;
    let hitKnownHazardOrRealityObstacle = false;
    let positiveQCount = 0;

    for (let step = 0; step < 90; step++) {
      const s = stateIdx(cx, cy);
      if (visited.has(s)) break;
      visited.add(s);
      path.push({ x: cx, y: cy });

      if (cx === state.goalPos.x && cy === state.goalPos.y) {
        reachedGoal = true;
        break;
      }

      // Greedy action at (cx, cy)
      const base = s * 4;
      let bestA = -1;
      let bestQ = -Infinity;
      for (let a = 0; a < 4; a++) {
        const q = state.rl.qTable[base + a];
        if (q > bestQ) {
          bestQ = q;
          bestA = a;
        }
      }
      if (bestA === -1 || bestQ <= 0.01) {
        // Still unlearned along greedy chain
        if (bestQ <= -5) hitKnownHazardOrRealityObstacle = true;
        break;
      }
      positiveQCount++;

      const nx = cx + DIRS[bestA].dx;
      const ny = cy + DIRS[bestA].dy;
      if (
        !inBounds(nx, ny) ||
        state.rl.memory[ny][nx] === MEMORY.WALL ||
        state.rl.memory[ny][nx] === MEMORY.HOLE
      ) {
        hitKnownHazardOrRealityObstacle = true;
        break;
      }
      cx = nx;
      cy = ny;
    }

    state.stats.greedyPath = reachedGoal ? path : [];

    // Count discovered tiles for baseline exploration score (0..28%)
    let knownCount = 0;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (state.rl.memory[y][x] !== MEMORY.UNKNOWN) knownCount++;
      }
    }
    const exploreScore = Math.min(28, (knownCount / 95) * 28);

    let conf = exploreScore;
    if (reachedGoal && !hitKnownHazardOrRealityObstacle) {
      const epsMaturity = (0.90 - state.rl.epsilon) / 0.85; // 0 -> 1
      const streakBonus = Math.min(26, state.stats.cleanStreak * 9);
      conf = 48 + epsMaturity * 28 + streakBonus;
    } else if (positiveQCount > 0) {
      conf = Math.max(conf, Math.min(46, exploreScore + positiveQCount * 1.4));
    }

    state.stats.confidence = Math.max(0, Math.min(100, Math.round(conf)));
    if (state.stats.confidence < 75 && state.stats.cleanStreak < 3) {
      state.stats.zoomies = false;
    }
  }

  // --------------------------------------------------------------------------
  // 6. PLAYER CHAOS ACTIONS (SQUIRREL & EARTHQUAKE)
  // --------------------------------------------------------------------------
  function dropSquirrel() {
    const candidates = [];
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (
          state.grid[y][x] === TILE.FLOOR &&
          !(x === state.puppy.x && y === state.puppy.y) &&
          !(x === state.goalPos.x && y === state.goalPos.y)
        ) {
          const dist = Math.abs(x - state.puppy.x) + Math.abs(y - state.puppy.y);
          if (dist >= 3 && dist <= 11) {
            candidates.push({ x, y });
          }
        }
      }
    }
    if (candidates.length === 0) return;

    const spot = pickRandom(candidates);
    const now = performance.now();
    state.squirrel = {
      x: spot.x,
      y: spot.y,
      renderX: spot.x,
      renderY: spot.y,
      expiresAt: now + 5000,
      nextHopAt: now + 550,
    };

    sfx.playSquirrel();
    setBubble("SQUIRREL?!", "alert", 1800);
  }

  function triggerEarthquake() {
    const walls = [];
    const safeVisited = [];
    const safeOther = [];

    // Prefer placing at least 1-2 shifted walls onto the puppy's learned path!
    const greedySet = new Set(
      state.stats.greedyPath.map((p) => `${p.x},${p.y}`)
    );

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (
          (x === state.startPos.x && y === state.startPos.y) ||
          (x === state.goalPos.x && y === state.goalPos.y) ||
          (x === state.puppy.x && y === state.puppy.y)
        ) {
          continue;
        }
        if (state.grid[y][x] === TILE.WALL) {
          walls.push({ x, y });
        } else if (state.grid[y][x] === TILE.FLOOR) {
          if (greedySet.has(`${x},${y}`) || state.rl.memory[y][x] === MEMORY.SAFE) {
            safeVisited.push({ x, y });
          } else {
            safeOther.push({ x, y });
          }
        }
      }
    }

    const moveCount = Math.min(3, walls.length, safeVisited.length + safeOther.length);
    if (moveCount === 0) return;

    let moved = 0;
    for (let attempt = 0; attempt < 25 && moved < moveCount; attempt++) {
      const wIdx = Math.floor(Math.random() * walls.length);
      const wall = walls[wIdx];

      const pool =
        safeVisited.length > 0 && Math.random() < 0.75 ? safeVisited : safeOther;
      if (pool.length === 0) continue;
      const tIdx = Math.floor(Math.random() * pool.length);
      const target = pool[tIdx];

      // Tentatively swap
      state.grid[wall.y][wall.x] = TILE.FLOOR;
      state.grid[target.y][target.x] = TILE.WALL;

      if (hasSafePath(state.grid, state.startPos, state.goalPos)) {
        walls.splice(wIdx, 1);
        pool.splice(tIdx, 1);
        moved++;
        spawnZoomiesTrail(target.x + 0.5, target.y + 0.5);
      } else {
        // Revert if it completely seals off the goal
        state.grid[wall.y][wall.x] = TILE.WALL;
        state.grid[target.y][target.x] = TILE.FLOOR;
      }
    }

    state.screenShake = 11;
    sfx.playEarthquake();
    setBubble("RUMBLE?! What was that?!", "alert", 1700);
  }

  // --------------------------------------------------------------------------
  // 7. PARTICLES & VISUAL FX HELPERS
  // --------------------------------------------------------------------------
  function updateParticles(dt, now) {
    // Emit floating wavy golden aroma particles from Goal Treat
    if (Math.random() < 0.25) {
      state.aromaParticles.push({
        x: state.goalPos.x + 0.5 + (Math.random() - 0.5) * 0.45,
        y: state.goalPos.y + 0.4,
        vy: -0.55 - Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        life: 1.0,
      });
    }

    for (let i = state.aromaParticles.length - 1; i >= 0; i--) {
      const p = state.aromaParticles[i];
      p.y += p.vy * dt;
      p.life -= dt * 0.62;
      if (p.life <= 0) state.aromaParticles.splice(i, 1);
    }

    for (let i = state.trailParticles.length - 1; i >= 0; i--) {
      const p = state.trailParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 1.65;
      if (p.life <= 0) state.trailParticles.splice(i, 1);
    }

    for (let i = state.confetti.length - 1; i >= 0; i--) {
      const c = state.confetti[i];
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 3.8 * dt;
      c.rot += c.vrot * dt;
      c.life -= dt * 0.85;
      if (c.life <= 0) state.confetti.splice(i, 1);
    }

    // Bark pulses cleanup
    for (let i = state.barkPulses.length - 1; i >= 0; i--) {
      const bp = state.barkPulses[i];
      if (now - bp.startTime > bp.duration) {
        state.barkPulses.splice(i, 1);
      }
    }

    // Sonar echo expiry cleanup
    for (const [key, exp] of state.sonarEchoes.entries()) {
      if (now > exp) state.sonarEchoes.delete(key);
    }

    // Frantic squirrel hopping
    if (state.squirrel) {
      if (now >= state.squirrel.expiresAt) {
        state.squirrel = null;
      } else {
        if (now >= state.squirrel.nextHopAt) {
          state.squirrel.nextHopAt = now + 420;
          const validHops = [];
          for (const d of DIRS) {
            const hx = state.squirrel.x + d.dx;
            const hy = state.squirrel.y + d.dy;
            if (
              inBounds(hx, hy) &&
              state.grid[hy][hx] === TILE.FLOOR &&
              !(hx === state.puppy.x && hy === state.puppy.y)
            ) {
              validHops.push({ x: hx, y: hy });
            }
          }
          if (validHops.length > 0) {
            const hop = pickRandom(validHops);
            state.squirrel.x = hop.x;
            state.squirrel.y = hop.y;
          }
        }
        state.squirrel.renderX +=
          (state.squirrel.x - state.squirrel.renderX) * Math.min(1, dt * 14);
        state.squirrel.renderY +=
          (state.squirrel.y - state.squirrel.renderY) * Math.min(1, dt * 14);
      }
    }

    // Screen shake decay
    if (state.screenShake > 0.1) {
      state.screenShake *= Math.pow(0.04, dt);
    } else {
      state.screenShake = 0;
    }

    // Puppy bump recoil & tweening
    state.puppy.bumpOffsetX *= Math.pow(0.01, dt);
    state.puppy.bumpOffsetY *= Math.pow(0.01, dt);

    const stepCfg = SPEED_MODES[state.speedIndex];
    if (stepCfg.stepMs > 0) {
      const effectiveStepMs = state.stats.zoomies
        ? Math.max(16, stepCfg.stepMs * 0.5)
        : stepCfg.stepMs;
      state.puppy.moveProgress = Math.min(
        1,
        state.puppy.moveProgress + (dt * 1000) / (effectiveStepMs * 0.85)
      );
      const t = easeOutQuad(state.puppy.moveProgress);
      state.puppy.renderX =
        state.puppy.prevX +
        (state.puppy.x - state.puppy.prevX) * t +
        state.puppy.bumpOffsetX;
      state.puppy.renderY =
        state.puppy.prevY +
        (state.puppy.y - state.puppy.prevY) * t +
        state.puppy.bumpOffsetY;
    } else {
      state.puppy.renderX = state.puppy.x;
      state.puppy.renderY = state.puppy.y;
    }
  }

  function easeOutQuad(t) {
    return t * (2 - t);
  }

  function spawnZoomiesTrail(cx, cy) {
    const colors = ["#fbbf24", "#f472b6", "#38bdf8", "#a78bfa", "#ffffff"];
    for (let i = 0; i < 3; i++) {
      state.trailParticles.push({
        x: cx + (Math.random() - 0.5) * 0.35,
        y: cy + 0.15 + (Math.random() - 0.5) * 0.25,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -0.3 - Math.random() * 0.6,
        size: 2.5 + Math.random() * 3.5,
        color: pickRandom(colors),
        isStar: i === 0,
        life: 1.0,
      });
    }
  }

  function spawnConfettiBurst(cx, cy, count = 24) {
    const colors = ["#fbbf24", "#34d399", "#38bdf8", "#f472b6", "#fb923c", "#c084fc"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 3.8;
      state.confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 1.6,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        color: pickRandom(colors),
        life: 1.0,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 8. DUAL CANVAS RENDERING ENGINE
  // --------------------------------------------------------------------------
  const realityCanvas = document.getElementById("realityCanvas");
  const brainCanvas = document.getElementById("brainCanvas");
  const rCtx = realityCanvas.getContext("2d");
  const bCtx = brainCanvas.getContext("2d");

  let canvasCssSize = 520;

  function resizeCanvases() {
    const wrap = document.getElementById("realityWrap");
    const rect = wrap.getBoundingClientRect();
    const size = Math.max(240, Math.floor(Math.min(rect.width - 8, rect.height - 8)));
    canvasCssSize = size;

    const dpr = window.devicePixelRatio || 1;
    [realityCanvas, brainCanvas].forEach((cv) => {
      cv.style.width = `${size}px`;
      cv.style.height = `${size}px`;
      cv.width = Math.floor(size * dpr);
      cv.height = Math.floor(size * dpr);
    });
  }

  function renderAll(now) {
    const dpr = window.devicePixelRatio || 1;
    const size = canvasCssSize;
    const tile = size / GRID_SIZE;

    const shakeX = state.screenShake
      ? (Math.random() - 0.5) * state.screenShake
      : 0;
    const shakeY = state.screenShake
      ? (Math.random() - 0.5) * state.screenShake
      : 0;

    // 1. RENDER LEFT CANVAS: REALITY
    rCtx.save();
    rCtx.scale(dpr, dpr);
    rCtx.translate(shakeX, shakeY);
    renderRealityCanvas(rCtx, size, tile, now);
    rCtx.restore();

    // 2. RENDER RIGHT CANVAS: PUPPY'S BRAIN
    bCtx.save();
    bCtx.scale(dpr, dpr);
    bCtx.translate(shakeX * 0.5, shakeY * 0.5);
    renderBrainCanvas(bCtx, size, tile, now);
    bCtx.restore();
  }

  // ---- LEFT CANVAS: BRIGHT CARTOON REALITY ----
  function renderRealityCanvas(ctx, size, tile, now) {
    ctx.clearRect(-20, -20, size + 40, size + 40);

    // Draw 20x20 Grid Tiles
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const px = x * tile;
        const py = y * tile;
        const isEven = (x + y) % 2 === 0;

        // Animated Meadow Grass Tile
        ctx.fillStyle = isEven ? "#6bc759" : "#61bc50";
        ctx.fillRect(px, py, tile + 0.5, tile + 0.5);

        // Subtle swaying grass tuft on select tiles
        if ((x * 7 + y * 13) % 5 === 0 && state.grid[y][x] === TILE.FLOOR) {
          const sway = Math.sin(now * 0.0025 + x + y) * (tile * 0.06);
          ctx.strokeStyle = "rgba(42, 118, 32, 0.35)";
          ctx.lineWidth = Math.max(1, tile * 0.05);
          ctx.beginPath();
          ctx.moveTo(px + tile * 0.35, py + tile * 0.72);
          ctx.lineTo(px + tile * 0.3 + sway, py + tile * 0.48);
          ctx.moveTo(px + tile * 0.5, py + tile * 0.74);
          ctx.lineTo(px + tile * 0.55 + sway, py + tile * 0.45);
          ctx.stroke();
        }

        const cell = state.grid[y][x];
        if (cell === TILE.WALL) {
          drawBrickWall(ctx, px, py, tile);
        } else if (cell === TILE.HOLE) {
          drawSwirlingHole(ctx, px, py, tile, now);
        }
      }
    }

    // Draw Start Doghouse
    drawDoghouse(
      ctx,
      state.startPos.x * tile,
      state.startPos.y * tile,
      tile
    );

    // Draw Glowing Golden Bone Goal + Aroma Particles
    drawGoldenBone(
      ctx,
      state.goalPos.x * tile,
      state.goalPos.y * tile,
      tile,
      now
    );

    for (const p of state.aromaParticles) {
      const waveX = Math.sin(now * 0.005 + p.phase) * 0.16;
      const ax = (p.x + waveX) * tile;
      const ay = p.y * tile;
      ctx.save();
      ctx.strokeStyle = `rgba(254, 240, 138, ${p.life * 0.75})`;
      ctx.lineWidth = Math.max(1.4, tile * 0.06);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(
        ax + tile * 0.1,
        ay - tile * 0.14,
        ax - tile * 0.04,
        ay - tile * 0.26
      );
      ctx.stroke();
      ctx.restore();
    }

    // Zoomies Trail Particles
    drawTrailParticles(ctx, tile);

    // Frantic Squirrel (if active)
    if (state.squirrel) {
      drawSquirrel(ctx, state.squirrel, tile, now);
    }

    // Bark Sonar Rings
    drawBarkPulses(ctx, tile, now);

    // Animated Blind Puppy Sprite
    drawPuppySprite(ctx, tile, now, false);

    // Confetti Burst
    drawConfetti(ctx, tile);

    // Comic Speech / Thought Bubble
    if (now < state.thoughtBubble.expiresAt) {
      drawThoughtBubble(ctx, tile, now);
    }
  }

  function drawBrickWall(ctx, px, py, tile) {
    // Drop shadow
    ctx.fillStyle = "rgba(18, 45, 16, 0.32)";
    ctx.fillRect(px + tile * 0.06, py + tile * 0.1, tile * 0.94, tile * 0.94);

    // Main brick body
    ctx.fillStyle = "#b84735";
    ctx.beginPath();
    ctx.roundRect(px + 1, py + 1, tile - 2, tile - 2, tile * 0.14);
    ctx.fill();

    // Top 3D highlight bevel
    ctx.fillStyle = "#dc6a54";
    ctx.beginPath();
    ctx.roundRect(px + 1.5, py + 1.5, tile - 3, tile * 0.28, [
      tile * 0.14,
      tile * 0.14,
      2,
      2,
    ]);
    ctx.fill();

    // Mortar lines
    ctx.strokeStyle = "#77261b";
    ctx.lineWidth = Math.max(1, tile * 0.055);
    ctx.beginPath();
    ctx.moveTo(px + 1.5, py + tile * 0.5);
    ctx.lineTo(px + tile - 1.5, py + tile * 0.5);
    ctx.moveTo(px + tile * 0.5, py + 1.5);
    ctx.lineTo(px + tile * 0.5, py + tile * 0.5);
    ctx.moveTo(px + tile * 0.28, py + tile * 0.5);
    ctx.lineTo(px + tile * 0.28, py + tile - 1.5);
    ctx.moveTo(px + tile * 0.74, py + tile * 0.5);
    ctx.lineTo(px + tile * 0.74, py + tile - 1.5);
    ctx.stroke();
  }

  function drawSwirlingHole(ctx, px, py, tile, now) {
    const cx = px + tile * 0.5;
    const cy = py + tile * 0.5;
    const r = tile * 0.43;

    // Earthen pit rim
    ctx.fillStyle = "#2b4d22";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.07, 0, Math.PI * 2);
    ctx.fill();

    // Deep abyss core
    const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    grad.addColorStop(0, "#030108");
    grad.addColorStop(0.7, "#160c2e");
    grad.addColorStop(1, "#2a174d");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Animated swirling vortex arms
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(now * 0.0032);
    ctx.strokeStyle = "rgba(168, 85, 247, 0.5)";
    ctx.lineWidth = Math.max(1.2, tile * 0.055);
    for (let arm = 0; arm < 3; arm++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.arc(r * 0.22, 0, r * 0.42, 0.2, Math.PI * 1.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDoghouse(ctx, px, py, tile) {
    const cx = px + tile * 0.5;
    // Cozy wood base
    ctx.fillStyle = "#f3c677";
    ctx.strokeStyle = "#7c4a1d";
    ctx.lineWidth = Math.max(1.2, tile * 0.05);
    ctx.fillRect(px + tile * 0.18, py + tile * 0.42, tile * 0.64, tile * 0.48);
    ctx.strokeRect(px + tile * 0.18, py + tile * 0.42, tile * 0.64, tile * 0.48);

    // Arched dark doorway
    ctx.fillStyle = "#3b210e";
    ctx.beginPath();
    ctx.arc(cx, py + tile * 0.68, tile * 0.16, Math.PI, 0);
    ctx.lineTo(cx + tile * 0.16, py + tile * 0.9);
    ctx.lineTo(cx - tile * 0.16, py + tile * 0.9);
    ctx.closePath();
    ctx.fill();

    // Red pitched roof
    ctx.fillStyle = "#dc2626";
    ctx.beginPath();
    ctx.moveTo(cx, py + tile * 0.1);
    ctx.lineTo(px + tile * 0.92, py + tile * 0.46);
    ctx.lineTo(px + tile * 0.08, py + tile * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  function drawGoldenBone(ctx, px, py, tile, now) {
    const cx = px + tile * 0.5;
    const bob = Math.sin(now * 0.005) * (tile * 0.07);
    const cy = py + tile * 0.5 + bob;

    // Pulsing Golden Aura
    const pulse = 0.85 + Math.sin(now * 0.006) * 0.15;
    const aura = ctx.createRadialGradient(
      cx,
      cy,
      tile * 0.05,
      cx,
      cy,
      tile * 0.62 * pulse
    );
    aura.addColorStop(0, "rgba(253, 224, 71, 0.75)");
    aura.addColorStop(0.55, "rgba(251, 191, 36, 0.28)");
    aura.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.65, 0, Math.PI * 2);
    ctx.fill();

    // Crisp Cartoon Golden Bone
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.35);

    ctx.fillStyle = "#fde047";
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = Math.max(1.3, tile * 0.055);

    const bw = tile * 0.44;
    const bh = tile * 0.16;
    const kr = tile * 0.115;

    // Knobs
    const knobs = [
      [-bw * 0.5, -bh * 0.55],
      [-bw * 0.5, bh * 0.55],
      [bw * 0.5, -bh * 0.55],
      [bw * 0.5, bh * 0.55],
    ];
    for (const [kx, ky] of knobs) {
      ctx.beginPath();
      ctx.arc(kx, ky, kr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Center shaft
    ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
    ctx.beginPath();
    ctx.moveTo(-bw * 0.45, -bh * 0.5);
    ctx.lineTo(bw * 0.45, -bh * 0.5);
    ctx.moveTo(-bw * 0.45, bh * 0.5);
    ctx.lineTo(bw * 0.45, bh * 0.5);
    ctx.stroke();

    ctx.restore();
  }

  function drawSquirrel(ctx, sq, tile, now) {
    const cx = (sq.renderX + 0.5) * tile;
    const hop = Math.abs(Math.sin(now * 0.016)) * tile * 0.16;
    const cy = (sq.renderY + 0.5) * tile - hop;

    // Countdown ring
    const rem = Math.max(0, (sq.expiresAt - now) / 5000);
    ctx.strokeStyle = "rgba(251, 146, 60, 0.85)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, (sq.renderY + 0.5) * tile, tile * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rem);
    ctx.stroke();

    ctx.font = `${Math.floor(tile * 0.72)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🐿️", cx, cy);
  }

  // ---- RIGHT CANVAS: PUPPY'S BRAIN (PITCH BLACK FOG + NEON CHALK + HEATMAP) ----
  function renderBrainCanvas(ctx, size, tile, now) {
    // 100% Pitch Black Total Blindness Base
    ctx.fillStyle = "#05070e";
    ctx.fillRect(-20, -20, size + 40, size + 40);

    // Precompute greedy path lookup for subtle glow
    const greedySet = new Set(
      state.stats.greedyPath.map((p) => `${p.x},${p.y}`)
    );

    // 1. Draw Remembered Tiles (Sketchy Neon / Chalk Style)
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const mem = state.rl.memory[y][x];
        const px = x * tile;
        const py = y * tile;
        const s = stateIdx(x, y);

        if (mem === MEMORY.SAFE || mem === MEMORY.GOAL) {
          // Soft warm pastel green/blue discovered safe glow
          if (state.showHeatmap) {
            const bestQ = maxQAt(s);
            ctx.fillStyle = qValueToHeatColor(bestQ);
          } else {
            const onGreedy = greedySet.has(`${x},${y}`);
            ctx.fillStyle = onGreedy
              ? "rgba(52, 211, 153, 0.24)"
              : "rgba(56, 189, 248, 0.12)";
          }
          ctx.fillRect(px + 1.5, py + 1.5, tile - 3, tile - 3);

          // Sketchy chalk outline
          drawChalkRect(
            ctx,
            px + 2,
            py + 2,
            tile - 4,
            tile - 4,
            mem === MEMORY.GOAL
              ? "rgba(251, 191, 36, 0.88)"
              : "rgba(110, 231, 183, 0.34)",
            1.1,
            x * 31 + y * 17
          );

          // Remembered Start marker
          if (x === state.startPos.x && y === state.startPos.y) {
            ctx.strokeStyle = "rgba(52, 211, 153, 0.85)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(px + tile * 0.5, py + tile * 0.5, tile * 0.24, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Remembered Goal Treat chalk icon
          if (mem === MEMORY.GOAL) {
            ctx.font = `${Math.floor(tile * 0.56)}px sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("🦴", px + tile * 0.5, py + tile * 0.52);
          }

          // Q-Value Directional Policy Arrow (when "Show AI Brain Weights" active)
          if (state.showHeatmap && mem !== MEMORY.GOAL) {
            drawPolicyArrow(ctx, px, py, tile, s);
          }
        } else if (mem === MEMORY.WALL) {
          // Bumped Wall: Sketchy neon red/orange barrier block + crosshatch
          ctx.fillStyle = "rgba(251, 113, 60, 0.18)";
          ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
          drawChalkRect(
            ctx,
            px + 2.5,
            py + 2.5,
            tile - 5,
            tile - 5,
            "rgba(251, 146, 60, 0.88)",
            1.6,
            x * 19 + y * 23
          );

          // Diagonal chalk hatch lines
          ctx.strokeStyle = "rgba(248, 113, 113, 0.55)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px + 4, py + tile - 4);
          ctx.lineTo(px + tile - 4, py + 4);
          ctx.moveTo(px + 4, py + tile * 0.55);
          ctx.lineTo(px + tile * 0.55, py + 4);
          ctx.stroke();
        } else if (mem === MEMORY.HOLE) {
          // Remembered Hole: Glowing purple/red danger skull
          const pulse = 0.72 + Math.sin(now * 0.006 + x + y) * 0.25;
          ctx.fillStyle = `rgba(192, 38, 211, ${0.22 * pulse})`;
          ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);

          drawChalkRect(
            ctx,
            px + 2.5,
            py + 2.5,
            tile - 5,
            tile - 5,
            `rgba(232, 121, 249, ${0.9 * pulse})`,
            1.7,
            x * 11 + y * 29
          );

          ctx.font = `${Math.floor(tile * 0.58)}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("☠️", px + tile * 0.5, py + tile * 0.53);
        }

        // Draw Sketchy Red/Orange Barrier Lines on Exact Bumped Edges (incl. arena borders!)
        const base = s * 4;
        for (let d = 0; d < 4; d++) {
          if (state.rl.bumpedEdges[base + d]) {
            drawBumpedEdgeBarrier(ctx, px, py, tile, d);
          }
        }
      }
    }

    // 2. Bark Sonar Ghostly Cyan Wireframe Outlines (1.2s fade)
    for (const [key, expiresAt] of state.sonarEchoes.entries()) {
      const rem = (expiresAt - now) / 1200;
      if (rem <= 0) continue;
      const [sx, sy] = key.split(",").map(Number);
      // Only draw ghostly wireframe if not already permanently bumped, or overlay shimmer
      const px = sx * tile;
      const py = sy * tile;
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${rem * 0.92})`;
      ctx.fillStyle = `rgba(34, 211, 238, ${rem * 0.16})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.fillRect(px + 3, py + 3, tile - 6, tile - 6);
      ctx.strokeRect(px + 3, py + 3, tile - 6, tile - 6);
      ctx.restore();
    }

    // 3. First-Person Sensory Cone / Whisker & Nose Radius around Puppy
    drawWhiskerAndNoseSense(ctx, tile, now);

    // 4. Bark Sonar Rings on Brain Canvas
    drawBarkPulses(ctx, tile, now);

    // 5. Inspected Tile Selection Reticle
    if (state.inspectedTile) {
      const ix = state.inspectedTile.x * tile;
      const iy = state.inspectedTile.y * tile;
      ctx.save();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([5, 3]);
      ctx.strokeRect(ix + 1, iy + 1, tile - 2, tile - 2);
      ctx.restore();
    }

    // 6. Puppy Avatar in Mental Space + Thought Bubble
    drawTrailParticles(ctx, tile);
    drawPuppySprite(ctx, tile, now, true);
    drawConfetti(ctx, tile);

    if (now < state.thoughtBubble.expiresAt) {
      drawThoughtBubble(ctx, tile, now);
    }
  }

  function drawChalkRect(ctx, x, y, w, h, color, lineWidth, seed) {
    const j1 = ((seed % 7) - 3) * 0.22;
    const j2 = (((seed * 3) % 7) - 3) * 0.22;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.rect(x + j1, y - j2, w, h);
    ctx.stroke();
  }

  function drawBumpedEdgeBarrier(ctx, px, py, tile, dirIdx) {
    ctx.save();
    ctx.strokeStyle = "#ff6b4a";
    ctx.shadowColor = "rgba(255, 107, 74, 0.75)";
    ctx.shadowBlur = 6;
    ctx.lineWidth = Math.max(2.4, tile * 0.1);
    ctx.lineCap = "round";

    ctx.beginPath();
    if (dirIdx === 0) {
      ctx.moveTo(px + 2, py + 1.5);
      ctx.lineTo(px + tile - 2, py + 1.5);
    } else if (dirIdx === 1) {
      ctx.moveTo(px + tile - 1.5, py + 2);
      ctx.lineTo(px + tile - 1.5, py + tile - 2);
    } else if (dirIdx === 2) {
      ctx.moveTo(px + 2, py + tile - 1.5);
      ctx.lineTo(px + tile - 2, py + tile - 1.5);
    } else {
      ctx.moveTo(px + 1.5, py + 2);
      ctx.lineTo(px + 1.5, py + tile - 2);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawWhiskerAndNoseSense(ctx, tile, now) {
    const cx = (state.puppy.renderX + 0.5) * tile;
    const cy = (state.puppy.renderY + 0.5) * tile;
    const pulse = 1 + Math.sin(now * 0.006) * 0.08;
    const radius = tile * 1.65 * pulse;

    // Subtle tactile whisker aura
    const grad = ctx.createRadialGradient(cx, cy, tile * 0.2, cx, cy, radius);
    grad.addColorStop(0, "rgba(34, 211, 238, 0.18)");
    grad.addColorStop(0.7, "rgba(52, 211, 153, 0.08)");
    grad.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    // Pulsing dashed whisker circle
    ctx.save();
    ctx.strokeStyle = "rgba(103, 232, 249, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Directional Nose Scent Cone pointing faintly toward treat aroma
    if (state.rl.scentStrength > 0.01) {
      const gx = (state.goalPos.x + 0.5) * tile;
      const gy = (state.goalPos.y + 0.5) * tile;
      const angle = Math.atan2(gy - cy, gx - cx);
      const spread = 0.52;

      const coneGrad = ctx.createRadialGradient(
        cx,
        cy,
        tile * 0.25,
        cx,
        cy,
        radius * 1.25
      );
      coneGrad.addColorStop(
        0,
        `rgba(251, 191, 36, ${0.26 * state.rl.scentStrength})`
      );
      coneGrad.addColorStop(1, "rgba(251, 191, 36, 0)");

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius * 1.25, angle - spread, angle + spread);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function qValueToHeatColor(q) {
    if (q < -2) {
      const t = Math.min(1, Math.abs(q) / 40);
      return `rgba(239, 68, 68, ${0.18 + t * 0.32})`;
    }
    if (q <= 0.1) {
      return "rgba(59, 130, 246, 0.16)";
    }
    const norm = Math.min(1, q / 85);
    const r = Math.round(34 + norm * 217);
    const g = Math.round(197 + norm * 15);
    const b = Math.round(150 - norm * 110);
    return `rgba(${r}, ${g}, ${b}, ${0.22 + norm * 0.36})`;
  }

  function drawPolicyArrow(ctx, px, py, tile, sIdx) {
    const base = sIdx * 4;
    let bestA = -1;
    let bestQ = -Infinity;
    let allZero = true;

    for (let a = 0; a < 4; a++) {
      const q = state.rl.qTable[base + a];
      if (Math.abs(q) > 0.01) allZero = false;
      if (q > bestQ) {
        bestQ = q;
        bestA = a;
      }
    }
    if (allZero || bestA === -1) return;

    const cx = px + tile * 0.5;
    const cy = py + tile * 0.5;
    const rotations = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
    const confAlpha =
      bestQ > 0
        ? Math.min(0.98, 0.45 + (bestQ / 85) * 0.55)
        : 0.38;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotations[bestA]);

    ctx.strokeStyle =
      bestQ > 25
        ? `rgba(253, 224, 71, ${confAlpha})`
        : bestQ > 0
        ? `rgba(110, 231, 183, ${confAlpha})`
        : "rgba(248, 113, 113, 0.55)";
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = Math.max(1.5, tile * 0.075);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const len = tile * 0.24;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(len, 0);
    ctx.lineTo(len * 0.32, -len * 0.62);
    ctx.moveTo(len, 0);
    ctx.lineTo(len * 0.32, len * 0.62);
    ctx.stroke();
    ctx.restore();
  }

  // ---- SHARED PUPPY SPRITE, SONAR PULSES, CONFETTI & THOUGHT BUBBLES ----
  function drawBarkPulses(ctx, tile, now) {
    for (const bp of state.barkPulses) {
      const progress = Math.min(1, (now - bp.startTime) / bp.duration);
      const radius = (0.35 + progress * 3.15) * tile;
      const alpha = (1 - progress) * 0.85;

      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${alpha})`;
      ctx.lineWidth = Math.max(1.8, (1 - progress) * 4);
      ctx.beginPath();
      ctx.arc(bp.x * tile, bp.y * tile, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawTrailParticles(ctx, tile) {
    for (const p of state.trailParticles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      const px = p.x * tile;
      const py = p.y * tile;
      if (p.isStar) {
        drawMiniStar(ctx, px, py, p.size * 1.3);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawConfetti(ctx, tile) {
    for (const c of state.confetti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, c.life);
      ctx.translate(c.x * tile, c.y * tile);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-3.5, -2, 7, 4);
      ctx.restore();
    }
  }

  function drawMiniStar(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawPuppySprite(ctx, tile, now, isBrainCanvas) {
    let drawX = state.puppy.renderX;
    let drawY = state.puppy.renderY;
    let scale = 1.0;
    let spin = 0;

    if (state.puppy.fallAnim > 0) {
      const t = 1 - state.puppy.fallAnim;
      drawX = state.puppy.x + (state.puppy.fallTargetX - state.puppy.x) * t;
      drawY = state.puppy.y + (state.puppy.fallTargetY - state.puppy.y) * t;
      scale = Math.max(0.15, 1 - t * 0.85);
      spin = t * Math.PI * 3.5;
    }

    const cx = (drawX + 0.5) * tile;
    const walkBob =
      state.isRunning && state.puppy.fallAnim === 0
        ? Math.abs(Math.sin(now * (state.stats.zoomies ? 0.022 : 0.012))) *
          (tile * 0.08)
        : 0;
    const cy = (drawY + 0.5) * tile - walkBob;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.scale(scale, scale);

    // Neon aura on Brain Canvas or Rainbow glow in Zoomies Mode
    if (state.stats.zoomies) {
      ctx.shadowColor = "#fbbf24";
      ctx.shadowBlur = 14;
    } else if (isBrainCanvas) {
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 10;
    }

    // Ground shadow
    ctx.fillStyle = isBrainCanvas
      ? "rgba(34, 211, 238, 0.22)"
      : "rgba(0, 0, 0, 0.25)";
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.34 + walkBob, tile * 0.3, tile * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wagging Tail
    const wag = Math.sin(now * (state.stats.zoomies ? 0.035 : 0.018)) * 0.45;
    ctx.save();
    ctx.translate(0, tile * 0.14);
    ctx.rotate(wag);
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = Math.max(2.5, tile * 0.11);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-tile * 0.28, -tile * 0.16);
    ctx.stroke();
    ctx.restore();

    // Chubby Caramel Puppy Body / Head
    ctx.fillStyle = "#f59e0b";
    ctx.strokeStyle = "#78350f";
    ctx.lineWidth = Math.max(1.3, tile * 0.05);
    ctx.beginPath();
    ctx.arc(0, tile * 0.02, tile * 0.33, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute Cream Muzzle Patch
    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.12, tile * 0.19, tile * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Floppy Dark-Brown Ears
    const earFlop = Math.sin(now * 0.015) * 0.08;
    ctx.fillStyle = "#78350f";
    // Left ear
    ctx.save();
    ctx.translate(-tile * 0.28, -tile * 0.08);
    ctx.rotate(0.25 + earFlop);
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.1, tile * 0.1, tile * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Right ear
    ctx.save();
    ctx.translate(tile * 0.28, -tile * 0.08);
    ctx.rotate(-0.25 - earFlop);
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.1, tile * 0.1, tile * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Red Collar (Turns Gold in Zoomies!)
    ctx.strokeStyle = state.stats.zoomies ? "#fde047" : "#ef4444";
    ctx.lineWidth = Math.max(2, tile * 0.08);
    ctx.beginPath();
    ctx.arc(0, tile * 0.12, tile * 0.24, 0.35, Math.PI - 0.35);
    ctx.stroke();

    // EYES: Spinning Golden Star Eyes in Zoomies Mode, Blindfold Shades Normally!
    if (state.stats.zoomies) {
      ctx.fillStyle = "#fde047";
      drawMiniStar(ctx, -tile * 0.12, -tile * 0.05, tile * 0.11);
      drawMiniStar(ctx, tile * 0.12, -tile * 0.05, tile * 0.11);
    } else {
      // Cute dark round blind-puppy glasses / shades
      ctx.fillStyle = "#111827";
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(-tile * 0.24, -tile * 0.13, tile * 0.2, tile * 0.13, 3);
      ctx.roundRect(tile * 0.04, -tile * 0.13, tile * 0.2, tile * 0.13, 3);
      ctx.fill();
      ctx.stroke();
      // Bridge
      ctx.beginPath();
      ctx.moveTo(-tile * 0.04, -tile * 0.07);
      ctx.lineTo(tile * 0.04, -tile * 0.07);
      ctx.stroke();
    }

    // Sniffing Twitchy Nose
    const sniffScale = 1 + Math.sin(now * 0.025) * 0.14;
    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.ellipse(
      0,
      tile * 0.09,
      tile * 0.075 * sniffScale,
      tile * 0.055 * sniffScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Happy little tongue in Zoomies or Celebration
    if (state.stats.zoomies || state.puppy.celebrateAnim > 0) {
      ctx.fillStyle = "#fb7185";
      ctx.beginPath();
      ctx.arc(0, tile * 0.19, tile * 0.06, 0, Math.PI);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawThoughtBubble(ctx, tile, now) {
    const text = state.thoughtBubble.text;
    if (!text) return;

    const px = (state.puppy.renderX + 0.5) * tile;
    const py = state.puppy.renderY * tile - tile * 0.22;

    ctx.save();
    ctx.font = `800 ${Math.max(10, Math.floor(tile * 0.36))}px "Inter", system-ui, sans-serif`;
    const metrics = ctx.measureText(text);
    const padX = 8;
    const bw = metrics.width + padX * 2;
    const bh = Math.max(20, tile * 0.66);

    // Clamp bubble inside canvas horizontally & vertically
    let bx = Math.max(6, Math.min(canvasCssSize - bw - 6, px - bw * 0.5));
    let by = py - bh;
    let tailBelow = true;
    if (by < 6) {
      by = (state.puppy.renderY + 1.12) * tile;
      tailBelow = false;
    }

    const moodStyles = {
      normal: { bg: "#ffffff", border: "#1e293b", text: "#0f172a" },
      warn: { bg: "#fef3c7", border: "#d97706", text: "#78350f" },
      danger: { bg: "#fee2e2", border: "#dc2626", text: "#7f1d1d" },
      alert: { bg: "#ffedd5", border: "#ea580c", text: "#7c2d12" },
      happy: { bg: "#d1fae5", border: "#059669", text: "#064e3b" },
      zoomies: { bg: "#fef08a", border: "#ca8a04", text: "#713f12" },
    };
    const st = moodStyles[state.thoughtBubble.mood] || moodStyles.normal;

    const floatY = Math.sin(now * 0.01) * 1.8;

    ctx.fillStyle = st.bg;
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.roundRect(bx, by + floatY, bw, bh, 8);
    ctx.fill();
    ctx.stroke();

    // Pointer tail
    const tailX = Math.max(bx + 10, Math.min(bx + bw - 10, px));
    ctx.beginPath();
    if (tailBelow) {
      ctx.moveTo(tailX - 5, by + bh + floatY - 1);
      ctx.lineTo(tailX, by + bh + floatY + 6);
      ctx.lineTo(tailX + 5, by + bh + floatY - 1);
    } else {
      ctx.moveTo(tailX - 5, by + floatY + 1);
      ctx.lineTo(tailX, by + floatY - 6);
      ctx.lineTo(tailX + 5, by + floatY + 1);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = st.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + bw * 0.5, by + bh * 0.52 + floatY);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 9. HUD & TILE INSPECTOR UPDATES
  // --------------------------------------------------------------------------
  const dom = {
    btnPlayPause: document.getElementById("btnPlayPause"),
    playPauseIcon: document.getElementById("playPauseIcon"),
    playPauseLabel: document.getElementById("playPauseLabel"),
    btnStep: document.getElementById("btnStep"),
    speedSlider: document.getElementById("speedSlider"),
    speedValueLabel: document.getElementById("speedValueLabel"),
    btnToggleTuning: document.getElementById("btnToggleTuning"),
    tuningDrawer: document.getElementById("tuningDrawer"),
    btnAudioToggle: document.getElementById("btnAudioToggle"),
    audioIcon: document.getElementById("audioIcon"),
    audioLabel: document.getElementById("audioLabel"),

    sliderAlpha: document.getElementById("sliderAlpha"),
    valAlpha: document.getElementById("valAlpha"),
    sliderGamma: document.getElementById("sliderGamma"),
    valGamma: document.getElementById("valGamma"),
    sliderEpsilon: document.getElementById("sliderEpsilon"),
    valEpsilon: document.getElementById("valEpsilon"),
    chkAutoDecay: document.getElementById("chkAutoDecay"),
    sliderScent: document.getElementById("sliderScent"),
    valScent: document.getElementById("valScent"),
    btnResetParams: document.getElementById("btnResetParams"),

    statEpisode: document.getElementById("statEpisode"),
    statStreakBadge: document.getElementById("statStreakBadge"),
    statBoops: document.getElementById("statBoops"),
    statHoles: document.getElementById("statHoles"),
    statTotalHoles: document.getElementById("statTotalHoles"),
    statBestSteps: document.getElementById("statBestSteps"),
    statCurrentSteps: document.getElementById("statCurrentSteps"),
    statConfidenceText: document.getElementById("statConfidenceText"),
    confidenceFill: document.getElementById("confidenceFill"),
    confidenceBarTrack: document.getElementById("confidenceBarTrack"),
    zoomiesBadge: document.getElementById("zoomiesBadge"),

    activeToolIndicator: document.getElementById("activeToolIndicator"),
    btnBark: document.getElementById("btnBark"),
    btnToggleHeatmap: document.getElementById("btnToggleHeatmap"),

    inspCoords: document.getElementById("inspCoords"),
    btnCloseInspector: document.getElementById("btnCloseInspector"),
    inspDetails: document.getElementById("inspDetails"),
    inspMemoryBadge: document.getElementById("inspMemoryBadge"),
    inspVisits: document.getElementById("inspVisits"),
    qUp: document.getElementById("qUp"),
    qRight: document.getElementById("qRight"),
    qDown: document.getElementById("qDown"),
    qLeft: document.getElementById("qLeft"),

    btnPresetGauntlet: document.getElementById("btnPresetGauntlet"),
    btnRandomMaze: document.getElementById("btnRandomMaze"),
    btnClearMap: document.getElementById("btnClearMap"),
    btnSquirrel: document.getElementById("btnSquirrel"),
    btnEarthquake: document.getElementById("btnEarthquake"),
    btnWipeMemory: document.getElementById("btnWipeMemory"),
  };

  function countTotalMapHoles() {
    let total = 0;
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        if (state.grid[y][x] === TILE.HOLE) total++;
      }
    }
    return total;
  }

  function updateHUD() {
    dom.statEpisode.textContent = state.stats.episode.toLocaleString();
    dom.statStreakBadge.textContent = `Streak: ${Math.min(3, state.stats.cleanStreak)}/3`;
    dom.statBoops.textContent = state.stats.wallBoops.toLocaleString();
    dom.statHoles.textContent = state.stats.holesDiscovered.toLocaleString();
    dom.statTotalHoles.textContent = `/ ${countTotalMapHoles()} on map`;
    dom.statBestSteps.textContent =
      state.stats.bestSteps !== null ? `${state.stats.bestSteps}` : "—";
    dom.statCurrentSteps.textContent = `cur: ${state.stats.currentSteps}`;

    const pct = state.stats.confidence;
    dom.statConfidenceText.textContent = `${pct}%`;
    dom.confidenceFill.style.width = `${pct}%`;
    dom.confidenceBarTrack.setAttribute("aria-valuenow", `${pct}`);

    if (state.stats.zoomies) {
      dom.zoomiesBadge.classList.remove("hidden");
      dom.confidenceFill.classList.add("zoomies");
    } else {
      dom.zoomiesBadge.classList.add("hidden");
      dom.confidenceFill.classList.remove("zoomies");
    }

    updateInspectorHUD();
  }

  function updateInspectorHUD() {
    if (!state.inspectedTile) {
      dom.inspCoords.textContent = "Click any Brain tile to inspect Q(s,a)";
      dom.inspDetails.classList.add("hidden");
      dom.btnCloseInspector.classList.add("hidden");
      return;
    }

    const { x, y } = state.inspectedTile;
    const s = stateIdx(x, y);
    const mem = state.rl.memory[y][x];
    const visits = state.rl.visits[s];

    dom.inspCoords.textContent = `Brain Tile (${x}, ${y})`;
    dom.inspDetails.classList.remove("hidden");
    dom.btnCloseInspector.classList.remove("hidden");
    dom.inspVisits.textContent = `Visits: ${visits}`;

    const memLabels = {
      [MEMORY.UNKNOWN]: ["Unknown Fog", "rgba(148,163,184,0.2)", "#cbd5e1"],
      [MEMORY.SAFE]: ["Safe Floor", "rgba(52,211,153,0.22)", "#6ee7b7"],
      [MEMORY.WALL]: ["Bumped Wall", "rgba(251,146,60,0.25)", "#fdba74"],
      [MEMORY.HOLE]: ["Deadly Hole ☠️", "rgba(192,132,252,0.25)", "#e9d5ff"],
      [MEMORY.GOAL]: ["Golden Treat 🦴", "rgba(251,191,36,0.25)", "#fde047"],
    };
    const [lbl, bg, col] = memLabels[mem];
    dom.inspMemoryBadge.textContent = lbl;
    dom.inspMemoryBadge.style.background = bg;
    dom.inspMemoryBadge.style.color = col;

    const base = s * 4;
    const qVals = [
      state.rl.qTable[base + 0],
      state.rl.qTable[base + 1],
      state.rl.qTable[base + 2],
      state.rl.qTable[base + 3],
    ];
    const bestQ = Math.max(...qVals);
    const hasNonZero = qVals.some((v) => Math.abs(v) > 0.01);

    const chips = [
      [dom.qUp, "↑", qVals[0]],
      [dom.qRight, "→", qVals[1]],
      [dom.qDown, "↓", qVals[2]],
      [dom.qLeft, "←", qVals[3]],
    ];
    for (const [el, arr, val] of chips) {
      el.textContent = `${arr} ${val.toFixed(1)}`;
      el.classList.toggle("best", hasNonZero && Math.abs(val - bestQ) < 1e-5);
    }
  }

  function syncTuningSliders() {
    dom.sliderAlpha.value = state.rl.alpha;
    dom.valAlpha.textContent = state.rl.alpha.toFixed(2);
    dom.sliderGamma.value = state.rl.gamma;
    dom.valGamma.textContent = state.rl.gamma.toFixed(2);
    dom.sliderEpsilon.value = state.rl.epsilon;
    dom.valEpsilon.textContent = state.rl.epsilon.toFixed(2);
    dom.chkAutoDecay.checked = state.rl.autoDecay;
    dom.sliderScent.value = state.rl.scentStrength;
    dom.valScent.textContent = state.rl.scentStrength.toFixed(2);
  }

  // --------------------------------------------------------------------------
  // 10. INTERACTIVE CONTROLS & POINTER EVENTS
  // --------------------------------------------------------------------------
  function getTileFromEvent(canvas, evt) {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((evt.clientX - rect.left) / rect.width) * GRID_SIZE);
    const y = Math.floor(((evt.clientY - rect.top) / rect.height) * GRID_SIZE);
    if (!inBounds(x, y)) return null;
    return { x, y };
  }

  function applyEditorTool(x, y) {
    const isStart = x === state.startPos.x && y === state.startPos.y;
    const isGoal = x === state.goalPos.x && y === state.goalPos.y;

    switch (state.activeTool) {
      case "wall":
        if (!isStart && !isGoal) {
          state.grid[y][x] = TILE.WALL;
        }
        break;
      case "hole":
        if (!isStart && !isGoal) {
          state.grid[y][x] = TILE.HOLE;
        }
        break;
      case "erase":
        state.grid[y][x] = TILE.FLOOR;
        break;
      case "start":
        if (!isGoal) {
          state.grid[y][x] = TILE.FLOOR;
          state.startPos = { x, y };
        }
        break;
      case "goal":
        if (!isStart) {
          state.grid[y][x] = TILE.FLOOR;
          state.goalPos = { x, y };
        }
        break;
    }
    updateHUD();
  }

  function bindEvents() {
    // Unlock Web Audio on first user interaction anywhere
    const unlockOnce = () => sfx.unlock();
    window.addEventListener("pointerdown", unlockOnce, { passive: true });
    window.addEventListener("keydown", unlockOnce, { passive: true });

    window.addEventListener("resize", () => {
      resizeCanvases();
    });

    // Reality Canvas Painting (Mouse + Touch unified via Pointer Events)
    realityCanvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      realityCanvas.setPointerCapture(e.pointerId);
      state.isPointerDown = true;
      const cell = getTileFromEvent(realityCanvas, e);
      if (cell) applyEditorTool(cell.x, cell.y);
    });

    realityCanvas.addEventListener("pointermove", (e) => {
      if (!state.isPointerDown) return;
      const cell = getTileFromEvent(realityCanvas, e);
      if (cell) applyEditorTool(cell.x, cell.y);
    });

    const endPaint = () => {
      state.isPointerDown = false;
    };
    realityCanvas.addEventListener("pointerup", endPaint);
    realityCanvas.addEventListener("pointercancel", endPaint);

    // Brain Canvas Click-to-Inspect Q-Values
    brainCanvas.addEventListener("pointerdown", (e) => {
      const cell = getTileFromEvent(brainCanvas, e);
      if (cell) {
        state.inspectedTile = cell;
        updateInspectorHUD();
      }
    });

    dom.btnCloseInspector.addEventListener("click", () => {
      state.inspectedTile = null;
      updateInspectorHUD();
    });

    // Drawing Tool Radio Buttons
    const toolLabels = {
      wall: "🧱 Painting: Wall Brush",
      hole: "🕳️ Painting: Hole Brush",
      erase: "🧽 Painting: Eraser",
      start: "🏠 Placing: Puppy Spawn",
      goal: "🦴 Placing: Golden Treat",
    };

    document.querySelectorAll(".tool-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tool-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.activeTool = btn.dataset.tool;
        dom.activeToolIndicator.textContent = toolLabels[state.activeTool];
      });
    });

    // Play / Pause & Step Once
    dom.btnPlayPause.addEventListener("click", togglePlayPause);
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space" && e.target.tagName !== "INPUT" && e.target.tagName !== "BUTTON") {
        e.preventDefault();
        togglePlayPause();
      }
    });

    dom.btnStep.addEventListener("click", () => {
      if (state.isRunning) togglePlayPause();
      if (state.puppy.fallAnim > 0 || state.puppy.celebrateAnim > 0) {
        state.puppy.fallAnim = 0;
        state.puppy.celebrateAnim = 0;
        state.pauseUntil = 0;
        respawnPuppyAtStart(true);
      }
      stepSimulation(false);
      updateHUD();
    });

    // Speed Slider
    dom.speedSlider.addEventListener("input", () => {
      state.speedIndex = Number(dom.speedSlider.value);
      dom.speedValueLabel.textContent = SPEED_MODES[state.speedIndex].label;
    });

    // AI Tuning Drawer
    dom.btnToggleTuning.addEventListener("click", () => {
      const isHidden = dom.tuningDrawer.classList.toggle("hidden");
      dom.btnToggleTuning.classList.toggle("active", !isHidden);
      dom.btnToggleTuning.setAttribute("aria-expanded", String(!isHidden));
      // Resize canvases next frame so everything stays single-screen without scroll
      requestAnimationFrame(resizeCanvases);
    });

    dom.sliderAlpha.addEventListener("input", () => {
      state.rl.alpha = Number(dom.sliderAlpha.value);
      dom.valAlpha.textContent = state.rl.alpha.toFixed(2);
    });
    dom.sliderGamma.addEventListener("input", () => {
      state.rl.gamma = Number(dom.sliderGamma.value);
      dom.valGamma.textContent = state.rl.gamma.toFixed(2);
    });
    dom.sliderEpsilon.addEventListener("input", () => {
      state.rl.epsilon = Number(dom.sliderEpsilon.value);
      dom.valEpsilon.textContent = state.rl.epsilon.toFixed(2);
    });
    dom.chkAutoDecay.addEventListener("change", () => {
      state.rl.autoDecay = dom.chkAutoDecay.checked;
    });
    dom.sliderScent.addEventListener("input", () => {
      state.rl.scentStrength = Number(dom.sliderScent.value);
      dom.valScent.textContent = state.rl.scentStrength.toFixed(2);
    });
    dom.btnResetParams.addEventListener("click", () => {
      state.rl.alpha = 0.35;
      state.rl.gamma = 0.96;
      state.rl.epsilon = 0.90;
      state.rl.autoDecay = true;
      state.rl.scentStrength = 0.28;
      syncTuningSliders();
    });

    // Audio Mute / Unmute
    dom.btnAudioToggle.addEventListener("click", () => {
      sfx.enabled = !sfx.enabled;
      dom.audioIcon.textContent = sfx.enabled ? "🔊" : "🔇";
      dom.audioLabel.textContent = sfx.enabled ? "SFX On" : "Muted";
      dom.btnAudioToggle.classList.toggle("active", !sfx.enabled);
      if (sfx.enabled) sfx.playBark();
    });

    // Bark Sonar & Q-Value Heatmap Toggle
    dom.btnBark.addEventListener("click", () => {
      triggerBarkSonar(true);
      setBubble("WOOF!! *sonar ping*", "normal", 1100);
    });

    dom.btnToggleHeatmap.addEventListener("click", () => {
      state.showHeatmap = !state.showHeatmap;
      dom.btnToggleHeatmap.classList.toggle("active", state.showHeatmap);
      dom.btnToggleHeatmap.setAttribute("aria-pressed", String(state.showHeatmap));
      dom.btnToggleHeatmap.textContent = state.showHeatmap
        ? "🧠 Hide AI Brain Weights"
        : "🧠 Show AI Brain Weights";
    });

    // Map Presets & Quick Actions
    dom.btnPresetGauntlet.addEventListener("click", () => {
      loadGauntletPreset();
    });
    dom.btnRandomMaze.addEventListener("click", () => {
      generateRandomMaze();
    });
    dom.btnClearMap.addEventListener("click", () => {
      clearMap();
    });

    // Player Chaos Lab Buttons
    dom.btnSquirrel.addEventListener("click", () => {
      dropSquirrel();
    });
    dom.btnEarthquake.addEventListener("click", () => {
      triggerEarthquake();
    });
    dom.btnWipeMemory.addEventListener("click", () => {
      wipeBrainMemory();
      setBubble("Brain wiped! Who am I?!", "warn", 1600);
    });
  }

  function togglePlayPause() {
    state.isRunning = !state.isRunning;
    dom.playPauseIcon.textContent = state.isRunning ? "⏸" : "▶️";
    dom.playPauseLabel.textContent = state.isRunning ? "Pause" : "Play";
    dom.btnPlayPause.classList.toggle("paused", !state.isRunning);
  }

  // --------------------------------------------------------------------------
  // 11. MAIN ANIMATION & SIMULATION LOOP
  // --------------------------------------------------------------------------
  let prevFrameTime = performance.now();

  function mainLoop(now) {
    const dt = Math.min(0.08, (now - prevFrameTime) / 1000);
    prevFrameTime = now;

    // Handle active fall or goal celebration pause transitions
    if (state.puppy.fallAnim > 0) {
      state.puppy.fallAnim = Math.max(0, state.puppy.fallAnim - dt * 2.6);
      if (state.puppy.fallAnim === 0 && now >= state.pauseUntil) {
        respawnPuppyAtStart(true);
      }
    } else if (state.puppy.celebrateAnim > 0 && now >= state.pauseUntil) {
      state.puppy.celebrateAnim = 0;
      respawnPuppyAtStart(true);
    }

    if (state.isRunning && now >= state.pauseUntil) {
      const cfg = SPEED_MODES[state.speedIndex];
      if (cfg.warpSteps > 0) {
        // MAX (Warp Training) Mode: execute batch RL steps per frame
        for (let i = 0; i < cfg.warpSteps; i++) {
          stepSimulation(true);
        }
        recomputeConfidence();
        updateHUD();
      } else {
        const effectiveInterval = state.stats.zoomies
          ? Math.max(15, cfg.stepMs * 0.5)
          : cfg.stepMs;

        if (now - state.lastStepTime >= effectiveInterval) {
          state.lastStepTime = now;
          stepSimulation(false);
          updateHUD();
        }
      }
    }

    updateParticles(dt, now);
    renderAll(now);
    requestAnimationFrame(mainLoop);
  }

  // --------------------------------------------------------------------------
  // 12. BOOTSTRAP ON STARTUP (GAUNTLET PRESET + AUTO-START AT 1x)
  // --------------------------------------------------------------------------
  function init() {
    resizeCanvases();
    bindEvents();
    syncTuningSliders();
    loadGauntletPreset();
    // Emit initial startup bark sonar after a short beat so user immediately sees sonar!
    setTimeout(() => {
      if (state.isRunning) triggerBarkSonar(false);
    }, 550);
    requestAnimationFrame(mainLoop);
  }

  init();
})();

