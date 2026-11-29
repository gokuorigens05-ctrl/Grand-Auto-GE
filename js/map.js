const CityMap = {
  tileSize: 140, // Aumentado para dar espaço a calçadas maiores
  cols: 22,
  rows: 22,
  roadInterval: 4,
  buildings: [],
  parks: [],
  crosswalks: [],
  roadNodes: [],

  init() {
    this.width = this.cols * this.tileSize;
    this.height = this.rows * this.tileSize;
    this.buildings = [];
    this.parks = [];
    this.crosswalks = [];
    this.roadNodes = [];

    this.roadIndices = [];
    for (let i = 0; i < this.cols; i += this.roadInterval) {
      this.roadIndices.push(i);
    }

    for (const gx of this.roadIndices) {
      for (const gy of this.roadIndices) {
        this.roadNodes.push({ gx, gy, x: gx * this.tileSize, y: gy * this.tileSize });
      }
    }

    // Gera faixas de pedestre nos cruzamentos
    for (const node of this.roadNodes) {
      const T = this.tileSize;
      const roadW = T * 2;
      // Faixas ao redor do cruzamento central
      this.crosswalks.push({ x: node.x + T - 6, y: node.y - 12, w: roadW + 12, h: 12 });
      this.crosswalks.push({ x: node.x - 12, y: node.y + T - 6, w: 12, h: roadW + 12 });
    }

    const buildingColors = ['#4a5568', '#2d3748', '#718096', '#2b6cb0', '#2c5282', '#319795'];
    
    for (let bx = 0; bx < this.cols; bx += this.roadInterval) {
      for (let by = 0; by < this.rows; by += this.roadInterval) {
        const blockX = (bx + 2) * this.tileSize;
        const blockY = (by + 2) * this.tileSize;
        const blockSize = 2 * this.tileSize;

        if (bx === 8 && by === 8) {
          this.parks.push({ x: blockX, y: blockY, w: blockSize, h: blockSize });
          continue;
        }

        // Calçada maior (padding 32px)
        const pad = 32;
        const innerX = blockX + pad;
        const innerY = blockY + pad;
        const innerW = blockSize - pad * 2;
        const innerH = blockSize - pad * 2;

        this.buildings.push({
          x: innerX,
          y: innerY,
          w: innerW,
          h: innerH,
          color: buildingColors[(bx + by) % buildingColors.length]
        });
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

  isSidewalk(x, y) {
    const col = Math.floor(x / this.tileSize);
    const row = Math.floor(y / this.tileSize);
    const modX = ((col % this.roadInterval) + this.roadInterval) % this.roadInterval;
    const modY = ((row % this.roadInterval) + this.roadInterval) % this.roadInterval;
    // Faixa externa do quarteirão que serve de calçada larga (mod 2 ou 3 se roadInterval = 4)
    return !this.isRoad(x, y) && (modX === 2 || modX === 3 || modY === 2 || modY === 3);
  },

  checkBuildingCollision(x, y, radius) {
    if (x - radius < 0 || x + radius > this.width || y - radius < 0 || y + radius > this.height) {
      return true;
    }
    for (const b of this.buildings) {
      const closestX = Math.max(b.x, Math.min(x, b.x + b.w));
      const closestY = Math.max(b.y, Math.min(y, b.y + b.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx * dx + dy * dy < radius * radius) return true;
    }
    return false;
  },

  draw(ctx, camX, camY, viewW, viewH) {
    // Fundo base (Calçadas detalhadas em tom cinza claro)
    ctx.fillStyle = '#b2bec3';
    ctx.fillRect(0, 0, this.width, this.height);

    // Ruas asfaltadas
    ctx.fillStyle = '#2d3436';
    for (const idx of this.roadIndices) {
      const pos = idx * this.tileSize;
      const roadW = this.tileSize * 2;
      ctx.fillRect(pos, 0, roadW, this.height);
      ctx.fillRect(0, pos, this.width, roadW);
    }

    // Meio-fio (borda da calçada)
    ctx.strokeStyle = '#636e72';
    ctx.lineWidth = 3;
    for (const idx of this.roadIndices) {
      const pos = idx * this.tileSize;
      const roadW = this.tileSize * 2;
      ctx.strokeRect(pos, 0, roadW, this.height);
      ctx.strokeRect(0, pos, this.width, roadW);
    }

    // Faixas de pedestre
    ctx.fillStyle = '#dfe6e9';
    for (const cw of this.crosswalks) {
      ctx.fillRect(cw.x, cw.y, cw.w, cw.h);
    }

    // Linhas divisórias amarelas
    ctx.strokeStyle = '#fdcb6e';
    ctx.lineWidth = 3;
    ctx.setLineDash([26, 26]);
    for (const idx of this.roadIndices) {
      const center = (idx + 1) * this.tileSize;
      for (let r = 0; r < this.rows; r += this.roadInterval) {
        const yStart = (r + 2) * this.tileSize + 10;
        const yEnd = (r + this.roadInterval) * this.tileSize - 10;
        if (yEnd > yStart) {
          ctx.beginPath(); ctx.moveTo(center, yStart); ctx.lineTo(center, yEnd); ctx.stroke();
        }
      }
      for (let c = 0; c < this.cols; c += this.roadInterval) {
        const xStart = (c + 2) * this.tileSize + 10;
        const xEnd = (c + this.roadInterval) * this.tileSize - 10;
        if (xEnd > xStart) {
          ctx.beginPath(); ctx.moveTo(xStart, center); ctx.lineTo(xEnd, center); ctx.stroke();
        }
      }
    }
    ctx.setLineDash([]);

    // Praças
    for (const p of this.parks) {
      ctx.fillStyle = '#00b894';
      ctx.fillRect(p.x + 15, p.y + 15, p.w - 30, p.h - 30);
      // Árvores ornamentais
      ctx.fillStyle = '#006266';
      for (let ax = p.x + 40; ax < p.x + p.w - 30; ax += 70) {
        for (let ay = p.y + 40; ay < p.y + p.h - 30; ay += 70) {
          ctx.beginPath(); ctx.arc(ax, ay, 18, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Fonte central
      ctx.fillStyle = '#0984e3';
      ctx.beginPath(); ctx.arc(p.x + p.w / 2, p.y + p.h / 2, 32, 0, Math.PI * 2); ctx.fill();
    }

    // Prédios com janelas detalhadas e telhado
    for (const b of this.buildings) {
      if (b.x + b.w < camX - 60 || b.x > camX + viewW + 60 || b.y + b.h < camY - 60 || b.y > camY + viewH + 60) continue;

      // Sombra
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(b.x + 12, b.y + 12, b.w, b.h);

      // Corpo
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.y, b.w, b.h);

      // Janelas iluminadas
      ctx.fillStyle = '#ffeaa7';
      for (let wx = b.x + 16; wx < b.x + b.w - 16; wx += 24) {
        for (let wy = b.y + 16; wy < b.y + b.h - 16; wy += 28) {
          ctx.fillRect(wx, wy, 10, 14);
        }
      }
    }
  }
};
