/**
 * Cyber Leap — Mini-Game Engine
 * Canvas 2D vertical hopper with Web Audio synthesis & GameGram JS Bridge Protocol.
 * Version: 1.0.0
 */
(function (global) {
  'use strict';

  const LOGICAL_WIDTH = 360;
  const LOGICAL_HEIGHT = 640;

  const STATES = {
    READY: 'READY',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAMEOVER: 'GAMEOVER'
  };

  class CyberLeapGame {
    constructor(options = {}) {
      this.container = options.container || (typeof document !== 'undefined' ? document.getElementById('game-container') : null);
      this.canvas = options.canvas || (typeof document !== 'undefined' ? document.getElementById('game-canvas') : null);
      this.ctx = options.ctx || (this.canvas && typeof this.canvas.getContext === 'function' ? this.canvas.getContext('2d') : null);
      this.bridge = options.bridge || (typeof global !== 'undefined' && global.GameGramBridge ? global.GameGramBridge : (typeof globalThis !== 'undefined' && globalThis.GameGramBridge ? globalThis.GameGramBridge : null));
      this.audio = options.audio || (typeof global !== 'undefined' && global.CyberLeapAudio ? global.CyberLeapAudio : (typeof globalThis !== 'undefined' && globalThis.CyberLeapAudio ? globalThis.CyberLeapAudio : null));

      this.state = STATES.READY;
      this.score = 0;
      this.heightScore = 0;
      this.orbScore = 0;
      this.orbsCollected = 0;
      this.jumpsCount = 0;
      this.maxCombo = 1;
      this.comboMultiplier = 1;
      this.comboTimer = 0;
      this.comboMaxDuration = 3.0; // 3.0 seconds
      this.sessionStartTime = 0;
      this.sessionDuration = 0;

      this.highScore = this._loadHighScore();

      // Camera
      this.cameraY = 0;
      this.highestY = 500;

      // Entities
      this.player = null;
      this.platforms = [];
      this.orbs = [];
      this.spikes = [];
      this.particles = [];

      // World generation tracking
      this.nextPlatformY = 0;

      // Timing
      this.lastTime = 0;
      this.animationFrameId = null;

      // DOM UI Elements
      this.ui = {
        scoreDisplay: null,
        comboBadge: null,
        comboMultiplier: null,
        startScreen: null,
        pauseScreen: null,
        gameoverScreen: null,
        pauseScore: null,
        finalScore: null,
        finalOrbs: null,
        finalCombo: null,
        bestScore: null,
        startBtn: null,
        resumeBtn: null,
        restartBtn: null
      };

      this._bindUI();
      this._bindInputs();
      this._bindBridgeEvents();
      this.resize();

      this.reset();

      // Notify Host that game is ready
      if (this.bridge && typeof this.bridge.ready === 'function') {
        this.bridge.ready(['score', 'haptic', 'audio', 'pause', 'resume', 'restart', 'safeArea'], {
          title: 'Cyber Leap',
          version: '1.0.0',
          aspectRatio: '9:16',
          initialScore: 0
        });
      }
    }

    _loadHighScore() {
      try {
        if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
          return parseInt(localStorage.getItem('cyber_leap_high_score') || '0', 10);
        }
      } catch (e) {}
      return 0;
    }

    _saveHighScore(score) {
      if (score > this.highScore) {
        this.highScore = score;
        try {
          if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
            localStorage.setItem('cyber_leap_high_score', String(this.highScore));
          }
        } catch (e) {}
        return true;
      }
      return false;
    }

    _bindUI() {
      if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
      this.ui.scoreDisplay = document.getElementById('score-display');
      this.ui.comboBadge = document.getElementById('combo-badge');
      this.ui.comboMultiplier = document.getElementById('combo-multiplier');
      this.ui.startScreen = document.getElementById('start-screen');
      this.ui.pauseScreen = document.getElementById('pause-screen');
      this.ui.gameoverScreen = document.getElementById('gameover-screen');
      this.ui.pauseScore = document.getElementById('pause-score');
      this.ui.finalScore = document.getElementById('final-score');
      this.ui.finalOrbs = document.getElementById('final-orbs');
      this.ui.finalCombo = document.getElementById('final-combo');
      this.ui.bestScore = document.getElementById('best-score');
      this.ui.startBtn = document.getElementById('start-btn');
      this.ui.resumeBtn = document.getElementById('resume-btn');
      this.ui.restartBtn = document.getElementById('restart-btn');

      if (this.ui.startBtn && typeof this.ui.startBtn.addEventListener === 'function') {
        this.ui.startBtn.addEventListener('click', (e) => {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          this.start();
        });
      }
      if (this.ui.resumeBtn && typeof this.ui.resumeBtn.addEventListener === 'function') {
        this.ui.resumeBtn.addEventListener('click', (e) => {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          this.resume();
        });
      }
      if (this.ui.restartBtn && typeof this.ui.restartBtn.addEventListener === 'function') {
        this.ui.restartBtn.addEventListener('click', (e) => {
          if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
          this.restart();
        });
      }
    }

    _bindInputs() {
      if (typeof window === 'undefined') return;

      const handleJumpInput = (e) => {
        if (e && e.target && e.target.tagName === 'BUTTON') return;
        if (this.state === STATES.PLAYING) {
          this.jump();
        } else if (this.state === STATES.READY) {
          this.start();
        }
      };

      if (this.container && typeof this.container.addEventListener === 'function') {
        this.container.addEventListener('pointerdown', handleJumpInput);
      }

      if (typeof window.addEventListener === 'function') {
        window.addEventListener('keydown', (e) => {
          if (e && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            handleJumpInput(e);
          }
        });

        window.addEventListener('resize', () => this.resize());
      }
    }

    _bindBridgeEvents() {
      if (!this.bridge || typeof this.bridge.on !== 'function') return;

      this.bridge.on('start', (payload) => this.start(payload));
      this.bridge.on('pause', () => this.pause());
      this.bridge.on('resume', () => this.resume());
      this.bridge.on('restart', (payload) => this.restart(payload));
      this.bridge.on('setSoundEnabled', (payload) => {
        if (this.audio && typeof this.audio.setSoundEnabled === 'function') {
          this.audio.setSoundEnabled(payload && payload.enabled !== false);
        }
      });
      this.bridge.on('soundChange', (payload) => {
        if (this.audio && typeof this.audio.setSoundEnabled === 'function') {
          this.audio.setSoundEnabled(payload && payload.enabled !== false);
        }
      });
      this.bridge.on('setSafeArea', (insets) => this.setSafeArea(insets));
      this.bridge.on('safeAreaChange', (insets) => this.setSafeArea(insets));
    }

    setSafeArea(insets) {
      if (typeof document === 'undefined' || !insets || !document.documentElement) return;
      if (typeof insets.top === 'number' && Number.isFinite(insets.top)) {
        document.documentElement.style.setProperty('--safe-top', `${insets.top}px`);
      }
      if (typeof insets.bottom === 'number' && Number.isFinite(insets.bottom)) {
        document.documentElement.style.setProperty('--safe-bottom', `${insets.bottom}px`);
      }
    }

    resize() {
      if (!this.canvas || !this.container || typeof this.container.getBoundingClientRect !== 'function') return;
      const rect = this.container.getBoundingClientRect();
      const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1;

      this.canvas.width = (rect.width || LOGICAL_WIDTH) * dpr;
      this.canvas.height = (rect.height || LOGICAL_HEIGHT) * dpr;

      this.scale = Math.min((rect.width || LOGICAL_WIDTH) / LOGICAL_WIDTH, (rect.height || LOGICAL_HEIGHT) / LOGICAL_HEIGHT);
      this.offsetX = ((rect.width || LOGICAL_WIDTH) - LOGICAL_WIDTH * this.scale) / 2;
      this.offsetY = ((rect.height || LOGICAL_HEIGHT) - LOGICAL_HEIGHT * this.scale) / 2;

      if (this.ctx && typeof this.ctx.setTransform === 'function') {
        this.ctx.setTransform(this.scale * dpr, 0, 0, this.scale * dpr, this.offsetX * dpr, this.offsetY * dpr);
      }
    }

    reset() {
      this.score = 0;
      this.heightScore = 0;
      this.orbScore = 0;
      this.orbsCollected = 0;
      this.jumpsCount = 0;
      this.maxCombo = 1;
      this.comboMultiplier = 1;
      this.comboTimer = 0;
      this.sessionDuration = 0;

      this.cameraY = 0;
      this.highestY = 500;

      this.player = {
        x: LOGICAL_WIDTH / 2,
        y: 500,
        vx: 130,
        vy: 0,
        width: 22,
        height: 24,
        jumpsLeft: 2,
        isGrounded: false,
        trail: []
      };

      this.platforms = [];
      this.orbs = [];
      this.spikes = [];
      this.particles = [];

      // Generate starting floor platform
      this.platforms.push({
        x: 40,
        y: 550,
        width: LOGICAL_WIDTH - 80,
        height: 14,
        type: 'normal',
        vx: 0
      });

      this.nextPlatformY = 470;
      while (this.nextPlatformY > -LOGICAL_HEIGHT) {
        this._generatePlatformRow();
      }

      this._updateHUD();
    }

    _generatePlatformRow() {
      const y = this.nextPlatformY;
      const difficulty = Math.min(1.0, Math.abs(y) / 8000);

      const width = Math.max(50, 80 - difficulty * 30);
      const x = Math.random() * (LOGICAL_WIDTH - width - 30) + 15;

      let type = 'normal';
      let vx = 0;

      const rand = Math.random();
      if (rand < 0.15 + difficulty * 0.25) {
        type = 'moving';
        vx = (Math.random() > 0.5 ? 1 : -1) * (60 + difficulty * 80);
      } else if (rand < 0.28) {
        type = 'spring';
      }

      this.platforms.push({ x, y, width, height: 12, type, vx });

      // Spawn Photon Orb
      if (Math.random() < 0.45) {
        this.orbs.push({
          x: x + width / 2,
          y: y - 24,
          radius: 7,
          collected: false,
          pulse: Math.random() * Math.PI * 2
        });
      }

      // Spawn EMP Spike hazard
      if (difficulty > 0.1 && Math.random() < 0.12 + difficulty * 0.18 && type !== 'spring') {
        this.spikes.push({
          x: x + width / 2 - 9,
          y: y - 10,
          width: 18,
          height: 10
        });
      }

      const spacing = 70 + Math.random() * 25 + difficulty * 15;
      this.nextPlatformY -= spacing;
    }

    start(payload = {}) {
      if (this.state === STATES.PLAYING) return;
      this.reset();
      this.state = STATES.PLAYING;
      this.sessionStartTime = Date.now();
      this.lastTime = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

      if (this.ui.startScreen && this.ui.startScreen.classList) this.ui.startScreen.classList.add('hidden');
      if (this.ui.pauseScreen && this.ui.pauseScreen.classList) this.ui.pauseScreen.classList.add('hidden');
      if (this.ui.gameoverScreen && this.ui.gameoverScreen.classList) this.ui.gameoverScreen.classList.add('hidden');

      if (this.audio && typeof this.audio.unlock === 'function') this.audio.unlock();

      if (!this.animationFrameId && typeof requestAnimationFrame !== 'undefined') {
        this.animationFrameId = requestAnimationFrame((t) => this._loop(t));
      }
    }

    pause() {
      if (this.state !== STATES.PLAYING) return;
      this.state = STATES.PAUSED;
      if (this.ui.pauseScore) this.ui.pauseScore.textContent = String(this.score);
      if (this.ui.pauseScreen && this.ui.pauseScreen.classList) this.ui.pauseScreen.classList.remove('hidden');
    }

    resume() {
      if (this.state !== STATES.PAUSED) return;
      this.state = STATES.PLAYING;
      this.lastTime = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();
      if (this.ui.pauseScreen && this.ui.pauseScreen.classList) this.ui.pauseScreen.classList.add('hidden');
    }

    restart(payload = {}) {
      this.state = STATES.READY;
      this.start(payload);
    }

    gameOver() {
      if (this.state === STATES.GAMEOVER) return;
      this.state = STATES.GAMEOVER;
      this.sessionDuration = (Date.now() - (this.sessionStartTime || Date.now())) / 1000;

      const isNewHighScore = this._saveHighScore(this.score);

      if (this.audio && typeof this.audio.playGameOver === 'function') this.audio.playGameOver();
      if (this.bridge) {
        if (typeof this.bridge.haptic === 'function') this.bridge.haptic('heavy');
        if (typeof this.bridge.requestAudio === 'function') this.bridge.requestAudio('hit');
        if (typeof this.bridge.gameOver === 'function') {
          this.bridge.gameOver(this.score, {
            finalScore: this.score,
            highScore: this.highScore,
            isNewHighScore,
            durationSeconds: Math.round(this.sessionDuration * 10) / 10,
            stats: {
              coinsCollected: this.orbsCollected,
              maxCombo: this.maxCombo,
              jumpsCount: this.jumpsCount,
              heightReached: Math.floor(Math.max(0, 500 - this.highestY) / 10)
            }
          });
        }
      }

      if (this.ui.finalScore) this.ui.finalScore.textContent = String(this.score);
      if (this.ui.finalOrbs) this.ui.finalOrbs.textContent = String(this.orbsCollected);
      if (this.ui.finalCombo) this.ui.finalCombo.textContent = `${this.maxCombo}x`;
      if (this.ui.bestScore) this.ui.bestScore.textContent = String(this.highScore);
      if (this.ui.gameoverScreen && this.ui.gameoverScreen.classList) this.ui.gameoverScreen.classList.remove('hidden');
    }

    jump() {
      if (this.state !== STATES.PLAYING || !this.player) return;

      if (this.player.jumpsLeft > 0) {
        const isDoubleJump = this.player.jumpsLeft === 1;
        this.player.vy = isDoubleJump ? -470 : -530;
        this.player.jumpsLeft--;
        this.player.isGrounded = false;
        this.jumpsCount++;

        this._spawnJumpParticles(this.player.x, this.player.y + 12, isDoubleJump);

        if (isDoubleJump) {
          if (this.audio && typeof this.audio.playDoubleJump === 'function') this.audio.playDoubleJump();
          if (this.bridge) {
            if (typeof this.bridge.haptic === 'function') this.bridge.haptic('medium');
            if (typeof this.bridge.requestAudio === 'function') this.bridge.requestAudio('doubleJump');
          }
        } else {
          if (this.audio && typeof this.audio.playJump === 'function') this.audio.playJump();
          if (this.bridge) {
            if (typeof this.bridge.haptic === 'function') this.bridge.haptic('light');
            if (typeof this.bridge.requestAudio === 'function') this.bridge.requestAudio('jump');
          }
        }
      }
    }

    _spawnJumpParticles(x, y, isDouble) {
      const count = isDouble ? 14 : 7;
      const color = isDouble ? '#ff007f' : '#00e5ff';
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI + Math.PI; // downward spray
        const speed = 40 + Math.random() * 80;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.5 + 40,
          life: 1.0,
          decay: 2.5 + Math.random() * 1.5,
          color,
          size: 2.5 + Math.random() * 2
        });
      }
    }

    _spawnOrbParticles(x, y) {
      for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 50 + Math.random() * 100;
        this.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1.0,
          decay: 2.0 + Math.random() * 2.0,
          color: '#ffd600',
          size: 3 + Math.random() * 2
        });
      }
    }

    update(dt) {
      if (this.state !== STATES.PLAYING || !this.player) return;

      // Cap delta time to prevent tunneling through platforms
      const validDt = typeof dt === 'number' && Number.isFinite(dt) ? Math.max(0, dt) : 0.016;
      const clampedDt = Math.min(validDt, 0.05);

      // Player Physics
      const gravity = 1100;
      this.player.vy += gravity * clampedDt;
      this.player.x += this.player.vx * clampedDt;
      this.player.y += this.player.vy * clampedDt;

      // Wall bounce
      if (this.player.x - this.player.width / 2 < 10) {
        this.player.x = 10 + this.player.width / 2;
        this.player.vx = Math.abs(this.player.vx);
      } else if (this.player.x + this.player.width / 2 > LOGICAL_WIDTH - 10) {
        this.player.x = LOGICAL_WIDTH - 10 - this.player.width / 2;
        this.player.vx = -Math.abs(this.player.vx);
      }

      // Moving Platforms Update
      for (const p of this.platforms) {
        if (p.vx !== 0) {
          p.x += p.vx * clampedDt;
          if (p.x < 10) {
            p.x = 10;
            p.vx = Math.abs(p.vx);
          } else if (p.x + p.width > LOGICAL_WIDTH - 10) {
            p.x = LOGICAL_WIDTH - 10 - p.width;
            p.vx = -Math.abs(p.vx);
          }
        }
      }

      // Platform Landing Collision (Only when falling downward)
      if (this.player.vy > 0) {
        const pBottom = this.player.y + this.player.height / 2;
        const pLeft = this.player.x - this.player.width / 2;
        const pRight = this.player.x + this.player.width / 2;

        for (const p of this.platforms) {
          if (
            pRight > p.x &&
            pLeft < p.x + p.width &&
            pBottom >= p.y &&
            pBottom - this.player.vy * clampedDt <= p.y + 14
          ) {
            this.player.y = p.y - this.player.height / 2;
            this.player.jumpsLeft = 2;
            this.player.isGrounded = true;

            if (p.type === 'spring') {
              this.player.vy = -720;
              this.player.jumpsLeft = 2;
              if (this.audio && typeof this.audio.playJump === 'function') this.audio.playJump();
              if (this.bridge) {
                if (typeof this.bridge.haptic === 'function') this.bridge.haptic('medium');
                if (typeof this.bridge.requestAudio === 'function') this.bridge.requestAudio('jump');
              }
            } else {
              this.player.vy = -510;
              if (this.audio && typeof this.audio.playJump === 'function') this.audio.playJump();
            }
            break;
          }
        }
      }

      // Orb Collisions
      for (const orb of this.orbs) {
        if (!orb.collected) {
          const dx = this.player.x - orb.x;
          const dy = this.player.y - orb.y;
          const dist = Math.hypot(dx, dy);
          if (dist < orb.radius + this.player.width / 2) {
            orb.collected = true;
            this.orbsCollected++;
            this.comboMultiplier = Math.min(5, this.comboMultiplier + 1);
            this.maxCombo = Math.max(this.maxCombo, this.comboMultiplier);
            this.comboTimer = this.comboMaxDuration;

            const increment = 5 * this.comboMultiplier;
            this.orbScore += increment;
            this._spawnOrbParticles(orb.x, orb.y);

            if (this.comboMultiplier >= 3) {
              if (this.audio && typeof this.audio.playCombo === 'function') this.audio.playCombo();
            } else {
              if (this.audio && typeof this.audio.playCoin === 'function') this.audio.playCoin();
            }

            if (this.bridge && typeof this.bridge.scoreUpdate === 'function') {
              if (typeof this.bridge.haptic === 'function') this.bridge.haptic('light');
              if (typeof this.bridge.requestAudio === 'function') this.bridge.requestAudio('coin');
              this.bridge.scoreUpdate(this.score + increment, {
                increment,
                combo: this.comboMultiplier,
                multiplier: this.comboMultiplier
              });
            }
          }
        }
      }

      // EMP Spike Collisions (Hazard)
      for (const spike of this.spikes) {
        if (
          this.player.x + this.player.width / 2 > spike.x &&
          this.player.x - this.player.width / 2 < spike.x + spike.width &&
          this.player.y + this.player.height / 2 > spike.y &&
          this.player.y - this.player.height / 2 < spike.y + spike.height
        ) {
          this.gameOver();
          return;
        }
      }

      // Combo Decay
      if (this.comboTimer > 0) {
        this.comboTimer -= clampedDt;
        if (this.comboTimer <= 0) {
          this.comboMultiplier = 1;
        }
      }

      // Camera Follow Upward
      if (this.player.y < this.cameraY + 300) {
        this.cameraY = this.player.y - 300;
      }

      // Height Scoring
      if (this.player.y < this.highestY) {
        this.highestY = this.player.y;
        this.heightScore = Math.floor(Math.max(0, 500 - this.highestY) / 10);
      }

      const prevScore = this.score;
      this.score = this.heightScore + this.orbScore;
      if (this.score !== prevScore) {
        this._updateHUD();
      }

      // Procedural Generation Ahead of Camera
      while (this.nextPlatformY > this.cameraY - 200) {
        this._generatePlatformRow();
      }

      // Entity Culling Below Camera
      const cullY = this.cameraY + LOGICAL_HEIGHT + 100;
      this.platforms = this.platforms.filter((p) => p.y < cullY);
      this.orbs = this.orbs.filter((o) => o.y < cullY && !o.collected);
      this.spikes = this.spikes.filter((s) => s.y < cullY);

      // Particle Updates
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        p.life -= p.decay * clampedDt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
        }
      }

      // Player Fall Death Condition
      if (this.player.y > this.cameraY + LOGICAL_HEIGHT + 40) {
        this.gameOver();
      }
    }

    _updateHUD() {
      if (this.ui.scoreDisplay) {
        this.ui.scoreDisplay.textContent = String(this.score);
      }
      if (this.ui.comboBadge && this.ui.comboMultiplier && this.ui.comboBadge.classList) {
        if (this.comboMultiplier > 1) {
          this.ui.comboBadge.classList.remove('hidden');
          this.ui.comboMultiplier.textContent = `${this.comboMultiplier}X`;
        } else {
          this.ui.comboBadge.classList.add('hidden');
        }
      }
    }

    step(dt = 1 / 60) {
      this.update(dt);
    }

    _loop(timestamp) {
      if (!this.lastTime) this.lastTime = timestamp;
      const dt = (timestamp - this.lastTime) / 1000;
      this.lastTime = timestamp;

      this.update(dt);
      this.render();

      if (typeof requestAnimationFrame !== 'undefined') {
        this.animationFrameId = requestAnimationFrame((t) => this._loop(t));
      }
    }

    render() {
      if (!this.ctx) return;

      const ctx = this.ctx;
      if (typeof ctx.save !== 'function') return;
      ctx.save();

      // Clear Screen
      if (typeof ctx.clearRect === 'function') {
        ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
      }

      // Cyberpunk Grid Background
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.04)';
      ctx.lineWidth = 1;
      const gridOffsetY = (-this.cameraY * 0.5) % 40;
      for (let y = gridOffsetY; y < LOGICAL_HEIGHT; y += 40) {
        if (typeof ctx.beginPath === 'function') {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(LOGICAL_WIDTH, y);
          ctx.stroke();
        }
      }
      for (let x = 0; x < LOGICAL_WIDTH; x += 40) {
        if (typeof ctx.beginPath === 'function') {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, LOGICAL_HEIGHT);
          ctx.stroke();
        }
      }

      // World Matrix Translation for Camera
      ctx.save();
      if (typeof ctx.translate === 'function') {
        ctx.translate(0, -this.cameraY);
      }

      // Render Platforms
      for (const p of this.platforms) {
        ctx.save();
        if (p.type === 'spring') {
          ctx.fillStyle = '#ff007f';
          ctx.shadowColor = '#ff007f';
          ctx.shadowBlur = 10;
        } else if (p.type === 'moving') {
          ctx.fillStyle = '#00e5ff';
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 10;
        } else {
          ctx.fillStyle = '#00f0ff';
          ctx.shadowColor = '#00f0ff';
          ctx.shadowBlur = 6;
        }

        if (typeof ctx.fillRect === 'function') {
          ctx.fillRect(p.x, p.y, p.width, p.height);
        }

        // Platform neon border highlight
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        if (typeof ctx.strokeRect === 'function') {
          ctx.strokeRect(p.x, p.y, p.width, p.height);
        }
        ctx.restore();
      }

      // Render EMP Spikes
      for (const spike of this.spikes) {
        ctx.save();
        ctx.fillStyle = '#ff0055';
        ctx.shadowColor = '#ff0055';
        ctx.shadowBlur = 12;
        if (typeof ctx.beginPath === 'function') {
          ctx.beginPath();
          ctx.moveTo(spike.x, spike.y + spike.height);
          ctx.lineTo(spike.x + spike.width / 2, spike.y);
          ctx.lineTo(spike.x + spike.width, spike.y + spike.height);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // Render Photon Orbs
      for (const orb of this.orbs) {
        if (!orb.collected) {
          ctx.save();
          ctx.fillStyle = '#ffd600';
          ctx.shadowColor = '#ffd600';
          ctx.shadowBlur = 12;
          if (typeof ctx.beginPath === 'function') {
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(orb.x, orb.y, orb.radius * 0.4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Render Particles
      for (const pt of this.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.shadowColor = pt.color;
        ctx.shadowBlur = 8;
        if (typeof ctx.beginPath === 'function') {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Render Player
      if (this.player) {
        ctx.save();
        ctx.fillStyle = '#00e5ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 16;

        const px = this.player.x;
        const py = this.player.y;
        const pw = this.player.width;
        const ph = this.player.height;

        if (typeof ctx.fillRect === 'function') {
          ctx.fillRect(px - pw / 2, py - ph / 2, pw, ph);

          // Core glow
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - pw / 4, py - ph / 4, pw / 2, ph / 2);
        }
        ctx.restore();
      }

      ctx.restore(); // Restore Camera Translation
      ctx.restore(); // Restore Canvas
    }
  }

  // Automatic Game Initialization in Browser
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', () => {
      window.game = new CyberLeapGame();
    });
  }

  global.CyberLeapGame = CyberLeapGame;
  global.STATES = STATES;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CyberLeapGame,
      STATES,
      default: CyberLeapGame
    };
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
