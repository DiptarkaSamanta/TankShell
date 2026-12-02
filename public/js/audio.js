/**
 * Procedural Web Audio synthesizer for TankShell:
 * - Synthesized tactical battle music loop (BGM)
 * - Distinct weapon-specific launch, flight, bounce, split, and explosion SFX
 */
export const MUSIC_TRACKS = [
  { id: 'heavy-armor', name: 'Heavy Armor Advance', src: '/assets/Heavy_Armor_Advance.mp3' },
  { id: 'tank-shell', name: 'Tank Shell', src: '/assets/Tank_Shell.mp3' },
  { id: 'tank-shell-ii', name: 'Tank Shell II', src: '/assets/Tank_Shell_Remix.mp3' },
];

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.sfxEnabled = true;
    this.musicEnabled = true;
    this.musicPaused = false;
    this.musicVolume = 0.4;
    this.loopMode = 'all'; // 'all' | 'one'
    this.musicTimer = null;
    this.musicStep = 0;
    this.musicGain = null;
    this.sfxBus = null;
    this.bgmAudio = null;
    this.trackIndex = 0;
    this.onTrackChange = null;
  }

  getCurrentTrack() {
    return MUSIC_TRACKS[this.trackIndex % MUSIC_TRACKS.length];
  }

  nextTrack() {
    this.trackIndex = (this.trackIndex + 1) % MUSIC_TRACKS.length;
    this.musicPaused = false;
    this.loadAndPlayTrack();
    if (this.onTrackChange) this.onTrackChange(this.getCurrentTrack());
    return this.getCurrentTrack();
  }

  toggleLoopMode() {
    this.loopMode = this.loopMode === 'all' ? 'one' : 'all';
    if (this.bgmAudio) {
      this.bgmAudio.loop = this.loopMode === 'one';
    }
    return this.loopMode;
  }

  adjustVolume(delta) {
    this.musicVolume = Math.max(0, Math.min(1, Math.round((this.musicVolume + delta) * 20) / 20));
    if (this.bgmAudio) {
      this.bgmAudio.volume = this.musicVolume;
    }
    if (this.musicGain) {
      this.musicGain.gain.value = this.musicVolume * 0.2;
    }
    return this.musicVolume;
  }

  togglePause() {
    if (!this.musicEnabled) {
      this.musicEnabled = true;
      this.musicPaused = false;
      this.startMusic();
      return false;
    }
    this.musicPaused = !this.musicPaused;
    if (this.musicPaused) {
      if (this.bgmAudio) this.bgmAudio.pause();
    } else {
      this.startMusic();
    }
    return this.musicPaused;
  }

  loadAndPlayTrack() {
    if (typeof Audio === 'undefined') return;
    const track = this.getCurrentTrack();
    if (!this.bgmAudio) {
      this.bgmAudio = new Audio(track.src);
      this.bgmAudio.volume = this.musicVolume;
      this.bgmAudio.loop = this.loopMode === 'one';
      this.bgmAudio.addEventListener('ended', () => {
        if (this.loopMode === 'all') {
          this.nextTrack();
        }
      });
    } else {
      this.bgmAudio.src = track.src;
      this.bgmAudio.loop = this.loopMode === 'one';
      this.bgmAudio.volume = this.musicVolume;
      this.bgmAudio.currentTime = 0;
    }
    if (this.musicEnabled && !this.musicPaused) {
      this.bgmAudio.muted = false;
      this.bgmAudio.play().catch(() => {});
    }
  }

  ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && !this.sfxBus) {
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-10, this.ctx.currentTime);
      comp.knee.setValueAtTime(14, this.ctx.currentTime);
      comp.ratio.setValueAtTime(4, this.ctx.currentTime);
      comp.attack.setValueAtTime(0.002, this.ctx.currentTime);
      comp.release.setValueAtTime(0.16, this.ctx.currentTime);

      const masterGain = this.ctx.createGain();
      masterGain.gain.setValueAtTime(1.85, this.ctx.currentTime);
      masterGain.connect(comp);
      comp.connect(this.ctx.destination);
      this.sfxBus = masterGain;
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getSfxDest(ctx) {
    return this.sfxBus || ctx.destination;
  }

  toggleSfx() {
    this.sfxEnabled = !this.sfxEnabled;
    return this.sfxEnabled;
  }

  toggleMusic() {
    this.musicEnabled = !this.musicEnabled;
    if (!this.musicEnabled) {
      this.stopMusic();
    } else {
      this.musicPaused = false;
      this.startMusic();
    }
    return this.musicEnabled;
  }

  startMusic() {
    if (!this.musicEnabled || this.musicPaused || typeof window === 'undefined') return;
    if (typeof Audio !== 'undefined') {
      if (!this.bgmAudio) {
        this.loadAndPlayTrack();
      } else if (this.bgmAudio.paused) {
        this.bgmAudio.volume = this.musicVolume;
        this.bgmAudio.loop = this.loopMode === 'one';
        this.bgmAudio.muted = false;
        this.bgmAudio.play().catch(() => {});
      }
      return;
    }

    if (this.musicTimer) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = 0.08;
      this.musicGain.connect(ctx.destination);
    }

    const bassNotes = [110, 110, 130.81, 146.83, 98, 98, 123.47, 130.81]; // A2 C3 D3 G2...
    const arpNotes = [440, 523.25, 659.25, 587.33, 440, 659.25, 783.99, 659.25];

    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || this.musicPaused || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep % 16;
      this.musicStep++;

      // Driving synth bass on even steps
      if (step % 2 === 0) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, now);
        osc.frequency.setValueAtTime(bassNotes[Math.floor(step / 2) % bassNotes.length], now);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.01, now + 0.21);
        osc.connect(filter).connect(g).connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.22);
      }

      // Soft melodic arpeggio pulse
      if (step % 2 === 1) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(arpNotes[Math.floor(step / 2) % arpNotes.length], now);
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.005, now + 0.16);
        osc.connect(g).connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.17);
      }

      // Kick drum every 4 steps
      if (step % 4 === 0) {
        const k = this.ctx.createOscillator();
        const kg = this.ctx.createGain();
        k.type = 'sine';
        k.frequency.setValueAtTime(120, now);
        k.frequency.exponentialRampToValueAtTime(36, now + 0.12);
        kg.gain.setValueAtTime(0.45, now);
        kg.gain.exponentialRampToValueAtTime(0.005, now + 0.14);
        k.connect(kg).connect(this.musicGain);
        k.start(now);
        k.stop(now + 0.15);
      }
    }, 145);
  }

  stopMusic() {
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  /**
   * Tailored launch sound effect per weapon/attack type.
   */
  playAttackSound(weapon) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const beh = weapon ? weapon.behavior : 'standard';
    const id = weapon ? weapon.id : 'shot';

    if (beh === 'laser' || beh === 'railgun') {
      this.playLaser(beh === 'railgun');
      return;
    }
    if (beh === 'chain-lightning' || beh === 'emp' || beh === 'shocker' || beh === 'static-link' || beh === 'lightning' || id === 'bolt' || id === 'lightning' || id === '2012') {
      this.playElectric();
      return;
    }
    if (beh === 'disco' || beh === 'pyrotechnics') {
      [523, 659, 784, 1046].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        g.gain.setValueAtTime(0.32, now + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.08);
        osc.connect(g).connect(dest);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.09);
      });
      return;
    }
    if (beh === 'frog') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.14);
      g.gain.setValueAtTime(0.34, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.17);
      return;
    }
    if (beh === 'sword') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.18);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }
    if (beh === 'jet-strike') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.16);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.38);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.42);
      return;
    }
    if (beh === 'portal-gun') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }
    if (beh === 'pinger') {
      [0, 0.08].forEach((off, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(i === 0 ? 780 : 1040, now + off);
        g.gain.setValueAtTime(0.44, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
        osc.connect(g).connect(dest);
        osc.start(now + off);
        osc.stop(now + off + 0.13);
      });
      return;
    }
    if (beh === 'seagull') {
      // Synthesized seagull cry
      [0, 0.14].forEach((off) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920, now + off);
        osc.frequency.exponentialRampToValueAtTime(540, now + off + 0.11);
        g.gain.setValueAtTime(0.38, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.12);
        osc.connect(g).connect(dest);
        osc.start(now + off);
        osc.stop(now + off + 0.13);
      });
      return;
    }
    if (beh === 'tunneler' || beh === 'digger' || id === 'sawblade' || id === 'needles') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.linearRampToValueAtTime(260, now + 0.22);
      g.gain.setValueAtTime(0.46, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.25);
      return;
    }
    if (beh === 'blackhole' || beh === 'tornado') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.44);
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.48);
      return;
    }
    if (beh === 'heal' || beh === 'teleporter' || beh === 'builder' || beh === 'sprouter' || beh === 'terrain-shape') {
      this.playPickup();
      return;
    }
    if (beh === 'summon') {
      this.playSplit();
      return;
    }
    if (beh === 'nuke' || beh === 'cluster-nuke' || beh === '3d-bomb' || beh === 'grand-finale' || beh === 'imploder') {
      this.playShoot(true);
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(540, now + 0.05);
      osc.frequency.linearRampToValueAtTime(840, now + 0.28);
      g.gain.setValueAtTime(0.36, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g).connect(dest);
      osc.start(now + 0.05);
      osc.stop(now + 0.31);
      return;
    }
    if (id === 'sniper' || id === 'desert-eagle' || id === 'glock') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
      g.gain.setValueAtTime(0.48, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }
    if (beh === 'flare' || beh === 'orbital-laser') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(1020, now + 0.18);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(g).connect(dest);
      osc.start(now);
      osc.stop(now + 0.21);
      return;
    }

    this.playShoot(weapon && (weapon.damage >= 42 || beh === 'horizon' || beh === 'earthquake' || beh === 'x-attack' || beh === 'o-attack'));
  }

  playShoot(heavy = false) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 195 : 340, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + (heavy ? 0.3 : 0.18));
    gain.gain.setValueAtTime(heavy ? 0.62 : 0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.3 : 0.18));
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.32);

    // Punchy low thump on cannon launch
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(heavy ? 130 : 160, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    subGain.gain.setValueAtTime(heavy ? 0.56 : 0.4, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    sub.connect(subGain).connect(dest);
    sub.start(now);
    sub.stop(now + 0.16);
  }

  playLaser(heavy = false) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(heavy ? 1320 : 1020, now);
    osc.frequency.exponentialRampToValueAtTime(135, now + (heavy ? 0.32 : 0.24));
    gain.gain.setValueAtTime(heavy ? 0.58 : 0.48, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.32 : 0.24));
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.33);
  }

  playElectric() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    [0, 0.06, 0.12].forEach((off, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(860 - idx * 140, now + off);
      osc.frequency.exponentialRampToValueAtTime(220, now + off + 0.055);
      g.gain.setValueAtTime(0.38, now + off);
      g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.06);
      osc.connect(g).connect(dest);
      osc.start(now + off);
      osc.stop(now + off + 0.065);
    });
  }

  playBounce() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.08);
    gain.gain.setValueAtTime(0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playExplosion(radius = 35) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const dur = Math.min(0.95, 0.24 + radius * 0.005);

    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.35);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(radius > 80 ? 580 : 1020, now);
    filter.frequency.exponentialRampToValueAtTime(65, now + dur);

    const gain = ctx.createGain();
    const vol = Math.min(0.88, 0.42 + radius * 0.0042);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(gain).connect(dest);
    noise.start(now);

    // Deep sub-bass blast boom so impacts hit harder
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(Math.max(58, 125 - radius * 0.4), now);
    boom.frequency.exponentialRampToValueAtTime(24, now + Math.min(0.55, dur));
    boomGain.gain.setValueAtTime(Math.min(0.75, 0.35 + radius * 0.0035), now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.58, dur));
    boom.connect(boomGain).connect(dest);
    boom.start(now);
    boom.stop(now + Math.min(0.6, dur + 0.02));
  }

  playSplit() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain).connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  playPickup() {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const dest = this.getSfxDest(ctx);
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.32, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.13);
      osc.connect(gain).connect(dest);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.14);
    });
  }
}
