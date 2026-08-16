/**
 * Automated Programmatic Test Harness for GameGram JS Bridge SDK & Cyber Leap Mini-Game
 * File: games/cyber-leap/test/game_bridge.test.js
 * 
 * Execution: node --test games/cyber-leap/test/game_bridge.test.js
 * Requirements: Node.js >= 18.0.0 (Zero external dependencies)
 */

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// ============================================================================
// 1. Headless DOM, Canvas 2D, Web Audio & WebKit Host Mock Environment
// ============================================================================

class MockCanvasContext2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000000';
    this.strokeStyle = '#ffffff';
    this.lineWidth = 1;
    this.shadowColor = 'transparent';
    this.shadowBlur = 0;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
    this.globalAlpha = 1.0;
  }
  clearRect() {}
  fillRect() {}
  strokeRect() {}
  fillText() {}
  strokeText() {}
  beginPath() {}
  closePath() {}
  moveTo() {}
  lineTo() {}
  arc() {}
  fill() {}
  stroke() {}
  save() {}
  restore() {}
  scale() {}
  translate() {}
  rotate() {}
  setTransform() {}
  measureText(text) {
    return { width: (text ? String(text).length : 0) * 8 };
  }
  createLinearGradient() {
    return { addColorStop() {} };
  }
  createRadialGradient() {
    return { addColorStop() {} };
  }
}

class MockCanvasElement {
  constructor(id = 'game-canvas') {
    this.id = id;
    this.width = 360;
    this.height = 640;
    this.style = {};
    this._ctx = new MockCanvasContext2D(this);
    this.eventListeners = new Map();
  }
  getContext(type) {
    if (type === '2d') return this._ctx;
    return null;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 360, height: 640, right: 360, bottom: 640 };
  }
  addEventListener(type, fn) {
    if (!this.eventListeners.has(type)) this.eventListeners.set(type, []);
    this.eventListeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    if (this.eventListeners.has(type)) {
      this.eventListeners.set(type, this.eventListeners.get(type).filter(cb => cb !== fn));
    }
  }
  dispatchEvent(event) {
    if (this.eventListeners.has(event.type)) {
      for (const fn of this.eventListeners.get(event.type)) fn(event);
    }
  }
}

class MockHTMLElement {
  constructor(id = '', tagName = 'div') {
    this.id = id;
    this.tagName = tagName.toUpperCase();
    this._textContent = '';
    this.style = {
      setProperty: (k, v) => { this.style[k] = v; }
    };
    this._classes = new Set();
    this.classList = {
      add: (c) => this._classes.add(c),
      remove: (c) => this._classes.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (this._classes.has(c)) { this._classes.delete(c); return false; }
          this._classes.add(c); return true;
        }
        if (force) { this._classes.add(c); return true; }
        this._classes.delete(c); return false;
      },
      contains: (c) => this._classes.has(c)
    };
    this.children = [];
    this.eventListeners = new Map();
  }
  get textContent() { return this._textContent; }
  set textContent(val) { this._textContent = String(val); }
  get innerText() { return this._textContent; }
  set innerText(val) { this._textContent = String(val); }
  get lastChild() { return this.children.length > 0 ? this.children[this.children.length - 1] : null; }
  appendChild(node) {
    this.children.push(node);
    return node;
  }
  prepend(node) {
    this.children.unshift(node);
    return node;
  }
  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) {
      return this.children.splice(idx, 1)[0];
    }
    return null;
  }
  addEventListener(type, fn) {
    if (!this.eventListeners.has(type)) this.eventListeners.set(type, []);
    this.eventListeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    if (this.eventListeners.has(type)) {
      this.eventListeners.set(type, this.eventListeners.get(type).filter(cb => cb !== fn));
    }
  }
  click() {
    if (this.eventListeners.has('click')) {
      for (const fn of this.eventListeners.get('click')) fn({ type: 'click', target: this });
    }
  }
}

