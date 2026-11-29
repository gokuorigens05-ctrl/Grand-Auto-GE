const TrafficManager = {
  vehicles: [],
  targetTrafficCount: 26,
  colors: ['#d63031', '#0984e3', '#dfe6e9', '#00b894', '#6c5ce7', '#e17055', '#00cec9', '#fab1a0'],

  init() {
    this.vehicles = [];
    for (let i = 0; i < this.targetTrafficCount; i++) {
      this.spawnTrafficVehicle(true);
    }
  },

  getLanePoint(node, dir) {
    const T = CityMap.tileSize;
    switch (dir) {
      case 0: return { x: node.x + T, y: node.y + T * 1.5, angle: 0 };
      case 1: return { x: node.x + T * 0.5, y: node.y + T, angle: Math.PI / 2 };
      case 2: return { x: node.x + T, y: node.y + T * 0.5, angle: Math.PI };
      case 3: return { x: node.x + T * 1.5, y: node.y + T, angle: -Math.PI / 2 };
    }
  },

  getNextNode(currentNode, dir) {
    const step = CityMap.roadInterval;
    let nextGx = currentNode.gx, nextGy = currentNode.gy;
    if (dir === 0) nextGx += step;
    if (dir === 1) nextGy += step;
    if (dir === 2) nextGx -= step;
    if (dir === 3) nextGy -= step;
    return CityMap.roadNodes.find(n => n.gx === nextGx && n.gy === nextGy) || null;
  },

  chooseValidDirection(node, currentDir) {
    const opposite = (currentDir + 2) % 4;
    const candidates = [0, 1, 2, 3].filter(d => d !== opposite && this.getNextNode(node, d) !== null);
    if (candidates.length === 0) return opposite;
    if (candidates.includes(currentDir) && Math.random() < 0.7) return currentDir;
    return candidates[Math.floor(Math.random() * candidates.length)];
  },

  spawnTrafficVehicle(anywhere = false, player = null) {
    const nodes = CityMap.roadNodes;
    for (let attempt = 0; attempt < 20; attempt++) {
      const node = nodes[Math.floor(Math.random() * nodes.length)];
      const dir = Math.floor(Math.random() * 4);
      const nextNode = this.getNextNode(node, dir);
      if (!nextNode) continue;

      const start = this.getLanePoint(node, dir);
      const end = this.getLanePoint(nextNode, dir);
      const t = 0.2 + Math.random() * 0.6;
      const spawnX = start.x + (end.x - start.x) * t;
      const spawnY = start.y + (end.y - start.y) * t;

      if (!anywhere && player && Math.hypot(spawnX - player.x, spawnY - player.y) < 600) continue;
      if (this.vehicles.some(v => Math.hypot(v.x - spawnX, v.y - spawnY) < 120)) continue;

      const color = this.colors[Math.floor(Math.random() * this.colors.length)];
      const car = new Vehicle(spawnX, spawnY, start.angle, color, true);
      car.driver = 'npc';
      car.currentDir = dir;
      car.targetNode = nextNode;
      car.targetX = end.x;
      car.targetY = end.y;
      car.speed = car.maxSpeed;
      car.annoyedTimer = 0; // Contador de irritação se bloqueado

      this.vehicles.push(car);
      return car;
    }
    return null;
  },

  update(player, npcs, onPlayerHit) {
    const activeAICount = this.vehicles.filter(v => v.isAI && v.driver === 'npc').length;
    if (activeAICount < this.targetTrafficCount) {
      this.spawnTrafficVehicle(false, player);
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.driver === 'player') continue;

      if (!v.isAI || v.driver === null) {
        v.speed *= 0.9;
        if (Math.abs(v.speed) < 0.05) v.speed = 0;
        v.applyMovement();
        continue;
      }

      const distToTarget = Math.hypot(v.targetX - v.x, v.targetY - v.y);
      if (distToTarget < 40) {
        const newDir = this.chooseValidDirection(v.targetNode, v.currentDir);
        const nextNode = this.getNextNode(v.targetNode, newDir);
        if (nextNode) {
          v.currentDir = newDir;
          v.targetNode = nextNode;
          const nextPoint = this.getLanePoint(nextNode, newDir);
          v.targetX = nextPoint.x;
          v.targetY = nextPoint.y;
        }
      }

      const desiredAngle = Math.atan2(v.targetY - v.y, v.targetX - v.x);
      let angleDiff = desiredAngle - v.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      v.angle += angleDiff * 0.14;

      // Detecção de obstáculos frontais (Carros, Pedestres e Jogador)
      let obstacleAhead = false;
      let blockingPlayer = false;

      // Checa jogador a pé
      if (!player.inVehicle && !player.dead) {
        const distP = Math.hypot(player.x - v.x, player.y - v.y);
        if (distP < 90) {
          const angleToP = Math.atan2(player.y - v.y, player.x - v.x);
          let rel = angleToP - v.angle;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          if (Math.abs(rel) < 0.5) {
            obstacleAhead = true;
            blockingPlayer = true;
          }
        }
      }

      // Checa outros veículos
      for (const other of this.vehicles) {
        if (other === v) continue;
        const distO = Math.hypot(other.x - v.x, other.y - v.y);
        if (distO < 80) {
          const angleToO = Math.atan2(other.y - v.y, other.x - v.x);
          let rel = angleToO - v.angle;
          while (rel > Math.PI) rel -= Math.PI * 2;
          while (rel < -Math.PI) rel += Math.PI * 2;
          if (Math.abs(rel) < 0.5) obstacleAhead = true;
        }
      }

      // Sistema de irritação e atropelamento
      if (blockingPlayer) {
        v.annoyedTimer++;
        if (v.annoyedTimer > 90) {
          // Motorista irritou-se e acelera para atropelar!
          v.speed = Math.min(v.maxSpeed * 1.3, v.speed + 0.2);
          if (Math.hypot(player.x - v.x, player.y - v.y) < 35) {
            onPlayerHit(v.speed);
          }
        } else {
          // Freia e avisa
          v.speed = Math.max(0, v.speed - 0.3);
        }
      } else if (obstacleAhead) {
        v.annoyedTimer = 0;
        v.speed = Math.max(0, v.speed - 0.25);
      } else {
        v.annoyedTimer = 0;
        v.speed = Math.min(v.maxSpeed, v.speed + 0.12);
      }

      v.applyMovement();

      // Atropelamento de NPCs pedestres
      for (const npc of npcs) {
        if (!npc.dead && Math.hypot(npc.x - v.x, npc.y - v.y) < 28) {
          npc.kill(v.speed);
        }
      }
    }
  }
};
