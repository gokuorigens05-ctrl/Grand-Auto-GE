const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const menuOverlay = document.getElementById('menu-overlay');
const btnPlay = document.getElementById('btn-play');
const hud = document.getElementById('hud');
const statusBox = document.getElementById('status-box');
const hpVal = document.getElementById('hp-val');
const hintBox = document.getElementById('hint-box');
const wastedScreen = document.getElementById('wasted-screen');

let gameRunning = false;
const keys = {};
let player = null;
let npcs = [];
let playerHP = 100;
let isWasted = false;

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function initGame() {
  CityMap.init();
  TrafficManager.init();

  const startX = 8 * CityMap.tileSize + 250;
  const startY = 8 * CityMap.tileSize + 250;
  player = new Pedestrian(startX, startY, true);
  playerHP = 100;
  isWasted = false;
  wastedScreen.classList.remove('active');

  npcs = [];
  for (let i = 0; i < 50; i++) {
    let px, py;
    do {
      px = Math.random() * CityMap.width;
      py = Math.random() * CityMap.height;
    } while (CityMap.checkBuildingCollision(px, py, 16) || CityMap.isRoad(px, py));
    npcs.push(new Pedestrian(px, py, false));
  }
}

function triggerWasted() {
  if (isWasted) return;
  isWasted = true;
  if (player.inVehicle) {
    player.inVehicle.driver = null;
    player.inVehicle = null;
  }
  wastedScreen.classList.add('active');

  setTimeout(() => {
    initGame();
  }, 3200);
}

function damagePlayer(amount) {
  if (isWasted) return;
  playerHP = Math.max(0, playerHP - amount);
  if (playerHP <= 0) {
    triggerWasted();
  }
}

function handleVehicleInteraction() {
  if (!player || isWasted) return;

  if (player.inVehicle) {
    const v = player.inVehicle;
    const exitOffset = 36;
    const exitX = v.x + Math.cos(v.angle - Math.PI / 2) * exitOffset;
    const exitY = v.y + Math.sin(v.angle - Math.PI / 2) * exitOffset;

    if (!CityMap.checkBuildingCollision(exitX, exitY, player.radius)) {
      player.x = exitX; player.y = exitY;
    } else {
      player.x = v.x - Math.cos(v.angle - Math.PI / 2) * exitOffset;
      player.y = v.y - Math.sin(v.angle - Math.PI / 2) * exitOffset;
    }

    v.driver = null;
    v.isAI = false;
    player.inVehicle = null;
    return;
  }

  let nearest = null;
  let minDist = 65;
  for (const v of TrafficManager.vehicles) {
    const d = Math.hypot(player.x - v.x, player.y - v.y);
    if (d < minDist) { minDist = d; nearest = v; }
  }

  if (nearest) {
    if (nearest.driver === 'npc') {
      const ejectedNpc = new Pedestrian(nearest.x + 30, nearest.y + 30, false);
      ejectedNpc.scareFrom(nearest.x, nearest.y);
      npcs.push(ejectedNpc);
    }
    nearest.driver = 'player';
    nearest.isAI = false;
    nearest.maxSpeed = 7.2;
    player.inVehicle = nearest;
  }
}

function honkHorn() {
  if (!player || !player.inVehicle) return;
  const v = player.inVehicle;
  for (const npc of npcs) npc.scareFrom(v.x, v.y);
}

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!gameRunning || isWasted) return;
  if (e.code === 'KeyE' || e.code === 'KeyF') handleVehicleInteraction();
  if (e.code === 'KeyH' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') honkHorn();
});

window.addEventListener('keyup', e => { keys[e.code] = false; });

btnPlay.addEventListener('click', () => {
  menuOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  initGame();
  gameRunning = true;
  requestAnimationFrame(gameLoop);
});

function resolveVehicleCollisions() {
  const list = TrafficManager.vehicles;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0 && dist < 38) {
        const overlap = (38 - dist) * 0.5;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * overlap; a.y -= ny * overlap;
        b.x += nx * overlap; b.y += ny * overlap;
        const avg = (a.speed + b.speed) * 0.45;
        a.speed = avg * 0.8; b.speed = avg * 0.8;
      }
    }
  }
}

function updateHUD() {
  hpVal.textContent = playerHP;
  if (player.inVehicle) {
    const kmh = Math.round(Math.abs(player.inVehicle.speed) * 18);
    statusBox.textContent = `Dirigindo (${kmh} km/h)`;
    hintBox.textContent = 'Pressione E ou F para sair';
  } else {
    statusBox.textContent = 'A pé';
    const nearCar = TrafficManager.vehicles.some(v => Math.hypot(player.x - v.x, player.y - v.y) < 65);
    hintBox.textContent = nearCar ? 'Pressione E ou F para roubar veículo' : '';
  }
}

function gameLoop() {
  if (!gameRunning) return;

  if (!isWasted) {
    if (player.inVehicle) {
      player.inVehicle.updatePlayerControl(keys);
    }
    player.updatePlayer(keys);

    TrafficManager.update(player, npcs, (impactSpeed) => {
      damagePlayer(Math.round(impactSpeed * 12));
    });

    resolveVehicleCollisions();

    for (const npc of npcs) {
      npc.updateNPC(TrafficManager.vehicles);
      // Checa atropelamento do player pelo veículo do jogador ou IA
      if (!player.inVehicle) {
        for (const v of TrafficManager.vehicles) {
          if (Math.hypot(player.x - v.x, player.y - v.y) < 28 && Math.abs(v.speed) > 1.5) {
            damagePlayer(Math.round(Math.abs(v.speed) * 10));
          }
        }
      }
    }
  }

  updateHUD();

  const camX = Math.max(0, Math.min(CityMap.width - canvas.width, player.x - canvas.width / 2));
  const camY = Math.max(0, Math.min(CityMap.height - canvas.height, player.y - canvas.height / 2));

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-camX, -camY);

  CityMap.draw(ctx, camX, camY, canvas.width, canvas.height);

  for (const npc of npcs) npc.draw(ctx);
  for (const v of TrafficManager.vehicles) v.draw(ctx);
  player.draw(ctx);

  ctx.restore();

  requestAnimationFrame(gameLoop);
}
