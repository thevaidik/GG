/**
 * GameGram E2E Test Harness & Runtime Simulators
 * 
 * Provides headless DOM stubs, WebKit Host simulation, reference game engine,
 * SwiftUI FeedViewModel simulation, and HTTP API client with dual-mode
 * (in-memory mock dispatch + live network fetch).
 */

'use strict';

const EventEmitter = require('node:events');
const { Readable } = require('node:stream');

/**
 * Simulates iOS WKWebView message handler bridge
 */
class MockWebKitHost extends EventEmitter {
  constructor() {
    super();
    this.messages = [];
    this.scriptEvaluations = [];
    this.isHandlerRegistered = true;
    this.targetGlobal = null;
  }

  attachToGlobal(targetGlobal) {
    this.targetGlobal = targetGlobal;
    targetGlobal.webkit = {
      messageHandlers: {
        gameBridge: {
          postMessage: (message) => {
            if (!this.isHandlerRegistered) return;
            this.messages.push(message);
            this.emit('message', message);
            if (message && message.type) {
              this.emit(`type:${message.type}`, message);
            }
          }
        }
      }
    };
  }

  evaluateJavaScript(script) {
    this.scriptEvaluations.push(script);
    if (this.targetGlobal) {
      try {
        const fn = new Function('window', 'globalThis', `return (${script});`);
        return fn(this.targetGlobal, this.targetGlobal);
      } catch (err) {
        this.emit('evalError', { script, error: err });
        return null;
      }
    }
    return null;
  }

  getLastMessage() {
    return this.messages[this.messages.length - 1] || null;
  }

  getMessagesByType(type) {
    return this.messages.filter(m => m.type === type);
  }

  clear() {
    this.messages = [];
    this.scriptEvaluations = [];
  }
}

/**
 * Standard JS Bridge SDK Singleton instance simulation
 */
class GameGramBridgeSDK {
  constructor(gameId = 'cyber-leap', version = '1.0.0', hostGlobal = globalThis) {
    this.gameId = gameId;
    this.version = version;
    this.listeners = new Map();
    this.soundEnabled = true;
    this.isPaused = false;
    this.safeArea = { top: 0, bottom: 0, left: 0, right: 0 };
    this.customTransport = null;
    this.global = hostGlobal;
  }

  send(type, payload = {}) {
    const message = {
      type,
      gameId: this.gameId,
      version: this.version,
      timestamp: Date.now(),
      payload
    };

    if (this.global?.webkit?.messageHandlers?.gameBridge) {
      this.global.webkit.messageHandlers.gameBridge.postMessage(message);
    } else if (this.customTransport) {
      this.customTransport(message);
    }

    return message;
  }

  setTransport(fn) {
    this.customTransport = fn;
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      for (const cb of this.listeners.get(event)) {
        try {
          cb(data);
        } catch {
          // graceful catch
        }
      }
    }
  }

  handleHostMessage(rawMsg) {
    let event = rawMsg;
    if (typeof rawMsg === 'string') {
      try {
        event = JSON.parse(rawMsg);
      } catch {
        return;
      }
    }
    if (!event || !event.type) return;

    switch (event.type) {
      case 'start':
        this.emit('start', event.payload || {});
        break;
      case 'pause':
        this.isPaused = true;
        this.emit('pause', event.payload || {});
        break;
      case 'resume':
        this.isPaused = false;
        this.emit('resume', event.payload || {});
        break;
      case 'restart':
        this.emit('restart', event.payload || {});
        break;
      case 'setSoundEnabled':
        this.soundEnabled = !!(event.payload && event.payload.enabled !== false);
        this.emit('soundChange', { enabled: this.soundEnabled });
        break;
      case 'setSafeArea':
        if (event.payload) {
          this.safeArea = Object.assign(this.safeArea, event.payload);
          this.emit('safeAreaChange', this.safeArea);
        }
        break;
      default:
        this.emit(event.type, event.payload);
        break;
    }
  }

  // Convenience shortcuts
  start(payload) { this.handleHostMessage({ type: 'start', payload }); }
  pause() { this.handleHostMessage({ type: 'pause' }); }
  resume() { this.handleHostMessage({ type: 'resume' }); }
  restart(payload) { this.handleHostMessage({ type: 'restart', payload }); }
  setSoundEnabled(enabled) { this.handleHostMessage({ type: 'setSoundEnabled', payload: { enabled } }); }
  setSafeArea(insets) { this.handleHostMessage({ type: 'setSafeArea', payload: insets }); }

  ready(capabilities = []) {
    return this.send('ready', {
      title: 'Cyber Leap',
      version: this.version,
      aspectRatio: '9:16',
      capabilities: ['score', 'haptic', 'audio', 'pause', 'restart', 'safeArea', ...capabilities],
      initialScore: 0
    });
  }

  scoreUpdate(score, details = {}) {
    return this.send('scoreUpdate', { score, ...details });
  }

  gameOver(finalScore, stats = {}) {
    return this.send('gameOver', { finalScore, stats });
  }

  haptic(style = 'light') {
    return this.send('haptic', { style });
  }

  requestAudio(sound, volume = 1.0) {
    return this.send('requestAudio', { sound, volume });
  }

  log(level, message) {
    return this.send('log', { level, message });
  }
}

