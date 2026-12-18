/**
 * 애플리케이션 진입점
 * DOM이 준비되면 캔버스를 찾아 게임을 초기화하고 실행한다.
 */
window.addEventListener("DOMContentLoaded", () => {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    console.error("게임 캔버스(#game-canvas)를 찾을 수 없습니다.");
    return;
  }

  // 게임 인스턴스 생성 및 시작
  const game = new window.GameApp.Game(canvas);
  game.start();

  // 디버깅 및 향후 확장을 위해 전역 참조 보관
  window.GameApp.instance = game;
});
