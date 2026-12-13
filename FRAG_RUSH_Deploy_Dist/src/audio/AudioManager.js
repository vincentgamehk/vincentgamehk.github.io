export const BATTLE_BGM_TRACKS = ['bgm_combat_1', 'bgm_combat_2', 'bgm_combat_3'];

const SOUND_FILES = {
  vanguard: './assets/audio/vanguard.mp3',
  railjack: './assets/audio/railjack.mp3',
  breacher: './assets/audio/breacher.mp3',
  twinpulse: './assets/audio/twinpulse.mp3',
  hitmarker: './assets/audio/hitmarker.mp3',
  headshot: './assets/audio/headshot.mp3',
  dash: './assets/audio/dash.mp3',
  streak: './assets/audio/streak.mp3',
  crate_tick: './assets/audio/crate_tick.mp3',
  crate_win: './assets/audio/crate_win.mp3',
  ui_click: './assets/audio/ui_click.mp3',
  bgm_lobby: './assets/audio/bgm_lobby.mp3',
  bgm_combat_1: './assets/audio/bgm_combat_1.mp3',
  bgm_combat_2: './assets/audio/bgm_combat_2.mp3',
  bgm_combat_3: './assets/audio/bgm_combat_3.mp3',
};

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;

    this.buffers = new Map();
    this.loadingPromise = null;
    this.currentBgmKey = null;
    this.currentBgmSource = null;
    this.synthBgmTimer = null;
    this.synthStep = 0;
    this.synthCurrentIntervalMs = 0;

    
    this.bgmMuted = false;
    this.sfxMuted = false;
    this.externalPaused = false;
    this.battleTrackIndex = 0;

    this.sfxVolume = 0.78;
    this.bgmVolume = 0.30; 
    this.standaloneSynth = typeof window !== 'undefined' && Boolean(window.__STANDALONE_AUDIO__);
  }

  unlock() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyGains();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (this.standaloneSynth) {
      if (this.currentBgmKey) this.restartSynthBgmLoop();
      return;
    }

    if (!this.loadingPromise) {
      this.loadingPromise = this.preloadAll();
    }
  }

  async preloadAll() {
    if (!this.ctx) return;
    await Promise.all(
      Object.entries(SOUND_FILES).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (this.ctx) {
            const decoded = await this.ctx.decodeAudioData(arr);
            this.buffers.set(key, decoded);
            if (key === this.currentBgmKey && !this.currentBgmSource && !this.externalPaused) {
              this.startBgmLoop(key);
            }
          }
        } catch {}
      }),
    );
  }

  setBgmMuted(muted) {
    this.bgmMuted = Boolean(muted);
    this.applyGains();
  }

  setSfxMuted(muted) {
    this.sfxMuted = Boolean(muted);
    this.applyGains();
  }

  
  setUserMuted(muted) {
    this.bgmMuted = Boolean(muted);
    this.sfxMuted = Boolean(muted);
    this.applyGains();
  }

  getCurrentBattleTrackKey() {
    return BATTLE_BGM_TRACKS[this.battleTrackIndex % BATTLE_BGM_TRACKS.length];
  }

  advanceBattleTrack() {
    this.battleTrackIndex = (this.battleTrackIndex + 1) % BATTLE_BGM_TRACKS.length;
    return this.getCurrentBattleTrackKey();
  }

  playLobbyBgm() {
    this.playBgm('bgm_lobby');
  }

  playBattleBgm() {
    this.playBgm(this.getCurrentBattleTrackKey());
  }

  setExternalPause(paused) {
    this.externalPaused = paused;
    this.applyGains();
    if (this.ctx) {
      if (paused) void this.ctx.suspend().catch(() => {});
      else void this.ctx.resume().catch(() => {});
    }
  }

  applyGains() {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const effectiveMaster = this.externalPaused ? 0 : 1;
    const effectiveSfx = this.sfxMuted ? 0 : this.sfxVolume;
    const effectiveBgm = this.bgmMuted ? 0 : this.bgmVolume;
    this.masterGain.gain.setTargetAtTime(effectiveMaster, now, 0.015);
    this.sfxGain.gain.setTargetAtTime(effectiveSfx, now, 0.015);
    this.bgmGain.gain.setTargetAtTime(effectiveBgm, now, 0.025);
  }

  playSfx(key, pan = 0, pitchJitter = 0.06) {
    if (this.sfxMuted || this.externalPaused || !this.ctx || !this.sfxGain) return;
    const buffer = this.buffers.get(key);
    if (buffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      if (pitchJitter > 0) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * pitchJitter;
      if (typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
        src.connect(panner);
        panner.connect(this.sfxGain);
      } else {
        src.connect(this.sfxGain);
      }
      src.start();
      return;
    }

    
    this.playSynthSfx(key);
  }

  playSynthSfx(key) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.connect(g);
    g.connect(this.sfxGain);
    const jit = 1 + (Math.random() - 0.5) * 0.1;

    if (key === 'vanguard' || key === 'twinpulse') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime((key === 'vanguard' ? 210 : 280) * jit, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now); osc.stop(now + 0.1);
    } else if (key === 'railjack' || key === 'breacher') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime((key === 'railjack' ? 420 : 150) * jit, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.start(now); osc.stop(now + 0.23);
    } else if (key === 'hitmarker' || key === 'headshot') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(key === 'headshot' ? 1860 : 1420, now);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now); osc.stop(now + 0.08);
    } else if (key === 'dash') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.16);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now); osc.stop(now + 0.16);
    } else if (key === 'streak' || key === 'crate_win') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.08);
      osc.frequency.setValueAtTime(1046, now + 0.16);
      g.gain.setValueAtTime(0.26, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      osc.start(now); osc.stop(now + 0.42);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now); osc.stop(now + 0.045);
    }
  }

  
  
  getSynthIntervalMs(key) {
    if (key === 'bgm_lobby') return 330; 
    if (key === 'bgm_combat_2') return 106; 
    if (key === 'bgm_combat_3') return 109; 
    return 112; 
  }

  restartSynthBgmLoop() {
    if (typeof window === 'undefined') return;
    const targetMs = this.getSynthIntervalMs(this.currentBgmKey);
    if (this.synthBgmTimer && this.synthCurrentIntervalMs === targetMs) return;
    if (this.synthBgmTimer) {
      window.clearInterval(this.synthBgmTimer);
      this.synthBgmTimer = null;
    }
    this.synthCurrentIntervalMs = targetMs;
    this.synthStep = 0;

    this.synthBgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.bgmMuted || this.externalPaused) return;
      const now = this.ctx.currentTime;
      const key = this.currentBgmKey || 'bgm_lobby';
      const step = this.synthStep++;

      if (key === 'bgm_lobby') {
        
        const bar = Math.floor(step / 8) % 4;
        const s = step % 8;
        const chords = [
          [220.0, 261.63, 329.63, 392.0], 
          [174.61, 220.0, 261.63, 329.63], 
          [196.0, 246.94, 293.66, 392.0], 
          [164.81, 196.0, 246.94, 329.63], 
        ];
        const chord = chords[bar];
        if (s === 0) {
          
          for (const hz of chord.slice(0, 3)) {
            const p = this.ctx.createOscillator(), pg = this.ctx.createGain();
            p.type = 'sine';
            p.frequency.setValueAtTime(hz, now);
            pg.gain.setValueAtTime(0.001, now);
            pg.gain.linearRampToValueAtTime(0.065, now + 0.35);
            pg.gain.exponentialRampToValueAtTime(0.001, now + 2.45);
            p.connect(pg); pg.connect(this.bgmGain);
            p.start(now); p.stop(now + 2.5);
          }
        }
        if (s === 0 || s === 2 || s === 3 || s === 5 || s === 6) {
          const noteHz = chord[(s + bar) % chord.length] * (s === 5 ? 2 : 1);
          const bell = this.ctx.createOscillator(), bg = this.ctx.createGain();
          bell.type = 'triangle';
          bell.frequency.setValueAtTime(noteHz, now);
          bg.gain.setValueAtTime(0.065, now);
          bg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
          bell.connect(bg); bg.connect(this.bgmGain);
          bell.start(now); bell.stop(now + 0.47);
        }
        return;
      }

      
      const bar = Math.floor(step / 16) % 4;
      const s = step % 16;

      let roots, arpMults, kickSteps, snareSteps, tomSteps, leadMult;
      if (key === 'bgm_combat_2') {
        
        roots = [41.2, 43.65, 49.0, 43.65];
        arpMults = [4, 4.24, 6, 8, 6, 4.24, 6.35, 6];
        kickSteps = [0, 3, 6, 8, 11, 14];
        snareSteps = [4, 12];
        tomSteps = [7, 15];
        leadMult = 8.48;
      } else if (key === 'bgm_combat_3') {
        
        roots = [49.0, 58.27, 65.41, 73.42];
        arpMults = [4, 8, 6, 9.5, 8, 12, 9.5, 8];
        kickSteps = [0, 2, 4, 8, 10, 12];
        snareSteps = [4, 12, 15];
        tomSteps = [6, 14];
        leadMult = 12.0;
      } else {
        
        roots = [55.0, 43.65, 65.41, 49.0];
        arpMults = [4, 6, 8, 9.5, 8, 6, 7.12, 8];
        kickSteps = [0, 4, 8, 12];
        snareSteps = [4, 12];
        tomSteps = [14, 15];
        leadMult = 8.0;
      }

      const bassHz = roots[bar] * (key === 'bgm_combat_3' && s % 2 === 1 ? 2 : 1);
      const b = this.ctx.createOscillator(), bg = this.ctx.createGain();
      b.type = 'sawtooth';
      b.frequency.setValueAtTime(bassHz, now);
      bg.gain.setValueAtTime(0.14, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      b.connect(bg); bg.connect(this.bgmGain);
      b.start(now); b.stop(now + 0.105);

      if (kickSteps.includes(s)) {
        const k = this.ctx.createOscillator(), kg = this.ctx.createGain();
        k.frequency.setValueAtTime(148, now);
        k.frequency.exponentialRampToValueAtTime(40, now + 0.075);
        kg.gain.setValueAtTime(0.28, now);
        kg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        k.connect(kg); kg.connect(this.bgmGain);
        k.start(now); k.stop(now + 0.105);
      }

      if (snareSteps.includes(s)) {
        const sn = this.ctx.createOscillator(), sng = this.ctx.createGain();
        sn.type = 'square';
        sn.frequency.setValueAtTime(215, now);
        sn.frequency.exponentialRampToValueAtTime(95, now + 0.06);
        sng.gain.setValueAtTime(0.14, now);
        sng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        sn.connect(sng); sng.connect(this.bgmGain);
        sn.start(now); sn.stop(now + 0.085);
      }

      if (tomSteps.includes(s)) {
        const tm = this.ctx.createOscillator(), tmg = this.ctx.createGain();
        tm.type = 'triangle';
        tm.frequency.setValueAtTime(155, now);
        tm.frequency.exponentialRampToValueAtTime(68, now + 0.08);
        tmg.gain.setValueAtTime(0.20, now);
        tmg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        tm.connect(tmg); tmg.connect(this.bgmGain);
        tm.start(now); tm.stop(now + 0.1);
      }

      const a = this.ctx.createOscillator(), ag = this.ctx.createGain();
      a.type = 'triangle';
      a.frequency.setValueAtTime(roots[bar] * arpMults[s % arpMults.length], now);
      ag.gain.setValueAtTime(0.085, now);
      ag.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      a.connect(ag); ag.connect(this.bgmGain);
      a.start(now); a.stop(now + 0.095);

      if (s === 0 || s === 6 || s === 8) {
        const ld = this.ctx.createOscillator(), ldg = this.ctx.createGain();
        ld.type = 'sawtooth';
        ld.frequency.setValueAtTime(roots[bar] * leadMult, now);
        ldg.gain.setValueAtTime(0.06, now);
        ldg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        ld.connect(ldg); ldg.connect(this.bgmGain);
        ld.start(now); ld.stop(now + 0.18);
      }
    }, targetMs);
  }

  playBgm(key) {
    const resolvedKey = key === 'bgm_combat' ? this.getCurrentBattleTrackKey() : key;
    if (this.currentBgmKey === resolvedKey && (this.currentBgmSource || (this.standaloneSynth && this.synthBgmTimer))) {
      return;
    }
    this.currentBgmKey = resolvedKey;
    if (this.standaloneSynth) {
      this.restartSynthBgmLoop();
      return;
    }
    this.stopBgmLoop();
    this.startBgmLoop(resolvedKey);
  }

  setBgmPlaybackRate(rate) {
    if (this.currentBgmSource) {
      this.currentBgmSource.playbackRate.setTargetAtTime(rate, this.ctx?.currentTime ?? 0, 0.25);
    }
  }

  startBgmLoop(key) {
    if (!this.ctx || !this.bgmGain) return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.bgmGain);
    src.start();
    this.currentBgmSource = src;
  }

  stopBgmLoop() {
    if (this.currentBgmSource) {
      try { this.currentBgmSource.stop(); } catch {}
      this.currentBgmSource.disconnect();
      this.currentBgmSource = null;
    }
  }
}
