const CityMap = {
  tileSize: 120,
  cols: 24,
  rows: 24,
  roadInterval: 4, // A cada 4 tiles há uma rua de mão dupla (2 tiles de largura)
  buildings: [],
  parks: [],
  roadNodes: [],

  init() {
    this.width = this.cols * this.tileSize;
    this.height = this.rows * this.tileSize;
    this.buildings = [];
    this.parks = [];
    this.roadNodes = [];

    // Identifica eixos das ruas (índices 0,1 | 4,5 | 8,9 | 12,13 | 16,17 | 20,21)
    this.roadIndices = [];
    for (let i = 0; i < this.cols; i += this.roadInterval) {
      this.roadIndices.push(i);
    }

    // Gera nós de interseção para navegação fluida dos carros
    for (const gx of this.roadIndices) {
      for (const gy of this.roadIndices) {
        this.roadNodes.push({
          gx,
          gy,
          x: gx * this.tileSize,
          y: gy * this.tileSize
        });
      }
    }

    // Gera quarteirões (prédios e praças)
    const buildingColors = ['#5d6d7e', '#7f8c8d', '#85929e', '#616a6b', '#566573', '#717d7e'];
    for (let bx = 0; bx < this.cols; bx += this.roadInterval) {
      for (let by = 0; by < this.rows; by += this.roadInterval) {
        const blockX = (bx + 2) * this.tileSize;
        const blockY = (by + 2) * this.tileSize;
        const blockSize = 2 * this.tileSize;

        // Praça central no meio da cidade
        if (bx === 8 && by === 8) {
          this.parks.push({
            x: blockX,
            y: blockY,
            w: blockSize,
            h: blockSize
          });
          continue;
        }

        // Calçada ao redor do quarteirão; prédios recuados 22px
        const pad = 22;
        const innerX = blockX + pad;
        const innerY = blockY + pad;
        const innerW = blockSize - pad * 2;
        const innerH = blockSize - pad * 2;

        // Divide o quarteirão em 2 ou 4 prédios
        const splitVert = (bx + by) % 2 === 0;
        if (splitVert) {
          const w1 = innerW * 0.48;
          const w2 = innerW * 0.48;
          this.buildings.push({
            x: innerX,
            y: innerY,
            w: w1,
            h: innerH,
            color: buildingColors[(bx + by) % buildingColors.length]
          });
          this.buildings.push({
            x: innerX + innerW - w2,
            y: innerY,
            w: w2,
            h: innerH,
            color: buildingColors[(bx + by + 2) % buildingColors.length]
          });
        } else {
          const h1 = innerH * 0.48;
          const h2 = innerH * 0.48;
          this.buildings.push({
            x: innerX,
            y: innerY,
            w: innerW,
            h: h1,
            color: buildingColors[(bx + by + 1) % buildingColors.length]
          });
          this.buildings.push({
            x: innerX,
            y: innerY + innerH - h2,
            w: innerW,
            h: h2,
            color: buildingColors[(bx + by + 3) % buildingColors.length]
          });
        }
      }
    }
  },

  isRoad(x, y) {
    const col = Math.floor(x / this.tileSize);
    const row = Math.floor(y / this.tileSize);
    const modX = ((col % this.roadInterval) + this.roadInterval) % this.roadInterval;
    const modY = ((row % this.roadInterval) + this.roadInterval) % this.roadInterval;
    return modX === 0 || modX === 1 || modY === 0 || modY === 1;
  },

  checkBuildingCollision(x, y, radius) {
    // Limites do mapa
    if (x - radius < 0 || x + radius > this.width || y - radius < 0 || y + radius > this.height) {
      return true;
    }
    for (const b of this.buildings) {
      const closestX = Math.max(b.x, Math.min(x, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(y, b.y + b.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
    return false;
  },

  draw(ctx, camX, camY, viewW, viewH) {
    // Fundo base (calçadas)
    ctx.fillStyle = '#95a5a6';
    ctx.fillRect(0, 0, this.width, this.height);

    // Ruas asfaltadas
    ctx.fillStyle = '#2c3e50';
    for (const idx of this.roadIndices) {
      const pos = idx * this.tileSize;
      const roadW = this.tileSize * 2;
      // Rua vertical
      ctx.fillRect(pos, 0, roadW, this.height);
      // Rua horizontal
      ctx.fillRect(0, pos, this.width, roadW);
    }

    // Faixas divisórias amarelas nas ruas (evitando cruzamentos)
    ctx.strokeStyle = '#f1c40f';
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 24]);

    for (const idx of this.roadIndices) {
      const center = (idx + 1) * this.tileSize;

      // Linhas verticais entre cruzamentos
      for (let r = 0; r < this.rows; r += this.roadInterval) {
        const yStart = (r + 2) * this.tileSize + 10;
        const yEnd = (r + this.roadInterval) * this.tileSize - 10;
        if (yEnd > yStart) {
          ctx.beginPath();
          ctx.moveTo(center, yStart);
          ctx.lineTo(center, yEnd);
          ctx.stroke();
        }
      }

      // Linhas horizontais entre cruzamentos
      for (let c = 0; c < this.cols; c += this.roadInterval) {
        const xStart = (c + 2) * this.tileSize + 10;
        const xEnd = (c + this.roadInterval) * this.tileSize - 10;
        if (xEnd > xStart) {
          ctx.beginPath();
          ctx.moveTo(xStart, center);
          ctx.lineTo(xEnd, center);
          ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);

    // Praças
    for (const p of this.parks) {
      ctx.fillStyle = '#27ae60';
      ctx.fillRect(p.x + 12, p.y + 12, p.w - 24, p.h - 24);
      // Caminhos na praça
      ctx.fillStyle = '#bdc3c7';
      ctx.fillRect(p.x + p.w / 2 - 12, p.y + 12, 24, p.h - 24);
      ctx.fillRect(p.x + 12, p.y + p.h / 2 - 12, p.w - 24, 24);
      // Fonte central
      ctx.fillStyle = '#3498db';
      ctx.beginPath();
      ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Prédios com sombra
    for (const b of this.buildings) {
      if (
        b.x + b.w < camX - 50 ||
        b.x > camX + viewW + 50 ||
        b.y + b.h < camY - 50 ||
        b.y > camY + viewH + 50
      ) {
        continue;
      }
      // Sombra
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(b.x + 10, b.y + 10, b.w, b.h);

      // Corpo do prédio
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Borda do telhado
      ctx.strokeStyle = '#2c3e50';
      ctx.lineWidth = 3;
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      // Detalhe interno no teto
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(b.x + 12, b.y + 12, b.w - 24, b.h - 24);
    }
  }
};