/**
 * Headless Canvas 2D Context Stub
 */
class MockCanvasRenderingContext2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000';
    this.strokeStyle = '#fff';
    this.lineWidth = 1;
    this.font = '10px sans-serif';
    this.calls = [];
  }

  fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); }
  strokeRect(x, y, w, h) { this.calls.push(['strokeRect', x, y, w, h]); }
  clearRect(x, y, w, h) { this.calls.push(['clearRect', x, y, w, h]); }
  beginPath() { this.calls.push(['beginPath']); }
  closePath() { this.calls.push(['closePath']); }
  moveTo(x, y) { this.calls.push(['moveTo', x, y]); }
  lineTo(x, y) { this.calls.push(['lineTo', x, y]); }
  arc(x, y, r, sa, ea) { this.calls.push(['arc', x, y, r, sa, ea]); }
  fill() { this.calls.push(['fill']); }
  stroke() { this.calls.push(['stroke']); }
  save() { this.calls.push(['save']); }
  restore() { this.calls.push(['restore']); }
  scale(x, y) { this.calls.push(['scale', x, y]); }
  translate(x, y) { this.calls.push(['translate', x, y]); }
  fillText(text, x, y) { this.calls.push(['fillText', text, x, y]); }
}

/**
 * Headless DOM Environment Stub
 */
class HeadlessGameEnvironment {
  constructor() {
    this.canvas = {
      width: 360,
      height: 640,
      getContext: (type) => {
        if (type === '2d') {
          return new MockCanvasRenderingContext2D(this.canvas);
        }
        return null;
      },
      addEventListener: (event, cb) => {
        this.listeners[event] = this.listeners[event] || [];
        this.listeners[event].push(cb);
      }
    };

    this.listeners = {};
    this.mockHost = new MockWebKitHost();
    this.bridge = new GameGramBridgeSDK('cyber-leap', '1.0.0', this);
    this.mockHost.attachToGlobal(this);
    this.GameGramBridge = this.bridge;
  }

  triggerCanvasEvent(event, eventData = {}) {
    const handlers = this.listeners[event] || [];
    for (const h of handlers) {
      h(eventData);
    }
  }
}

/**
 * Pure Reference Game Engine for Cyber Leap Mini-Game
 */
class CyberLeapGameEngine {
  constructor(bridge) {
    this.bridge = bridge;
    this.state = 'idle';
    this.score = 0;
    this.combo = 0;
    this.highScore = 0;
    this.soundEnabled = true;
    this.player = {
      x: 180,
      y: 500,
      vy: 0,
      jumpCount: 0,
      maxJumps: 2
    };
    this.platforms = [
      { x: 100, y: 550, w: 160, h: 16 }
    ];
    this.durationMs = 0;
    this.gravity = 0.5;
    this.jumpForce = -12;

    this.setupBridgeListeners();
  }

  setupBridgeListeners() {
    if (!this.bridge) return;
    this.bridge.on('start', () => this.start());
    this.bridge.on('pause', () => this.pause());
    this.bridge.on('resume', () => this.resume());
    this.bridge.on('restart', () => this.restart());
    this.bridge.on('soundChange', (data) => {
      this.soundEnabled = data.enabled;
    });
  }

  init() {
    this.state = 'ready';
    if (this.bridge) {
      this.bridge.ready();
    }
  }

  start() {
    this.state = 'playing';
    this.score = 0;
    this.combo = 0;
    this.durationMs = 0;
    this.player.y = 500;
    this.player.vy = 0;
    this.player.jumpCount = 0;
  }

  pause() {
    if (this.state === 'playing') {
      this.state = 'paused';
    }
  }

