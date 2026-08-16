// Tap Speed Blitz mini-game logic
(function() {
  let score = 0;
  const bridge = window.GameGramBridge || (typeof GameGramBridgeSDK !== 'undefined' ? new GameGramBridgeSDK('tap-speed', '1.0.0') : null);
  
  if (bridge && typeof bridge.ready === 'function') {
    bridge.ready(['score', 'haptic', 'audio']);
  }

  const tapBtn = document.getElementById('tap-btn');
  const scoreDisplay = document.getElementById('score');

  if (tapBtn) {
    tapBtn.addEventListener('click', function() {
      score += 1;
      if (scoreDisplay) scoreDisplay.textContent = 'Score: ' + score;
      if (bridge) {
        if (typeof bridge.scoreUpdate === 'function') bridge.scoreUpdate(score, { increment: 1 });
        if (typeof bridge.haptic === 'function') bridge.haptic('light');
      }
    });
  }
})();
