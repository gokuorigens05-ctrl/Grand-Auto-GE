class Vehicle {
  constructor(x, y, angle, color, isAI = true) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.color = color;
    this.width = 52;
    this.height = 28;
    this.speed = 0;
    this.maxSpeed = isAI ? 3.4 : 7.2;
    this.reverseMax = -3.0;
    this.accel = 0.18;
    this.friction = 0.05;
    this.turnSpeed = 0.055;
    this.isAI = isAI;
    this.driver = null;

    this.targetX = x;
    this.targetY = y;
    this.stuckTimer = 0;
    this.lastX = x;
    this.lastY = y;
  }

  getCollisionRadius() { return 20; }

  updatePlayerControl(keys) {
    const forward = keys['KeyW'] || keys['ArrowUp'];
    const backward = keys['KeyS'] || keys['ArrowDown'];
    const left = keys['KeyA'] || keys['ArrowLeft'];
    const right = keys['KeyD'] || keys['ArrowRight'];
    const handbrake = keys['Space'];

    if (forward) this.speed += this.accel;
    else if (backward) this.speed -= this.accel * 0.85;
    else {
      if (Math.abs(this.speed) < this.friction) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * this.friction;
    }

    if (handbrake) {
      this.speed *= 0.88;
      if (Math.abs(this.speed) < 0.1) this.speed = 0;
    }

    this.speed = Math.max(this.reverseMax, Math.min(this.maxSpeed, this.speed));

    if (Math.abs(this.speed) > 0.15) {
      const dir = this.speed > 0 ? 1 : -1;
      const steerFactor = Math.min(1, Math.abs(this.speed) / 2.5);
      if (left) this.angle -= this.turnSpeed * dir * steerFactor;
      if (right) this.angle += this.turnSpeed * dir * steerFactor;
    }

    this.applyMovement();
  }

  applyMovement() {
    const nextX = this.x + Math.cos(this.angle) * this.speed;
    const nextY = this.y + Math.sin(this.angle) * this.speed;

    if (!CityMap.checkBuildingCollision(nextX, this.y, this.getCollisionRadius())) this.x = nextX;
    else this.speed *= -0.3;

    if (!CityMap.checkBuildingCollision(this.x, nextY, this.getCollisionRadius())) this.y = nextY;
    else this.speed *= -0.3;
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(-this.width / 2 + 5, -this.height / 2 + 5, this.width, this.height);

    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(-this.width / 2, -this.height / 2, this.width, this.height, 6);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111';
    ctx.stroke();

    ctx.fillStyle = '#2d3436';
    ctx.fillRect(4, -this.height / 2 + 3, 10, this.height - 6);
    ctx.fillRect(-18, -this.height / 2 + 4, 7, this.height - 8);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(-10, -this.height / 2 + 4, 14, this.height - 8);

    ctx.restore();
  }
}

class Pedestrian {
  constructor(x, y, isPlayer = false) {
    this.x = x;
    this.y = y;
    this.radius = 11;
    this.angle = Math.random() * Math.PI * 2;
    this.speed = isPlayer ? 3.0 : 1.2;
    this.isPlayer = isPlayer;
    this.inVehicle = null;
    this.dead = false;
    this.bloodPool = null; // { x, y, size }
    this.shirtColor = isPlayer ? '#e17055' : ['#d63031', '#0984e3', '#6c5ce7', '#00b894', '#fdcb6e', '#e84393'][Math.floor(Math.random() * 6)];
    this.wanderTimer = Math.random() * 120;
    this.panicTimer = 0;
    this.crossingRoad = false;
    this.crossTarget = null;
  }

