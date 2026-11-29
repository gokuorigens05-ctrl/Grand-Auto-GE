const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const menuOverlay = document.getElementById('menu-overlay');
const btnPlay = document.getElementById('btn-play');
const hud = document.getElementById('hud');
const statusBox = document.getElementById('status-box');
const hintBox = document.getElementById('hint-box');

let gameRunning = false;
const keys = {};
let player = null;
let npcs = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function initGame() {
  CityMap.init();
  TrafficManager.init();

  // Posiciona jogador na calçada da praça central (bloco 8..10, totalmente livre)
  const startX = 8 * CityMap.tileSize + 255;
  const startY = 8 * CityMap.tileSize + 255;
  player = new Pedestrian(startX, startY, true);

  // Gera pedestres pelas calçadas
  npcs = [];
  for (let i = 0; i < 45; i++) {
    let px, py;
    do {
      px = Math.random() * CityMap.width;
      py = Math.random() * CityMap.height;
    } while (CityMap.checkBuildingCollision(px, py, 14) || CityMap.isRoad(px, py));
    npcs.push(new Pedestrian(px, py, false));
  }
}

function handleVehicleInteraction() {
  if (!player) return;

  // Sair do veículo atual
  if (player.inVehicle) {
    const v = player.inVehicle;
    const exitOffset = 32;
    const exitX = v.x + Math.cos(v.angle - Math.PI / 2) * exitOffset;
    const exitY = v.y + Math.sin(v.angle - Math.PI / 2) * exitOffset;

    if (!CityMap.checkBuildingCollision(exitX, exitY, player.radius)) {
      player.x = exitX;
      player.y = exitY;
    } else {
      player.x = v.x - Math.cos(v.angle - Math.PI / 2) * exitOffset;
      player.y = v.y - Math.sin(v.angle - Math.PI / 2) * exitOffset;
    }

    v.driver = null;
    v.isAI = false; // Veículo fica estacionado onde o jogador deixou
    player.inVehicle = null;
    return;
  }

  // Procurar veículo próximo para entrar/roubar
  let nearest = null;
  let minDist = 60;
  for (const v of TrafficManager.vehicles) {
    const d = Math.hypot(player.x - v.x, player.y - v.y);
    if (d < minDist) {
      minDist = d;
      nearest = v;
    }
  }

  if (nearest) {
    // Se havia um motorista NPC, ele sai correndo assustado
    if (nearest.driver === 'npc') {
      const ejectedNpc = new Pedestrian(
        nearest.x + Math.cos(nearest.angle + Math.PI / 2) * 28,
        nearest.y + Math.sin(nearest.angle + Math.PI / 2) * 28,
        false
      );
      ejectedNpc.scareFrom(nearest.x, nearest.y);
      npcs.push(ejectedNpc);
    }

    nearest.driver = 'player';
    nearest.isAI = false;
    nearest.maxSpeed = 6.8;
    player.inVehicle = nearest;
  }
}

function honkHorn() {
  if (!player || !player.inVehicle) return;
  const v = player.inVehicle;
  for (const npc of npcs) {
    npc.scareFrom(v.x, v.y);
  }
}

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (!gameRunning) return;

  if (e.code === 'KeyE' || e.code === 'KeyF') {
    handleVehicleInteraction();
  }
  if (e.code === 'KeyH' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    honkHorn();
  }
});

window.addEventListener('keyup', e => {
  keys[e.code] = false;
});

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
      const a = list[i];
      const b = list[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 34;

      if (dist > 0 && dist < minDist) {
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;

        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;

        // Troca leve de impulso
        const avgSpeed = (a.speed + b.speed) * 0.45;
        a.speed = avgSpeed * 0.8;
        b.speed = avgSpeed * 0.8;
      }
    }
  }
}

function updateHUD() {
  if (player.inVehicle) {
    const kmh = Math.round(Math.abs(player.inVehicle.speed) * 18);
    statusBox.textContent = `Dirigindo (${kmh} km/h)`;
    hintBox.textContent = 'Pressione E ou F para sair do carro';
  } else {
    statusBox.textContent = 'A pé';
    const nearCar = TrafficManager.vehicles.some(
      v => Math.hypot(player.x - v.x, player.y - v.y) < 60
    );
    hintBox.textContent = nearCar ? 'Pressione E ou F para roubar/entrar no veículo' : '';
  }
}

function gameLoop() {
  if (!gameRunning) return;

  // Atualizações
  if (player.inVehicle) {
    player.inVehicle.updatePlayerControl(keys);
  }
  player.updatePlayer(keys);

  TrafficManager.update(player);
  resolveVehicleCollisions();

  for (const npc of npcs) {
    npc.updateNPC(TrafficManager.vehicles);
  }

  updateHUD();

  // Câmera centrada no jogador
  const camX = Math.max(0, Math.min(CityMap.width - canvas.width, player.x - canvas.width / 2));
  const camY = Math.max(0, Math.min(CityMap.height - canvas.height, player.y - canvas.height / 2));

  // Renderização
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.translate(-camX, -camY);

  CityMap.draw(ctx, camX, camY, canvas.width, canvas.height);

  for (const npc of npcs) {
    npc.draw(ctx);
  }

  for (const v of TrafficManager.vehicles) {
    v.draw(ctx);
  }

  player.draw(ctx);

  ctx.restore();

  requestAnimationFrame(gameLoop);
}
