const TrafficManager = {
  vehicles: [],
  targetTrafficCount: 24, // Quantidade constante de carros circulando
  colors: ['#e74c3c', '#3498db', '#ecf0f1', '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#e67e22'],

  init() {
    this.vehicles = [];
    for (let i = 0; i < this.targetTrafficCount; i++) {
      this.spawnTrafficVehicle(true);
    }
  },

  // Retorna o ponto exato de uma faixa de rolamento (mão direita)
  getLanePoint(node, dir) {
    const T = CityMap.tileSize;
    // Ruas têm 2 tiles de largura (240px). Centro = node.x + T
    // Mão direita conforme a direção:
    // 0: Direita (+X) -> faixa inferior (node.y + T * 1.5)
    // 1: Baixo (+Y)   -> faixa esquerda (node.x + T * 0.5)
    // 2: Esquerda (-X)-> faixa superior (node.y + T * 0.5)
    // 3: Cima (-Y)    -> faixa direita (node.x + T * 1.5)
    switch (dir) {
      case 0:
        return { x: node.x + T, y: node.y + T * 1.5, angle: 0 };
      case 1:
        return { x: node.x + T * 0.5, y: node.y + T, angle: Math.PI / 2 };
      case 2:
        return { x: node.x + T, y: node.y + T * 0.5, angle: Math.PI };
      case 3:
        return { x: node.x + T * 1.5, y: node.y + T, angle: -Math.PI / 2 };
    }
  },

  getNextNode(currentNode, dir) {
    const step = CityMap.roadInterval;
    let nextGx = currentNode.gx;
    let nextGy = currentNode.gy;

    if (dir === 0) nextGx += step;
    if (dir === 1) nextGy += step;
    if (dir === 2) nextGx -= step;
    if (dir === 3) nextGy -= step;

    return CityMap.roadNodes.find(n => n.gx === nextGx && n.gy === nextGy) || null;
  },

  chooseValidDirection(node, currentDir) {
    // Evita dar meia-volta (180 graus) a menos que esteja na borda do mapa
    const opposite = (currentDir + 2) % 4;
    const candidates = [0, 1, 2, 3].filter(d => d !== opposite && this.getNextNode(node, d) !== null);

    if (candidates.length === 0) {
      return opposite;
    }

    // Favorece seguir em frente (65% de chance) para o trânsito fluir rápido
    if (candidates.includes(currentDir) && Math.random() < 0.65) {
      return currentDir;
    }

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

      // Posiciona em um ponto ao longo do trecho entre os cruzamentos
      const t = 0.2 + Math.random() * 0.6;
      const spawnX = start.x + (end.x - start.x) * t;
      const spawnY = start.y + (end.y - start.y) * t;

      // Se não for início do jogo, evita nascer em cima da tela do jogador
      if (!anywhere && player) {
        const distPlayer = Math.hypot(spawnX - player.x, spawnY - player.y);
        if (distPlayer < 550) continue;
      }

      // Garante distância segura de outros carros
      const tooClose = this.vehicles.some(v => Math.hypot(v.x - spawnX, v.y - spawnY) < 110);
      if (tooClose) continue;

      const color = this.colors[Math.floor(Math.random() * this.colors.length)];
      const car = new Vehicle(spawnX, spawnY, start.angle, color, true);
      car.driver = 'npc';
      car.currentDir = dir;
      car.targetNode = nextNode;
      car.targetX = end.x;
      car.targetY = end.y;
      car.speed = car.maxSpeed;

      this.vehicles.push(car);
      return car;
    }
    return null;
  },

  update(player) {
    // Repõe veículos caso algum tenha sido roubado e abandonado ou removido
    const activeAICount = this.vehicles.filter(v => v.isAI && v.driver === 'npc').length;
    if (activeAICount < this.targetTrafficCount) {
      this.spawnTrafficVehicle(false, player);
    }

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];

      // Se for dirigido pelo jogador, o controle é feito no main.js
      if (v.driver === 'player') continue;

      // Carros abandonados pelo jogador permanecem estacionados sem bloquear o sistema
      if (!v.isAI || v.driver === null) {
        v.speed *= 0.9;
        if (Math.abs(v.speed) < 0.05) v.speed = 0;
        v.applyMovement();
        continue;
      }

      // --- Lógica de navegação da IA ---
      const distToTarget = Math.hypot(v.targetX - v.x, v.targetY - v.y);

      // Chegou perto do cruzamento alvo -> escolhe próximo trecho imediatamente (sem parar!)
      if (distToTarget < 38) {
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

      // Suaviza o ângulo em direção ao alvo
      const desiredAngle = Math.atan2(v.targetY - v.y, v.targetX - v.x);
      let angleDiff = desiredAngle - v.angle;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      v.angle += angleDiff * 0.14;

      // Sensor frontal apenas para carros na MESMA direção (evita travar em cruzamentos)
      let blockedAhead = false;
      for (const other of this.vehicles) {
        if (other === v) continue;
        const dx = other.x - v.x;
        const dy = other.y - v.y;
        const dist = Math.hypot(dx, dy);

        if (dist < 85) {
          const angleToOther = Math.atan2(dy, dx);
          let relAngle = angleToOther - v.angle;
          while (relAngle > Math.PI) relAngle -= Math.PI * 2;
          while (relAngle < -Math.PI) relAngle += Math.PI * 2;

          // Só freia se o obstáculo estiver diretamente no cone frontal (-25° a +25°)
          if (Math.abs(relAngle) < 0.45) {
            blockedAhead = true;
            break;
          }
        }
      }

      // Também reduz levemente se o jogador estiver a pé bem na frente
      if (!player.inVehicle) {
        const dx = player.x - v.x;
        const dy = player.y - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 75) {
          const angleToPlayer = Math.atan2(dy, dx);
          let relAngle = angleToPlayer - v.angle;
          while (relAngle > Math.PI) relAngle -= Math.PI * 2;
          while (relAngle < -Math.PI) relAngle += Math.PI * 2;
          if (Math.abs(relAngle) < 0.45) blockedAhead = true;
        }
      }

      if (blockedAhead) {
        v.speed = Math.max(0, v.speed - 0.25);
      } else {
        v.speed = Math.min(v.maxSpeed, v.speed + 0.12);
      }

      v.applyMovement();

      // Detector anti-travamento: se o carro ficar parado/preso por > 2.5 segundos, reposiciona longe do jogador
      const movedDist = Math.hypot(v.x - v.lastX, v.y - v.lastY);
      if (movedDist < 0.4) {
        v.stuckTimer++;
      } else {
        v.stuckTimer = 0;
        v.lastX = v.x;
        v.lastY = v.y;
      }

      if (v.stuckTimer > 150) {
        const distToPlayer = Math.hypot(v.x - player.x, v.y - player.y);
        if (distToPlayer > 450) {
          this.vehicles.splice(i, 1);
          this.spawnTrafficVehicle(false, player);
        } else {
          // Desengata localmente em direção ao alvo
          v.x += Math.cos(desiredAngle) * 12;
          v.y += Math.sin(desiredAngle) * 12;
          v.stuckTimer = 0;
        }
      }
    }
  }
};