class MockDocument {
  constructor() {
    this.elements = new Map();
    this.body = new MockHTMLElement('body', 'body');
    this.head = new MockHTMLElement('head', 'head');
    this.documentElement = new MockHTMLElement('html', 'html');
    this.readyState = 'complete';

    // Pre-populate Cyber Leap UI elements
    const ids = [
      'game-canvas', 'game-container', 'ui-layer', 'top-bar',
      'score-container', 'score-display', 'combo-badge', 'combo-multiplier',
      'start-screen', 'start-btn', 'pause-screen', 'resume-btn', 'pause-score',
      'gameover-screen', 'final-score', 'final-orbs', 'final-combo', 'best-score', 'restart-btn'
    ];
    for (const id of ids) {
      if (id === 'game-canvas') {
        this.elements.set(id, new MockCanvasElement(id));
      } else {
        this.elements.set(id, new MockHTMLElement(id));
      }
    }
  }
  getElementById(id) {
    if (!this.elements.has(id)) {
      this.elements.set(id, new MockHTMLElement(id));
    }
    return this.elements.get(id);
  }
  createElement(tag) {
    return new MockHTMLElement('', tag);
  }
  addEventListener() {}
  removeEventListener() {}
}

class MockGainNode {
  constructor() {
    this.gain = {
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {}
    };
  }
  connect() { return this; }
  disconnect() {}
}

class MockBiquadFilterNode {
  constructor() {
    this.frequency = {
      value: 350,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {}
    };
    this.type = 'lowpass';
  }
  connect() { return this; }
  disconnect() {}
}

class MockOscillatorNode {
  constructor() {
    this.frequency = {
      value: 440,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {}
    };
    this.type = 'sine';
  }
  connect() { return this; }
  disconnect() {}
  start() {}
  stop() {}
}

