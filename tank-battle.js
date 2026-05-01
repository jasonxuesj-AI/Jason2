(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const bestEl = document.getElementById("bestValue");
  const livesEl = document.getElementById("livesValue");
  const levelEl = document.getElementById("levelValue");
  const enemyEl = document.getElementById("enemyValue");
  const stateEl = document.getElementById("stateValue");
  const overlay = document.getElementById("overlay");
  const startButton = document.getElementById("startButton");
  const pauseButton = document.getElementById("pauseButton");
  const restartButton = document.getElementById("restartButton");
  const soundButton = document.getElementById("soundButton");

  const TILE = 32;
  const GRID = 26;
  const WORLD = TILE * GRID;
  const BASE_X = 12;
  const BASE_Y = 24;
  const PLAYER_SPAWN_X = BASE_X + 3;
  const PLAYER_SPAWN_Y = BASE_Y;
  const dirs = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };

  const tileColor = {
    brick: "#a65035",
    steel: "#a7adb3",
    water: "#2b7da7",
    forest: "#3f7d44",
    ice: "#c8edf4",
    base: "#d3c678"
  };

  const keys = new Set();
  const touch = { dir: null, fire: false };
  let mouseFire = false;
  let queuedMouseFire = false;
  let audioEnabled = true;
  let audioCtx = null;
  let bestScore = Number(localStorage.getItem("tankBattleBest") || 0);
  let lastTime = 0;
  let runToken = 0;
  let game = null;

  bestEl.textContent = bestScore;

  function createGame() {
    return {
      running: false,
      paused: false,
      gameOver: false,
      levelComplete: false,
      level: 1,
      score: 0,
      lives: 3,
      tanksDestroyed: 0,
      enemyStock: 16,
      enemySpawned: 0,
      spawnTimer: 0,
      freezeTimer: 0,
      shieldTimer: 0,
      powerTimer: 0,
      messageTimer: 0,
      message: "",
      player: null,
      enemies: [],
      bullets: [],
      particles: [],
      powerups: [],
      map: [],
      baseAlive: true
    };
  }

  function startGame() {
    game = createGame();
    loadLevel(1);
    game.running = true;
    overlay.classList.add("is-hidden");
    updateHud("战斗");
    lastTime = performance.now();
    runToken += 1;
    requestAnimationFrame((time) => loop(time, runToken));
  }

  function loadLevel(level) {
    game.level = level;
    game.levelComplete = false;
    game.enemyStock = 14 + level * 2;
    game.enemySpawned = 0;
    game.spawnTimer = 0;
    game.freezeTimer = 0;
    game.shieldTimer = 240;
    game.powerTimer = 0;
    game.enemies = [];
    game.bullets = [];
    game.particles = [];
    game.powerups = [];
    game.map = makeMap(level);
    game.baseAlive = true;
    game.player = makeTank(PLAYER_SPAWN_X * TILE, PLAYER_SPAWN_Y * TILE, "up", "player", level);
    game.message = `第 ${level} 关`;
    game.messageTimer = 120;
  }

  function makeTank(x, y, dir, kind, level = 1) {
    const enemyTier = kind === "enemy" ? Math.min(3, 1 + Math.floor(level / 2)) : 0;
    return {
      x,
      y,
      size: 28,
      dir,
      kind,
      speed: kind === "player" ? 2.2 : 1.15 + enemyTier * 0.15,
      reload: 0,
      reloadMax: kind === "player" ? 18 : Math.max(30, 54 - level * 3),
      hp: kind === "player" ? 1 : 1 + (Math.random() < 0.22 + level * 0.015 ? 1 : 0),
      aiTimer: 0,
      slideX: 0,
      slideY: 0,
      invulnerable: kind === "player" ? 120 : 45,
      color: kind === "player" ? "#f2c14e" : ["#e4572e", "#78c6a3", "#b565a7"][Math.floor(Math.random() * 3)]
    };
  }

  function makeMap(level) {
    const map = Array.from({ length: GRID }, () => Array(GRID).fill(""));

    const put = (x, y, type) => {
      if (x >= 0 && x < GRID && y >= 0 && y < GRID) map[y][x] = type;
    };

    const brickBlock = (x, y, w = 1, h = 1) => {
      for (let yy = 0; yy < h; yy += 1) {
        for (let xx = 0; xx < w; xx += 1) put(x + xx, y + yy, "brick");
      }
    };

    const steelBlock = (x, y, w = 1, h = 1) => {
      for (let yy = 0; yy < h; yy += 1) {
        for (let xx = 0; xx < w; xx += 1) put(x + xx, y + yy, "steel");
      }
    };

    for (let x = 0; x < GRID; x += 1) {
      put(x, 0, x === 1 || x === 12 || x === 13 || x === 24 ? "" : "steel");
      put(x, GRID - 1, "steel");
    }
    for (let y = 0; y < GRID; y += 1) {
      put(0, y, "steel");
      put(GRID - 1, y, "steel");
    }

    for (let y = 3; y < 21; y += 4) {
      brickBlock(3, y, 2, 2);
      brickBlock(8, y + 1, 2, 2);
      brickBlock(16, y, 2, 2);
      brickBlock(21, y + 1, 2, 2);
    }

    for (let y = 5; y < 18; y += 6) {
      steelBlock(12, y, 2, 1);
      steelBlock(6 + (level % 3), y + 2, 1, 2);
      steelBlock(19 - (level % 3), y + 2, 1, 2);
    }

    for (let x = 10; x < 16; x += 1) {
      put(x, 11, "water");
      put(x, 12, "water");
    }

    for (let x = 4; x < 9; x += 1) put(x, 16, "forest");
    for (let x = 17; x < 22; x += 1) put(x, 8, "forest");
    for (let x = 10; x < 16; x += 1) put(x, 18, "ice");

    put(BASE_X, BASE_Y, "base");
    put(BASE_X + 1, BASE_Y, "base");
    put(12, 23, "brick");
    put(13, 23, "brick");
    put(11, 24, "brick");
    put(14, 24, "brick");
    put(11, 23, "brick");
    put(14, 23, "brick");

    const spawns = [[1, 1], [12, 1], [13, 1], [24, 1]];
    spawns.forEach(([x, y]) => put(x, y, ""));
    return map;
  }

  function loop(time, token) {
    if (token !== runToken || !game || !game.running) return;
    const dt = Math.min(2, (time - lastTime) / 16.666);
    lastTime = time;

    if (!game.paused && !game.gameOver) update(dt);
    draw();
    requestAnimationFrame((nextTime) => loop(nextTime, token));
  }

  function update(dt) {
    if (!game.player) return;

    game.spawnTimer -= dt;
    game.freezeTimer = Math.max(0, game.freezeTimer - dt);
    game.shieldTimer = Math.max(0, game.shieldTimer - dt);
    game.powerTimer = Math.max(0, game.powerTimer - dt);
    game.messageTimer = Math.max(0, game.messageTimer - dt);

    if (game.enemySpawned < game.enemyStock && game.enemies.length < 5 && game.spawnTimer <= 0) {
      spawnEnemy();
      game.spawnTimer = Math.max(42, 120 - game.level * 5);
    }

    updatePlayer(dt);
    updateEnemies(dt);
    updateBullets(dt);
    updateParticles(dt);
    checkPowerups();

    if (game.enemySpawned >= game.enemyStock && game.enemies.length === 0 && !game.levelComplete) {
      game.levelComplete = true;
      game.message = "过关";
      game.messageTimer = 100;
      setTimeout(() => {
        if (game && game.running && !game.gameOver) loadLevel(game.level + 1);
      }, 1200);
    }

    updateHud(game.paused ? "暂停" : "战斗");
  }

  function updatePlayer(dt) {
    const p = game.player;
    p.reload = Math.max(0, p.reload - dt);
    p.invulnerable = Math.max(0, p.invulnerable - dt);

    const desired = getInputDirection();
    if (desired) moveTank(p, desired, dt);
    else applyIceSlide(p, dt);

    if (shouldFire() && p.reload <= 0) {
      fireBullet(p);
      p.reload = game.powerTimer > 0 ? 10 : p.reloadMax;
    }
  }

  function getInputDirection() {
    if (touch.dir && touch.dir !== "fire") return touch.dir;
    if (keys.has("arrowup") || keys.has("w")) return "up";
    if (keys.has("arrowdown") || keys.has("z")) return "down";
    if (keys.has("arrowleft") || keys.has("a")) return "left";
    if (keys.has("arrowright") || keys.has("s")) return "right";
    return null;
  }

  function shouldFire() {
    const fired = touch.fire || mouseFire || queuedMouseFire || keys.has(" ") || keys.has("enter");
    queuedMouseFire = false;
    return fired;
  }

  function updateEnemies(dt) {
    if (game.freezeTimer > 0) return;

    for (const enemy of game.enemies) {
      enemy.reload = Math.max(0, enemy.reload - dt);
      enemy.invulnerable = Math.max(0, enemy.invulnerable - dt);
      enemy.aiTimer -= dt;

      if (enemy.aiTimer <= 0) {
        enemy.dir = chooseEnemyDirection(enemy);
        enemy.aiTimer = 28 + Math.random() * 70;
      }

      moveTank(enemy, enemy.dir, dt);

      if (enemy.reload <= 0 && Math.random() < 0.025 + game.level * 0.003) {
        fireBullet(enemy);
        enemy.reload = enemy.reloadMax;
      }
    }
  }

  function chooseEnemyDirection(enemy) {
    const p = game.player;
    const options = ["up", "down", "left", "right"];
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const preferred = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? "right" : "left")
      : (dy > 0 ? "down" : "up");
    const towardBase = Math.random() < 0.22 ? "down" : preferred;
    return Math.random() < 0.65 ? towardBase : options[Math.floor(Math.random() * options.length)];
  }

  function moveTank(tank, dir, dt) {
    tank.dir = dir;
    const vector = dirs[dir];
    const speed = tank.speed * dt;
    const next = {
      x: tank.x + vector.x * speed,
      y: tank.y + vector.y * speed,
      size: tank.size
    };

    if (!collides(next, tank)) {
      tank.x = clamp(next.x, TILE, WORLD - TILE - tank.size);
      tank.y = clamp(next.y, TILE, WORLD - TILE - tank.size);
      const tile = tileAt(tank.x + tank.size / 2, tank.y + tank.size / 2);
      if (tile === "ice") {
        tank.slideX = vector.x * tank.speed * 0.9;
        tank.slideY = vector.y * tank.speed * 0.9;
      } else {
        tank.slideX *= 0.72;
        tank.slideY *= 0.72;
      }
    } else if (tank.kind === "enemy") {
      tank.aiTimer = 0;
    }
  }

  function applyIceSlide(tank, dt) {
    if (Math.abs(tank.slideX) + Math.abs(tank.slideY) < 0.05) return;
    const next = {
      x: tank.x + tank.slideX * dt,
      y: tank.y + tank.slideY * dt,
      size: tank.size
    };
    if (!collides(next, tank)) {
      tank.x = clamp(next.x, TILE, WORLD - TILE - tank.size);
      tank.y = clamp(next.y, TILE, WORLD - TILE - tank.size);
    }
    tank.slideX *= 0.94;
    tank.slideY *= 0.94;
  }

  function collides(rect, self) {
    const box = toBox(rect);
    if (box.left < TILE || box.top < TILE || box.right > WORLD - TILE || box.bottom > WORLD - TILE) return true;

    const startX = Math.floor(box.left / TILE);
    const endX = Math.floor((box.right - 1) / TILE);
    const startY = Math.floor(box.top / TILE);
    const endY = Math.floor((box.bottom - 1) / TILE);

    for (let y = startY; y <= endY; y += 1) {
      for (let x = startX; x <= endX; x += 1) {
        const tile = game.map[y]?.[x];
        if (tile === "brick" || tile === "steel" || tile === "water" || tile === "base") return true;
      }
    }

    const tanks = [game.player, ...game.enemies].filter(Boolean);
    for (const tank of tanks) {
      if (tank === self) continue;
      if (intersects(box, toBox(tank))) return true;
    }

    return false;
  }

  function fireBullet(tank) {
    const vector = dirs[tank.dir];
    const cx = tank.x + tank.size / 2;
    const cy = tank.y + tank.size / 2;
    const speed = tank.kind === "player" ? 6.6 : 5.1;
    game.bullets.push({
      x: cx + vector.x * 18 - 4,
      y: cy + vector.y * 18 - 4,
      size: 8,
      dir: tank.dir,
      owner: tank.kind,
      speed,
      power: tank.kind === "player" && game.powerTimer > 0 ? 2 : 1
    });
    playTone(260, 0.035, "square", 0.035);
  }

  function updateBullets(dt) {
    for (let i = game.bullets.length - 1; i >= 0; i -= 1) {
      const bullet = game.bullets[i];
      const vector = dirs[bullet.dir];
      bullet.x += vector.x * bullet.speed * dt;
      bullet.y += vector.y * bullet.speed * dt;

      if (bullet.x < TILE || bullet.y < TILE || bullet.x > WORLD - TILE || bullet.y > WORLD - TILE) {
        explode(bullet.x, bullet.y, "#e8e2c2", 5);
        game.bullets.splice(i, 1);
        continue;
      }

      if (bulletHitsTile(bullet)) {
        game.bullets.splice(i, 1);
        continue;
      }

      if (bullet.owner === "player") {
        const hitIndex = game.enemies.findIndex((enemy) => intersects(toBox(bullet), toBox(enemy)));
        if (hitIndex >= 0) {
          damageEnemy(hitIndex, bullet);
          game.bullets.splice(i, 1);
        }
      } else if (game.player && game.player.invulnerable <= 0 && game.shieldTimer <= 0 && intersects(toBox(bullet), toBox(game.player))) {
        game.bullets.splice(i, 1);
        loseLife();
      }
    }
  }

  function bulletHitsTile(bullet) {
    const cx = bullet.x + bullet.size / 2;
    const cy = bullet.y + bullet.size / 2;
    const tx = Math.floor(cx / TILE);
    const ty = Math.floor(cy / TILE);
    const tile = game.map[ty]?.[tx];

    if (!tile || tile === "forest" || tile === "ice" || tile === "water") return false;

    if (tile === "base") {
      destroyBase(tx, ty);
      return true;
    }

    if (tile === "brick") {
      game.map[ty][tx] = "";
      explode(cx, cy, "#c86f43", 8);
      playTone(110, 0.055, "sawtooth", 0.03);
      return true;
    }

    if (tile === "steel") {
      if (bullet.power > 1) {
        game.map[ty][tx] = "";
        explode(cx, cy, "#d9dee0", 10);
      } else {
        explode(cx, cy, "#d9dee0", 5);
      }
      playTone(80, 0.045, "triangle", 0.025);
      return true;
    }

    return false;
  }

  function damageEnemy(index, bullet) {
    const enemy = game.enemies[index];
    if (enemy.invulnerable > 0) return;
    enemy.hp -= bullet.power;
    explode(enemy.x + 14, enemy.y + 14, enemy.color, 12);
    playTone(150, 0.06, "square", 0.04);

    if (enemy.hp <= 0) {
      game.score += 100 + game.level * 10;
      game.tanksDestroyed += 1;
      maybeDropPowerup(enemy.x + enemy.size / 2, enemy.y + enemy.size / 2);
      game.enemies.splice(index, 1);
      if (game.score > bestScore) {
        bestScore = game.score;
        localStorage.setItem("tankBattleBest", String(bestScore));
      }
    }
  }

  function loseLife() {
    game.lives -= 1;
    explode(game.player.x + 14, game.player.y + 14, "#f2c14e", 28);
    playTone(70, 0.18, "sawtooth", 0.06);

    if (game.lives <= 0) {
      endGame("坦克被击毁");
      return;
    }

    game.player = makeTank(PLAYER_SPAWN_X * TILE, PLAYER_SPAWN_Y * TILE, "up", "player", game.level);
    game.shieldTimer = 160;
  }

  function endGame(reason) {
    game.gameOver = true;
    game.running = false;
    game.message = "游戏结束";
    draw();
    updateHud(reason);
    overlay.querySelector("h1").textContent = "游戏结束";
    overlay.querySelector("p").textContent = `${reason}，最终得分 ${game.score}`;
    startButton.textContent = "再来一局";
    overlay.classList.remove("is-hidden");
  }

  function destroyBase(tx, ty) {
    if (!game.baseAlive) return;
    game.baseAlive = false;
    explode(tx * TILE + 16, ty * TILE + 16, "#f2c14e", 26);
    explode((BASE_X + 1) * TILE, BASE_Y * TILE + 16, "#83776a", 34);
    playTone(58, 0.28, "sawtooth", 0.07);
    endGame("基地被毁");
  }

  function spawnEnemy() {
    const spawnPoints = [
      { x: TILE, y: TILE },
      { x: 12 * TILE, y: TILE },
      { x: 24 * TILE, y: TILE }
    ];
    const point = spawnPoints[game.enemySpawned % spawnPoints.length];
    const probe = { x: point.x, y: point.y, size: 28 };
    if (collides(probe, null)) {
      game.spawnTimer = 30;
      return;
    }
    game.enemies.push(makeTank(point.x, point.y, "down", "enemy", game.level));
    game.enemySpawned += 1;
    explode(point.x + 14, point.y + 14, "#f4f1df", 10);
  }

  function maybeDropPowerup(x, y) {
    if (Math.random() > 0.22) return;
    const kinds = ["star", "shield", "freeze", "bomb", "life", "repair"];
    game.powerups.push({
      x: clamp(x - 14, TILE, WORLD - TILE - 28),
      y: clamp(y - 14, TILE, WORLD - TILE - 28),
      size: 28,
      kind: kinds[Math.floor(Math.random() * kinds.length)],
      ttl: 620
    });
  }

  function checkPowerups() {
    for (let i = game.powerups.length - 1; i >= 0; i -= 1) {
      const item = game.powerups[i];
      item.ttl -= 1;
      if (item.ttl <= 0) {
        game.powerups.splice(i, 1);
        continue;
      }

      if (intersects(toBox(item), toBox(game.player))) {
        applyPowerup(item.kind);
        game.powerups.splice(i, 1);
      }
    }
  }

  function applyPowerup(kind) {
    const labels = {
      star: "火力强化",
      shield: "护盾",
      freeze: "定身",
      bomb: "全屏爆破",
      life: "生命 +1",
      repair: "基地修复"
    };

    if (kind === "star") game.powerTimer = 520;
    if (kind === "shield") game.shieldTimer = 420;
    if (kind === "freeze") game.freezeTimer = 320;
    if (kind === "bomb") {
      game.enemies.forEach((enemy) => explode(enemy.x + 14, enemy.y + 14, enemy.color, 20));
      game.score += game.enemies.length * 100;
      game.enemies = [];
    }
    if (kind === "life") game.lives += 1;
    if (kind === "repair") repairBase();

    game.message = labels[kind];
    game.messageTimer = 100;
    playTone(520, 0.11, "triangle", 0.05);
  }

  function repairBase() {
    [[12, 23], [13, 23], [11, 24], [14, 24], [11, 23], [14, 23]].forEach(([x, y]) => {
      game.map[y][x] = "steel";
    });
    game.map[BASE_Y][BASE_X] = "base";
    game.map[BASE_Y][BASE_X + 1] = "base";
    game.baseAlive = true;
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i -= 1) {
      const p = game.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) game.particles.splice(i, 1);
    }
  }

  function explode(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      game.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 18 + Math.random() * 22,
        color
      });
    }
  }

  function draw() {
    ctx.clearRect(0, 0, WORLD, WORLD);
    ctx.fillStyle = "#151810";
    ctx.fillRect(0, 0, WORLD, WORLD);
    drawGrid();
    drawMap(false);
    drawPowerups();
    drawBullets();
    drawTank(game.player);
    game.enemies.forEach(drawTank);
    drawMap(true);
    drawParticles();
    drawMessage();
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * TILE, 0);
      ctx.lineTo(i * TILE, WORLD);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * TILE);
      ctx.lineTo(WORLD, i * TILE);
      ctx.stroke();
    }
  }

  function drawMap(foreground) {
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const tile = game.map[y][x];
        if (!tile) continue;
        if (foreground !== (tile === "forest")) {
          if (tile === "forest") continue;
          if (foreground) continue;
        }
        drawTile(x, y, tile);
      }
    }
  }

  function drawTile(x, y, type) {
    const px = x * TILE;
    const py = y * TILE;
    ctx.save();
    if (type === "brick") {
      ctx.fillStyle = tileColor.brick;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = "#743624";
      ctx.lineWidth = 2;
      for (let yy = 8; yy < TILE; yy += 8) {
        ctx.beginPath();
        ctx.moveTo(px, py + yy);
        ctx.lineTo(px + TILE, py + yy);
        ctx.stroke();
      }
      for (let xx = 10; xx < TILE; xx += 10) {
        ctx.beginPath();
        ctx.moveTo(px + xx, py);
        ctx.lineTo(px + xx, py + TILE);
        ctx.stroke();
      }
    } else if (type === "steel") {
      ctx.fillStyle = tileColor.steel;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = "#747b82";
      ctx.fillRect(px + 5, py + 5, 8, 8);
      ctx.fillRect(px + 19, py + 19, 8, 8);
    } else if (type === "water") {
      ctx.fillStyle = tileColor.water;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.beginPath();
      ctx.moveTo(px + 4, py + 12);
      ctx.quadraticCurveTo(px + 12, py + 6, px + 20, py + 12);
      ctx.quadraticCurveTo(px + 25, py + 16, px + 30, py + 12);
      ctx.stroke();
    } else if (type === "forest") {
      ctx.fillStyle = "rgba(63, 125, 68, 0.78)";
      ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = "rgba(120, 198, 163, 0.28)";
      ctx.fillRect(px + 5, py + 5, 10, 20);
      ctx.fillRect(px + 18, py + 8, 8, 16);
    } else if (type === "ice") {
      ctx.fillStyle = tileColor.ice;
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = "rgba(42, 120, 166, 0.35)";
      ctx.beginPath();
      ctx.moveTo(px + 6, py + 22);
      ctx.lineTo(px + 22, py + 8);
      ctx.stroke();
    } else if (type === "base") {
      if (x === BASE_X) drawBase(px, py);
    }
    ctx.restore();
  }

  function drawBase(px, py) {
    ctx.fillStyle = "#0c0d0b";
    ctx.fillRect(px, py, TILE * 2, TILE);
    ctx.strokeStyle = game.baseAlive ? "#5b5943" : "#3a332d";
    ctx.lineWidth = 2;
    ctx.strokeRect(px + 1, py + 1, TILE * 2 - 2, TILE - 2);

    if (!game.baseAlive) {
      ctx.fillStyle = "#2d2925";
      ctx.fillRect(px + 7, py + 22, 50, 7);
      ctx.fillStyle = "#82796d";
      ctx.fillRect(px + 9, py + 13, 11, 9);
      ctx.fillRect(px + 26, py + 9, 12, 14);
      ctx.fillRect(px + 44, py + 12, 10, 10);
      ctx.strokeStyle = "#5a5149";
      ctx.beginPath();
      ctx.moveTo(px + 6, py + 7);
      ctx.lineTo(px + 20, py + 18);
      ctx.lineTo(px + 14, py + 29);
      ctx.moveTo(px + 58, py + 6);
      ctx.lineTo(px + 43, py + 18);
      ctx.lineTo(px + 51, py + 29);
      ctx.moveTo(px + 27, py + 6);
      ctx.lineTo(px + 36, py + 28);
      ctx.stroke();
      return;
    }

    ctx.fillStyle = "#a9a69b";
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 5);
    ctx.lineTo(px + 38, py + 13);
    ctx.lineTo(px + 58, py + 9);
    ctx.lineTo(px + 49, py + 18);
    ctx.lineTo(px + 58, py + 24);
    ctx.lineTo(px + 42, py + 24);
    ctx.lineTo(px + 35, py + 20);
    ctx.lineTo(px + 35, py + 28);
    ctx.lineTo(px + 29, py + 28);
    ctx.lineTo(px + 29, py + 20);
    ctx.lineTo(px + 22, py + 24);
    ctx.lineTo(px + 6, py + 24);
    ctx.lineTo(px + 15, py + 18);
    ctx.lineTo(px + 6, py + 9);
    ctx.lineTo(px + 26, py + 13);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#3a3833";
    ctx.fillRect(px + 30, py + 12, 4, 4);
    ctx.fillRect(px + 22, py + 20, 5, 4);
    ctx.fillRect(px + 37, py + 20, 5, 4);
  }

  function drawTank(tank) {
    if (!tank) return;
    const x = tank.x;
    const y = tank.y;
    const s = tank.size;
    const blink = tank.invulnerable > 0 && Math.floor(tank.invulnerable / 6) % 2 === 0;
    if (blink) return;

    ctx.save();
    ctx.translate(x + s / 2, y + s / 2);
    ctx.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[tank.dir]);

    ctx.fillStyle = tank.color;
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.fillStyle = "rgba(0,0,0,0.36)";
    ctx.fillRect(-s / 2 + 3, -s / 2 + 3, 6, s - 6);
    ctx.fillRect(s / 2 - 9, -s / 2 + 3, 6, s - 6);
    ctx.fillStyle = "#272b22";
    ctx.fillRect(-4, -s / 2 - 8, 8, 20);
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (tank.kind === "player" && game.shieldTimer > 0) {
      ctx.strokeStyle = "rgba(120,198,163,0.75)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x + s / 2, y + s / 2, 22 + Math.sin(performance.now() / 90) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawBullets() {
    ctx.fillStyle = "#fff8df";
    for (const bullet of game.bullets) {
      ctx.fillRect(bullet.x, bullet.y, bullet.size, bullet.size);
    }
  }

  function drawPowerups() {
    const icons = {
      star: "★",
      shield: "◆",
      freeze: "Ⅱ",
      bomb: "✹",
      life: "+",
      repair: "▣"
    };
    for (const item of game.powerups) {
      if (item.ttl < 120 && Math.floor(item.ttl / 10) % 2 === 0) continue;
      ctx.fillStyle = "#1f261d";
      ctx.fillRect(item.x, item.y, item.size, item.size);
      ctx.strokeStyle = "#f2c14e";
      ctx.strokeRect(item.x + 1, item.y + 1, item.size - 2, item.size - 2);
      ctx.fillStyle = item.kind === "freeze" ? "#c8edf4" : "#f2c14e";
      ctx.font = "bold 20px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(icons[item.kind], item.x + item.size / 2, item.y + item.size / 2 + 1);
    }
  }

  function drawParticles() {
    for (const p of game.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 30));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function drawMessage() {
    if (game.messageTimer <= 0) return;
    ctx.save();
    ctx.fillStyle = "rgba(17, 19, 15, 0.72)";
    ctx.fillRect(WORLD / 2 - 130, WORLD / 2 - 38, 260, 76);
    ctx.strokeStyle = "#f2c14e";
    ctx.strokeRect(WORLD / 2 - 130, WORLD / 2 - 38, 260, 76);
    ctx.fillStyle = "#f4f1df";
    ctx.font = "bold 28px Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(game.message, WORLD / 2, WORLD / 2);
    ctx.restore();
  }

  function updateHud(state) {
    if (!game) return;
    scoreEl.textContent = game.score;
    bestEl.textContent = bestScore;
    livesEl.textContent = game.lives;
    levelEl.textContent = game.level;
    enemyEl.textContent = Math.max(0, game.enemyStock - game.enemySpawned + game.enemies.length);
    stateEl.textContent = state;
  }

  function tileAt(x, y) {
    return game.map[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] || "";
  }

  function toBox(obj) {
    return {
      left: obj.x,
      top: obj.y,
      right: obj.x + obj.size,
      bottom: obj.y + obj.size
    };
  }

  function intersects(a, b) {
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function playTone(freq, duration, type, gain) {
    if (!audioEnabled) return;
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const amp = audioCtx.createGain();
      osc.frequency.value = freq;
      osc.type = type;
      amp.gain.value = gain;
      amp.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(amp).connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      audioEnabled = false;
    }
  }

  startButton.addEventListener("click", startGame);
  restartButton.addEventListener("click", startGame);
  pauseButton.addEventListener("click", () => {
    if (!game || !game.running) return;
    game.paused = !game.paused;
    stateEl.textContent = game.paused ? "暂停" : "战斗";
  });
  soundButton.addEventListener("click", () => {
    audioEnabled = !audioEnabled;
    soundButton.textContent = audioEnabled ? "♪" : "×";
  });

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "enter"].includes(key)) event.preventDefault();
    if (key === "p" && game && game.running) {
      game.paused = !game.paused;
      updateHud(game.paused ? "暂停" : "战斗");
      return;
    }
    keys.add(key);
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.key.toLowerCase());
  });

  canvas.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    mouseFire = true;
    queuedMouseFire = true;
  });

  window.addEventListener("mouseup", (event) => {
    if (event.button === 0) mouseFire = false;
  });

  document.querySelectorAll(".pad button").forEach((button) => {
    const dir = button.dataset.dir;
    const press = (event) => {
      event.preventDefault();
      button.classList.add("is-active");
      if (dir === "fire") touch.fire = true;
      else touch.dir = dir;
    };
    const release = (event) => {
      event.preventDefault();
      button.classList.remove("is-active");
      if (dir === "fire") touch.fire = false;
      else if (touch.dir === dir) touch.dir = null;
    };
    button.addEventListener("pointerdown", press);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("pointerleave", release);
  });

  game = createGame();
  loadLevel(1);
  draw();
  updateHud("待命");
})();
