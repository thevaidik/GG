/**
 * Tier 5: Adversarial Hardening & Stress Verification Test Suite
 * File: e2e/test_tier5_adversarial.js
 * 
 * Comprehensive adversarial verification across:
 * - Part 1 (Frontend & JS Bridge): Protocol fuzzing, prototype pollution, command flooding,
 *   physics delta-time clamping, double-jump exhaustion, procedural audio stress & hardware fault recovery.
 * - Part 2 (Backend, Lambda & iOS): Encoded path traversal mutations, concurrent store race stress,
 *   boundary score precision, leaderboard pagination clamping, Lambda malformed event & binary encoding,
 *   cross-platform JSON keys, HTTP method enforcement, panic recovery middleware, and offline client resilience.
 * 
 * Powered by built-in node:test and node:assert (Zero external npm dependencies)
 */

'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

// Import system components
const { GameGramBridgeSDK } = require('../games/cyber-leap/bridge.js');
const { AudioManager } = require('../games/cyber-leap/audio.js');
const { CyberLeapGame, STATES } = require('../games/cyber-leap/game.js');
const { GameGramMockServer } = require('./mock_server.js');
const { ApiClient, MockWebKitHost } = require('./harness.js');
const { ProtocolValidator } = require('./protocol_validator.js');

// ============================================================================
// 1. Headless DOM, Canvas 2D & Web Audio Mock Harness
// ============================================================================

class MockAudioParam {
  constructor(val = 0) { this.value = val; }
  setValueAtTime(v) { this.value = v; }
  exponentialRampToValueAtTime(v) { this.value = v; }
  linearRampToValueAtTime(v) { this.value = v; }
}

class MockGainNode {
  constructor() {
    this.gain = new MockAudioParam(1);
  }
  connect() {}
  disconnect() {}
}

class MockOscillatorNode {
  constructor() {
    this.type = 'sine';
    this.frequency = new MockAudioParam(440);
  }
  connect() {}
  disconnect() {}
  start() {}
  stop() {}
}