class MockAudioContext {
  constructor() {
    this.state = 'suspended';
    this.currentTime = 0;
    this.destination = new MockGainNode();
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { return new MockGainNode(); }
  createOscillator() { return new MockOscillatorNode(); }
  createBiquadFilter() { return new MockBiquadFilterNode(); }
}

class MockWebKitHost {
  constructor() {
    this.messages = [];
  }
  postMessage(msg) {
    const envelope = typeof msg === 'string' ? JSON.parse(msg) : JSON.parse(JSON.stringify(msg));
    this.messages.push(envelope);
  }
  getMessagesByType(type) {
    return this.messages.filter(m => m.type === type);
  }
  getLastMessage() {
    return this.messages[this.messages.length - 1];
  }
  clear() {
    this.messages = [];
  }
}

function setupGlobalEnvironment() {
  const host = new MockWebKitHost();
  const doc = new MockDocument();

  globalThis.webkit = {
    messageHandlers: {
      gameBridge: {
        postMessage: (msg) => host.postMessage(msg)
      }
    }
  };

  globalThis.document = doc;
  globalThis.window = {
    innerWidth: 360,
    innerHeight: 640,
    devicePixelRatio: 2,
    document: doc,
    webkit: globalThis.webkit,
    AudioContext: MockAudioContext,
    webkitAudioContext: MockAudioContext,
    requestAnimationFrame: (cb) => setTimeout(cb, 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  return { host, doc };
}

// ============================================================================
// 2. Load Bridge SDK, Audio & Game Engine Modules
// ============================================================================

const bridgeModule = require('../bridge.js');
const { GameGramBridgeSDK } = bridgeModule;

const audioModule = require('../audio.js');
const { AudioManager } = audioModule;

const gameModule = require('../game.js');
const { CyberLeapGame, STATES } = gameModule;

// ============================================================================
// 3. Test Suites
// ============================================================================

describe('GameGram Bridge SDK & Cyber Leap Mini-Game Automated Test Suite', () => {
  let env;

  beforeEach(() => {
    env = setupGlobalEnvironment();
  });

  describe('Suite 1: SDK Instantiation & Default State', () => {
    it('initializes with default gameId and version', () => {
      const bridge = new GameGramBridgeSDK();
      assert.strictEqual(bridge.gameId, 'cyber-leap');
      assert.strictEqual(bridge.version, '1.0.0');
      assert.strictEqual(bridge.isStarted, false);
      assert.strictEqual(bridge.isPaused, false);
      assert.strictEqual(bridge.soundEnabled, true);
      assert.strictEqual(bridge.theme, 'dark');
      assert.deepStrictEqual(bridge.safeArea, { top: 0, bottom: 0, left: 0, right: 0 });
    });

    it('accepts custom gameId and version parameters', () => {
      const bridge = new GameGramBridgeSDK('neon-runner', '2.0.0');
      assert.strictEqual(bridge.gameId, 'neon-runner');
      assert.strictEqual(bridge.version, '2.0.0');
    });
  });

  describe('Suite 2: Wire Protocol Envelope & Upstream Events', () => {
    it('dispatches valid ready envelope to host', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.ready();

      assert.strictEqual(env.host.messages.length, 1);
      const msg = env.host.getLastMessage();
      assert.strictEqual(msg.type, 'ready');
      assert.strictEqual(msg.gameId, 'cyber-leap');
      assert.strictEqual(msg.version, '1.0.0');
      assert.ok(typeof msg.timestamp === 'number');
      assert.ok(Date.now() - msg.timestamp < 1000);
      assert.strictEqual(msg.payload.title, 'Cyber Leap');
      assert.strictEqual(msg.payload.aspectRatio, '9:16');
      assert.ok(Array.isArray(msg.payload.capabilities));
      assert.ok(msg.payload.capabilities.includes('score'));
      assert.strictEqual(msg.payload.initialScore, 0);
    });

    it('dispatches valid scoreUpdate envelope with monotonic progression', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.scoreUpdate(25, { increment: 5, combo: 2, multiplier: 1.5 });

      const msg = env.host.getLastMessage();
      assert.strictEqual(msg.type, 'scoreUpdate');
      assert.strictEqual(msg.payload.score, 25);
      assert.strictEqual(msg.payload.increment, 5);
      assert.strictEqual(msg.payload.combo, 2);
      assert.strictEqual(msg.payload.multiplier, 1.5);
    });

    it('dispatches valid gameOver envelope with statistics', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.gameOver(420, {
        highScore: 420,
        isNewHighScore: true,
        durationSeconds: 34.2,
        stats: { coins: 18, jumps: 52, maxCombo: 6 }
      });

      const msg = env.host.getLastMessage();
      assert.strictEqual(msg.type, 'gameOver');
      assert.strictEqual(msg.payload.finalScore, 420);
      assert.strictEqual(msg.payload.highScore, 420);
      assert.strictEqual(msg.payload.isNewHighScore, true);
      assert.strictEqual(msg.payload.durationSeconds, 34.2);
      assert.strictEqual(msg.payload.stats.coins, 18);
    });

    it('dispatches valid haptic feedback events and sanitizes input', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.haptic('heavy');
      assert.strictEqual(env.host.getLastMessage().payload.style, 'heavy');

      bridge.haptic('invalid-haptic-style');
      assert.strictEqual(env.host.getLastMessage().payload.style, 'light');
    });

    it('dispatches valid requestAudio events and clamps volume', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.requestAudio('jump', 0.75);
      const msg1 = env.host.getLastMessage();
      assert.strictEqual(msg1.payload.sound, 'jump');
      assert.strictEqual(msg1.payload.volume, 0.75);

      bridge.requestAudio('coin', 1.5);
      assert.strictEqual(env.host.getLastMessage().payload.volume, 1.0);

      bridge.requestAudio('coin', -0.5);
      assert.strictEqual(env.host.getLastMessage().payload.volume, 0.0);
    });

    it('dispatches valid log diagnostic messages', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.log('warn', 'Low frame rate detected');
      const msg = env.host.getLastMessage();
      assert.strictEqual(msg.type, 'log');
      assert.strictEqual(msg.payload.level, 'warn');
      assert.strictEqual(msg.payload.message, 'Low frame rate detected');
    });
  });

  describe('Suite 3: Multi-Environment Transport Resolution', () => {
    it('routes messages through custom transport when set', () => {
      const bridge = new GameGramBridgeSDK();
      const customCollected = [];
      bridge.setTransport((envelope) => {
        customCollected.push(envelope);
      });

      delete globalThis.webkit;
      bridge.scoreUpdate(50);

      assert.strictEqual(customCollected.length, 1);
      assert.strictEqual(customCollected[0].type, 'scoreUpdate');
      assert.strictEqual(customCollected[0].payload.score, 50);
    });

    it('emits internal sent:<type> events for observers', () => {
      const bridge = new GameGramBridgeSDK();
      let captured = null;
      bridge.on('sent:haptic', (data) => {
        captured = data;
      });

      bridge.haptic('selection');
      assert.ok(captured);
      assert.strictEqual(captured.type, 'haptic');
      assert.strictEqual(captured.payload.style, 'selection');
    });
  });

  describe('Suite 4: Downstream Command Dispatch & State Transitions', () => {
    it('handles start command', () => {
      const bridge = new GameGramBridgeSDK();
      let startedWith = null;
      bridge.on('start', (p) => { startedWith = p; });

      bridge.receiveCommand('start', { autoPlay: true });
      assert.strictEqual(bridge.isStarted, true);
      assert.strictEqual(bridge.isPaused, false);
      assert.deepStrictEqual(startedWith, { autoPlay: true });
    });

    it('handles pause and resume commands', () => {
      const bridge = new GameGramBridgeSDK();
      let pauseCount = 0;
      let resumeCount = 0;
      bridge.on('pause', () => { pauseCount++; });
      bridge.on('resume', () => { resumeCount++; });

      bridge.receiveCommand('pause');
      assert.strictEqual(bridge.isPaused, true);
      assert.strictEqual(pauseCount, 1);

      bridge.receiveCommand('resume');
      assert.strictEqual(bridge.isPaused, false);
      assert.strictEqual(resumeCount, 1);
    });

    it('handles restart command', () => {
      const bridge = new GameGramBridgeSDK();
      bridge.isPaused = true;
      let restarted = false;
      bridge.on('restart', () => { restarted = true; });

      bridge.receiveCommand('restart');
      assert.strictEqual(bridge.isStarted, true);
      assert.strictEqual(bridge.isPaused, false);
      assert.strictEqual(restarted, true);
    });

    it('handles setSoundEnabled command', () => {
      const bridge = new GameGramBridgeSDK();
      let soundResult = null;
      bridge.on('soundChange', (p) => { soundResult = p.enabled; });

      bridge.receiveCommand('setSoundEnabled', { enabled: false });
      assert.strictEqual(bridge.soundEnabled, false);
      assert.strictEqual(soundResult, false);

      bridge.receiveCommand('setSoundEnabled', { enabled: true });
      assert.strictEqual(bridge.soundEnabled, true);
      assert.strictEqual(soundResult, true);
    });

    it('handles setSafeArea command and merges insets', () => {
      const bridge = new GameGramBridgeSDK();
      let insetsResult = null;
      bridge.on('safeAreaChange', (insets) => { insetsResult = insets; });

      bridge.receiveCommand('setSafeArea', { top: 48, bottom: 34 });
      assert.deepStrictEqual(bridge.safeArea, { top: 48, bottom: 34, left: 0, right: 0 });
      assert.deepStrictEqual(insetsResult, { top: 48, bottom: 34, left: 0, right: 0 });
    });

    it('handles setTheme command', () => {
      const bridge = new GameGramBridgeSDK();
      let themeResult = null;
      bridge.on('themeChange', (p) => { themeResult = p.theme; });

      bridge.receiveCommand('setTheme', { theme: 'cyber-neon' });
      assert.strictEqual(bridge.theme, 'cyber-neon');
      assert.strictEqual(themeResult, 'cyber-neon');
    });

    it('handles serialized JSON string payloads in handleHostMessage', () => {
      const bridge = new GameGramBridgeSDK();
      let paused = false;
      bridge.on('pause', () => { paused = true; });

      bridge.handleHostMessage('{"type":"pause","payload":{}}');
      assert.strictEqual(paused, true);
      assert.strictEqual(bridge.isPaused, true);
    });
  });

  describe('Suite 5: Pub/Sub Listener Management & Error Isolation', () => {
    it('supports subscription, unsubscription and once listeners', () => {
      const bridge = new GameGramBridgeSDK();
      let countA = 0;
      let countB = 0;

      const unbindA = bridge.on('testEvent', () => { countA++; });
      bridge.once('testEvent', () => { countB++; });

      bridge.emit('testEvent', {});
      assert.strictEqual(countA, 1);
      assert.strictEqual(countB, 1);

      bridge.emit('testEvent', {});
      assert.strictEqual(countA, 2);
      assert.strictEqual(countB, 1); // once listener removed

      unbindA();
      bridge.emit('testEvent', {});
      assert.strictEqual(countA, 2); // unbind worked
    });

    it('isolates listener errors without breaking subsequent listeners', () => {
      const bridge = new GameGramBridgeSDK();
      let secondExecuted = false;

      bridge.on('faulty', () => {
        throw new Error('Listener crash');
      });
      bridge.on('faulty', () => {
        secondExecuted = true;
      });

      assert.doesNotThrow(() => {
        bridge.emit('faulty', {});
      });
      assert.strictEqual(secondExecuted, true);
    });
  });

  describe('Suite 6: Resilience & Fault Tolerance', () => {
    it('gracefully handles malformed inputs to handleHostMessage', () => {
      const bridge = new GameGramBridgeSDK();

      assert.doesNotThrow(() => {
        bridge.handleHostMessage('{invalid json string');
        bridge.handleHostMessage(null);
        bridge.handleHostMessage(undefined);
        bridge.handleHostMessage(12345);
        bridge.handleHostMessage('');
        bridge.handleHostMessage({});
        bridge.handleHostMessage({ type: '' });
      });
    });

    it('gracefully handles empty command parameters in receiveCommand', () => {
      const bridge = new GameGramBridgeSDK();

      assert.doesNotThrow(() => {
        bridge.receiveCommand('');
        bridge.receiveCommand(null);
        bridge.receiveCommand(undefined);
        bridge.receiveCommand('unknown_command', null);
      });
    });
  });

  describe('Suite 7: Procedural Web Audio Synthesizer', () => {
    it('initializes and plays procedural synthesized sounds without throwing', () => {
      const audio = new AudioManager();
      assert.doesNotThrow(() => {
        audio.unlock();
        audio.playJump();
        audio.playDoubleJump();
        audio.playCoin();
        audio.playCombo();
        audio.playClick();
        audio.playGameOver();
        audio.setSoundEnabled(false);
        audio.setSoundEnabled(true);
      });
      assert.strictEqual(audio.soundEnabled, true);
    });
  });

  describe('Suite 8: Cyber Leap Full Game Engine Lifecycle Simulation', () => {
    it('executes end-to-end game engine lifecycle with bridge synchronization', () => {
      const bridge = new GameGramBridgeSDK();
      const audio = new AudioManager();
      const canvas = globalThis.document.getElementById('game-canvas');
      const container = globalThis.document.getElementById('game-container');

      const game = new CyberLeapGame({
        container,
        canvas,
        bridge,
        audio
      });

      // 1. Boot & Ready
      assert.strictEqual(game.state, STATES.READY);
      const readyMsgs = env.host.getMessagesByType('ready');
      assert.strictEqual(readyMsgs.length, 1);
      assert.strictEqual(readyMsgs[0].payload.aspectRatio, '9:16');
      assert.strictEqual(readyMsgs[0].payload.title, 'Cyber Leap');

      // 2. Start game
      game.start();
      assert.strictEqual(game.state, STATES.PLAYING);
      assert.ok(game.player);
      assert.strictEqual(game.player.jumpsLeft, 2);

      // 3. User jump input (Single Jump)
      game.jump();
      assert.strictEqual(game.jumpsCount, 1);
      assert.strictEqual(game.player.jumpsLeft, 1);
      assert.strictEqual(game.player.vy, -530);

      const jumpAudios = env.host.getMessagesByType('requestAudio').filter(m => m.payload.sound === 'jump');
      assert.ok(jumpAudios.length >= 1);

      // 4. Double jump input
      game.jump();
      assert.strictEqual(game.jumpsCount, 2);
      assert.strictEqual(game.player.jumpsLeft, 0);
      assert.strictEqual(game.player.vy, -470);

      const doubleJumpAudios = env.host.getMessagesByType('requestAudio').filter(m => m.payload.sound === 'doubleJump');
      assert.ok(doubleJumpAudios.length >= 1);

      // 5. Physics simulation step
      const initialY = game.player.y;
      game.step(1 / 60);
      assert.notStrictEqual(game.player.y, initialY);

      // 6. Simulate orb pickup (coin collection)
      const initialScore = game.score;
      if (game.orbs.length > 0) {
        // Place player directly on first orb
        const targetOrb = game.orbs[0];
        game.player.x = targetOrb.x;
        game.player.y = targetOrb.y;
        game.step(1 / 60);

        assert.strictEqual(targetOrb.collected, true);
        assert.ok(game.score > initialScore);
        assert.strictEqual(game.orbsCollected, 1);
        assert.strictEqual(game.comboMultiplier, 2);

        const scoreMsgs = env.host.getMessagesByType('scoreUpdate');
        assert.ok(scoreMsgs.length >= 1);
      }

      // 7. Host sends Pause command
      bridge.receiveCommand('pause');
      assert.strictEqual(game.state, STATES.PAUSED);

      const pausedY = game.player.y;
      game.step(1 / 60);
      assert.strictEqual(game.player.y, pausedY); // Physics must not advance during pause

      // 8. Host sends Resume command
      bridge.receiveCommand('resume');
      assert.strictEqual(game.state, STATES.PLAYING);

      // 9. Player fall death triggers Game Over
      game.player.y = game.cameraY + 640 + 100;
      game.step(1 / 60);
      assert.strictEqual(game.state, STATES.GAMEOVER);

      const gameOverMsgs = env.host.getMessagesByType('gameOver');
      assert.strictEqual(gameOverMsgs.length, 1);
      assert.strictEqual(gameOverMsgs[0].payload.finalScore, game.score);

      // 10. Host sends Restart command
      bridge.receiveCommand('restart');
      assert.strictEqual(game.state, STATES.PLAYING);
      assert.strictEqual(game.score, 0);
      assert.strictEqual(game.jumpsCount, 0);
      assert.strictEqual(game.orbsCollected, 0);
    });

    it('resets score and player state when restart is called during active PLAYING state', () => {
      const bridge = new GameGramBridgeSDK();
      const audio = new AudioManager();
      const canvas = globalThis.document.getElementById('game-canvas');
      const container = globalThis.document.getElementById('game-container');

      const game = new CyberLeapGame({
        container,
        canvas,
        bridge,
        audio
      });

      // 1. Start game and accumulate gameplay progress
      game.start();
      assert.strictEqual(game.state, STATES.PLAYING);

      game.score = 350;
      game.orbsCollected = 7;
      game.jumpsCount = 14;
      game.cameraY = -500;
      game.player.x = 280;
      game.player.y = 120;
      game.player.jumpsLeft = 0;

      // 2. Trigger restart while actively PLAYING
      game.restart();

      // 3. Verify clean reset back into PLAYING state
      assert.strictEqual(game.state, STATES.PLAYING);
      assert.strictEqual(game.score, 0);
      assert.strictEqual(game.heightScore, 0);
      assert.strictEqual(game.orbScore, 0);
      assert.strictEqual(game.orbsCollected, 0);
      assert.strictEqual(game.jumpsCount, 0);
      assert.strictEqual(game.cameraY, 0);
      assert.strictEqual(game.player.x, 180);
      assert.strictEqual(game.player.y, 500);
      assert.strictEqual(game.player.jumpsLeft, 2);

      // 4. Also verify restart triggered via Bridge receiveCommand('restart') during PLAYING state
      game.score = 150;
      game.orbsCollected = 3;
      bridge.receiveCommand('restart');

      assert.strictEqual(game.state, STATES.PLAYING);
      assert.strictEqual(game.score, 0);
      assert.strictEqual(game.orbsCollected, 0);
    });
  });
});
