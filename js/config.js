/**
 * 게임 전역 설정 및 상수 정의
 * 이후 단계(플레이어, 맵, 오브젝트 등)에서도 공통으로 참조한다.
 */
window.GameApp = window.GameApp || {};

window.GameApp.CONFIG = {
  // 게임 기본 정보
  TITLE: "SUPER ADVENTURE WORLD",
  SUBTITLE: "CLASSIC 2D PLATFORMER",

  // 기본 16:9 해상도 및 월드 크기
  WIDTH: 960,
  HEIGHT: 540,
  WORLD_WIDTH: 3600, // 전체 스테이지 너비 (120타일)

  // 타일 기반 맵 구성을 위한 기본 타일 크기 (960x540 = 32x18 타일)
  TILE_SIZE: 30,
  GROUND_ROWS: 3, // 바닥 타일 행 수 (하단 90px)

  // 픽셀 아트 그리드 단위 (도트 표현용)
  PIXEL_UNIT: 3,

  // 게임 상태 상수
  STATES: {
    TITLE: "TITLE",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    CLEAR: "CLEAR",
    GAMEOVER: "GAMEOVER"
  },

  // 최고 점수 저장용 LocalStorage 키
  STORAGE_KEY: "super_adventure_world_high_score",

  // 게임 진행 및 점수/목숨 설정
  GAMEPLAY: {
    INITIAL_LIVES: 3,
    COIN_SCORE: 100,
    ENEMY_STOMP_SCORE: 200,
    INVULNERABLE_TIME: 1.5, // 피격 후 무적 시간(초)
    ENEMY_SPEED: 75         // 버섯 몬스터 이동 속도(px/s)
  },

  // 플레이어 크기 및 물리 상수
  PLAYER: {
    WIDTH: 30,
    HEIGHT: 39,
    START_X: 110,
    MOVE_SPEED: 260,     // 좌우 이동 속도 (px/s)
    JUMP_FORCE: -600,    // 점프 초기 속도 (px/s)
    GRAVITY: 1500,       // 중력 가속도 (px/s^2)
    MAX_FALL_SPEED: 780  // 최대 낙하 속도 (px/s)
  },

  // 클래식 플랫폼 게임 색상 팔레트
  COLORS: {
    SKY_TOP: "#4b86f0",
    SKY_BOTTOM: "#7bb6ff",
    SUN: "#ffe875",
    SUN_GLOW: "#ffd24a",
    CLOUD_MAIN: "#ffffff",
    CLOUD_SHADOW: "#d7e8ff",
    CLOUD_OUTLINE: "#8fb8f0",
    HILL_FAR: "#3a9d5d",
    HILL_FAR_HIGHLIGHT: "#52b974",
    HILL_NEAR: "#2d8a4e",
    HILL_NEAR_HIGHLIGHT: "#44ab67",
    HILL_DOT: "#236f3d",
    GRASS_TOP: "#58d448",
    GRASS_MID: "#3db336",
    GRASS_SHADOW: "#288428",
    DIRT_BASE: "#9c5a2c",
    DIRT_DARK: "#77411c",
    DIRT_LIGHT: "#b8713d",
    TITLE_FILL: "#ffdf4f",
    TITLE_HIGHLIGHT: "#fff6a8",
    TITLE_SHADOW: "#c85a17",
    TITLE_OUTLINE: "#1d2236",
    SUBTITLE_TEXT: "#ffffff",
    PLATFORM_TOP: "#69d84f",
    PLATFORM_BASE: "#c97a3e",
    PLATFORM_DARK: "#8b4b21",
    PLATFORM_BORDER: "#3a2112"
  }
};