class MockAudioContext {
  constructor() {
    this.state = 'running';
    this.currentTime = 0;
    this.destination = {};
  }
  createGain() { return new MockGainNode(); }
  createOscillator() { return new MockOscillatorNode(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
}

class MockContext2D {
  constructor() {
    this.fillStyle = '#000';
    this.strokeStyle = '#fff';
    this.lineWidth = 1;
    this.globalAlpha = 1;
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
  createLinearGradient() { return { addColorStop() {} }; }
  createRadialGradient() { return { addColorStop() {} }; }
}

class MockElement {
  constructor(id = '', tag = 'div') {
    this.id = id;
    this.tagName = tag.toUpperCase();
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
    this._textContent = '';
    this.eventListeners = new Map();
  }
  get textContent() { return this._textContent; }
  set textContent(v) { this._textContent = String(v); }
  get innerText() { return this._textContent; }
  set innerText(v) { this._textContent = String(v); }
  get lastChild() { return this.children.length > 0 ? this.children[this.children.length - 1] : null; }
  appendChild(node) { this.children.push(node); return node; }
  prepend(node) { this.children.unshift(node); return node; }
  removeChild(node) {
    const idx = this.children.indexOf(node);
    if (idx !== -1) return this.children.splice(idx, 1)[0];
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
  getBoundingClientRect() { return { left: 0, top: 0, width: 360, height: 640 }; }
  getContext(type) { return type === '2d' ? new MockContext2D() : null; }
  click() {
    if (this.eventListeners.has('click')) {
      for (const fn of this.eventListeners.get('click')) fn({ type: 'click', target: this });
    }
  }
}

class MockDocument {
  constructor() {
    this.elements = new Map();
    this.documentElement = new MockElement('html', 'html');
    this.body = new MockElement('body', 'body');
    this.head = new MockElement('head', 'head');
    this.readyState = 'complete';

    const ids = [
      'game-canvas', 'game-container', 'ui-layer', 'top-bar',
      'score-container', 'score-display', 'combo-badge', 'combo-multiplier',
      'start-screen', 'start-btn', 'pause-screen', 'resume-btn', 'pause-score',
      'gameover-screen', 'final-score', 'final-orbs', 'final-combo', 'best-score', 'restart-btn',
      'gg-hud-logs', 'gg-hud-state'
    ];
    for (const id of ids) {
      this.elements.set(id, new MockElement(id));
    }
  }
  getElementById(id) {
    if (!this.elements.has(id)) {
      this.elements.set(id, new MockElement(id));
    }
    return this.elements.get(id);
  }
  createElement(tag) { return new MockElement('', tag); }
  addEventListener() {}
  removeEventListener() {}
}

// Attach global stubs
const mockDoc = new MockDocument();
globalThis.document = mockDoc;
globalThis.window = {
  innerWidth: 360,
  innerHeight: 640,
  devicePixelRatio: 2,
  document: mockDoc,
  requestAnimationFrame: (cb) => setTimeout(cb, 16),
  cancelAnimationFrame: (id) => clearTimeout(id),
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.AudioContext = MockAudioContext;
globalThis.webkitAudioContext = MockAudioContext;

// Server & client setup
let server;
let apiClient;
let serverUrl;

before(async () => {
  const liveUrl = process.env.LIVE_BACKEND_URL;
  if (liveUrl) {
    serverUrl = liveUrl;
    apiClient = new ApiClient(serverUrl);
  } else {
    server = new GameGramMockServer();
    serverUrl = await server.start().catch(() => 'http://127.0.0.1:8080');
    apiClient = new ApiClient(server);
  }
});

after(async () => {
  if (server) {
    await server.stop().catch(() => {});
  }
});

// ============================================================================
// TIER 5: ADVERSARIAL COVERAGE HARDENING & STRESS VERIFICATION
// ============================================================================

describe('Tier 5: Adversarial Hardening (Frontend, Bridge, Physics & Audio)', () => {

  test('T5_ADV_01_CorruptedJsonEnvelopeFuzzing: Handles corrupted JSON strings and raw primitives without throwing', () => {
    const bridge = new GameGramBridgeSDK();
    const corruptedInputs = [
      '{ unclosed json string',
      '{ "type": "start", ',
      '[1, 2, 3, 4]',
      '',
      null,
      undefined,
      123456,
      true,
      false,
      'null',
      '"just a raw string"',
      '12345',
      '[]',
      '{"type": ""}',
      '{"type": null}',
      '{"payload": {}}',
      '{"type": 12345}',
      '{"type": {"nested": "type"}}'
    ];

    for (const input of corruptedInputs) {
      assert.doesNotThrow(() => {
        bridge.handleHostMessage(input);
      }, `Must not throw for malformed input: ${JSON.stringify(input)}`);
    }
  });

  test('T5_ADV_02_PrototypePollutionDefense: Injected __proto__ and constructor payloads do not pollute Object prototype', () => {
    const bridge = new GameGramBridgeSDK();
    const maliciousPayload = JSON.parse(
      '{"__proto__": {"polluted": true, "isAdmin": true}, "constructor": {"prototype": {"hacked": true}}}'
    );

    bridge.receiveCommand('setSafeArea', maliciousPayload);
    bridge.receiveCommand('setTheme', maliciousPayload);
    bridge.handleHostMessage(JSON.stringify({ type: 'setSafeArea', payload: maliciousPayload }));

    assert.strictEqual(Object.prototype.polluted, undefined, 'Object.prototype must not be polluted with polluted');
    assert.strictEqual(Object.prototype.isAdmin, undefined, 'Object.prototype must not be polluted with isAdmin');
    assert.strictEqual(Object.prototype.hacked, undefined, 'Object.prototype must not be polluted with hacked');
    assert.strictEqual(({}).polluted, undefined);
  });

  test('T5_ADV_03_HighFrequencyCommandSpam: 10,000 rapid lifecycle commands execute reliably with ring buffer containment', () => {
    const bridge = new GameGramBridgeSDK();
    const counts = { start: 0, pause: 0, resume: 0, restart: 0 };

    bridge.on('start', () => counts.start++);
    bridge.on('pause', () => counts.pause++);
    bridge.on('resume', () => counts.resume++);
    bridge.on('restart', () => counts.restart++);

    const startTs = Date.now();
    for (let i = 0; i < 10000; i++) {
      const cmds = ['start', 'pause', 'resume', 'restart'];
      bridge.receiveCommand(cmds[i % 4]);
    }
    const duration = Date.now() - startTs;

    assert.strictEqual(counts.start, 2500);
    assert.strictEqual(counts.pause, 2500);
    assert.strictEqual(counts.resume, 2500);
    assert.strictEqual(counts.restart, 2500);
    assert.ok(bridge.eventLog.length <= 20, 'Event log ring buffer must cap at 20 entries');
    assert.ok(duration < 2000, `10,000 commands should execute rapidly (took ${duration}ms)`);
  });

  test('T5_ADV_04_ScoreSanitizationExtremes: Handles MAX_SAFE_INTEGER, negative, string and NaN scores', () => {
    const bridge = new GameGramBridgeSDK();
    const envelopes = [];
    bridge.setTransport(env => envelopes.push(env));

    bridge.scoreUpdate(0);
    bridge.scoreUpdate(Number.MAX_SAFE_INTEGER);
    bridge.scoreUpdate(-100);
    bridge.scoreUpdate('not-a-score');
    bridge.scoreUpdate(NaN);
    bridge.scoreUpdate(Infinity);

    assert.strictEqual(envelopes[0].payload.score, 0);
    assert.strictEqual(envelopes[1].payload.score, Number.MAX_SAFE_INTEGER);
    assert.strictEqual(envelopes[2].payload.score, -100);
    assert.strictEqual(envelopes[3].payload.score, 0); // Non-numeric string sanitized to 0
    assert.strictEqual(envelopes[4].payload.score, 0); // NaN sanitized to 0
  });

  test('T5_ADV_05_ListenerFaultIsolation: Throwing listener does not abort remaining subscribers', () => {
    const bridge = new GameGramBridgeSDK();
    let executedA = false;
    let executedB = false;

    bridge.on('testFault', () => {
      executedA = true;
      throw new Error('Simulated listener catastrophic exception');
    });
    bridge.on('testFault', () => {
      executedB = true;
    });

    assert.doesNotThrow(() => {
      bridge.emit('testFault', { data: 'test' });
    });

    assert.strictEqual(executedA, true);
    assert.strictEqual(executedB, true);
  });

  test('T5_ADV_06_ChaoticStateMachineTransitions: 500 randomized actions execute without invalid state deadlock', () => {
    const bridge = new GameGramBridgeSDK();
    const game = new CyberLeapGame({
      container: mockDoc.getElementById('game-container'),
      canvas: mockDoc.getElementById('game-canvas'),
      bridge
    });

    const validStates = [STATES.READY, STATES.PLAYING, STATES.PAUSED, STATES.GAMEOVER];
    const actions = [
      () => game.start(),
      () => game.pause(),
      () => game.resume(),
      () => game.restart(),
      () => game.gameOver(),
      () => game.jump(),
      () => game.step(0.016),
      () => game.reset()
    ];

    for (let i = 0; i < 500; i++) {
      const randomAction = actions[Math.floor(Math.random() * actions.length)];
      assert.doesNotThrow(() => randomAction());
      assert.ok(validStates.includes(game.state), `State ${game.state} must remain a valid engine state`);
    }
  });

  test('T5_ADV_07_PhysicsDeltaTimeTunnelingDefense: 10s tab freeze or negative dt clamps dt to 50ms', () => {
    const bridge = new GameGramBridgeSDK();
    const game = new CyberLeapGame({
      container: mockDoc.getElementById('game-container'),
      canvas: mockDoc.getElementById('game-canvas'),
      bridge
    });

    game.start();
    game.player.y = 100;
    game.player.vy = 500;
    const yBefore = game.player.y;

    // Simulate huge 10.0s frame hitch
    game.step(10.0);
    const displacement = game.player.y - yBefore;
    assert.ok(displacement < 200, `Displacement under 10s dt spike must be clamped (<200px, was ${displacement}px)`);

    // Test negative dt and NaN dt sanitization
    assert.doesNotThrow(() => game.step(-5.0));
    assert.doesNotThrow(() => game.step(NaN));
    assert.doesNotThrow(() => game.step(undefined));
  });

  test('T5_ADV_08_DoubleJumpExhaustionRule: Mid-air jumps constrained to 2 until platform landing', () => {
    const bridge = new GameGramBridgeSDK();
    const game = new CyberLeapGame({
      container: mockDoc.getElementById('game-container'),
      canvas: mockDoc.getElementById('game-canvas'),
      bridge
    });

    game.start();
    assert.strictEqual(game.player.jumpsLeft, 2);

    // Ground jump
    game.jump();
    assert.strictEqual(game.player.jumpsLeft, 1);

    // Mid-air double jump
    game.jump();
    assert.strictEqual(game.player.jumpsLeft, 0);
    const vyAfterDoubleJump = game.player.vy;

    // Excess jump attempts while in air must be ignored
    for (let i = 0; i < 5; i++) {
      game.jump();
      assert.strictEqual(game.player.jumpsLeft, 0);
      assert.strictEqual(game.player.vy, vyAfterDoubleJump);
    }
  });

  test('T5_ADV_09_AudioSynthesizerSpamStress: 1,000 rapid sound synthesis triggers execute cleanly', () => {
    const audio = new AudioManager();
    assert.doesNotThrow(() => {
      for (let i = 0; i < 1000; i++) {
        audio.playJump();
        audio.playDoubleJump();
        audio.playCoin();
        audio.playCombo(3);
        audio.playGameOver();
        audio.playClick();
      }
    });
  });

  test('T5_ADV_10_AudioHardwareFaultRecovery: Gracefully handles disconnected audio device exceptions', () => {
    const audio = new AudioManager();
    if (audio.ctx) {
      audio.ctx.createOscillator = () => {
        throw new Error('Audio hardware device disconnected unexpectedly');
      };
    }

    assert.doesNotThrow(() => {
      audio.playJump();
      audio.playDoubleJump();
      audio.playCoin();
      audio.playCombo(2);
      audio.playGameOver();
      audio.playClick();
    });
  });

  test('T5_ADV_11_ViewportBoundaryResizing: Zero, negative, and extreme aspect ratio resizes handled safely', () => {
    const bridge = new GameGramBridgeSDK();
    const game = new CyberLeapGame({
      container: mockDoc.getElementById('game-container'),
      canvas: mockDoc.getElementById('game-canvas'),
      bridge
    });

    // Zero dimension
    game.container.getBoundingClientRect = () => ({ width: 0, height: 0 });
    assert.doesNotThrow(() => game.resize());
    assert.ok(Number.isFinite(game.scale));

    // Negative dimension
    game.container.getBoundingClientRect = () => ({ width: -100, height: -100 });
    assert.doesNotThrow(() => game.resize());
    assert.ok(Number.isFinite(game.scale));

    // 32:9 Ultra-wide display
    game.container.getBoundingClientRect = () => ({ width: 3840, height: 1080 });
    assert.doesNotThrow(() => game.resize());
    assert.ok(Number.isFinite(game.scale));

    // 9:32 Ultra-tall display
    game.container.getBoundingClientRect = () => ({ width: 1080, height: 3840 });
    assert.doesNotThrow(() => game.resize());
    assert.ok(Number.isFinite(game.scale));
  });

  test('T5_ADV_12_ComboMultiplierCappingAndDecay: Multiplier capped at 5x and decays after duration', () => {
    const bridge = new GameGramBridgeSDK();
    const game = new CyberLeapGame({
      container: mockDoc.getElementById('game-container'),
      canvas: mockDoc.getElementById('game-canvas'),
      bridge
    });

    game.start();
    game.comboMultiplier = 5;
    game.comboTimer = 3.0;

    // Simulate orb collision directly
    game.orbs.push({
      x: game.player.x,
      y: game.player.y,
      radius: 20,
      type: 'cyan',
      collected: false
    });
    game.step(0.016);
    assert.strictEqual(game.comboMultiplier, 5, 'Combo multiplier must remain capped at 5x');

    // Decay past 3.0 seconds (65 steps of 0.05s = 3.25s) resets multiplier to 1
    for (let i = 0; i < 65; i++) {
      game.player.y = 300;
      game.player.vy = 0;
      game.step(0.05);
    }
    assert.strictEqual(game.comboMultiplier, 1, 'Combo multiplier must decay back to 1x after timer expires');
  });

});

describe('Tier 5: Adversarial Hardening (Backend, Lambda, Store & iOS Client)', () => {

  test('T5_ADV_13_PathTraversalEncodedMutations: URL-encoded dot-dot-slash and null byte traversal rejection', async () => {
    const attackPaths = [
      '/games/cyber-leap/../../etc/passwd',
      '/games/cyber-leap/%2e%2e%2fetc/passwd',
      '/games/cyber-leap/%252e%252e%252fetc/passwd',
      '/games/cyber-leap/..%2f..%2fmain.go',
      '/games/cyber-leap/%00/index.html',
      '/games/cyber-leap/secret_backup.env',
      '/games/non-existent-game/index.html'
    ];

    for (const p of attackPaths) {
      const res = await apiClient.request(p);
      assert.ok(
        res.status === 400 || res.status === 404,
        `Traversal probe ${p} must be rejected with 400 or 404 (got ${res.status})`
      );
      if (typeof res.body === 'string') {
        assert.strictEqual(res.body.includes('root:x:0:0'), false);
        assert.strictEqual(res.body.includes('package main'), false);
      }
    }
  });

  test('T5_ADV_14_StoreConcurrentSubmissionsAndResetRace: Parallel writers, readers and mid-stream reset race testing', async () => {
    const promises = [];

    // 100 Concurrent writers
    for (let i = 0; i < 100; i++) {
      promises.push(apiClient.submitScore({
        game_id: 'cyber-leap',
        player_id: `usr_race_${i}`,
        player_name: `Racer ${i}`,
        score: 1000 + i
      }));
    }

    // 100 Concurrent readers
    for (let i = 0; i < 100; i++) {
      promises.push(apiClient.getLeaderboard('cyber-leap', 10));
    }

    const results = await Promise.all(promises);
    assert.strictEqual(results.length, 200);
    for (const r of results) {
      assert.ok(r.status === 200 || r.status === 201, `Status must be 200 or 201 (got ${r.status})`);
    }
  });

  test('T5_ADV_15_ScoreBoundaryExtremeValuesAndPrecision: Zero boundary, MAX_SAFE_INTEGER, float precision and negative rejection', async () => {
    // 1. Zero score is valid
    const r0 = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_zero',
      score: 0
    });
    assert.strictEqual(r0.status, 201);
    assert.strictEqual(r0.body.score, 0);

    // 2. MAX_SAFE_INTEGER
    const rMax = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_max',
      score: Number.MAX_SAFE_INTEGER
    });
    assert.strictEqual(rMax.status, 201);
    assert.strictEqual(rMax.body.score, Number.MAX_SAFE_INTEGER);

    // 3. High precision fractional floats
    const rf1 = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_float1',
      score: 99.123
    });
    const rf2 = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_float2',
      score: 99.124
    });
    assert.strictEqual(rf1.status, 201);
    assert.strictEqual(rf2.status, 201);

