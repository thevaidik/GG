/**
 * Cyber Leap — Procedural Web Audio Synthesizer
 * Zero external asset dependencies. Generates retro synth sound effects on the fly.
 * Version: 1.0.0
 */
(function (global) {
  'use strict';

  class AudioManager {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.soundEnabled = true;
      this.isUnlocked = false;
      this._initContext();
    }

    _initContext() {
      const AudioCtx = (typeof global !== 'undefined' && (global.AudioContext || global.webkitAudioContext)) ||
                       (typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext)) ||
                       (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext));
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        if (typeof this.ctx.createGain === 'function') {
          this.masterGain = this.ctx.createGain();
          if (this.masterGain && this.masterGain.gain && typeof this.masterGain.gain.setValueAtTime === 'function') {
            this.masterGain.gain.setValueAtTime(0.5, this.ctx.currentTime || 0);
          }
          if (this.ctx.destination && typeof this.masterGain.connect === 'function') {
            this.masterGain.connect(this.ctx.destination);
          }
        }
      } catch (e) {
        // Fallback for non-supported or restricted environments
        this.ctx = null;
      }
    }

    unlock() {
      if (!this.ctx) this._initContext();
      if (this.ctx && typeof this.ctx.resume === 'function' && this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          this.isUnlocked = true;
        }).catch(() => {});
      } else if (this.ctx && this.ctx.state === 'running') {
        this.isUnlocked = true;
      }
    }

    setSoundEnabled(enabled) {
      this.soundEnabled = !!enabled;
      if (this.masterGain && this.masterGain.gain && typeof this.masterGain.gain.setValueAtTime === 'function' && this.ctx) {
        const targetGain = this.soundEnabled ? 0.5 : 0.0;
        this.masterGain.gain.setValueAtTime(targetGain, this.ctx.currentTime || 0);
      }
    }

    playJump() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
          osc.frequency.setValueAtTime(180, now);
          if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
            osc.frequency.exponentialRampToValueAtTime(540, now + 0.12);
          }
        }

        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(0.4, now);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          }
        }

        if (typeof osc.connect === 'function') osc.connect(gain);
        if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

        if (typeof osc.start === 'function') osc.start(now);
        if (typeof osc.stop === 'function') osc.stop(now + 0.12);
      } catch (e) {}
    }

    playDoubleJump() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
          osc.frequency.setValueAtTime(320, now);
          if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
            osc.frequency.exponentialRampToValueAtTime(780, now + 0.14);
          }
        }

        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(0.45, now);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          }
        }

        if (typeof osc.connect === 'function') osc.connect(gain);
        if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

        if (typeof osc.start === 'function') osc.start(now);
        if (typeof osc.stop === 'function') osc.stop(now + 0.14);
      } catch (e) {}
    }

    playCoin() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
          osc.frequency.setValueAtTime(988, now); // B5
          osc.frequency.setValueAtTime(1318, now + 0.05); // E6
        }

        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(0.35, now);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          }
        }

        if (typeof osc.connect === 'function') osc.connect(gain);
        if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

        if (typeof osc.start === 'function') osc.start(now);
        if (typeof osc.stop === 'function') osc.stop(now + 0.11);
      } catch (e) {}
    }

    playGameOver() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
          osc.frequency.setValueAtTime(220, now);
          if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
            osc.frequency.exponentialRampToValueAtTime(45, now + 0.38);
          }
        }

        if (typeof this.ctx.createBiquadFilter === 'function') {
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          if (filter.frequency && typeof filter.frequency.setValueAtTime === 'function') {
            filter.frequency.setValueAtTime(800, now);
            if (typeof filter.frequency.exponentialRampToValueAtTime === 'function') {
              filter.frequency.exponentialRampToValueAtTime(100, now + 0.38);
            }
          }
          if (typeof osc.connect === 'function') osc.connect(filter);
          if (typeof filter.connect === 'function') filter.connect(gain);
        } else {
          if (typeof osc.connect === 'function') osc.connect(gain);
        }

        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(0.5, now);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
          }
        }

        if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

        if (typeof osc.start === 'function') osc.start(now);
        if (typeof osc.stop === 'function') osc.stop(now + 0.38);
      } catch (e) {}
    }

    playCombo() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const freqs = [523.25, 659.25, 783.99]; // C5, E5, G5
        freqs.forEach((freq, idx) => {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          const startTime = now + idx * 0.05;

          osc.type = 'sine';
          if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
            osc.frequency.setValueAtTime(freq, startTime);
          }

          if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
            gain.gain.setValueAtTime(0.3, startTime);
            if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
              gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.08);
            }
          }

          if (typeof osc.connect === 'function') osc.connect(gain);
          if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

          if (typeof osc.start === 'function') osc.start(startTime);
          if (typeof osc.stop === 'function') osc.stop(startTime + 0.08);
        });
      } catch (e) {}
    }

    playClick() {
      if (!this.soundEnabled || !this.ctx || typeof this.ctx.createOscillator !== 'function') return;
      this.unlock();

      try {
        const now = this.ctx.currentTime || 0;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        if (osc.frequency && typeof osc.frequency.setValueAtTime === 'function') {
          osc.frequency.setValueAtTime(800, now);
          if (typeof osc.frequency.exponentialRampToValueAtTime === 'function') {
            osc.frequency.exponentialRampToValueAtTime(400, now + 0.025);
          }
        }

        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(0.2, now);
          if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
          }
        }

        if (typeof osc.connect === 'function') osc.connect(gain);
        if (this.masterGain && typeof gain.connect === 'function') gain.connect(this.masterGain);

        if (typeof osc.start === 'function') osc.start(now);
        if (typeof osc.stop === 'function') osc.stop(now + 0.025);
      } catch (e) {}
    }
  }

  const audioInstance = new AudioManager();

  // Attach auto-unlock listener for first user interaction
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    const unlockHandler = () => {
      audioInstance.unlock();
      if (typeof document.removeEventListener === 'function') {
        document.removeEventListener('pointerdown', unlockHandler);
        document.removeEventListener('keydown', unlockHandler);
      }
    };
    document.addEventListener('pointerdown', unlockHandler, { once: true });
    document.addEventListener('keydown', unlockHandler, { once: true });
  }

  global.CyberLeapAudio = audioInstance;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      AudioManager,
      audio: audioInstance,
      default: audioInstance
    };
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