  updatePlayer(keys) {
    if (this.dead || this.inVehicle) return;

    let dx = 0, dy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len; dy /= len;
      this.angle = Math.atan2(dy, dx);

      const nextX = this.x + dx * this.speed;
      const nextY = this.y + dy * this.speed;

      if (!CityMap.checkBuildingCollision(nextX, this.y, this.radius)) this.x = nextX;
      if (!CityMap.checkBuildingCollision(this.x, nextY, this.radius)) this.y = nextY;
    }
  }

  updateNPC(vehicles) {
    if (this.dead || this.inVehicle) return;

    let currentSpeed = this.speed;
    if (this.panicTimer > 0) {
      this.panicTimer--;
      currentSpeed = 2.6;
    } else {
      for (const v of vehicles) {
        const dist = Math.hypot(this.x - v.x, this.y - v.y);
        if (dist < 75 && Math.abs(v.speed) > 1.2) {
          this.angle = Math.atan2(this.y - v.y, this.x - v.x);
          this.panicTimer = 80;
          break;
        }
      }
    }

    // Regra: Atravessar rua apenas ocasionalmente nas faixas de pedestre
    if (!this.crossingRoad && Math.random() < 0.003 && this.panicTimer === 0) {
      this.crossingRoad = true;
      this.angle += (Math.random() > 0.5 ? 1 : -1) * (Math.PI / 2);
    }

    this.wanderTimer--;
    if (this.wanderTimer <= 0 && this.panicTimer === 0 && !this.crossingRoad) {
      this.angle += (Math.random() - 0.5) * 1.2;
      this.wanderTimer = 90 + Math.random() * 150;
    }

    const nextX = this.x + Math.cos(this.angle) * currentSpeed;
    const nextY = this.y + Math.sin(this.angle) * currentSpeed;

    // Mantém na calçada a menos que esteja atravessando
    const inRoad = CityMap.isRoad(nextX, nextY);
    if (CityMap.checkBuildingCollision(nextX, nextY, this.radius) || (!this.crossingRoad && inRoad && Math.random() < 0.85)) {
      this.angle += Math.PI * 0.8;
      this.crossingRoad = false;
    } else {
      this.x = nextX;
      this.y = nextY;
      if (this.crossingRoad && !inRoad) {
        this.crossingRoad = false; // Terminou de atravessar
      }
    }
  }

  kill(impactSpeed = 0) {
    if (this.dead) return;
    this.dead = this.isPlayer ? false : true; // Se player, main.js trata como WASTED
    
    // Cria poça de sangue fixa no chão
    this.bloodPool = {
      x: this.x + (Math.random() - 0.5) * 8,
      y: this.y + (Math.random() - 0.5) * 8,
      w: 24 + Math.random() * 14,
      h: 18 + Math.random() * 12
    };

    // Arremesso se atingido em alta velocidade
    if (impactSpeed > 3.0) {
      this.x += Math.cos(this.angle) * (impactSpeed * 12);
      this.y += Math.sin(this.angle) * (impactSpeed * 12);
    }
  }

  scareFrom(sourceX, sourceY) {
    if (this.dead) return;
    const dist = Math.hypot(this.x - sourceX, this.y - sourceY);
    if (dist < 200) {
      this.angle = Math.atan2(this.y - sourceY, this.x - sourceX);
      this.panicTimer = 100;
    }
  }

  draw(ctx) {
    if (this.inVehicle) return;

    // Desenha poça de sangue fixa no chão se estiver morto
    if (this.bloodPool) {
      ctx.fillStyle = '#8b0000';
      ctx.beginPath();
      ctx.ellipse(this.bloodPool.x, this.bloodPool.y, this.bloodPool.w, this.bloodPool.h, Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(this.x, this.y);
    if (this.dead) {
      ctx.rotate(Math.PI / 2); // Deitado no chão
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.arc(0, 0, this.radius, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = this.shirtColor;
      ctx.beginPath(); ctx.ellipse(0, 0, this.radius * 0.8, this.radius * 1.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5cba7';
      ctx.beginPath(); ctx.arc(6, 0, this.radius * 0.6, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.rotate(this.angle);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath(); ctx.arc(2, 2, this.radius, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = this.shirtColor;
      ctx.beginPath(); ctx.ellipse(0, 0, this.radius * 0.75, this.radius * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#111'; ctx.stroke();

      ctx.fillStyle = '#f5cba7';
      ctx.beginPath(); ctx.arc(2, 0, this.radius * 0.65, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
}
