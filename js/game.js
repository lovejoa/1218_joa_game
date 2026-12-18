/**
 * 게임 전체 루프, 횡스크롤 카메라, 상태 전환(TITLE/PLAYING/PAUSED/CLEAR/GAMEOVER),
 * 최고 점수(LocalStorage) 및 UI 버튼을 총괄하는 메인 게임 클래스
 */
window.GameApp = window.GameApp || {};

/**
 * Web Audio API 기반 레트로 효과음 생성기 (외부 오디오 파일 불필요)
 */
window.GameApp.Sound = class Sound {
  constructor() {
    this.ctx = null;
  }

  /**
   * 사용자 상호작용 시 AudioContext를 초기화하거나 재개한다.
   */
  ensureContext() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      return this.ctx;
    } catch (err) {
      return null;
    }
  }

  /**
   * 지정된 주파수와 파형으로 짧은 음을 재생한다.
   */
  playTone(freqStart, freqEnd, duration, type = "square", volume = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  /** 점프 효과음 */
  playJump() {
    this.playTone(260, 540, 0.14, "square", 0.07);
  }

  /** 코인 획득 효과음 */
  playCoin() {
    this.playTone(987.77, 987.77, 0.07, "square", 0.07, 0);
    this.playTone(1318.51, 1318.51, 0.16, "square", 0.07, 0.07);
  }

  /** 적 제거(밟기) 효과음 */
  playStomp() {
    this.playTone(220, 95, 0.12, "triangle", 0.11);
  }

  /** 게임 오버 효과음 */
  playGameOver() {
    this.playTone(392, 392, 0.15, "sawtooth", 0.07, 0);
    this.playTone(349.23, 349.23, 0.15, "sawtooth", 0.07, 0.16);
    this.playTone(329.63, 329.63, 0.15, "sawtooth", 0.07, 0.32);
    this.playTone(261.63, 196, 0.35, "sawtooth", 0.07, 0.48);
  }

  /** 게임 클리어 효과음 */
  playClear() {
    this.playTone(523.25, 523.25, 0.11, "square", 0.07, 0);
    this.playTone(659.25, 659.25, 0.11, "square", 0.07, 0.11);
    this.playTone(783.99, 783.99, 0.11, "square", 0.07, 0.22);
    this.playTone(1046.5, 1046.5, 0.28, "square", 0.08, 0.33);
  }
};