  resume() {
    if (this.state === 'paused') {
      this.state = 'playing';
    }
  }

  restart() {
    this.start();
  }

  jump() {
    if (this.state !== 'playing') return false;
    if (this.player.jumpCount < this.player.maxJumps) {
      this.player.vy = this.jumpForce;
      this.player.jumpCount++;
      if (this.bridge) {
        this.bridge.haptic('light');
        this.bridge.requestAudio(this.player.jumpCount === 1 ? 'jump' : 'doubleJump');
      }
      return true;
    }
    return false;
  }

  collectGem(points = 5) {
    if (this.state !== 'playing') return;
    this.score += points;
    this.combo++;
    if (this.bridge) {
      this.bridge.scoreUpdate(this.score, { increment: points, combo: this.combo, multiplier: 1.0 + (this.combo * 0.1) });
      this.bridge.haptic('selection');
      this.bridge.requestAudio('coin');
    }
  }

  hitObstacle() {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    if (this.bridge) {
      this.bridge.gameOver(this.score, {
        highScore: this.highScore,
        isNewHighScore: this.score === this.highScore,
        durationSeconds: Math.round(this.durationMs / 1000),
        stats: {
          comboMax: this.combo,
          jumpCount: this.player.jumpCount
        }
      });
      this.bridge.haptic('error');
      this.bridge.requestAudio('hit');
    }
  }

  step(dtMs = 16.6) {
    if (this.state !== 'playing') return;
    this.durationMs += dtMs;

    const clampedDt = Math.min(dtMs, 100);
    const timeScale = clampedDt / 16.6;

    this.player.vy += this.gravity * timeScale;
    this.player.y += this.player.vy * timeScale;

    this.player.x = Math.max(0, Math.min(360, this.player.x));

    for (const p of this.platforms) {
      if (
        this.player.vy > 0 &&
        this.player.y >= p.y - 10 &&
        this.player.y <= p.y + 10 &&
        this.player.x >= p.x &&
        this.player.x <= p.x + p.w
      ) {
        this.player.y = p.y - 10;
        this.player.vy = 0;
        this.player.jumpCount = 0;
      }
    }
  }
}

/**
 * SwiftUI TikTok FeedViewModel Simulator
 */
class FeedViewModelSimulator extends EventEmitter {
  constructor(apiClient) {
    super();
    this.apiClient = apiClient;
    this.games = [];
    this.activeGameId = null;
    this.isSoundMuted = false;
    this.scoresByGame = new Map();
    this.webViews = new Map();
  }

  async loadFeed() {
    const res = await this.apiClient.getGames();
    this.games = Array.isArray(res) ? res : (res.games || []);
    if (this.games.length > 0 && !this.activeGameId) {
      this.activeGameId = this.games[0].id;
    }
    for (const game of this.games) {
      const bridge = new GameGramBridgeSDK(game.id, '1.0.0');
      const engine = new CyberLeapGameEngine(bridge);
      engine.init();
      this.webViews.set(game.id, {
        bridge,
        engine,
        isPaused: game.id !== this.activeGameId,
        isMuted: this.isSoundMuted
      });
    }
    return this.games;
  }

  scrollToGame(gameId) {
    const oldActiveId = this.activeGameId;
    if (oldActiveId === gameId) return;

    if (oldActiveId && this.webViews.has(oldActiveId)) {
      const prev = this.webViews.get(oldActiveId);
      prev.bridge.pause();
      prev.bridge.setSoundEnabled(false);
      prev.isPaused = true;
      prev.isMuted = true;
    }

    this.activeGameId = gameId;
    if (this.webViews.has(gameId)) {
      const next = this.webViews.get(gameId);
      next.bridge.resume();
      next.bridge.setSoundEnabled(!this.isSoundMuted);
      next.isPaused = false;
      next.isMuted = this.isSoundMuted;
    }
    this.emit('activeGameChanged', { previous: oldActiveId, current: gameId });
  }

  toggleMute() {
    this.isSoundMuted = !this.isSoundMuted;
    if (this.activeGameId && this.webViews.has(this.activeGameId)) {
      const active = this.webViews.get(this.activeGameId);
      active.bridge.setSoundEnabled(!this.isSoundMuted);
      active.isMuted = this.isSoundMuted;
    }
    this.emit('muteChanged', this.isSoundMuted);
  }