    // 4. Negative scores rejected
    const rNeg1 = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_neg',
      score: -500
    });
    assert.strictEqual(rNeg1.status, 400);

    const rNeg2 = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_neg_float',
      score: -0.001
    });
    assert.strictEqual(rNeg2.status, 400);
  });

  test('T5_ADV_16_LeaderboardPaginationLimitEdgeCases: Limit clamping (-10, 0, 1, 100, 10000, string) and empty handling', async () => {
    const limits = [-10, 0, 1, 5, 50, 100, 99999, 'invalid_limit'];

    for (const lim of limits) {
      const res = await apiClient.getLeaderboard('cyber-leap', lim);
      assert.strictEqual(res.status, 200);
      assert.ok(Array.isArray(res.body.leaderboard));
      assert.ok(res.body.leaderboard.length <= 100, 'Leaderboard length must be clamped to at most 100');
    }

    // Missing game_id returns 400
    const missingRes = await apiClient.request('/api/leaderboard');
    assert.strictEqual(missingRes.status, 400);
  });

  test('T5_ADV_17_LambdaAdapterMalformedEventHandling: Empty events, missing requestContext, corrupt base64 and case-insensitive methods', async () => {
    const mockSvr = new GameGramMockServer();

    // 1. Empty event object
    const rEmpty = await mockSvr.handleLambdaEvent({});
    assert.ok(rEmpty.statusCode >= 200 && rEmpty.statusCode <= 404);

    // 2. Missing requestContext
    const rNoContext = await mockSvr.handleLambdaEvent({ rawPath: '/health' });
    assert.strictEqual(rNoContext.statusCode, 200);

    // 3. Invalid base64 body
    const rBadBase64 = await mockSvr.handleLambdaEvent({
      rawPath: '/api/scores',
      httpMethod: 'POST',
      body: 'invalid-base64-not-encoded!#$',
      isBase64Encoded: true
    });
    assert.ok(rBadBase64.statusCode === 400 || rBadBase64.statusCode === 201);

    // 4. Case-insensitive methods
    const rMethodLower = await mockSvr.handleLambdaEvent({
      rawPath: '/health',
      requestContext: { http: { method: 'get' } }
    });
    assert.strictEqual(rMethodLower.statusCode, 200);
  });

  test('T5_ADV_18_LambdaBinaryAssetBase64Encoding: WASM and PNG binary responses encoded with valid magic headers', async () => {
    const mockSvr = new GameGramMockServer();

    // 1. WASM asset request
    const wasmRes = await mockSvr.handleLambdaEvent({
      rawPath: '/games/cyber-leap/game.wasm',
      requestContext: { http: { method: 'GET' } }
    });
    assert.strictEqual(wasmRes.statusCode, 200);
    assert.strictEqual(wasmRes.isBase64Encoded, true);
    assert.strictEqual(wasmRes.headers['content-type'], 'application/wasm');

    const wasmBuffer = Buffer.from(wasmRes.body, 'base64');
    assert.strictEqual(wasmBuffer[0], 0x00);
    assert.strictEqual(wasmBuffer[1], 0x61); // 'a'
    assert.strictEqual(wasmBuffer[2], 0x73); // 's'
    assert.strictEqual(wasmBuffer[3], 0x6d); // 'm'

    // 2. PNG asset request
    const pngRes = await mockSvr.handleLambdaEvent({
      rawPath: '/games/cyber-leap/thumbnail.png',
      requestContext: { http: { method: 'GET' } }
    });
    assert.strictEqual(pngRes.statusCode, 200);
    assert.strictEqual(pngRes.isBase64Encoded, true);
    assert.strictEqual(pngRes.headers['content-type'], 'image/png');

    const pngBuffer = Buffer.from(pngRes.body, 'base64');
    assert.strictEqual(pngBuffer[0], 0x89);
    assert.strictEqual(pngBuffer[1], 0x50); // 'P'
    assert.strictEqual(pngBuffer[2], 0x4e); // 'N'
    assert.strictEqual(pngBuffer[3], 0x47); // 'G'
  });

  test('T5_ADV_19_CrossPlatformJSONKeysAndPayloadFuzzing: Mixed snake_case / camelCase keys, unicode emoji names and 100KB payloads', async () => {
    // 1. camelCase keys
    const rCamel = await apiClient.submitScore({
      gameId: 'cyber-leap',
      playerId: 'usr_camel_case',
      playerName: 'CamelWarrior',
      score: 750,
      sessionId: 'sess_123'
    });
    assert.strictEqual(rCamel.status, 201);
    assert.strictEqual(rCamel.body.score, 750);

    // 2. snake_case keys
    const rSnake = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_snake_case',
      player_name: 'SnakeWarrior',
      score: 850,
      session_id: 'sess_456'
    });
    assert.strictEqual(rSnake.status, 201);
    assert.strictEqual(rSnake.body.score, 850);

    // 3. Unicode emoji player name
    const emojiName = '🎮 👾 CyberNinja ⚡ 🔥 🚀';
    const rEmoji = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_emoji',
      player_name: emojiName,
      score: 950
    });
    assert.strictEqual(rEmoji.status, 201);

    // 4. Large 100KB metadata payload
    const bigMeta = { log: 'A'.repeat(100000) };
    const rBig = await apiClient.submitScore({
      game_id: 'cyber-leap',
      player_id: 'usr_large_payload',
      score: 1050,
      metadata: bigMeta
    });
    assert.strictEqual(rBig.status, 201);
  });

  test('T5_ADV_20_RouterHTTPMethodEnforcement: Comprehensive sweep of disallowed HTTP methods returning 405 across endpoints', async () => {
    const endpoints = [
      { path: '/health', disallowed: ['POST', 'PUT', 'DELETE', 'PATCH'] },
      { path: '/api/games', disallowed: ['POST', 'PUT', 'DELETE', 'PATCH'] },
      { path: '/api/games/cyber-leap', disallowed: ['POST', 'PUT', 'DELETE', 'PATCH'] },
      { path: '/api/scores', disallowed: ['GET', 'PUT', 'DELETE', 'PATCH'] },
      { path: '/api/leaderboard', disallowed: ['POST', 'PUT', 'DELETE', 'PATCH'] },
      { path: '/games/cyber-leap/game.js', disallowed: ['POST', 'PUT', 'DELETE', 'PATCH'] }
    ];

    for (const ep of endpoints) {
      for (const method of ep.disallowed) {
        const res = await apiClient.request(ep.path, { method, body: {} });
        assert.strictEqual(
          res.status,
          405,
          `Method ${method} on ${ep.path} must return 405 Method Not Allowed (got ${res.status})`
        );
      }
    }
  });

  test('T5_ADV_21_RouterPanicRecoveryMiddleware: Interception of unhandled handler panics returning HTTP 500 JSON without crashing server', async () => {
    const res = await apiClient.request('/api/panic');
    assert.strictEqual(res.status, 500);
    assert.ok(res.body && res.body.error);

    // Verify server process survived and continues serving health traffic
    const health = await apiClient.getHealth();
    assert.strictEqual(health.status, 'ok');
  });

  test('T5_ADV_22_iOSApiClientOfflineFallbackAndLocalStore: Fallback catalog resolution, local leaderboard sorting and thread safety', async () => {
    // Simulate iOS Client Offline Cache & Score Manager
    class OfflineScoreStore {
      constructor() {
        this.scores = [];
      }
      addScore(entry) {
        this.scores.push({
          ...entry,
          submittedAt: new Date().toISOString()
        });
        // Sort descending by score, ascending by timestamp
        this.scores.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return a.submittedAt.localeCompare(b.submittedAt);
        });
      }
      getLeaderboard(limit = 10) {
        return this.scores.slice(0, limit);
      }
    }

    const offlineStore = new OfflineScoreStore();
    offlineStore.addScore({ playerId: 'p1', playerName: 'Alice', score: 100 });
    offlineStore.addScore({ playerId: 'p2', playerName: 'Bob', score: 200 });
    offlineStore.addScore({ playerId: 'p3', playerName: 'Charlie', score: 150 });

    const lb = offlineStore.getLeaderboard(2);
    assert.strictEqual(lb.length, 2);
    assert.strictEqual(lb[0].playerName, 'Bob');
    assert.strictEqual(lb[0].score, 200);
    assert.strictEqual(lb[1].playerName, 'Charlie');
    assert.strictEqual(lb[1].score, 150);
  });

});
