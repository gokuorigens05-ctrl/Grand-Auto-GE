class Vehicle {
  constructor(x, y, angle, color, isAI = true) {
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.color = color;
    this.width = 48;
    this.height = 26;
    this.speed = 0;
    this.maxSpeed = isAI ? 3.2 : 6.8;
    this.reverseMax = -2.8;
    this.accel = 0.18;
    this.friction = 0.05;
    this.turnSpeed = 0.055;
    this.isAI = isAI;
    this.driver = null; // 'player' | 'npc' | null

    // Propriedades para IA de trânsito
    this.targetX = x;
    this.targetY = y;
    this.stuckTimer = 0;
    this.lastX = x;
    this.lastY = y;
  }

  getCollisionRadius() {
    return 18;
  }

  updatePlayerControl(keys) {
    const forward = keys['KeyW'] || keys['ArrowUp'];
    const backward = keys['KeyS'] || keys['ArrowDown'];
    const left = keys['KeyA'] || keys['ArrowLeft'];
    const right = keys['KeyD'] || keys['ArrowRight'];
    const handbrake = keys['Space'];

    if (forward) {
      this.speed += this.accel;
    } else if (backward) {
      this.speed -= this.accel * 0.85;
    } else {
      if (Math.abs(this.speed) < this.friction) {
        this.speed = 0;
      } else {
        this.speed -= Math.sign(this.speed) * this.friction;
      }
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

    if (!CityMap.checkBuildingCollision(nextX, this.y, this.getCollisionRadius())) {
      this.x = nextX;
    } else {
      this.speed *= -0.3;
    }

    if (!CityMap.checkBuildingCollision(this.x, nextY, this.getCollisionRadius())) {
      this.y = nextY;
    } else {
      this.speed *= -0.3;
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Sombra
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(-this.width / 2 + 4, -this.height / 2 + 4, this.width, this.height);

    // Carroceria
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.roundRect(-this.width / 2, -this.height / 2, this.width, this.height, 5);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#111';
    ctx.stroke();

    // Para-brisa dianteiro e traseiro
    ctx.fillStyle = '#2c3e50';
    ctx.fillRect(4, -this.height / 2 + 3, 9, this.height - 6);
    ctx.fillRect(-16, -this.height / 2 + 4, 6, this.height - 8);

    // Teto
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(-9, -this.height / 2 + 4, 12, this.height - 8);

    // Faróis dianteiros
    ctx.fillStyle = '#f9e79f';
    ctx.fillRect(this.width / 2 - 3, -this.height / 2 + 2, 3, 5);
    ctx.fillRect(this.width / 2 - 3, this.height / 2 - 7, 3, 5);

    // Lanternas traseiras
    ctx.fillStyle = '#e74c3c';
    ctx.fillRect(-this.width / 2, -this.height / 2 + 2, 2, 5);
    ctx.fillRect(-this.width / 2, this.height / 2 - 7, 2, 5);

    ctx.restore();
  }
}

class Pedestrian {
  constructor(x, y, isPlayer = false) {
    this.x = x;
    this.y = y;
    this.radius = 10;
    this.angle = Math.random() * Math.PI * 2;
    this.speed = isPlayer ? 2.8 : 1.1;
    this.isPlayer = isPlayer;
    this.inVehicle = null;
    this.shirtColor = isPlayer
      ? '#f5b041'
      : ['#e74c3c', '#3498db', '#9b59b6', '#1abc9c', '#ecf0f1', '#e67e22'][
          Math.floor(Math.random() * 6)
        ];
    this.wanderTimer = Math.random() * 120;
    this.panicTimer = 0;
  }

  updatePlayer(keys) {
    if (this.inVehicle) {
      this.x = this.inVehicle.x;
      this.y = this.inVehicle.y;
      return;
    }

    let dx = 0;
    let dy = 0;
    if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
    if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.angle = Math.atan2(dy, dx);

      const nextX = this.x + dx * this.speed;
      const nextY = this.y + dy * this.speed;

      if (!CityMap.checkBuildingCollision(nextX, this.y, this.radius)) {
        this.x = nextX;
      }
      if (!CityMap.checkBuildingCollision(this.x, nextY, this.radius)) {
        this.y = nextY;
      }
    }
  }

  updateNPC(vehicles) {
    if (this.inVehicle) return;

    // Foge se um carro passar muito perto buzinando ou em alta velocidade
    let currentSpeed = this.speed;
    if (this.panicTimer > 0) {
      this.panicTimer--;
      currentSpeed = 2.4;
    } else {
      for (const v of vehicles) {
        const dist = Math.hypot(this.x - v.x, this.y - v.y);
        if (dist < 65 && Math.abs(v.speed) > 1.5) {
          this.angle = Math.atan2(this.y - v.y, this.x - v.x);
          this.panicTimer = 60;
          break;
        }
      }
    }

    this.wanderTimer--;
    if (this.wanderTimer <= 0 && this.panicTimer <= 0) {
      this.angle += (Math.random() - 0.5) * 1.4;
      this.wanderTimer = 80 + Math.random() * 140;
    }

    const isBlocked = (tx, ty) =>
      CityMap.checkBuildingCollision(tx, ty, this.radius) ||
      (this.panicTimer <= 0 && CityMap.isRoad(tx, ty));

    let nextX = this.x + Math.cos(this.angle) * currentSpeed;
    let nextY = this.y + Math.sin(this.angle) * currentSpeed;

    if (!isBlocked(nextX, nextY)) {
      this.x = nextX;
      this.y = nextY;
    } else {
      // Testa direções alternativas para sair da borda sem girar parado
      const testAngles = [
        this.angle + Math.PI / 2,
        this.angle - Math.PI / 2,
        this.angle + Math.PI,
        this.angle + Math.PI * 0.75,
        this.angle - Math.PI * 0.75
      ];

      for (const candidate of testAngles) {
        const cx = this.x + Math.cos(candidate) * currentSpeed;
        const cy = this.y + Math.sin(candidate) * currentSpeed;
        if (!isBlocked(cx, cy)) {
          this.angle = candidate;
          this.x = cx;
          this.y = cy;
          this.wanderTimer = 60 + Math.random() * 90;
          break;
        }
      }
    }
  }

  scareFrom(sourceX, sourceY) {
    const dist = Math.hypot(this.x - sourceX, this.y - sourceY);
    if (dist < 180) {
      this.angle = Math.atan2(this.y - sourceY, this.x - sourceX);
      this.panicTimer = 90;
    }
  }

  draw(ctx) {
    if (this.inVehicle) return;

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    // Sombra
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.arc(2, 2, this.radius, 0, Math.PI * 2);
    ctx.fill();

    // Ombros / Corpo
    ctx.fillStyle = this.shirtColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.radius * 0.75, this.radius * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#111';
    ctx.stroke();

    // Cabeça
    ctx.fillStyle = '#f5cba7';
    ctx.beginPath();
    ctx.arc(2, 0, this.radius * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
