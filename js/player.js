/**
 * 플레이어 캐릭터 모듈
 * 귀여운 모험가 픽셀 아트, 키보드 입력, 중력/점프 물리, 사각형(AABB) 충돌 판정을 담당한다.
 */
window.GameApp = window.GameApp || {};

window.GameApp.Player = class Player {
  /**
   * @param {object} config - 전역 게임 설정 객체
   */
  constructor(config) {
    this.config = config;
    const pConfig = config.PLAYER;

    // 크기 및 시작 위치 (바닥 위에 정확히 착지한 상태로 시작)
    this.width = pConfig.WIDTH;
    this.height = pConfig.HEIGHT;
    this.groundY = config.HEIGHT - config.TILE_SIZE * config.GROUND_ROWS;

    // 키보드 입력 상태 및 활성화 여부
    this.keys = {
      left: false,
      right: false,
      jump: false
    };
    this.jumpLocked = false; // 무한 점프 방지용 잠금 플래그
    this.inputEnabled = false;

    // 이벤트 중복 등록 방지 플래그
    this.eventsBound = false;
    this.bindInput();
    this.reset();
  }

  /**
   * 눌려 있는 모든 키 상태를 초기화한다. (일시정지/상태 전환 시 사용)
   */
  clearKeys() {
    this.keys.left = false;
    this.keys.right = false;
    this.keys.jump = false;
    this.jumpLocked = false;
  }

  /**
   * 플레이어 입력 허용 여부를 설정한다.
   * @param {boolean} enabled
   */
  setInputEnabled(enabled) {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.clearKeys();
    }
  }

  /**
   * 플레이어 위치와 상태를 스테이지 시작 값으로 초기화한다.
   */
  reset() {
    const pConfig = this.config.PLAYER;
    this.x = pConfig.START_X;
    this.y = this.groundY - this.height;
    this.lastSafeX = this.x;
    this.lastSafeY = this.y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1; // 1: 오른쪽, -1: 왼쪽
    this.onGround = true;
    this.walkTimer = 0;
    this.invulnTimer = 0;
    this.jumpLocked = false;
  }

  /**
   * 무적 상태 여부를 반환한다.
   * @returns {boolean}
   */
  isInvulnerable() {
    return this.invulnTimer > 0;
  }

  /**
   * 적을 위에서 밟았을 때 위로 튕겨 오르게 한다.
   */
  bounce() {
    this.vy = -380;
    this.onGround = false;
  }

  /**
   * 적에게 피격당했을 때 무적 시간과 짧은 반동을 적용한다.
   */
  onHit() {
    this.invulnTimer = this.config.GAMEPLAY.INVULNERABLE_TIME;
    this.vy = -320;
    this.onGround = false;
  }

  /**
   * 구덩이에 빠졌을 때 마지막 안전 지면 위치로 복귀시킨다.
   */
  respawnAtSafePoint() {
    this.x = this.lastSafeX;
    this.y = this.lastSafeY;
    this.vx = 0;
    this.vy = 0;
    this.onGround = true;
    this.invulnTimer = this.config.GAMEPLAY.INVULNERABLE_TIME;
  }

  /**
   * 키보드 이벤트를 한 번만 등록한다.
   */
  bindInput() {
    if (this.eventsBound) return;
    this.eventsBound = true;

    this.handleKeyDown = (e) => {
      if (!this.inputEnabled) return;
      const code = e.code;
      const key = e.key;

      if (code === "ArrowLeft" || code === "KeyA" || key === "a" || key === "A") {
        e.preventDefault();
        this.keys.left = true;
      } else if (code === "ArrowRight" || code === "KeyD" || key === "d" || key === "D") {
        e.preventDefault();
        this.keys.right = true;
      } else if (code === "Space" || key === " ") {
        e.preventDefault();
        if (!this.jumpLocked && !e.repeat) {
          this.keys.jump = true;
        }
      }
    };

    this.handleKeyUp = (e) => {
      const code = e.code;
      const key = e.key;

      if (code === "ArrowLeft" || code === "KeyA" || key === "a" || key === "A") {
        this.keys.left = false;
      } else if (code === "ArrowRight" || code === "KeyD" || key === "d" || key === "D") {
        this.keys.right = false;
      } else if (code === "Space" || key === " ") {
        this.keys.jump = false;
        this.jumpLocked = false;
      }
    };

    // 창 포커스를 잃었을 때 키 눌림 고정 현상 방지
    this.handleBlur = () => {
      this.keys.left = false;
      this.keys.right = false;
      this.keys.jump = false;
    };

    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    window.addEventListener("blur", this.handleBlur);
  }

  /**
   * 두 사각형의 겹침 여부(AABB 충돌)를 판정한다.
   * @param {{x: number, y: number, width: number, height: number}} a
   * @param {{x: number, y: number, width: number, height: number}} b
   * @returns {boolean}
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
   * 입력 처리, 물리 이동, 지형 충돌 판정을 수행한다.
   * @param {number} deltaTime - 경과 시간(초)
   * @param {Array<{x: number, y: number, width: number, height: number, type: string}>} colliders - 충돌 대상 지형 목록
   * @returns {{fellInPit: boolean, jumped: boolean}}
   */
  update(deltaTime, colliders = []) {
    const pConfig = this.config.PLAYER;
    let jumped = false;

    if (this.invulnTimer > 0) {
      this.invulnTimer = Math.max(0, this.invulnTimer - deltaTime);
    }

    // 1. 좌우 이동 입력 처리 (공중 이동 포함)
    let moveDir = 0;
    if (this.keys.left) moveDir -= 1;
    if (this.keys.right) moveDir += 1;

    this.vx = moveDir * pConfig.MOVE_SPEED;
    if (moveDir !== 0) {
      this.facing = moveDir;
    }

    // 2. 점프 입력 처리 (착지 상태에서만 1회 점프 허용, 무한 점프 방지)
    if (this.keys.jump && this.onGround) {
      this.vy = pConfig.JUMP_FORCE;
      this.onGround = false;
      this.keys.jump = false;
      this.jumpLocked = true;
      jumped = true;
    }

    // 3. 수평 이동 및 벽/블록 측면 충돌 처리
    this.x += this.vx * deltaTime;

    // 월드 좌우 끝 벽 충돌 제한
    if (this.x < 0) {
      this.x = 0;
    } else if (this.x + this.width > this.config.WORLD_WIDTH) {
      this.x = this.config.WORLD_WIDTH - this.width;
    }

    for (const rect of colliders) {
      if (this.isColliding(this, rect)) {
        if (this.vx > 0) {
          this.x = rect.x - this.width;
        } else if (this.vx < 0) {
          this.x = rect.x + rect.width;
        }
      }
    }

    // 4. 중력 적용 및 수직 이동 (발판 관통 방지를 위해 이전 Y 경계 기록)
    const prevTop = this.y;
    const prevBottom = this.y + this.height;
    this.vy = Math.min(this.vy + pConfig.GRAVITY * deltaTime, pConfig.MAX_FALL_SPEED);
    this.y += this.vy * deltaTime;
    this.onGround = false;

    // 5. 수직 충돌 처리 (바닥/발판 착지 및 블록 아래 머리 충돌)
    for (const rect of colliders) {
      const overlapX = this.x < rect.x + rect.width && this.x + this.width > rect.x;
      if (!overlapX) continue;

      if (this.vy >= 0) {
        const sweptLanding = prevBottom <= rect.y + 4 && this.y + this.height >= rect.y;
        if (sweptLanding || this.isColliding(this, rect)) {
          // 아래로 떨어지며 바닥 또는 발판 위에 착지
          this.y = rect.y - this.height;
          this.vy = 0;
          this.onGround = true;

          // 기본 바닥 위 안전 위치 기록 (구덩이 가장자리에서 약간 안쪽)
          if (rect.type === "ground") {
            const margin = 12;
            const safeMaxX = rect.x + rect.width - this.width - margin;
            const safeMinX = rect.x + margin;
            if (safeMaxX >= safeMinX) {
              this.lastSafeX = Math.max(safeMinX, Math.min(this.x, safeMaxX));
              this.lastSafeY = this.y;
            }
          }
        }
      } else if (this.vy < 0) {
        const sweptHead = prevTop >= rect.y + rect.height - 4 && this.y <= rect.y + rect.height;
        if (sweptHead || this.isColliding(this, rect)) {
          // 위로 점프 중 블록 아래쪽에 머리 충돌
          this.y = rect.y + rect.height;
          this.vy = 0;
        }
      }
    }

    // 6. 걷기 애니메이션 타이머 갱신
    if (this.onGround && Math.abs(this.vx) > 0) {
      this.walkTimer += deltaTime * 12;
    } else {
      this.walkTimer = 0;
    }

    // 7. 구덩이 낙하 및 점프 여부 반환
    return {
      fellInPit: this.y > this.config.HEIGHT + 40,
      jumped
    };
  }

  /**
   * 귀여운 픽셀 아트 모험가 캐릭터를 그린다. (10x13 그리드, 픽셀 단위 3px)
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} cameraX
   */
  render(ctx, cameraX = 0) {
    // 무적 시간 동안 깜빡임 효과
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
      return;
    }

    const p = 3; // 3px 도트 단위 (폭 30px, 높이 39px)
    const isMoving = this.onGround && Math.abs(this.vx) > 0;
    const walkFrame = isMoving ? Math.floor(this.walkTimer) % 4 : 0;
    const bodyBob = isMoving && walkFrame % 2 === 1 ? -1 : 0;
    const drawX = Math.round(this.x - cameraX);
    const drawY = Math.round(this.y + bodyBob);

    ctx.save();
    // 캐릭터 중심축을 기준으로 좌우 방향 반전
    ctx.translate(drawX + this.width / 2, drawY);
    ctx.scale(this.facing, 1);
    ctx.translate(-this.width / 2, 0);

    // 색상 팔레트 (밝은 모자와 의상)
    const HAT_MAIN = "#ff4d4d";      // 밝은 빨간색 모험가 모자
    const HAT_HIGHLIGHT = "#ff8585"; // 모자 하이라이트
    const HAT_TRIM = "#ffd93d";      // 금색 모자 장식
    const SKIN = "#ffd2a6";          // 얼굴 피부색
    const CHEEK = "#ff8fa3";         // 발그레한 볼
    const EYE = "#1d2236";           // 눈동자
    const OUTFIT = "#2ec4b6";        // 밝은 청록색 모험가 의상
    const OUTFIT_LIGHT = "#5ce1d4";  // 의상 하이라이트
    const BACKPACK = "#c97a3e";      // 갈색 배낭
    const BELT = "#5c3417";          // 허리띠
    const BOOTS = "#77411c";         // 갈색 부츠

    // 1. 모자 (상단 0~4행)
    ctx.fillStyle = HAT_MAIN;
    ctx.fillRect(2 * p, 0 * p, 5 * p, 1 * p);
    ctx.fillRect(1 * p, 1 * p, 7 * p, 2 * p);
    ctx.fillRect(1 * p, 3 * p, 9 * p, 1 * p); // 앞쪽 챙

    ctx.fillStyle = HAT_HIGHLIGHT;
    ctx.fillRect(2 * p, 1 * p, 3 * p, 1 * p);

    ctx.fillStyle = HAT_TRIM;
    ctx.fillRect(6 * p, 2 * p, 2 * p, 1 * p); // 금색 뱃지

    // 2. 얼굴 (4~7행)
    ctx.fillStyle = SKIN;
    ctx.fillRect(2 * p, 4 * p, 6 * p, 3 * p);

    // 눈 & 볼터치
    ctx.fillStyle = EYE;
    ctx.fillRect(6 * p, 4 * p, 1 * p, 2 * p);
    ctx.fillStyle = CHEEK;
    ctx.fillRect(4 * p, 6 * p, 1 * p, 1 * p);

    // 3. 배낭 (등 뒤)
    ctx.fillStyle = BACKPACK;
    ctx.fillRect(0 * p, 7 * p, 2 * p, 4 * p);

    // 4. 밝은 의상 상의 & 허리띠 (7~10행)
    ctx.fillStyle = OUTFIT;
    ctx.fillRect(2 * p, 7 * p, 6 * p, 3 * p);

    ctx.fillStyle = OUTFIT_LIGHT;
    ctx.fillRect(3 * p, 7 * p, 2 * p, 2 * p);

    // 팔 애니메이션 (상승/하강 점프 및 4프레임 걷기)
    ctx.fillStyle = SKIN;
    if (!this.onGround) {
      if (this.vy < 0) {
        // 상승 중: 팔을 위로 번쩍
        ctx.fillRect(8 * p, 5 * p, 1 * p, 3 * p);
      } else {
        // 하강 중: 팔을 옆으로 펼침
        ctx.fillRect(8 * p, 7 * p, 2 * p, 2 * p);
      }
    } else if (walkFrame === 1) {
      ctx.fillRect(8 * p, 7 * p, 1 * p, 2 * p);
    } else if (walkFrame === 3) {
      ctx.fillRect(7 * p, 8 * p, 1 * p, 2 * p);
    } else {
      ctx.fillRect(8 * p, 8 * p, 1 * p, 2 * p);
    }

    // 허리띠 & 금색 버클
    ctx.fillStyle = BELT;
    ctx.fillRect(2 * p, 10 * p, 6 * p, 1 * p);
    ctx.fillStyle = HAT_TRIM;
    ctx.fillRect(5 * p, 10 * p, 1 * p, 1 * p);

    // 5. 다리 & 부츠 (11~12행, 4프레임 걷기 & 상승/하강 점프 애니메이션)
    ctx.fillStyle = BOOTS;
    if (!this.onGround) {
      if (this.vy < 0) {
        // 점프 상승: 다리를 구부림
        ctx.fillRect(2 * p, 11 * p, 2 * p, 2 * p);
        ctx.fillRect(6 * p, 10 * p, 2 * p, 2 * p);
      } else {
        // 점프 하강: 착지 준비 자세
        ctx.fillRect(1 * p, 11 * p, 2 * p, 2 * p);
        ctx.fillRect(6 * p, 11 * p, 2 * p, 2 * p);
      }
    } else if (walkFrame === 1) {
      // 걷기 1: 앞발 내딛기
      ctx.fillRect(1 * p, 11 * p, 2 * p, 2 * p);
      ctx.fillRect(6 * p, 11 * p, 3 * p, 2 * p);
    } else if (walkFrame === 3) {
      // 걷기 3: 뒷발 교차
      ctx.fillRect(2 * p, 11 * p, 3 * p, 2 * p);
      ctx.fillRect(6 * p, 10 * p, 2 * p, 2 * p);
    } else {
      // 기본 서기 / 중간 프레임
      ctx.fillRect(2 * p, 11 * p, 2 * p, 2 * p);
      ctx.fillRect(6 * p, 11 * p, 2 * p, 2 * p);
    }

    ctx.restore();
  }
};
