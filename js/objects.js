/**
 * 게임 내 오브젝트(황금 코인, 코인 획득 이펙트, 버섯 몬스터, 도착 깃발) 관리 모듈
 */
window.GameApp = window.GameApp || {};

window.GameApp.GameObjects = class GameObjects {
  /**
   * @param {object} config - 전역 게임 설정 객체
   */
  constructor(config) {
    this.config = config;
    this.groundY = config.HEIGHT - config.TILE_SIZE * config.GROUND_ROWS;
    this.animTimer = 0;

    this.reset();
  }

  /**
   * 스테이지 시작/재시작 시 코인, 적, 이펙트를 초기 상태로 되돌린다.
   */
  reset() {
    this.animTimer = 0;
    this.particles = [];
    this.floatingTexts = [];
    this.rings = [];

    // 황금 코인 배치 (기본 바닥, 공중 발판, 구덩이 위, 계단 위)
    const coinPositions = [
      // 구간 1
      { x: 255, y: 305 }, { x: 285, y: 305 },
      { x: 450, y: 230 }, { x: 495, y: 230 }, { x: 540, y: 230 },
      { x: 780, y: 260 }, { x: 825, y: 260 },
      // 구덩이 1 점프 아치
      { x: 995, y: 375 }, { x: 1025, y: 355 },
      // 구간 2 (계단 & 높은 발판)
      { x: 1295, y: 290 }, { x: 1325, y: 290 },
      { x: 1470, y: 215 }, { x: 1515, y: 215 }, { x: 1560, y: 215 },
      { x: 1620, y: 305 }, { x: 1665, y: 305 },
      // 구덩이 2 발판 위
      { x: 1860, y: 320 }, { x: 1890, y: 320 },
      // 구간 3 (높이가 다른 점프 구간)
      { x: 2250, y: 275 }, { x: 2295, y: 275 },
      { x: 2415, y: 185 }, { x: 2460, y: 185 },
      { x: 2595, y: 305 },
      // 구덩이 3 발판 위
      { x: 2805, y: 335 },
      // 구간 4 (도착 계단)
      { x: 3135, y: 290 }, { x: 3240, y: 405 }, { x: 3285, y: 405 }
    ];

    this.coins = coinPositions.map((pos) => ({
      x: pos.x,
      y: pos.y,
      width: 21,
      height: 24,
      collected: false
    }));

    // 귀여운 버섯 모양 몬스터 배치 (바닥 및 발판 위 좌우 순찰)
    const speed = this.config.GAMEPLAY.ENEMY_SPEED;
    this.enemies = [
      // 구간 1 바닥 순찰
      { x: 460, y: this.groundY - 27, width: 27, height: 27, vx: -speed, minX: 340, maxX: 630, alive: true },
      // 구간 1 공중 발판 순찰
      { x: 470, y: 270 - 27, width: 27, height: 27, vx: speed * 0.7, minX: 422, maxX: 540, alive: true },
      // 구간 2 바닥 순찰
      { x: 1520, y: this.groundY - 27, width: 27, height: 27, vx: -speed, minX: 1365, maxX: 1765, alive: true },
      // 구간 3 바닥 순찰
      { x: 2350, y: this.groundY - 27, width: 27, height: 27, vx: speed, minX: 2145, maxX: 2695, alive: true },
      // 구간 3 공중 발판 순찰
      { x: 2260, y: 315 - 27, width: 27, height: 27, vx: -speed * 0.7, minX: 2222, maxX: 2310, alive: true },
      // 구간 4 바닥 순찰
      { x: 3220, y: this.groundY - 27, width: 27, height: 27, vx: -speed, minX: 3190, maxX: 3340, alive: true }
    ];

    // 도착 지점 깃발
    this.goal = {
      x: 3390,
      y: this.groundY - 150,
      width: 36,
      height: 150
    };
  }

  /**
   * 두 사각형의 충돌 여부를 판정한다.
   */
  isColliding(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  /**
   * 코인 획득 또는 적 처치 시 반짝이는 픽셀 파티클을 생성한다.
   */
  spawnParticles(cx, cy, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count;
      const speed = 70 + (i % 3) * 35;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        size: 4,
        color,
        life: 0.45,
        maxLife: 0.45
      });
    }
  }

  /**
   * 점수 획득 시 떠오르는 텍스트 이펙트를 생성한다.
   */
  spawnFloatingText(x, y, text, color = "#ffdf4f") {
    this.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.75,
      maxLife: 0.75
    });
  }

  /**
   * 모든 오브젝트와 적의 상태를 갱신하고 플레이어와의 상호작용 결과를 반환한다.
   * @param {number} deltaTime
   * @param {object} player
   * @returns {{scoreDelta: number, coinDelta: number, stompedEnemy: boolean, hitPlayer: boolean, reachedGoal: boolean}}
   */
  update(deltaTime, player) {
    this.animTimer += deltaTime;

    const result = {
      scoreDelta: 0,
      coinDelta: 0,
      stompedEnemy: false,
      hitPlayer: false,
      reachedGoal: false
    };

    // 1. 파티클 및 떠오르는 텍스트 갱신
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * deltaTime;
      pt.y += pt.vy * deltaTime;
      pt.vy += 320 * deltaTime;
      pt.life -= deltaTime;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 42 * deltaTime;
      ft.life -= deltaTime;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.radius += 55 * deltaTime;
      rg.life -= deltaTime;
      if (rg.life <= 0) {
        this.rings.splice(i, 1);
      }
    }

    if (!player) return result;

    // 2. 코인 획득 판정
    for (const coin of this.coins) {
      if (coin.collected) continue;
      if (this.isColliding(player, coin)) {
        coin.collected = true;
        const pts = this.config.GAMEPLAY.COIN_SCORE;
        result.scoreDelta += pts;
        result.coinDelta += 1;
        const cx = coin.x + coin.width / 2;
        const cy = coin.y + coin.height / 2;
        this.spawnParticles(cx, cy, "#ffdf4f", 8);
        this.rings.push({ x: cx, y: cy, radius: 6, life: 0.28, maxLife: 0.28 });
        this.spawnFloatingText(cx, coin.y - 6, `+${pts}`, "#ffdf4f");
      }
    }

    // 3. 버섯 몬스터 이동 및 플레이어 충돌 판정
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;

      enemy.x += enemy.vx * deltaTime;
      if (enemy.x <= enemy.minX) {
        enemy.x = enemy.minX;
        enemy.vx = Math.abs(enemy.vx);
      } else if (enemy.x + enemy.width >= enemy.maxX) {
        enemy.x = enemy.maxX - enemy.width;
        enemy.vx = -Math.abs(enemy.vx);
      }

      if (this.isColliding(player, enemy)) {
        // 위에서 밟았는지 판정 (낙하 중이며 발이 적의 상단 절반 부근에 닿은 경우)
        const playerBottom = player.y + player.height;
        const isStomp = player.vy > 0 && playerBottom <= enemy.y + enemy.height * 0.68;

        if (isStomp) {
          enemy.alive = false;
          result.stompedEnemy = true;
          const pts = this.config.GAMEPLAY.ENEMY_STOMP_SCORE;
          result.scoreDelta += pts;
          this.spawnParticles(enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, "#ff6b6b", 10);
          this.spawnFloatingText(enemy.x + enemy.width / 2, enemy.y - 8, `+${pts}`, "#7ef29d");
        } else if (!player.isInvulnerable()) {
          // 옆면 충돌 시 플레이어 피격
          result.hitPlayer = true;
        }
      }
    }

    // 4. 도착 깃발 도달 판정
    if (this.isColliding(player, this.goal)) {
      result.reachedGoal = true;
    }

    return result;
  }

  /**
   * 코인, 버섯 몬스터, 도착 깃발, 이펙트를 월드 좌표계에 그린다.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  render(ctx, cameraX = 0) {
    const viewLeft = cameraX - 60;
    const viewRight = cameraX + this.config.WIDTH + 60;

    ctx.save();
    ctx.translate(-Math.round(cameraX), 0);

    // 1. 도착 깃발 그리기
    this.drawGoalFlag(ctx);

    // 2. 황금 코인 그리기
    for (const coin of this.coins) {
      if (coin.collected) continue;
      if (coin.x < viewLeft || coin.x > viewRight) continue;
      this.drawCoin(ctx, coin);
    }

    // 3. 버섯 몬스터 그리기
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      if (enemy.x < viewLeft || enemy.x > viewRight) continue;
      this.drawMushroomEnemy(ctx, enemy);
    }

    // 4. 파티클, 확장 링 및 떠오르는 점수 텍스트 그리기
    for (const rg of this.rings) {
      ctx.globalAlpha = Math.max(0, rg.life / rg.maxLife);
      ctx.strokeStyle = "#fff6a8";
      ctx.lineWidth = 2;
      const r = Math.round(rg.radius);
      ctx.strokeRect(Math.round(rg.x - r), Math.round(rg.y - r), r * 2, r * 2);
    }
    ctx.globalAlpha = 1;

    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.round(pt.x - pt.size / 2), Math.round(pt.y - pt.size / 2), pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = 'bold 14px "Courier New", Courier, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.fillStyle = "#1d2236";
      ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  /**
   * 반짝이며 회전하는 픽셀 아트 황금 코인을 그린다.
   */
  drawCoin(ctx, coin) {
    const p = 3;
    const x = Math.round(coin.x);
    const bobOffset = Math.round(Math.sin(this.animTimer * 5 + coin.x * 0.05) * 2);
    const y = Math.round(coin.y + bobOffset);
    const spinPhase = Math.floor(this.animTimer * 8 + coin.x * 0.03) % 4;

    if (spinPhase === 2) {
      // 옆면(얇은 회전 프레임)
      ctx.fillStyle = "#9c5a14";
      ctx.fillRect(x + 2 * p, y, 3 * p, 8 * p);
      ctx.fillStyle = "#ffdf4f";
      ctx.fillRect(x + 3 * p, y + 1 * p, 1 * p, 6 * p);
      return;
    }

    if (spinPhase === 1 || spinPhase === 3) {
      // 중간 회전 프레임
      ctx.fillStyle = "#9c5a14";
      ctx.fillRect(x + 1 * p, y, 5 * p, 8 * p);
      ctx.fillStyle = "#ffdf4f";
      ctx.fillRect(x + 2 * p, y + 1 * p, 3 * p, 6 * p);
      ctx.fillStyle = "#fff6a8";
      ctx.fillRect(x + 2 * p, y + 1 * p, 1 * p, 5 * p);
      return;
    }

    // 정면 프레임
    ctx.fillStyle = "#9c5a14";
    ctx.fillRect(x + 2 * p, y, 3 * p, 8 * p);
    ctx.fillRect(x + 1 * p, y + 1 * p, 5 * p, 6 * p);
    ctx.fillRect(x, y + 2 * p, 7 * p, 4 * p);

    ctx.fillStyle = "#ffdf4f";
    ctx.fillRect(x + 2 * p, y + 1 * p, 3 * p, 6 * p);
    ctx.fillRect(x + 1 * p, y + 2 * p, 5 * p, 4 * p);

    ctx.fillStyle = "#fff6a8";
    ctx.fillRect(x + 2 * p, y + 1 * p, 1 * p, 5 * p);
    ctx.fillStyle = "#e09f1f";
    ctx.fillRect(x + 3 * p, y + 2 * p, 1 * p, 4 * p);
  }

  /**
   * 귀여운 버섯 모양 몬스터를 그린다. (9x9 픽셀 그리드, p=3)
   */
  drawMushroomEnemy(ctx, enemy) {
    const p = 3;
    const step = Math.floor(this.animTimer * 8) % 2;
    const x = Math.round(enemy.x);
    const y = Math.round(enemy.y + (step === 1 ? -1 : 0));

    // 빨간 버섯 갓
    ctx.fillStyle = "#d9383a";
    ctx.fillRect(x + 2 * p, y, 5 * p, 1 * p);
    ctx.fillRect(x + 1 * p, y + 1 * p, 7 * p, 2 * p);
    ctx.fillRect(x, y + 3 * p, 9 * p, 2 * p);

    // 하얀 물방울 무늬
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + 2 * p, y + 1 * p, 2 * p, 2 * p);
    ctx.fillRect(x + 6 * p, y + 2 * p, 2 * p, 2 * p);

    // 얼굴/몸통 (크림색)
    ctx.fillStyle = "#ffe5c4";
    ctx.fillRect(x + 1 * p, y + 5 * p, 7 * p, 3 * p);

    // 진행 방향을 바라보는 눈
    const lookOffset = enemy.vx >= 0 ? 1 : 0;
    ctx.fillStyle = "#1d2236";
    ctx.fillRect(x + 2 * p + lookOffset, y + 5 * p, 1 * p, 2 * p);
    ctx.fillRect(x + 6 * p + lookOffset, y + 5 * p, 1 * p, 2 * p);

    // 아장아장 걷는 갈색 발
    ctx.fillStyle = "#5c3417";
    if (step === 0) {
      ctx.fillRect(x + 1 * p, y + 8 * p, 3 * p, 1 * p);
      ctx.fillRect(x + 5 * p, y + 7 * p, 3 * p, 1 * p);
    } else {
      ctx.fillRect(x + 1 * p, y + 7 * p, 3 * p, 1 * p);
      ctx.fillRect(x + 5 * p, y + 8 * p, 3 * p, 1 * p);
    }
  }

  /**
   * 스테이지 도착 지점 깃발을 그린다.
   */
  drawGoalFlag(ctx) {
    const { x, y, height } = this.goal;
    const poleX = x + 6;

    // 깃대 받침대
    ctx.fillStyle = "#2b3248";
    ctx.fillRect(x - 2, y + height - 12, 22, 12);
    ctx.fillStyle = "#7a859e";
    ctx.fillRect(x, y + height - 10, 18, 8);

    // 깃대
    ctx.fillStyle = "#e6ecf5";
    ctx.fillRect(poleX, y + 10, 6, height - 22);

    // 꼭대기 황금 구슬
    ctx.fillStyle = "#ffdf4f";
    ctx.fillRect(poleX - 3, y, 12, 12);

    // 펄럭이는 깃발 (초록 & 금색)
    const wave = Math.round(Math.sin(this.animTimer * 4) * 2);
    ctx.fillStyle = "#2d8a4e";
    ctx.fillRect(poleX + 6, y + 14, 36, 24 + wave * 0);
    ctx.fillStyle = "#58d448";
    ctx.fillRect(poleX + 6, y + 14, 36, 12);
    ctx.fillStyle = "#ffdf4f";
    ctx.fillRect(poleX + 18, y + 20, 12, 10);
  }
};