  async handleGameOver(gameId, finalScore, stats = {}) {
    this.scoresByGame.set(gameId, finalScore);
    const submission = {
      game_id: gameId,
      player_id: 'usr_ios_feed',
      player_name: 'FeedPlayer',
      score: finalScore,
      metadata: stats
    };
    try {
      const res = await this.apiClient.submitScore(submission);
      this.emit('scoreSubmitted', res);
      return res;
    } catch (err) {
      this.emit('scoreSubmitError', err);
      throw err;
    }
  }
}

/**
 * Standard HTTP API Client wrapper supporting in-memory mock server dispatch
 * or network fetch.
 */
class ApiClient {
  constructor(target) {
    if (typeof target === 'string') {
      this.baseUrl = target.replace(/\/$/, '');
      this.mockServer = null;
    } else {
      this.mockServer = target;
      this.baseUrl = target?.url || 'http://127.0.0.1:8080';
    }
  }

  async request(path, options = {}) {
    // In-memory mock server dispatch
    if (this.mockServer && typeof this.mockServer.handleHttpRequest === 'function') {
      return this._dispatchInMemory(path, options);
    }

    // Live HTTP network fetch
    const url = `${this.baseUrl}${path.startsWith('/') ? path : '/' + path}`;
    const headers = Object.assign({
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    }, options.headers || {});

    const fetchOptions = {
      method: options.method || 'GET',
      headers,
      body: options.body ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined
    };

    const res = await fetch(url, fetchOptions);
    const contentType = res.headers.get('content-type') || '';
    let body = null;
    if (contentType.includes('application/json')) {
      body = await res.json();
    } else {
      body = await res.text();
    }

    return {
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body
    };
  }

  _dispatchInMemory(path, options = {}) {
    return new Promise((resolve) => {
      const body = options.body;
      let bodyBuf = Buffer.alloc(0);
      if (body) {
        if (typeof body === 'string') {
          bodyBuf = Buffer.from(body, 'utf8');
        } else if (Buffer.isBuffer(body)) {
          bodyBuf = body;
        } else {
          bodyBuf = Buffer.from(JSON.stringify(body), 'utf8');
        }
      }

      const req = new Readable({
        read() {
          this.push(bodyBuf);
          this.push(null);
        }
      });
      req.method = options.method || 'GET';
      req.url = path.startsWith('/') ? path : '/' + path;
      req.headers = Object.assign({
        host: '127.0.0.1',
        'content-type': 'application/json',
        accept: 'application/json'
      }, options.headers || {});

      const resHeaders = {};
      let statusCode = 200;
      const chunks = [];

      const res = new EventEmitter();
      res.setHeader = (k, v) => { resHeaders[k.toLowerCase()] = v; };
      res.getHeader = (k) => resHeaders[k.toLowerCase()];
      res.writeHead = (code, headersObj) => {
        statusCode = code;
        if (headersObj) {
          for (const [k, v] of Object.entries(headersObj)) {
            resHeaders[k.toLowerCase()] = v;
          }
        }
      };
      res.write = (chunk) => {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        return true;
      };
      res.end = (chunk) => {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        const fullBuffer = Buffer.concat(chunks);
        const contentType = resHeaders['content-type'] || '';
        let parsedBody;
        if (contentType.includes('application/json')) {
          try {
            parsedBody = JSON.parse(fullBuffer.toString('utf8'));
          } catch {
            parsedBody = fullBuffer.toString('utf8');
          }
        } else {
          parsedBody = fullBuffer.toString('utf8');
        }
        resolve({
          status: statusCode,
          headers: resHeaders,
          body: parsedBody
        });
      };

      this.mockServer.handleHttpRequest(req, res);
    });
  }

  async getHealth() {
    const res = await this.request('/health');
    return res.body;
  }

  async getGames() {
    const res = await this.request('/api/games');
    return res.body;
  }

  async getGameDetail(gameId) {
    const res = await this.request(`/api/games/${gameId}`);
    return res;
  }

  async submitScore(payload) {
    const res = await this.request('/api/scores', {
      method: 'POST',
      body: payload
    });
    return res;
  }

  async getLeaderboard(gameId, limit = 10) {
    const res = await this.request(`/api/leaderboard?game_id=${encodeURIComponent(gameId)}&limit=${limit}`);
    return res;
  }

  async getStaticAsset(assetPath) {
    return await this.request(assetPath, {
      headers: { 'Accept': '*/*' }
    });
  }
}

module.exports = {
  MockWebKitHost,
  GameGramBridgeSDK,
  HeadlessGameEnvironment,
  CyberLeapGameEngine,
  FeedViewModelSimulator,
  ApiClient
};
