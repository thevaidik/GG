/**
 * GameGram Standard JavaScript Bridge SDK
 * Version: 1.0.0
 * Zero-dependency bidirectional communication bridge for GameGram mini-games.
 * Supports iOS WKWebView, Standalone Browser with Developer HUD, and Node.js headless testing.
 */
(function (global) {
  'use strict';

  class GameGramBridgeSDK {
    /**
     * @param {string} gameId - Unique identifier for the mini-game
     * @param {string} version - Protocol version (defaults to 1.0.0)
     */
    constructor(gameId = 'cyber-leap', version = '1.0.0') {
      this.gameId = gameId;
      this.version = version;
      this.listeners = new Map();

      // State tracking
      this.isStarted = false;
      this.isPaused = false;
      this.soundEnabled = true;
      this.theme = 'dark';
      this.safeArea = { top: 0, bottom: 0, left: 0, right: 0 };

      // Transport & Environment
      this.customTransport = null;
      this.isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';
      this.isWebKit = this.isBrowser && !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.gameBridge);
      this.debugMode = this.isBrowser && !this.isWebKit;

      // Event log history for HUD
      this.eventLog = [];
      this.maxLogEntries = 20;

      // Setup browser debug tools if standalone
      if (this.debugMode) {
        this._initBrowserDebugTools();
      }
    }

    // ==========================================
    // 1. Upstream Event Dispatch (Game -> Host)
    // ==========================================

    /**
     * Send a standardized envelope to the host
     * @param {string} type - Event type name
     * @param {object} payload - Event payload
     * @returns {object} The sent envelope
     */
    send(type, payload = {}) {
      const envelope = {
        type,
        gameId: this.gameId,
        version: this.version,
        timestamp: Date.now(),
        payload: payload || {}
      };

      // Store in memory log
      this.eventLog.unshift(envelope);
      if (this.eventLog.length > this.maxLogEntries) {
        this.eventLog.pop();
      }
      this._updateHUDLog(envelope);

      // Transport dispatch
      if (typeof global !== 'undefined' && 
          global.webkit && 
          global.webkit.messageHandlers && 
          global.webkit.messageHandlers.gameBridge) {
        // iOS WKWebView Handler
        global.webkit.messageHandlers.gameBridge.postMessage(envelope);
      } else if (typeof globalThis !== 'undefined' &&
                 globalThis.webkit &&
                 globalThis.webkit.messageHandlers &&
                 globalThis.webkit.messageHandlers.gameBridge) {
        // globalThis iOS WKWebView Handler
        globalThis.webkit.messageHandlers.gameBridge.postMessage(envelope);
      } else if (typeof this.customTransport === 'function') {
        // Custom / Test runner transport
        this.customTransport(envelope);
      } else if (this.debugMode) {
        // Standalone browser console fallback
        console.log(`%c[GameGramBridge → Host] ${type}`, 'color: #00e5ff; font-weight: bold;', envelope);
      }

      this.emit(`sent:${type}`, envelope);
      return envelope;
    }

    /**
     * Set a custom transport handler (used by test suites)
     * @param {Function|null} transportFn
     */
    setTransport(transportFn) {
      this.customTransport = transportFn;
    }

    // High-level Upstream Event Helpers

    ready(capabilities = [], metadata = {}) {
      const caps = Array.isArray(capabilities) && capabilities.length > 0
        ? capabilities
        : ['score', 'haptic', 'audio', 'pause', 'resume', 'restart', 'safeArea'];
      return this.send('ready', {
        title: 'Cyber Leap',
        version: this.version,
        aspectRatio: '9:16',
        capabilities: caps,
        initialScore: 0,
        metadata: Object.assign({ genre: 'arcade-runner', orientation: 'portrait' }, metadata)
      });
    }

    scoreUpdate(score, details = {}) {
      return this.send('scoreUpdate', Object.assign({
        score: typeof score === 'number' && Number.isFinite(score) ? score : 0,
        increment: typeof details.increment === 'number' && Number.isFinite(details.increment) ? details.increment : 1
      }, details));
    }

    gameOver(finalScore, stats = {}) {
      const validFinal = typeof finalScore === 'number' && Number.isFinite(finalScore) ? finalScore : 0;
      return this.send('gameOver', Object.assign({
        finalScore: validFinal,
        highScore: typeof stats.highScore === 'number' && Number.isFinite(stats.highScore) ? stats.highScore : validFinal,
        isNewHighScore: !!stats.isNewHighScore,
        durationSeconds: typeof stats.durationSeconds === 'number' && Number.isFinite(stats.durationSeconds) ? stats.durationSeconds : 0,
        stats: stats.stats || stats
      }));
    }

    haptic(style = 'light') {
      const validStyles = ['light', 'medium', 'heavy', 'success', 'warning', 'error', 'selection'];
      const resolvedStyle = validStyles.includes(style) ? style : 'light';
      return this.send('haptic', { style: resolvedStyle });
    }

    requestAudio(sound, volume = 1.0) {
      return this.send('requestAudio', {
        sound: String(sound || 'click'),
        volume: typeof volume === 'number' ? Math.max(0, Math.min(1, volume)) : 1.0
      });
    }

    log(level = 'info', message = '') {
      return this.send('log', {
        level: ['debug', 'info', 'warn', 'error'].includes(level) ? level : 'info',
        message: String(message)
      });
    }

    // ==========================================
    // 2. Downstream Command Handling (Host -> Game)
    // ==========================================

    /**
     * Direct command receiver invoked by Swift evaluateJavaScript or HUD
     * @param {string} command - Command name (e.g. 'start', 'pause', 'resume', 'restart', 'setSoundEnabled', 'setSafeArea')
     * @param {object} payload - Command payload
     */
    receiveCommand(command, payload = {}) {
      if (!command || typeof command !== 'string') return;
      const cmd = command.trim();
      const p = payload || {};

      switch (cmd) {
        case 'start':
          this.isStarted = true;
          this.isPaused = false;
          this.emit('start', p);
          break;

        case 'pause':
          this.isPaused = true;
          this.emit('pause', p);
          break;

        case 'resume':
          this.isPaused = false;
          this.emit('resume', p);
          break;

        case 'restart':
          this.isStarted = true;
          this.isPaused = false;
          this.emit('restart', p);
          break;

        case 'setSoundEnabled':
          this.soundEnabled = p.enabled !== false;
          this.emit('setSoundEnabled', { enabled: this.soundEnabled });
          this.emit('soundChange', { enabled: this.soundEnabled });
          break;

        case 'setSafeArea':
          this.safeArea = Object.assign(this.safeArea, p);
          this.emit('setSafeArea', Object.assign({}, this.safeArea));
          this.emit('safeAreaChange', Object.assign({}, this.safeArea));
          break;

        case 'setTheme':
          this.theme = p.theme || 'dark';
          this.emit('setTheme', { theme: this.theme });
          this.emit('themeChange', { theme: this.theme });
          break;

        default:
          this.emit(cmd, p);
          break;
      }
      this._updateHUDState();
    }

    /**
     * Inbound message handler for JSON envelope strings or objects
     * @param {string|object} rawMsg - JSON string or object
     */
    handleHostMessage(rawMsg) {
      if (!rawMsg) return;
      let event = rawMsg;
      if (typeof rawMsg === 'string') {
        try {
          event = JSON.parse(rawMsg);
        } catch (e) {
          console.error('[GameGramBridge] Failed to parse host message JSON:', rawMsg);
          return;
        }
      }
      if (!event || typeof event !== 'object') return;
      const type = event.type || event.command;
      const payload = event.payload || {};
      if (type) {
        this.receiveCommand(type, payload);
      }
    }

    // Direct convenience methods
    start(payload = {}) { this.receiveCommand('start', payload); }
    pause(payload = {}) { this.receiveCommand('pause', payload); }
    resume(payload = {}) { this.receiveCommand('resume', payload); }
    restart(payload = {}) { this.receiveCommand('restart', payload); }
    setSoundEnabled(enabled) { this.receiveCommand('setSoundEnabled', { enabled: !!enabled }); }
    setSafeArea(insets = {}) { this.receiveCommand('setSafeArea', insets); }
    setTheme(theme = 'dark') { this.receiveCommand('setTheme', { theme }); }

    // ==========================================
    // 3. Event Listener Subsystem (Pub/Sub)
    // ==========================================

    /**
     * Subscribe to an event
     * @param {string} event - Event name
     * @param {Function} callback - Handler function
     * @returns {Function} Unsubscribe function
     */
    on(event, callback) {
      if (typeof callback !== 'function') return () => {};
      if (!this.listeners.has(event)) {
        this.listeners.set(event, new Set());
      }
      this.listeners.get(event).add(callback);
      return () => this.off(event, callback);
    }

    /**
     * Subscribe to an event once
     * @param {string} event
     * @param {Function} callback
     */
    once(event, callback) {
      if (typeof callback !== 'function') return () => {};
      const unbind = this.on(event, (data) => {
        unbind();
        callback(data);
      });
      return unbind;
    }

    /**
     * Unsubscribe from an event
     * @param {string} event
     * @param {Function} callback
     */
    off(event, callback) {
      if (this.listeners.has(event)) {
        this.listeners.get(event).delete(callback);
      }
    }

    /**
     * Emit an event to all subscribers with isolated error handling
     * @param {string} event
     * @param {any} data
     */
    emit(event, data) {
      if (this.listeners.has(event)) {
        const callbacks = Array.from(this.listeners.get(event));
        for (const cb of callbacks) {
          try {
            cb(data);
          } catch (err) {
            console.error(`[GameGramBridge] Error in listener for "${event}":`, err);
          }
        }
      }
    }

    /**
     * Clear listeners for an event (or all events)
     * @param {string} [event]
     */
    clearListeners(event) {
      if (event) {
        this.listeners.delete(event);
      } else {
        this.listeners.clear();
      }
    }

    // ==========================================
    // 4. Standalone Browser Developer Debug Tools
    // ==========================================

    _initBrowserDebugTools() {
      if (!this.isBrowser) return;

      const init = () => {
        this._bindKeyboardShortcuts();
        this._createDebugHUD();
      };

      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
      } else {
        init();
      }
    }

    _bindKeyboardShortcuts() {
      window.addEventListener('keydown', (e) => {
        // Avoid intercepting form elements
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;

        const key = e.key ? e.key.toLowerCase() : '';
        if (key === 'p') {
          if (this.isPaused) {
            this.resume();
          } else {
            this.pause();
          }
        } else if (key === 'r') {
          this.restart();
        } else if (key === 'm') {
          this.setSoundEnabled(!this.soundEnabled);
        } else if (key === 'd') {
          this.toggleDebugHUD();
        }
      });
    }

    _createDebugHUD() {
      if (!this.isBrowser || typeof document === 'undefined' || typeof document.getElementById !== 'function' || document.getElementById('gamegram-debug-hud')) return;

      const hud = document.createElement('div');
      hud.id = 'gamegram-debug-hud';
      hud.innerHTML = `
        <div id="gg-hud-header">
          <span>⚡ GameGram HUD (Debug)</span>
          <button id="gg-hud-toggle-btn">_</button>
        </div>
        <div id="gg-hud-body">
          <div id="gg-hud-status">
            <span id="gg-status-state">State: IDLE</span> |
            <span id="gg-status-sound">Sound: ON</span> |
            <span id="gg-status-insets">Insets: 0,0</span>
          </div>
          <div id="gg-hud-controls">
            <button id="gg-btn-start">▶ Start</button>
            <button id="gg-btn-pause">⏸ Pause</button>
            <button id="gg-btn-resume">▶ Resume</button>
            <button id="gg-btn-restart">🔄 Restart</button>
            <button id="gg-btn-sound">🔊 Mute</button>
          </div>
          <div id="gg-hud-log-title">Live Message Stream:</div>
          <div id="gg-hud-logs"></div>
        </div>
      `;

      // Apply HUD styling
      const style = document.createElement('style');
      style.textContent = `
        #gamegram-debug-hud {
          position: fixed;
          bottom: 12px;
          right: 12px;
          width: 280px;
          background: rgba(10, 12, 20, 0.88);
          border: 1px solid rgba(0, 229, 255, 0.4);
          border-radius: 8px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.6), 0 0 10px rgba(0, 229, 255, 0.2);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
          font-size: 11px;
          color: #d1d5db;
          z-index: 999999;
          backdrop-filter: blur(8px);
          overflow: hidden;
          transition: transform 0.2s ease;
        }
        #gamegram-debug-hud.minimized #gg-hud-body { display: none; }
        #gg-hud-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          background: rgba(0, 229, 255, 0.15);
          padding: 6px 10px;
          font-weight: 700;
          color: #00e5ff;
          cursor: pointer;
        }
        #gg-hud-toggle-btn {
          background: none;
          border: none;
          color: #00e5ff;
          cursor: pointer;
          font-size: 12px;
        }
        #gg-hud-body { padding: 8px 10px; }
        #gg-hud-status { margin-bottom: 6px; font-weight: 600; color: #a5f3fc; }
        #gg-hud-controls { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 6px; }
        #gg-hud-controls button {
          background: #1f2937;
          border: 1px solid #374151;
          color: #f3f4f6;
          padding: 4px 6px;
          border-radius: 4px;
          cursor: pointer;
          font-size: 10px;
          font-weight: 600;
        }
        #gg-hud-controls button:hover { background: #374151; border-color: #00e5ff; }
        #gg-hud-log-title { font-weight: 600; margin-bottom: 3px; color: #9ca3af; }
        #gg-hud-logs {
          max-height: 80px;
          overflow-y: auto;
          background: rgba(0, 0, 0, 0.4);
          border-radius: 4px;
          padding: 4px;
          font-size: 10px;
          font-family: monospace;
        }
        .gg-log-entry { margin-bottom: 2px; line-height: 1.2; word-break: break-all; }
        .gg-log-ready { color: #34d399; }
        .gg-log-scoreUpdate { color: #38bdf8; }
        .gg-log-gameOver { color: #f87171; }
        .gg-log-haptic { color: #fbbf24; }
        .gg-log-requestAudio { color: #c084fc; }
      `;
      if (document.head && typeof document.head.appendChild === 'function') {
        document.head.appendChild(style);
      }
      if (document.body && typeof document.body.appendChild === 'function') {
        document.body.appendChild(hud);
      }

      // Bind HUD buttons
      document.getElementById('gg-btn-start')?.addEventListener('click', () => this.start());
      document.getElementById('gg-btn-pause')?.addEventListener('click', () => this.pause());
      document.getElementById('gg-btn-resume')?.addEventListener('click', () => this.resume());
      document.getElementById('gg-btn-restart')?.addEventListener('click', () => this.restart());
      document.getElementById('gg-btn-sound')?.addEventListener('click', () => this.setSoundEnabled(!this.soundEnabled));
      document.getElementById('gg-hud-toggle-btn')?.addEventListener('click', () => this.toggleDebugHUD());
      document.getElementById('gg-hud-header')?.addEventListener('click', (e) => {
        if (e.target.id !== 'gg-hud-toggle-btn') this.toggleDebugHUD();
      });

      this._updateHUDState();
    }

    toggleDebugHUD() {
      if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
      const hud = document.getElementById('gamegram-debug-hud');
      if (hud && hud.classList && typeof hud.classList.toggle === 'function') {
        hud.classList.toggle('minimized');
      }
    }

    _updateHUDState() {
      if (!this.isBrowser || typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
      const stateEl = document.getElementById('gg-status-state');
      const soundEl = document.getElementById('gg-status-sound');
      const insetsEl = document.getElementById('gg-status-insets');
      const soundBtn = document.getElementById('gg-btn-sound');

      if (stateEl) {
        stateEl.textContent = `State: ${this.isPaused ? 'PAUSED' : (this.isStarted ? 'PLAYING' : 'READY')}`;
      }
      if (soundEl) {
        soundEl.textContent = `Sound: ${this.soundEnabled ? 'ON' : 'OFF'}`;
      }
      if (soundBtn) {
        soundBtn.textContent = this.soundEnabled ? '🔇 Mute' : '🔊 Unmute';
      }
      if (insetsEl) {
        insetsEl.textContent = `Insets: T${this.safeArea.top} B${this.safeArea.bottom}`;
      }
    }

    _updateHUDLog(envelope) {
      if (!this.isBrowser || typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
      const logContainer = document.getElementById('gg-hud-logs');
      if (!logContainer || typeof logContainer.prepend !== 'function') return;

      const entry = typeof document.createElement === 'function' ? document.createElement('div') : null;
      if (!entry) return;

      let payloadStr = '{}';
      try {
        payloadStr = JSON.stringify(envelope.payload);
      } catch {
        payloadStr = '[Non-Serializable Payload]';
      }

      entry.className = `gg-log-entry gg-log-${envelope.type}`;
      entry.textContent = `[${new Date(envelope.timestamp).toLocaleTimeString()}] ${envelope.type}: ${payloadStr}`;
      logContainer.prepend(entry);

      if (logContainer.children && typeof logContainer.removeChild === 'function') {
        while (logContainer.children.length > 15) {
          logContainer.removeChild(logContainer.lastChild);
        }
      }
    }
  }

  // Universal Module Export (Browser Window + CommonJS)
  const defaultBridge = new GameGramBridgeSDK('cyber-leap', '1.0.0');

  global.GameGramBridgeSDK = GameGramBridgeSDK;
  global.GameGramBridge = defaultBridge;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      GameGramBridgeSDK,
      GameGramBridge: defaultBridge,
      default: defaultBridge
    };
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
