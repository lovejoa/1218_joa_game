/**
 * 스테이지 배경 및 지형(하늘, 구름, 언덕, 잔디/땅, 구덩이, 발판, 계단, 장애물, 시작/도착 지점)을 관리하는 맵 클래스
 */
window.GameApp = window.GameApp || {};

window.GameApp.GameMap = class GameMap {
  /**
   * @param {object} config - 전역 게임 설정 객체
   */
  constructor(config) {
    this.config = config;
    this.groundY = config.HEIGHT - config.TILE_SIZE * config.GROUND_ROWS;

    // 시작 지점과 도착 지점 좌표
    this.startPoint = { x: 54, y: this.groundY };
    this.goalPoint = { x: 3390, y: this.groundY };

    // 배경 장식용 나무 및 덤불 배치 (충돌 없는 배경 요소)
    this.trees = [
      { x: 165, scale: 1 },
      { x: 590, scale: 1.2 },
      { x: 1135, scale: 1 },
      { x: 1730, scale: 1.1 },
      { x: 2010, scale: 1 },
      { x: 2670, scale: 1.2 },
      { x: 2965, scale: 1 },
      { x: 3490, scale: 1.2 }
    ];
    this.bushes = [
      { x: 350, width: 54 },
      { x: 875, width: 42 },
      { x: 1410, width: 54 },
      { x: 2170, width: 48 },
      { x: 3255, width: 54 }
    ];

    // 하늘을 천천히 이동하는 구름 목록
    this.clouds = [
      { x: 90, y: 120, scale: 3, speed: 12 },
      { x: 380, y: 85, scale: 2, speed: 8 },
      { x: 670, y: 140, scale: 3, speed: 14 },
      { x: 920, y: 95, scale: 2, speed: 10 },
      { x: 1240, y: 115, scale: 3, speed: 11 }
    ];

    // 원경/근경 언덕 반복 패턴 (패럴랙스 스크롤용)
    this.farHillPattern = [
      { x: 0, width: 280, height: 125 },
      { x: 310, width: 320, height: 145 },
      { x: 660, width: 280, height: 120 }
    ];
    this.nearHillPattern = [
      { x: 80, width: 240, height: 95 },
      { x: 430, width: 270, height: 105 },
      { x: 760, width: 230, height: 88 }
    ];

    // 기본 바닥 구간 (구간 사이의 빈 공간이 구덩이 장애물)
    this.groundSegments = [
      { x: 0, width: 960 },
      { x: 1080, width: 720 },
      { x: 1950, width: 780 },
      { x: 2910, width: 690 }
    ];

    // 공중 발판, 벽돌 블록, 계단 형태 발판, 점프 장애물 배치
    this.platforms = [
      // [구간 1] 기본 튜토리얼 영역
      { x: 240, y: 345, width: 90, height: 30, type: "brick" },
      { x: 420, y: 270, width: 150, height: 24, type: "platform" },
      { x: 660, y: 390, width: 60, height: 60, type: "wall" },
      { x: 750, y: 300, width: 120, height: 24, type: "platform" },

      // [구간 2] 계단 형태 발판 & 높은 발판
      { x: 1200, y: 420, width: 30, height: 30, type: "wall" },
      { x: 1230, y: 390, width: 30, height: 60, type: "wall" },
      { x: 1260, y: 360, width: 30, height: 90, type: "wall" },
      { x: 1290, y: 330, width: 60, height: 120, type: "wall" },
      { x: 1440, y: 255, width: 150, height: 24, type: "platform" },
      { x: 1590, y: 345, width: 120, height: 30, type: "brick" },

      // [구덩이 2 위] 징검다리 공중 발판
      { x: 1830, y: 360, width: 90, height: 24, type: "platform" },

      // [구간 3] 높이가 다른 점프 구간 & 높은 돌 기둥 장애물
      { x: 2070, y: 360, width: 60, height: 90, type: "wall" },
      { x: 2220, y: 315, width: 120, height: 24, type: "platform" },
      { x: 2385, y: 225, width: 120, height: 24, type: "platform" },
      { x: 2565, y: 345, width: 90, height: 30, type: "brick" },

      // [구덩이 3 위] 징검다리 공중 발판
      { x: 2775, y: 375, width: 90, height: 24, type: "platform" },

      // [구간 4] 도착 지점 앞 계단 발판
      { x: 3030, y: 420, width: 30, height: 30, type: "wall" },
      { x: 3060, y: 390, width: 30, height: 60, type: "wall" },
      { x: 3090, y: 360, width: 30, height: 90, type: "wall" },
      { x: 3120, y: 330, width: 60, height: 120, type: "wall" }
    ];
  }

  /**
   * 지면의 상단 Y 좌표를 반환한다.
   * @returns {number}
   */
  getGroundY() {
    return this.groundY;
  }

  /**
   * 충돌 판정에 사용할 모든 지형 사각형(바닥 구간 + 발판/블록/벽)을 반환한다.
   * @returns {Array<{x: number, y: number, width: number, height: number, type: string}>}
   */
  getColliders() {
    const groundColliders = this.groundSegments.map((seg) => ({
      x: seg.x,
      y: this.groundY,
      width: seg.width,
      height: this.config.HEIGHT - this.groundY,
      type: "ground"
    }));

    return [...groundColliders, ...this.platforms];
  }

  /**
   * 배경 요소의 애니메이션 상태를 갱신한다.
   * @param {number} deltaTime - 경과 시간(초)
   */
  update(deltaTime) {
    for (const cloud of this.clouds) {
      cloud.x += cloud.speed * deltaTime;
      if (cloud.x > 1400) {
        cloud.x = -120;
      }
    }
  }

  /**
   * 카메라 오프셋을 적용하여 배경과 지형을 그린다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX - 현재 카메라 X 오프셋
   */
  render(ctx, cameraX = 0) {
    // 1. 화면 고정/원거리 패럴랙스 배경
    this.drawSky(ctx);
    this.drawSun(ctx, cameraX);
    this.drawClouds(ctx, cameraX);
    this.drawHills(ctx, cameraX);

    // 2. 월드 좌표계 지형 (카메라 이동 반영)
    ctx.save();
    ctx.translate(-Math.round(cameraX), 0);

    this.drawGround(ctx, cameraX);
    this.drawDecorations(ctx, cameraX);
    this.drawPlatforms(ctx);
    this.drawStartSign(ctx);

    ctx.restore();
  }

  /**
   * 픽셀 밴드 스타일의 하늘색 배경을 그린다.
   * @param {CanvasRenderingContext2D} ctx
   */
  drawSky(ctx) {
    const { WIDTH, COLORS } = this.config;
    const bands = 6;
    const bandHeight = Math.ceil(this.groundY / bands);

    const skyPalette = [
      COLORS.SKY_TOP,
      "#5792f4",
      "#629df8",
      "#6ca7fb",
      "#74affd",
      COLORS.SKY_BOTTOM
    ];

    for (let i = 0; i < bands; i++) {
      ctx.fillStyle = skyPalette[i];
      ctx.fillRect(0, i * bandHeight, WIDTH, bandHeight);
    }
  }

  /**
   * 오른쪽 상단에 픽셀 아트 태양을 그린다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  drawSun(ctx, cameraX) {
    const { COLORS } = this.config;
    const sunX = Math.round(830 - cameraX * 0.03);
    const sunY = 82;
    const u = 4;

    ctx.fillStyle = COLORS.SUN_GLOW;
    ctx.fillRect(sunX - 5 * u, sunY - 3 * u, 10 * u, 6 * u);
    ctx.fillRect(sunX - 3 * u, sunY - 5 * u, 6 * u, 10 * u);

    ctx.fillStyle = COLORS.SUN;
    ctx.fillRect(sunX - 4 * u, sunY - 2 * u, 8 * u, 4 * u);
    ctx.fillRect(sunX - 2 * u, sunY - 4 * u, 4 * u, 8 * u);
    ctx.fillRect(sunX - 3 * u, sunY - 3 * u, 6 * u, 6 * u);
  }

  /**
   * 구름을 패럴랙스 효과와 함께 그린다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  drawClouds(ctx, cameraX) {
    const loopWidth = 1400;
    for (const cloud of this.clouds) {
      let screenX = (cloud.x - cameraX * 0.2) % loopWidth;
      if (screenX < -140) screenX += loopWidth;
      this.drawPixelCloud(ctx, Math.round(screenX), Math.round(cloud.y), cloud.scale);
    }
  }

  /**
   * 단일 픽셀 아트 구름을 그린다.
   */
  drawPixelCloud(ctx, x, y, s) {
    const { COLORS } = this.config;

    ctx.fillStyle = COLORS.CLOUD_OUTLINE;
    ctx.fillRect(x + 2 * s, y + 11 * s, 26 * s, 2 * s);

    ctx.fillStyle = COLORS.CLOUD_SHADOW;
    ctx.fillRect(x + 1 * s, y + 8 * s, 28 * s, 4 * s);

    ctx.fillStyle = COLORS.CLOUD_MAIN;
    ctx.fillRect(x + 2 * s, y + 6 * s, 26 * s, 4 * s);
    ctx.fillRect(x + 5 * s, y + 3 * s, 18 * s, 4 * s);
    ctx.fillRect(x + 9 * s, y + 1 * s, 9 * s, 3 * s);
    ctx.fillRect(x + 19 * s, y + 4 * s, 6 * s, 3 * s);
  }

  /**
   * 원경/근경 언덕을 패럴랙스 스크롤로 반복 렌더링한다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  drawHills(ctx, cameraX) {
    const { WIDTH, COLORS } = this.config;
    const patternSpan = 960;

    // 원경 언덕 (느린 패럴랙스)
    const farOffset = -Math.round((cameraX * 0.25) % patternSpan);
    for (let repeat = -1; repeat <= 2; repeat++) {
      for (const hill of this.farHillPattern) {
        const hx = farOffset + repeat * patternSpan + hill.x;
        if (hx + hill.width < -20 || hx > WIDTH + 20) continue;
        this.drawPixelHill(
          ctx,
          hx,
          hill.width,
          hill.height,
          COLORS.HILL_FAR,
          COLORS.HILL_FAR_HIGHLIGHT,
          COLORS.HILL_DOT
        );
      }
    }

    // 근경 언덕 (중간 속도 패럴랙스)
    const nearOffset = -Math.round((cameraX * 0.45) % patternSpan);
    for (let repeat = -1; repeat <= 2; repeat++) {
      for (const hill of this.nearHillPattern) {
        const hx = nearOffset + repeat * patternSpan + hill.x;
        if (hx + hill.width < -20 || hx > WIDTH + 20) continue;
        this.drawPixelHill(
          ctx,
          hx,
          hill.width,
          hill.height,
          COLORS.HILL_NEAR,
          COLORS.HILL_NEAR_HIGHLIGHT,
          COLORS.HILL_DOT
        );
      }
    }
  }

  /**
   * 픽셀 계단 모양의 둥근 언덕 하나를 그린다.
   */
  drawPixelHill(ctx, x, width, height, baseColor, highlightColor, dotColor) {
    const step = 6;
    const layers = Math.floor(height / step);

    for (let i = 0; i < layers; i++) {
      const progress = i / layers;
      const layerWidth = Math.floor(width * Math.sqrt(1 - progress * progress));
      const alignedWidth = Math.max(step * 2, Math.floor(layerWidth / step) * step);
      const layerX = Math.floor(x + (width - alignedWidth) / 2);
      const layerY = this.groundY - (i + 1) * step;

      ctx.fillStyle = baseColor;
      ctx.fillRect(layerX, layerY, alignedWidth, step);

      if (i >= layers - 3) {
        ctx.fillStyle = highlightColor;
        ctx.fillRect(layerX + step, layerY, Math.max(step, alignedWidth - step * 2), 3);
      }
    }

    ctx.fillStyle = dotColor;
    const centerX = Math.floor(x + width / 2);
    ctx.fillRect(centerX - 18, this.groundY - Math.floor(height * 0.55), 6, 6);
    ctx.fillRect(centerX + 12, this.groundY - Math.floor(height * 0.4), 6, 6);
    ctx.fillRect(centerX - 6, this.groundY - Math.floor(height * 0.25), 6, 6);
  }

  /**
   * 구덩이를 제외한 바닥 구간에만 타일 단위로 잔디와 땅을 그린다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  drawGround(ctx, cameraX) {
    const { WIDTH, TILE_SIZE, GROUND_ROWS } = this.config;
    const viewLeft = cameraX - TILE_SIZE;
    const viewRight = cameraX + WIDTH + TILE_SIZE;

    for (const seg of this.groundSegments) {
      const startCol = Math.floor(seg.x / TILE_SIZE);
      const endCol = Math.floor((seg.x + seg.width) / TILE_SIZE);

      for (let row = 0; row < GROUND_ROWS; row++) {
        for (let col = startCol; col < endCol; col++) {
          const tileX = col * TILE_SIZE;
          if (tileX < viewLeft || tileX > viewRight) continue;
          const tileY = this.groundY + row * TILE_SIZE;

          if (row === 0) {
            this.drawGrassDirtTile(ctx, tileX, tileY, TILE_SIZE, col);
          } else {
            this.drawDirtTile(ctx, tileX, tileY, TILE_SIZE, col, row);
          }
        }
      }
    }
  }

  /**
   * 최상단 타일: 녹색 잔디 + 갈색 흙을 그린다.
   */
  drawGrassDirtTile(ctx, x, y, size, col) {
    const { COLORS } = this.config;
    const p = 3;

    ctx.fillStyle = COLORS.DIRT_BASE;
    ctx.fillRect(x, y, size, size);

    ctx.fillStyle = COLORS.DIRT_DARK;
    ctx.fillRect(x + 2 * p, y + 6 * p, 2 * p, 2 * p);
    ctx.fillRect(x + 7 * p, y + 7 * p, 2 * p, p);

    ctx.fillStyle = COLORS.DIRT_LIGHT;
    ctx.fillRect(x + 5 * p, y + 5 * p, p, p);

    ctx.fillStyle = COLORS.GRASS_SHADOW;
    ctx.fillRect(x, y + 3 * p, size, p);
    const dripOffset = (col % 3) * 2 * p;
    ctx.fillRect(x + dripOffset + p, y + 4 * p, 2 * p, p);

    ctx.fillStyle = COLORS.GRASS_MID;
    ctx.fillRect(x, y + p, size, 2 * p);
    ctx.fillRect(x + dripOffset + p, y + 3 * p, 2 * p, p);

    ctx.fillStyle = COLORS.GRASS_TOP;
    ctx.fillRect(x, y, size, p);
  }

  /**
   * 하단 타일: 갈색 땅(흙 블록)을 그린다.
   */
  drawDirtTile(ctx, x, y, size, col, row) {
    const { COLORS } = this.config;
    const p = 3;

    ctx.fillStyle = COLORS.DIRT_BASE;
    ctx.fillRect(x, y, size, size);

    const shift = ((col + row) % 2) * 2 * p;

    ctx.fillStyle = COLORS.DIRT_DARK;
    ctx.fillRect(x + p + shift, y + 2 * p, 2 * p, 2 * p);
    ctx.fillRect(x + 6 * p - shift / 2, y + 6 * p, 2 * p, 2 * p);
    ctx.fillRect(x, y + 9 * p, size, p);

    ctx.fillStyle = COLORS.DIRT_LIGHT;
    ctx.fillRect(x + 5 * p, y + p, 2 * p, p);
    ctx.fillRect(x + 2 * p, y + 7 * p, p, p);
  }

  /**
   * 공중 발판, 벽돌 블록, 돌 벽(계단/장애물)을 그린다.
   */
  drawPlatforms(ctx) {
    for (const item of this.platforms) {
      if (item.type === "brick") {
        this.drawBrickBlock(ctx, item);
      } else if (item.type === "wall") {
        this.drawStoneWall(ctx, item);
      } else {
        this.drawGrassPlatform(ctx, item);
      }
    }
  }

  /**
   * 30px 단위의 클래식 벽돌 블록을 그린다.
   */
  drawBrickBlock(ctx, block) {
    const { COLORS } = this.config;
    const tileSize = 30;
    const cols = Math.floor(block.width / tileSize);

    for (let i = 0; i < cols; i++) {
      const bx = block.x + i * tileSize;
      const by = block.y;

      ctx.fillStyle = COLORS.PLATFORM_BORDER;
      ctx.fillRect(bx, by, tileSize, tileSize);

      ctx.fillStyle = COLORS.PLATFORM_BASE;
      ctx.fillRect(bx + 2, by + 2, tileSize - 4, tileSize - 4);

      ctx.fillStyle = "#e39b5d";
      ctx.fillRect(bx + 2, by + 2, tileSize - 4, 3);

      ctx.fillStyle = COLORS.PLATFORM_DARK;
      ctx.fillRect(bx + 2, by + 14, tileSize - 4, 3);
      ctx.fillRect(bx + 14, by + 2, 3, 12);
      ctx.fillRect(bx + 6, by + 17, 3, 11);
      ctx.fillRect(bx + 22, by + 17, 3, 11);
    }
  }

  /**
   * 잔디가 덮인 공중 발판을 그린다.
   */
  drawGrassPlatform(ctx, platform) {
    const { COLORS } = this.config;
    const { x, y, width, height } = platform;

    ctx.fillStyle = COLORS.PLATFORM_BORDER;
    ctx.fillRect(x, y, width, height);

    ctx.fillStyle = COLORS.PLATFORM_BASE;
    ctx.fillRect(x + 2, y + 8, width - 4, height - 10);

    ctx.fillStyle = COLORS.PLATFORM_DARK;
    ctx.fillRect(x + 2, y + height - 5, width - 4, 3);

    ctx.fillStyle = COLORS.GRASS_MID;
    ctx.fillRect(x + 2, y + 2, width - 4, 7);

    ctx.fillStyle = COLORS.PLATFORM_TOP;
    ctx.fillRect(x + 2, y + 2, width - 4, 3);
  }

  /**
   * 지면 위에 놓인 단단한 돌 블록 벽/계단을 그린다.
   */
  drawStoneWall(ctx, wall) {
    const { x, y, width, height } = wall;
    const cell = 30;
    const cols = Math.floor(width / cell);
    const rows = Math.floor(height / cell);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = x + c * cell;
        const wy = y + r * cell;

        ctx.fillStyle = "#2b3248";
        ctx.fillRect(wx, wy, cell, cell);

        ctx.fillStyle = "#7a859e";
        ctx.fillRect(wx + 2, wy + 2, cell - 4, cell - 4);

        ctx.fillStyle = "#a2adc4";
        ctx.fillRect(wx + 2, wy + 2, cell - 4, 4);
        ctx.fillRect(wx + 2, wy + 2, 4, cell - 4);

        ctx.fillStyle = "#525b73";
        ctx.fillRect(wx + 4, wy + cell - 6, cell - 6, 4);
        ctx.fillRect(wx + cell - 6, wy + 4, 4, cell - 6);
      }
    }
  }

  /**
   * 배경 장식용 픽셀 아트 나무와 덤불을 그린다. (화면 밖 요소는 스킵)
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  drawDecorations(ctx, cameraX) {
    const viewLeft = cameraX - 100;
    const viewRight = cameraX + this.config.WIDTH + 100;

    for (const bush of this.bushes) {
      if (bush.x + bush.width < viewLeft || bush.x > viewRight) continue;
      const by = this.groundY;
      ctx.fillStyle = "#236f3d";
      ctx.fillRect(bush.x, by - 15, bush.width, 15);
      ctx.fillRect(bush.x + 6, by - 21, bush.width - 12, 6);
      ctx.fillStyle = "#44ab67";
      ctx.fillRect(bush.x + 3, by - 15, bush.width - 6, 9);
      ctx.fillRect(bush.x + 9, by - 19, bush.width - 18, 4);
    }

    for (const tree of this.trees) {
      if (tree.x < viewLeft || tree.x > viewRight) continue;
      const s = tree.scale;
      const tx = tree.x;
      const ty = this.groundY;
      const trunkW = Math.round(12 * s);
      const trunkH = Math.round(36 * s);

      // 나무 기둥
      ctx.fillStyle = "#5c3417";
      ctx.fillRect(tx - trunkW / 2, ty - trunkH, trunkW, trunkH);
      ctx.fillStyle = "#77411c";
      ctx.fillRect(tx - trunkW / 2 + 2, ty - trunkH, Math.max(2, trunkW - 5), trunkH);

      // 픽셀 나뭇잎
      const leafW = Math.round(42 * s);
      const leafH = Math.round(24 * s);
      ctx.fillStyle = "#288428";
      ctx.fillRect(tx - leafW / 2, ty - trunkH - leafH + 6, leafW, leafH);
      ctx.fillRect(tx - Math.round(15 * s), ty - trunkH - leafH - Math.round(8 * s), Math.round(30 * s), Math.round(12 * s));

      ctx.fillStyle = "#44ab67";
      ctx.fillRect(tx - leafW / 2 + 3, ty - trunkH - leafH + 8, leafW - 6, Math.round(12 * s));
      ctx.fillRect(tx - Math.round(12 * s), ty - trunkH - leafH - Math.round(6 * s), Math.round(24 * s), Math.round(8 * s));
    }
  }

  /**
   * 스테이지 시작 지점 표지판을 그린다.
   */
  drawStartSign(ctx) {
    const sx = this.startPoint.x;
    const sy = this.startPoint.y;

    // 나무 기둥
    ctx.fillStyle = "#5c3417";
    ctx.fillRect(sx + 10, sy - 42, 6, 42);

    // 표지판 판넬
    ctx.fillStyle = "#2b3248";
    ctx.fillRect(sx - 4, sy - 54, 36, 18);
    ctx.fillStyle = "#e39b5d";
    ctx.fillRect(sx - 2, sy - 52, 32, 14);

    ctx.fillStyle = "#1d2236";
    ctx.font = 'bold 9px "Courier New", Courier, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("START", sx + 14, sy - 45);
  }
};
