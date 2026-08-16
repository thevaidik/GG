// Neon Memory Match mini-game logic
(function() {
  const bridge = window.GameGramBridge || (typeof GameGramBridgeSDK !== 'undefined' ? new GameGramBridgeSDK('memory-match', '1.0.0') : null);

  if (bridge && typeof bridge.ready === 'function') {
    bridge.ready(['score', 'haptic', 'audio']);
  }
})();