window.GameApp.Game = class Game {
  /**
   * @param {HTMLCanvasElement} canvas - 게임이 그려질 캔버스 요소
   */
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.config = window.GameApp.CONFIG;
    this.STATES = this.config.STATES;

    // 캔버스 내부 해상도를 고정(960x540)하여 반응형 확대/축소 시에도 비율 유지
    this.canvas.width = this.config.WIDTH;
    this.canvas.height = this.config.HEIGHT;

    // 픽셀 아트 선명도 유지를 위해 스무딩 비활성화
    this.ctx.imageSmoothingEnabled = false;

    // 하위 모듈 인스턴스 생성
    this.map = new window.GameApp.GameMap(this.config);
    this.player = new window.GameApp.Player(this.config);
    this.objects = new window.GameApp.GameObjects(this.config);
    this.sound = new window.GameApp.Sound();

    // 게임 상태 및 점수/목숨 초기화
    this.cameraX = 0;
    this.score = 0;
    this.coins = 0;
    this.lives = this.config.GAMEPLAY.INITIAL_LIVES;
    this.highScore = this.loadHighScore();
    this.state = this.STATES.TITLE;

    // 애니메이션 프레임 상태 관리
    this.lastTimestamp = 0;
    this.isRunning = false;
    this.frameId = null;

    // DOM UI 요소 캐싱 및 이벤트 중복 등록 방지
    this.uiBound = false;
    this.keysBound = false;
    this.cacheUIElements();
    this.bindUIEvents();
    this.bindStateInput();

    // 초기 TITLE 화면 동기화
    this.setState(this.STATES.TITLE);
  }

  /**
   * HTML 오버레이 화면과 버튼, 텍스트 요소를 캐싱한다.
   */
  cacheUIElements() {
    this.ui = {
      screenTitle: document.getElementById("screen-title"),
      screenPaused: document.getElementById("screen-paused"),
      screenClear: document.getElementById("screen-clear"),
      screenGameOver: document.getElementById("screen-gameover"),
      btnStart: document.getElementById("btn-start"),
      btnResume: document.getElementById("btn-resume"),
      btnPauseRestart: document.getElementById("btn-pause-restart"),
      btnClearReplay: document.getElementById("btn-clear-replay"),
      btnGameOverRestart: document.getElementById("btn-gameover-restart"),
      titleHighScore: document.getElementById("title-high-score"),
      clearScore: document.getElementById("clear-score"),
      clearCoins: document.getElementById("clear-coins"),
      clearHighScore: document.getElementById("clear-high-score"),
      gameoverScore: document.getElementById("gameover-score"),
      gameoverHighScore: document.getElementById("gameover-high-score")
    };
  }

  /**
   * 모든 화면 버튼 클릭 이벤트를 한 번만 등록한다.
   */
  bindUIEvents() {
    if (this.uiBound) return;
    this.uiBound = true;

    if (this.ui.btnStart) {
      this.ui.btnStart.addEventListener("click", () => this.startGame());
    }
    if (this.ui.btnResume) {
      this.ui.btnResume.addEventListener("click", () => this.resumeGame());
    }
    if (this.ui.btnPauseRestart) {
      this.ui.btnPauseRestart.addEventListener("click", () => this.startGame());
    }
    if (this.ui.btnClearReplay) {
      this.ui.btnClearReplay.addEventListener("click", () => this.startGame());
    }
    if (this.ui.btnGameOverRestart) {
      this.ui.btnGameOverRestart.addEventListener("click", () => this.startGame());
    }
  }

  /**
   * 게임 상태별 키보드 단축키(P 일시정지, ESC 해제 등)를 등록한다.
   */
  bindStateInput() {
    if (this.keysBound) return;
    this.keysBound = true;

    window.addEventListener("keydown", (e) => {
      if (this.state === this.STATES.PLAYING) {
        if (e.code === "KeyP" || e.key === "p" || e.key === "P") {
          e.preventDefault();
          this.pauseGame();
        }
      } else if (this.state === this.STATES.PAUSED) {
        if (e.code === "Escape" || e.key === "Escape") {
          e.preventDefault();
          this.resumeGame();
        }
      } else if (this.state === this.STATES.TITLE) {
        if (e.code === "Enter") {
          e.preventDefault();
          this.startGame();
        }
      } else if (this.state === this.STATES.CLEAR || this.state === this.STATES.GAMEOVER) {
        if (e.code === "KeyR" || e.key === "r" || e.key === "R" || e.code === "Enter") {
          e.preventDefault();
          this.startGame();
        }
      }
    });
  }

  /**
   * 브라우저 LocalStorage에서 최고 점수를 불러온다.
   * @returns {number}
   */
  loadHighScore() {
    try {
      const saved = localStorage.getItem(this.config.STORAGE_KEY);
      const parsed = saved ? parseInt(saved, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch (err) {
      return 0;
    }
  }

  /**
   * 최고 점수를 브라우저 LocalStorage에 저장한다.
   */
  saveHighScore() {
    try {
      localStorage.setItem(this.config.STORAGE_KEY, String(this.highScore));
    } catch (err) {
      // 저장소 접근이 제한된 환경에서는 무시
    }
  }

  /**
   * 현재 점수가 최고 점수를 넘으면 갱신하고 저장한다.
   */
  updateHighScore() {
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.saveHighScore();
    }
  }

  /**
   * 게임 상태를 전환하고 해당 상태에 맞는 오버레이 UI와 입력을 동기화한다.
   * @param {string} nextState
   */
  setState(nextState) {
    this.state = nextState;

    // 플레이 중일 때만 캐릭터 이동/점프 입력 허용
    this.player.setInputEnabled(nextState === this.STATES.PLAYING);

    // 모든 오버레이 숨김 처리 후 현재 상태 화면만 표시
    const { screenTitle, screenPaused, screenClear, screenGameOver } = this.ui;
    if (screenTitle) screenTitle.classList.toggle("hidden", nextState !== this.STATES.TITLE);
    if (screenPaused) screenPaused.classList.toggle("hidden", nextState !== this.STATES.PAUSED);
    if (screenClear) screenClear.classList.toggle("hidden", nextState !== this.STATES.CLEAR);
    if (screenGameOver) screenGameOver.classList.toggle("hidden", nextState !== this.STATES.GAMEOVER);

    // 화면별 점수 텍스트 갱신
    if (this.ui.titleHighScore) {
      this.ui.titleHighScore.textContent = String(this.highScore);
    }
    if (nextState === this.STATES.CLEAR) {
      if (this.ui.clearScore) this.ui.clearScore.textContent = String(this.score);
      if (this.ui.clearCoins) this.ui.clearCoins.textContent = String(this.coins);
      if (this.ui.clearHighScore) this.ui.clearHighScore.textContent = String(this.highScore);
    } else if (nextState === this.STATES.GAMEOVER) {
      if (this.ui.gameoverScore) this.ui.gameoverScore.textContent = String(this.score);
      if (this.ui.gameoverHighScore) this.ui.gameoverHighScore.textContent = String(this.highScore);
    }
  }

  /**
   * 점수, 코인, 목숨, 스테이지를 초기화하고 플레이를 시작한다.
   */
  startGame() {
    this.sound.ensureContext();
    this.score = 0;
    this.coins = 0;
    this.lives = this.config.GAMEPLAY.INITIAL_LIVES;
    this.cameraX = 0;
    this.player.reset();
    this.objects.reset();
    this.setState(this.STATES.PLAYING);
  }

  /**
   * 게임을 일시정지한다.
   */
  pauseGame() {
    if (this.state !== this.STATES.PLAYING) return;
    this.setState(this.STATES.PAUSED);
  }

  /**
   * 일시정지를 해제하고 게임을 재개한다.
   */
  resumeGame() {
    if (this.state !== this.STATES.PAUSED) return;
    this.lastTimestamp = performance.now();
    this.setState(this.STATES.PLAYING);
  }

  /**
   * 게임 루프를 시작한다.
   */
  start() {
    if (this.isRunning) return;
    this.isRunning = true;
    this.lastTimestamp = performance.now();

    const loop = (timestamp) => {
      if (!this.isRunning) return;

      const deltaTime = Math.min((timestamp - this.lastTimestamp) / 1000, 0.05);
      this.lastTimestamp = timestamp;

      this.update(deltaTime);
      this.render();

      this.frameId = requestAnimationFrame(loop);
    };

    this.frameId = requestAnimationFrame(loop);
  }

  /**
   * 현재 게임 상태에 따라 로직을 갱신한다.
   * @param {number} deltaTime - 이전 프레임 이후 경과 시간(초)
   */
  update(deltaTime) {
    // TITLE 상태에서는 배경 구름만 부드럽게 이동
    if (this.state === this.STATES.TITLE) {
      this.map.update(deltaTime);
      return;
    }

    // PAUSED 상태에서는 모든 물리/애니메이션 정지
    if (this.state === this.STATES.PAUSED) {
      return;
    }

    // CLEAR / GAMEOVER 상태에서는 마무리 파티클/텍스트 이펙트만 갱신
    if (this.state === this.STATES.CLEAR || this.state === this.STATES.GAMEOVER) {
      this.objects.update(deltaTime, null);
      return;
    }

    // PLAYING 상태: 전체 게임 플레이 갱신
    this.map.update(deltaTime);

    const playerResult = this.player.update(deltaTime, this.map.getColliders());
    if (playerResult.jumped) {
      this.sound.playJump();
    }
    if (playerResult.fellInPit) {
      this.handlePlayerDamage(true);
      if (this.state !== this.STATES.PLAYING) return;
    }

    const objResult = this.objects.update(deltaTime, this.player);
    if (objResult.coinDelta > 0) {
      this.sound.playCoin();
    }
    if (objResult.scoreDelta > 0 || objResult.coinDelta > 0) {
      this.score += objResult.scoreDelta;
      this.coins += objResult.coinDelta;
      this.updateHighScore();
    }

    if (objResult.stompedEnemy) {
      this.sound.playStomp();
      this.player.bounce();
    }

    if (objResult.hitPlayer) {
      this.handlePlayerDamage(false);
      if (this.state !== this.STATES.PLAYING) return;
    }

    if (objResult.reachedGoal) {
      this.score += 500;
      this.updateHighScore();
      this.sound.playClear();
      this.setState(this.STATES.CLEAR);
      return;
    }

    // 횡스크롤 카메라 갱신 (플레이어를 화면 중앙 부근에 유지, 맵 양 끝 제한)
    const targetCameraX = this.player.x + this.player.width / 2 - this.config.WIDTH / 2;
    const maxCameraX = Math.max(0, this.config.WORLD_WIDTH - this.config.WIDTH);
    this.cameraX = Math.max(0, Math.min(targetCameraX, maxCameraX));
  }

  /**
   * 플레이어 피격 또는 구덩이 낙하 시 목숨을 차감하고 상태를 처리한다.
   * @param {boolean} fromPit - 구덩이 낙하 여부
   */
  handlePlayerDamage(fromPit) {
    this.lives = Math.max(0, this.lives - 1);
    if (this.lives <= 0) {
      this.updateHighScore();
      this.sound.playGameOver();
      this.setState(this.STATES.GAMEOVER);
      return;
    }

    if (fromPit) {
      this.player.respawnAtSafePoint();
    } else {
      this.player.onHit();
    }
  }

  /**
   * 현재 게임 장면을 캔버스에 그린다.
   */
  render() {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    // 1. 배경 및 지형(카메라 오프셋 적용)
    this.map.render(ctx, this.cameraX);

    // 2. 코인, 버섯 몬스터, 도착 깃발, 이펙트
    this.objects.render(ctx, this.cameraX);

    // 3. 플레이어 캐릭터
    this.player.render(ctx, this.cameraX);

    // 4. 플레이 중/일시정지/종료 시 상단 HUD UI 표시
    if (this.state !== this.STATES.TITLE) {
      this.renderHUD(ctx);
    }
  }

  /**
   * 화면 상단에 점수, 코인 개수, 최고 점수, 남은 목숨을 표시한다.
   * @param {CanvasRenderingContext2D} ctx
   */
  renderHUD(ctx) {
    const { WIDTH, COLORS, TITLE } = this.config;

    ctx.save();

    // 상단 HUD 반투명 바
    ctx.fillStyle = "rgba(20, 24, 36, 0.78)";
    ctx.fillRect(0, 0, WIDTH, 44);
    ctx.fillStyle = COLORS.TITLE_FILL;
    ctx.fillRect(0, 42, WIDTH, 2);

    ctx.textBaseline = "middle";

    // 왼쪽: 점수 & 코인 개수
    ctx.textAlign = "left";
    ctx.font = 'bold 15px "Courier New", Courier, monospace';
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`SCORE ${String(this.score).padStart(5, "0")}`, 18, 22);

    // 미니 코인 아이콘 + 코인 개수
    const coinIconX = 152;
    const coinIconY = 14;
    ctx.fillStyle = "#ffdf4f";
    ctx.fillRect(coinIconX, coinIconY, 12, 14);
    ctx.fillStyle = "#fff6a8";
    ctx.fillRect(coinIconX + 2, coinIconY + 2, 3, 10);
    ctx.fillStyle = "#ffdf4f";
    ctx.fillText(`x${String(this.coins).padStart(2, "0")}`, coinIconX + 18, 22);

    // 최고 점수 표시
    ctx.fillStyle = "#a9b7d6";
    ctx.fillText(`BEST ${String(this.highScore).padStart(5, "0")}`, 225, 22);

    // 중앙: 게임 제목
    ctx.textAlign = "center";
    ctx.font = '900 16px "Courier New", Courier, monospace';
    ctx.fillStyle = COLORS.TITLE_OUTLINE;
    ctx.fillText(TITLE, Math.floor(WIDTH / 2) + 2, 23);
    ctx.fillStyle = COLORS.TITLE_FILL;
    ctx.fillText(TITLE, Math.floor(WIDTH / 2), 21);

    // 오른쪽: 남은 목숨 (픽셀 하트 아이콘)
    ctx.textAlign = "right";
    ctx.font = 'bold 15px "Courier New", Courier, monospace';
    ctx.fillStyle = "#ffffff";
    ctx.fillText("LIVES", WIDTH - 94, 22);

    const maxHearts = this.config.GAMEPLAY.INITIAL_LIVES;
    for (let i = 0; i < maxHearts; i++) {
      const hx = WIDTH - 82 + i * 24;
      const hy = 14;
      const active = i < this.lives;
      this.drawPixelHeart(ctx, hx, hy, active ? "#ff4d6d" : "#4a5168");
    }

    ctx.restore();
  }

  /**
   * 2px 도트 단위의 작은 픽셀 하트 아이콘을 그린다.
   */
  drawPixelHeart(ctx, x, y, color) {
    const p = 2;
    ctx.fillStyle = color;
    ctx.fillRect(x + 1 * p, y, 2 * p, 1 * p);
    ctx.fillRect(x + 5 * p, y, 2 * p, 1 * p);
    ctx.fillRect(x, y + 1 * p, 8 * p, 2 * p);
    ctx.fillRect(x + 1 * p, y + 3 * p, 6 * p, 1 * p);
    ctx.fillRect(x + 2 * p, y + 4 * p, 4 * p, 1 * p);
    ctx.fillRect(x + 3 * p, y + 5 * p, 2 * p, 1 * p);
  }
};
