/**
 * Kaleido Tachometer - 2D Game
 * Phase 2: Colourful Main Menu, Stained-Glass Background, Glow Effects & Navigation
 */

const CONFIG = {
  baseWidth: 1280,
  baseHeight: 720,
  backgroundColor: '#090616',
  particleCount: 42,
  redlineRpm: 120,
  safeMaxRpm: 118,
  level1HoldDuration: 10.0,
  level2HoldDuration: 15.0,
  level1MaxOverload: 3.5,
  levelTimeLimit: 90,
};

const PHYSICS = {
  moveAccel: 2.8,
  maxSpeed: 0.46,
  groundFriction: 11,
  airFriction: 3.0,
  gravity: 2.1,
  maxFallSpeed: 1.35,
  jumpImpulse: -0.94,
  flywheelBoost: -0.82,
  coyoteTime: 0.12,
  boundLeft: 0.045,
  boundRight: 0.955,
  boundTop: 0.07,
  boundBottom: 0.94,
};

const STAINED_GLASS_PALETTE = [
  '#ff3cac', // magenta
  '#ff7a59', // coral
  '#ffbe3b', // amber
  '#2ef5a8', // emerald
  '#22e6ff', // cyan
  '#6c63ff', // indigo
  '#b54cff', // violet
  '#ff4d8d', // rose
];

/**
 * Lightweight Web Audio synthesizer for music, SFX & warnings (zero external assets)
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  tone(freq, duration = 0.14, type = 'sine', volume = 0.08, endFreq = null) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playJump() {
    this.tone(240, 0.14, 'triangle', 0.08, 480);
  }

  playNode(level) {
    const freqs = [220, 330, 440, 587];
    this.tone(freqs[level % freqs.length], 0.18, 'sine', 0.09, freqs[level % freqs.length] * 1.15);
  }

  playShard() {
    this.tone(523, 0.16, 'triangle', 0.09, 784);
    setTimeout(() => this.tone(659, 0.18, 'sine', 0.06, 988), 55);
  }

  playWarning() {
    this.tone(175, 0.16, 'sawtooth', 0.045, 130);
  }

  startMusic() {
    if (this.musicTimer) return;
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0];
    this.musicTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const f = notes[this.musicStep % notes.length];
      this.tone(f * 0.5, 0.42, 'sine', 0.022);
      this.musicStep += 1;
    }, 520);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

class Game {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) {
      throw new Error(`Canvas element with id "${canvasId}" not found.`);
    }

    this.ctx = this.canvas.getContext('2d');
    this.width = CONFIG.baseWidth;
    this.height = CONFIG.baseHeight;
    this.dpr = 1;

    this.state = 'menu'; // 'menu' | 'playing' | 'howto' | 'scores' | 'settings'
    this.soundEnabled = true;
    this.highGlow = true;
    this.shardsCollected = 0;
    this.score = 0;
    this.level = 1;
    this.playTime = 0;
    this.level1SafeTimer = 0;
    this.level1OverloadTimer = 0;
    this.level1CompleteBanner = 0;
    this.axisMisaligned = false;
    this.axisTimer = 0;
    this.axisAngle = 0;
    this.screenShake = 0;
    this.warningBeepTimer = 0;
    this.sound = new SoundEngine();
    this.bursts = [];

    this.lastTime = 0;
    this.elapsedTime = 0;
    this.rafId = null;

    this.particles = [];
    this.platforms = [];
    this.shards = [];
    this.controlNodes = [];
    this.selectedNodeIndex = 0;
    this.flywheel = {
      angle: 0,
      angularVelocity: 0.75,
      rpm: 0,
      redlineWarning: false,
    };
    this.auxFlywheels = [
      { xOffset: -0.22, yOffset: 0.0, scale: 0.52, angle: 0, angularVelocity: 0, rpm: 0, color: '#22e6ff', direction: -1, gearRatio: 1.25, label: 'AUX-L' },
      { xOffset: 0.22, yOffset: 0.0, scale: 0.52, angle: 0, angularVelocity: 0, rpm: 0, color: '#ff3cac', direction: 1, gearRatio: 0.85, label: 'AUX-R' },
    ];
    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
    };
    this.player = null;

    this.ui = {
      mainMenu: document.getElementById('main-menu'),
      panelHowto: document.getElementById('panel-howto'),
      panelScores: document.getElementById('panel-scores'),
      panelSettings: document.getElementById('panel-settings'),
      gameHud: document.getElementById('game-hud'),
      btnPlay: document.getElementById('btn-play'),
      btnHowto: document.getElementById('btn-howto'),
      btnScores: document.getElementById('btn-scores'),
      btnSettings: document.getElementById('btn-settings'),
      btnMenuBack: document.getElementById('btn-menu-back'),
      btnSoundHud: document.getElementById('btn-sound-hud'),
      hudScore: document.querySelector('#hud-score .hud-value'),
      hudLevel: document.querySelector('#hud-level .hud-value'),
      hudTimer: document.querySelector('#hud-timer .hud-value'),
      hudRpm: document.querySelector('#hud-rpm .hud-value'),
      hudRedline: document.getElementById('hud-redline'),
      instabilityVignette: document.getElementById('instability-vignette'),
      levelGuide: document.getElementById('level-guide'),
      guideText: document.getElementById('guide-text'),
      panelLevelComplete: document.getElementById('panel-level-complete'),
      panelLevelFailed: document.getElementById('panel-level-failed'),
      btnContinue: document.getElementById('btn-continue'),
      btnReplayL1: document.getElementById('btn-replay-l1'),
      btnRestartL1: document.getElementById('btn-restart-l1'),
      panelPause: document.getElementById('panel-pause'),
      btnPause: document.getElementById('btn-pause'),
      btnResume: document.getElementById('btn-resume'),
      btnPauseRestart: document.getElementById('btn-pause-restart'),
      lcTitle: document.getElementById('lc-title'),
      lcSubtitle: document.getElementById('lc-subtitle'),
      lfTitle: document.getElementById('lf-title'),
      lfReason: document.getElementById('lf-reason'),
      lcStability: document.getElementById('lc-stability'),
      lcShards: document.getElementById('lc-shards'),
      lcTime: document.getElementById('lc-time'),
      lcTotal: document.getElementById('lc-total'),
      btnToggleSound: document.getElementById('btn-toggle-sound'),
      btnToggleGlow: document.getElementById('btn-toggle-glow'),
    };

    this.handleResize = this.handleResize.bind(this);
    this.loop = this.loop.bind(this);
  }

  init() {
    this.handleResize();
    this.initParticles();
    this.initEnvironment();
    this.initPlayer();
    this.bindUI();
    this.bindControls();
    this.setScreen('menu');

    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  initPlayer() {
    this.player = {
      x: 0.5,        // normalized X (0..1)
      y: 0.78,       // normalized Y (feet position, 0..1)
      vx: 0,         // normalized units/sec
      vy: 0,         // normalized units/sec
      radius: 0.028, // scaled relative to minDim
      facing: 1,     // 1 = right, -1 = left
      onGround: false,
      coyoteTimer: 0,
      dropTimer: 0,
      flywheelBoostCooldown: 0,
      animTime: 0,
      squashX: 1,
      squashY: 1,
      trail: [],
    };
  }

  bindControls() {
    const updateKey = (code, isDown, event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (code === 'KeyA' || code === 'ArrowLeft') this.keys.left = isDown;
      if (code === 'KeyD' || code === 'ArrowRight') this.keys.right = isDown;
      if (code === 'KeyW' || code === 'ArrowUp') this.keys.up = isDown;
      if (code === 'KeyS' || code === 'ArrowDown') this.keys.down = isDown;

      if (code === 'Space' && isDown && !event.repeat && this.state === 'playing') {
        this.activateControlNode(this.selectedNodeIndex);
        this.selectedNodeIndex = (this.selectedNodeIndex + 1) % this.controlNodes.length;
      }

      if ((code === 'Escape' || code === 'KeyP') && isDown && !event.repeat) {
        if (this.state === 'playing') this.setScreen('paused');
        else if (this.state === 'paused') this.setScreen('playing');
      }
    };

    window.addEventListener('keydown', (e) => updateKey(e.code, true, e));
    window.addEventListener('keyup', (e) => updateKey(e.code, false, e));

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const minDim = Math.min(this.width, this.height);
      const cx = this.width / 2;
      const cy = this.height / 2;
      const hitRadius = Math.max(24, minDim * 0.048);

      for (let i = 0; i < this.controlNodes.length; i++) {
        const node = this.controlNodes[i];
        const nx = cx + Math.cos(node.angle) * (minDim * node.dist);
        const ny = cy + Math.sin(node.angle) * (minDim * node.dist);
        if (Math.hypot(mx - nx, my - ny) <= hitRadius) {
          this.activateControlNode(i);
          return;
        }
      }
    });
    window.addEventListener('blur', () => {
      this.keys.left = false;
      this.keys.right = false;
      this.keys.up = false;
      this.keys.down = false;
    });
  }

  initEnvironment() {
    // Symmetric stained-glass platforms (normalized coordinates 0..1)
    this.platforms = [
      // Lower central grand altar platform
      { x: 0.5, y: 0.84, w: 0.42, h: 0.042, color: '#ffbe3b', glow: '#ff9f1c' },
      // Mid-lower mirrored side platforms
      { x: 0.22, y: 0.68, w: 0.2, h: 0.036, color: '#22e6ff', glow: '#00b4d8' },
      { x: 0.78, y: 0.68, w: 0.2, h: 0.036, color: '#ff3cac', glow: '#ff4d8d' },
      // Mid-upper mirrored side platforms
      { x: 0.19, y: 0.43, w: 0.17, h: 0.032, color: '#2ef5a8', glow: '#16c79a' },
      { x: 0.81, y: 0.43, w: 0.17, h: 0.032, color: '#b54cff', glow: '#9d4edd' },
      // Upper crown platform
      { x: 0.5, y: 0.22, w: 0.26, h: 0.032, color: '#6c63ff', glow: '#4cc9f0', unstable: false },
      // Unstable stained-glass floor tiles (collapse exactly 2.0s after stepped on)
      { x: 0.36, y: 0.56, w: 0.11, h: 0.03, color: '#ff7a59', glow: '#ff2a55', unstable: true, triggered: false, collapseTimer: 2.0, collapsed: false, respawnTimer: 0 },
      { x: 0.64, y: 0.56, w: 0.11, h: 0.03, color: '#ff7a59', glow: '#ff2a55', unstable: true, triggered: false, collapseTimer: 2.0, collapsed: false, respawnTimer: 0 },
    ];

    // Symmetry-shard mechanisms arranged in mirrored radial pairs
    this.shards = [];
    const pairs = 4;
    for (let i = 0; i < pairs; i++) {
      const baseAngle = (i / pairs) * Math.PI * 2;
      const color = STAINED_GLASS_PALETTE[(i * 2) % STAINED_GLASS_PALETTE.length];
      this.shards.push({
        baseAngle,
        orbitRadius: 0.31 + (i % 2) * 0.06,
        speed: i % 2 === 0 ? 0.32 : -0.26,
        size: 16,
        color,
        pairId: i,
        side: 1,
        cooldown: 0,
      });
      this.shards.push({
        baseAngle: -baseAngle,
        orbitRadius: 0.31 + (i % 2) * 0.06,
        speed: i % 2 === 0 ? -0.32 : 0.26,
        size: 16,
        color,
        pairId: i,
        side: -1,
        cooldown: 0,
      });
    }

    // Symmetry-shard tachometer control nodes connected to the flywheel
    this.controlNodes = [
      { id: 0, label: 'N1', angle: -Math.PI * 0.78, dist: 0.27, color: '#22e6ff', level: 1, active: true, pulse: 0 },
      { id: 1, label: 'N2', angle: -Math.PI * 0.22, dist: 0.27, color: '#ff3cac', level: 1, active: true, pulse: 0 },
      { id: 2, label: 'N3', angle: Math.PI * 0.78, dist: 0.27, color: '#2ef5a8', level: 0, active: false, pulse: 0 },
      { id: 3, label: 'N4', angle: Math.PI * 0.22, dist: 0.27, color: '#ffbe3b', level: 0, active: false, pulse: 0 },
    ];
    this.selectedNodeIndex = 0;
  }

  activateControlNode(index) {
    const node = this.controlNodes[index];
    if (!node) return;
    this.selectedNodeIndex = index;

    // Cycle tuning level 0 -> 1 -> 2 -> 3 -> 0
    node.level = (node.level + 1) % 4;
    node.active = node.level > 0;
    node.pulse = 1;

    const minDim = Math.min(this.width, this.height);
    const cx = this.width / 2;
    const cy = this.height / 2;
    const nx = cx + Math.cos(node.angle) * (minDim * node.dist);
    const ny = cy + Math.sin(node.angle) * (minDim * node.dist);

    this.spawnBurst(nx, ny, node.color, node.active ? 10 : 6);
    this.screenShake = 4;
    this.sound.unlock();
    this.sound.playNode(node.level);
  }

  bindUI() {
    this.ui.btnPlay?.addEventListener('click', () => this.setScreen('playing'));
    this.ui.btnHowto?.addEventListener('click', () => this.setScreen('howto'));
    this.ui.btnScores?.addEventListener('click', () => this.setScreen('scores'));
    this.ui.btnSettings?.addEventListener('click', () => this.setScreen('settings'));
    this.ui.btnMenuBack?.addEventListener('click', () => this.setScreen('menu'));

    document.querySelectorAll('[data-back="menu"]').forEach((btn) => {
      btn.addEventListener('click', () => this.setScreen('menu'));
    });

    this.ui.btnContinue?.addEventListener('click', () => {
      this.level = 2;
      this.playTime = 0;
      this.level1SafeTimer = 0;
      this.level1OverloadTimer = 0;
      this.axisMisaligned = false;
      this.axisTimer = 0;
      this.level1CompleteBanner = 3.2;
      this.setScreen('playing');
    });

    this.ui.btnReplayL1?.addEventListener('click', () => this.restartLevel1());
    this.ui.btnRestartL1?.addEventListener('click', () => this.restartLevel1());
    this.ui.btnPause?.addEventListener('click', () => this.setScreen('paused'));
    this.ui.btnResume?.addEventListener('click', () => this.setScreen('playing'));
    this.ui.btnPauseRestart?.addEventListener('click', () => this.restartLevel1());

    const toggleSound = () => {
      this.soundEnabled = !this.soundEnabled;
      this.sound.enabled = this.soundEnabled;
      if (this.soundEnabled) {
        this.sound.unlock();
        this.sound.startMusic();
      }
      if (this.ui.btnToggleSound) {
        this.ui.btnToggleSound.textContent = this.soundEnabled ? 'ON' : 'OFF';
        this.ui.btnToggleSound.classList.toggle('on', this.soundEnabled);
      }
      if (this.ui.btnSoundHud) {
        this.ui.btnSoundHud.textContent = `Sound: ${this.soundEnabled ? 'On' : 'Off'}`;
      }
    };

    this.ui.btnToggleSound?.addEventListener('click', toggleSound);
    this.ui.btnSoundHud?.addEventListener('click', toggleSound);

    this.ui.btnToggleGlow?.addEventListener('click', () => {
      this.highGlow = !this.highGlow;
      this.ui.btnToggleGlow.textContent = this.highGlow ? 'HIGH' : 'SOFT';
      this.ui.btnToggleGlow.classList.toggle('on', this.highGlow);
    });
  }

  restartLevel1() {
    this.level = 1;
    this.score = 0;
    this.shardsCollected = 0;
    this.playTime = 0;
    this.level1SafeTimer = 0;
    this.level1OverloadTimer = 0;
    this.level1CompleteBanner = 0;
    this.axisMisaligned = false;
    this.axisTimer = 0;
    this.axisAngle = 0;
    this.screenShake = 0;
    this.warningBeepTimer = 0;
    this.bursts = [];
    this.flywheel.angle = 0;
    this.flywheel.angularVelocity = 0.55;
    this.flywheel.rpm = 43;
    this.flywheel.redlineWarning = false;
    this.initEnvironment();
    this.initPlayer();
    this.setScreen('playing');
  }

  setScreen(nextState) {
    this.state = nextState;

    if (nextState === 'playing') {
      this.sound.unlock();
      this.sound.startMusic();
    } else if (nextState === 'menu') {
      this.sound.stopMusic();
    }

    this.ui.mainMenu?.classList.toggle('active', nextState === 'menu');
    this.ui.panelHowto?.classList.toggle('active', nextState === 'howto');
    this.ui.panelScores?.classList.toggle('active', nextState === 'scores');
    this.ui.panelSettings?.classList.toggle('active', nextState === 'settings');
    this.ui.panelLevelComplete?.classList.toggle('active', nextState === 'levelComplete');
    this.ui.panelLevelFailed?.classList.toggle('active', nextState === 'levelFailed');
    this.ui.panelPause?.classList.toggle('active', nextState === 'paused');
    this.ui.gameHud?.classList.toggle('hidden', nextState !== 'playing');
    this.ui.levelGuide?.classList.toggle('hidden', nextState !== 'playing' || this.level > 1);
  }

  initParticles() {
    this.particles = [];
    this.platforms = [];
    this.shards = [];
    this.controlNodes = [];
    this.selectedNodeIndex = 0;
    this.flywheel = {
      angle: 0,
      angularVelocity: 0.75,
      rpm: 0,
      redlineWarning: false,
    };
    this.auxFlywheels = [
      { xOffset: -0.22, yOffset: 0.0, scale: 0.52, angle: 0, angularVelocity: 0, rpm: 0, color: '#22e6ff', direction: -1, gearRatio: 1.25, label: 'AUX-L' },
      { xOffset: 0.22, yOffset: 0.0, scale: 0.52, angle: 0, angularVelocity: 0, rpm: 0, color: '#ff3cac', direction: 1, gearRatio: 0.85, label: 'AUX-R' },
    ];
    this.keys = {
      left: false,
      right: false,
      up: false,
      down: false,
    };
    this.player = null;
    for (let i = 0; i < CONFIG.particleCount; i++) {
      this.particles.push({
        angle: Math.random() * Math.PI * 2,
        distance: 0.12 + Math.random() * 0.46,
        speed: (0.04 + Math.random() * 0.12) * (Math.random() < 0.5 ? 1 : -1),
        size: 1.5 + Math.random() * 3.5,
        color: STAINED_GLASS_PALETTE[i % STAINED_GLASS_PALETTE.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  handleResize() {
    const wrapper = this.canvas.closest('#game-wrapper');
    const rect = wrapper
      ? wrapper.getBoundingClientRect()
      : { width: window.innerWidth, height: window.innerHeight };

    const availableWidth = Math.max(320, rect.width - 32);
    const availableHeight = Math.max(240, rect.height - 32);
    const targetAspect = CONFIG.baseWidth / CONFIG.baseHeight;

    let displayWidth = availableWidth;
    let displayHeight = displayWidth / targetAspect;

    if (displayHeight > availableHeight) {
      displayHeight = availableHeight;
      displayWidth = displayHeight * targetAspect;
    }

    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.round(displayWidth);
    this.height = Math.round(displayHeight);

    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);

    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  update(dt) {
    this.elapsedTime += dt;

    for (const p of this.particles) {
      p.angle += p.speed * dt;
    }

    // Smoothly animate flywheel & RPM driven by active tachometer control nodes
    let totalNodePower = 0;
    for (const node of this.controlNodes) {
      totalNodePower += node.level;
      if (node.pulse > 0) node.pulse = Math.max(0, node.pulse - dt * 2.2);
    }

    // Continuous harmonic fluctuation + node power, governed below redline limit
    // Level 2 increases difficulty gradually with pressure ramp (capped for fairness)
    const isLevel2 = this.level >= 2;
    const pressure = isLevel2 ? Math.min(1.0, Math.max(0, (this.playTime - 10) / 60)) : 0;
    const freqScale = isLevel2 ? 1.55 + pressure * 0.45 : 1.0;
    const ampScale = isLevel2 ? 1.45 + pressure * 0.25 : 1.0;
    const baseSpeed = isLevel2 ? 0.58 + pressure * 0.18 : 0.4;

    const wave =
      (Math.sin(this.elapsedTime * 1.1 * freqScale) * 0.22 +
        Math.cos(this.elapsedTime * 0.45 * freqScale) * 0.14) *
      ampScale;
    const rawTargetVel = baseSpeed + totalNodePower * (isLevel2 ? 0.2 : 0.16) + wave;
    const maxSafeVel = (CONFIG.safeMaxRpm - 20) / 42;
    const clampedTargetVel = Math.max(0.25, Math.min(maxSafeVel, rawTargetVel));

    this.flywheel.angularVelocity += (clampedTargetVel - this.flywheel.angularVelocity) * Math.min(1, dt * 3.5);
    this.flywheel.angle += this.flywheel.angularVelocity * dt;
    this.flywheel.rpm = Math.min(CONFIG.safeMaxRpm, Math.max(12, Math.round(20 + this.flywheel.angularVelocity * 42)));
    this.flywheel.redlineWarning = this.flywheel.rpm >= CONFIG.redlineRpm * 0.85;

    // Level 1 uses 2 manageable flywheels (central + left aux); Level 2+ unlocks all 3
    const activeAuxCount = this.level === 1 ? 1 : this.auxFlywheels.length;

    // Synchronized gear-ratio propagation from central master flywheel to active aux flywheels
    for (let i = 0; i < this.auxFlywheels.length; i++) {
      const aux = this.auxFlywheels[i];
      if (i >= activeAuxCount) {
        aux.rpm = 0;
        continue;
      }
      const coupledVel = this.flywheel.angularVelocity * aux.gearRatio;
      const maxAuxVel = (CONFIG.safeMaxRpm - 18) / 40;
      aux.angularVelocity = Math.min(maxAuxVel, coupledVel);
      aux.angle = this.flywheel.angle * aux.gearRatio * aux.direction;
      aux.rpm = Math.min(CONFIG.safeMaxRpm, Math.max(8, Math.round(aux.angularVelocity * 42 + 20)));
    }

    // Rotate symmetry-shard mechanisms
    for (const shard of this.shards) {
      shard.baseAngle += shard.speed * dt;
    }

    if (this.state === 'playing' && this.player) {
      this.playTime += dt;
      this.updatePlayer(dt);
      this.updateLevelObjective(dt);
      this.updateHud();
    } else {
      this.ui.instabilityVignette?.classList.remove('active');
    }
  }

  triggerGameOver(reasonText) {
    if (this.ui.lfTitle) this.ui.lfTitle.textContent = 'Game Over!';
    if (this.ui.lfReason) this.ui.lfReason.textContent = reasonText;
    this.setScreen('levelFailed');
  }

  updateLevelObjective(dt) {
    if (this.level1CompleteBanner > 0) {
      this.level1CompleteBanner = Math.max(0, this.level1CompleteBanner - dt);
    }

    // Lose condition 1: Timer expired
    if (this.playTime >= CONFIG.levelTimeLimit) {
      this.triggerGameOver('Time expired! Stabilize all flywheels before the timer runs out.');
      return;
    }

    // Lose condition 2: Player fell into the void below the arena
    if (this.player && this.player.y >= 1.05) {
      this.triggerGameOver('You fell out of the Rose Window Arena!');
      return;
    }

    const activeAuxCount = this.level === 1 ? 1 : this.auxFlywheels.length;
    const unstable =
      this.flywheel.redlineWarning ||
      this.auxFlywheels.some((a, i) => i < activeAuxCount && a.rpm >= CONFIG.redlineRpm * 0.85);

    if (unstable) {
      this.warningBeepTimer -= dt;
      if (this.warningBeepTimer <= 0) {
        this.warningBeepTimer = 0.65;
        this.sound.playWarning();
      }
      this.level1SafeTimer = Math.max(0, this.level1SafeTimer - dt * 1.5);
      this.level1OverloadTimer += dt;
      // Lose condition 3: Flywheel overheated
      if (this.level1OverloadTimer >= CONFIG.level1MaxOverload) {
        this.triggerGameOver('A flywheel overheated past the redline limit!');
        return;
      }
    } else {
      this.level1OverloadTimer = Math.max(0, this.level1OverloadTimer - dt * 0.8);
      const goal = this.level === 1 ? CONFIG.level1HoldDuration : CONFIG.level2HoldDuration;
      this.level1SafeTimer = Math.min(goal, this.level1SafeTimer + dt);
    }

    if (this.level !== 1) {
      // Periodically trigger misaligned symmetry axes in Level 2+, gradually faster with pressure
      const pressure = Math.min(1.0, Math.max(0, (this.playTime - 10) / 60));
      const calmInterval = 8.5 - pressure * 2.5;
      this.axisTimer += dt;
      if (!this.axisMisaligned && this.axisTimer >= calmInterval) {
        this.axisMisaligned = true;
        this.axisTimer = 0;
        this.axisAngle = (Math.random() < 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.25);
        this.spawnBurst(this.width / 2, this.height / 2, '#ff3cac', 14);
      } else if (this.axisMisaligned && this.axisTimer >= 6.0) {
        this.axisMisaligned = false;
        this.axisTimer = 0;
        this.axisAngle = 0;
      }

      // Victory condition for Level 2!
      if (this.level1SafeTimer >= CONFIG.level2HoldDuration) {
        const stabilityBonus = 1000;
        const shardsBonus = this.shardsCollected * 100;
        const timeBonus = Math.max(0, Math.round((CONFIG.levelTimeLimit - this.playTime) * 10));
        this.score += stabilityBonus + timeBonus;

        if (this.ui.lcTitle) this.ui.lcTitle.textContent = 'Victory! Arena Stabilized';
        if (this.ui.lcSubtitle) this.ui.lcSubtitle.textContent = 'All 3 connected flywheels stayed safely below the redline!';
        if (this.ui.lcStability) this.ui.lcStability.textContent = `+${stabilityBonus}`;
        if (this.ui.lcShards) this.ui.lcShards.textContent = `+${shardsBonus}`;
        if (this.ui.lcTime) this.ui.lcTime.textContent = `+${timeBonus}`;
        if (this.ui.lcTotal) this.ui.lcTotal.textContent = `${this.score}`;

        this.spawnBurst(this.width / 2, this.height / 2, '#2ef5a8', 28);
        this.spawnBurst(this.width / 2, this.height / 2, '#ffbe3b', 22);
        this.setScreen('levelComplete');
      }
      return;
    }

    // Complete Level 1 when all flywheels remain below redline for the required duration
    if (this.level1SafeTimer >= CONFIG.level1HoldDuration) {
      const stabilityBonus = 500;
      const shardsBonus = this.shardsCollected * 100;
      const timeBonus = Math.max(0, Math.round(300 - this.playTime * 5));
      this.score += stabilityBonus + timeBonus;

      if (this.ui.lcTitle) this.ui.lcTitle.textContent = 'Level 1 Complete!';
      if (this.ui.lcSubtitle) this.ui.lcSubtitle.textContent = 'All flywheels stayed safely below the redline.';
      if (this.ui.lcStability) this.ui.lcStability.textContent = `+${stabilityBonus}`;
      if (this.ui.lcShards) this.ui.lcShards.textContent = `+${shardsBonus}`;
      if (this.ui.lcTime) this.ui.lcTime.textContent = `+${timeBonus}`;
      if (this.ui.lcTotal) this.ui.lcTotal.textContent = `${this.score}`;

      this.spawnBurst(this.width / 2, this.height / 2, '#2ef5a8', 24);
      this.spawnBurst(this.width / 2, this.height / 2, '#ffbe3b', 18);
      this.setScreen('levelComplete');
    }
  }

  updateHud() {
    if (this.ui.hudScore) this.ui.hudScore.textContent = `${this.score}`;
    if (this.ui.hudLevel) this.ui.hudLevel.textContent = `${this.level}`;
    if (this.ui.hudTimer) {
      const totalSec = Math.floor(this.playTime);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      this.ui.hudTimer.textContent = `${mins}:${secs}`;
    }
    if (this.ui.hudRpm) {
      this.ui.hudRpm.textContent = `${this.flywheel.rpm} / ${CONFIG.redlineRpm}`;
    }

    const unstable =
      this.flywheel.redlineWarning ||
      this.auxFlywheels.some((a) => a.rpm >= CONFIG.redlineRpm * 0.85);

    if (this.ui.hudRedline) {
      this.ui.hudRedline.textContent = unstable ? 'REDLINE!' : 'STABLE';
      this.ui.hudRedline.classList.toggle('warning', unstable);
      this.ui.hudRedline.classList.toggle('safe', !unstable);
    }
    this.ui.instabilityVignette?.classList.toggle('active', unstable);

    // Guided Level 1 starter hint & stability objective progress
    if (this.ui.levelGuide && this.ui.guideText) {
      if (this.level === 1) {
        this.ui.levelGuide.classList.remove('hidden');
        const holdSec = this.level1SafeTimer.toFixed(1);
        const goalSec = CONFIG.level1HoldDuration.toFixed(0);
        if (unstable) {
          this.ui.guideText.innerHTML =
            `<strong>Redline warning!</strong> Click a node or press <strong>Space</strong> to lower speed and stabilize (${holdSec}s / ${goalSec}s).`;
        } else {
          this.ui.guideText.innerHTML =
            `Keep all flywheels below redline! Safe hold: <strong>${holdSec}s / ${goalSec}s</strong> — adjust nodes to explore speeds.`;
        }
      } else if (this.level1CompleteBanner > 0) {
        this.ui.levelGuide.classList.remove('hidden');
        this.ui.guideText.innerHTML =
          `<strong>LEVEL 1 COMPLETE! +500 Score</strong> — Level 2 unlocked: all 3 connected flywheels active!`;
      } else {
        this.ui.levelGuide.classList.add('hidden');
      }
    }
  }

  spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 60 + Math.random() * 140;
      this.bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2.5 + Math.random() * 3.5,
        color,
      });
    }
  }

  updatePlayer(dt) {
    const p = this.player;
    const prevY = p.y;
    const minDim = Math.min(this.width, this.height);
    const cx = this.width / 2;
    const cy = this.height / 2;

    // Horizontal movement with smooth acceleration & ground/air friction
    // Misaligned symmetry axis inverts left/right direction in Level 2+
    const friction = p.onGround ? PHYSICS.groundFriction : PHYSICS.airFriction;
    let moveDir = 0;
    if (this.keys.left) moveDir -= 1;
    if (this.keys.right) moveDir += 1;
    if (this.axisMisaligned) moveDir *= -1;

    if (moveDir !== 0) {
      p.vx += moveDir * PHYSICS.moveAccel * dt;
      p.facing = moveDir;
    } else {
      p.vx -= p.vx * Math.min(1, friction * dt);
      if (Math.abs(p.vx) < 0.005) p.vx = 0;
    }

    p.vx = Math.max(-PHYSICS.maxSpeed, Math.min(PHYSICS.maxSpeed, p.vx));

    // Drop through one-way platforms with S / Down
    if (this.keys.down && p.onGround && p.y < PHYSICS.boundBottom - 0.02) {
      p.dropTimer = 0.18;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.vy = Math.max(p.vy, 0.16);
    }
    if (p.dropTimer > 0) p.dropTimer = Math.max(0, p.dropTimer - dt);
    if (p.flywheelBoostCooldown > 0) p.flywheelBoostCooldown = Math.max(0, p.flywheelBoostCooldown - dt);

    // Coyote time & jump impulse
    if (p.onGround) {
      p.coyoteTimer = PHYSICS.coyoteTime;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.keys.up && p.coyoteTimer > 0) {
      p.vy = PHYSICS.jumpImpulse;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.28;
      this.sound.unlock();
      this.sound.playJump();
    }

    // Gravity with terminal velocity clamp
    p.vy += PHYSICS.gravity * dt;
    if (this.keys.down && !p.onGround) {
      p.vy += PHYSICS.gravity * 0.65 * dt;
    }
    p.vy = Math.min(PHYSICS.maxFallSpeed, p.vy);

    // Apply velocity
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Horizontal & top arena boundaries
    if (p.x < PHYSICS.boundLeft) {
      p.x = PHYSICS.boundLeft;
      p.vx = 0;
    } else if (p.x > PHYSICS.boundRight) {
      p.x = PHYSICS.boundRight;
      p.vx = 0;
    }
    if (p.y < PHYSICS.boundTop) {
      p.y = PHYSICS.boundTop;
      if (p.vy < 0) p.vy = 0;
    }

    // Platform collision (swept one-way from above)
    const wasOnGround = p.onGround;
    p.onGround = false;
    if (p.vy >= 0 && p.dropTimer <= 0) {
      for (const plat of this.platforms) {
        if (plat.collapsed) continue;
        const halfW = plat.w / 2;
        const topY = plat.y - plat.h / 2;
        const withinX = p.x >= plat.x - halfW - 0.012 && p.x <= plat.x + halfW + 0.012;
        if (withinX && prevY <= topY + 0.02 && p.y >= topY) {
          p.y = topY;
          p.vy = 0;
          p.onGround = true;
          if (plat.unstable && !plat.triggered) {
            plat.triggered = true;
            plat.collapseTimer = 2.0; // Exact 2-second collapse countdown
          }
          break;
        }
      }
    }

    // Update unstable floor tiles (2s countdown -> collapse -> respawn)
    for (const plat of this.platforms) {
      if (!plat.unstable) continue;
      if (plat.collapsed) {
        plat.respawnTimer -= dt;
        if (plat.respawnTimer <= 0) {
          plat.collapsed = false;
          plat.triggered = false;
          plat.collapseTimer = 2.0;
        }
      } else if (plat.triggered) {
        plat.collapseTimer -= dt;
        if (plat.collapseTimer <= 0) {
          plat.collapsed = true;
          plat.respawnTimer = 4.5;
          this.spawnBurst(plat.x * this.width, plat.y * this.height, '#ff7a59', 16);
        }
      }
    }

    // Bottom arena floor boundary
    if (p.y >= PHYSICS.boundBottom) {
      p.y = PHYSICS.boundBottom;
      p.vy = 0;
      p.onGround = true;
    }

    // Player pixel center for object interactions
    const playerRadiusPx = Math.max(12, minDim * p.radius);
    const playerCx = p.x * this.width;
    const playerCy = p.y * this.height - playerRadiusPx;

    // Interact with orbiting symmetry-shards
    for (const shard of this.shards) {
      if (shard.cooldown > 0) {
        shard.cooldown = Math.max(0, shard.cooldown - dt);
        continue;
      }
      const sr = minDim * shard.orbitRadius;
      const sx = cx + Math.cos(shard.baseAngle) * sr;
      const sy = cy + Math.sin(shard.baseAngle) * sr;
      const dist = Math.hypot(playerCx - sx, playerCy - sy);

      if (dist < playerRadiusPx + shard.size * 1.15) {
        shard.cooldown = 3.0;
        this.shardsCollected += 1;
        this.score += 100 * this.level;
        this.level = 1 + Math.floor(this.shardsCollected / 5);
        this.flywheel.angularVelocity = Math.min(2.6, this.flywheel.angularVelocity + 0.45);
        this.spawnBurst(sx, sy, shard.color, 14);
        this.screenShake = 5;
        this.sound.playShard();
      }
    }

    // Interact with central flywheel core for an upward boost
    const wheelCoreR = minDim * 0.46 * 0.14;
    const distToCore = Math.hypot(playerCx - cx, playerCy - cy);
    if (distToCore < wheelCoreR + playerRadiusPx * 0.8 && p.flywheelBoostCooldown <= 0) {
      p.vy = PHYSICS.flywheelBoost;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.flywheelBoostCooldown = 0.65;
      p.squashX = 0.72;
      p.squashY = 1.34;
      this.flywheel.angularVelocity = Math.min(3.0, this.flywheel.angularVelocity + 0.6);
      this.spawnBurst(cx, cy, '#ffbe3b', 16);
    }

    // Update burst particles & decay micro screen-shake
    if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - dt * 22);
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 0.94;
      b.vy *= 0.94;
      b.life -= dt;
      if (b.life <= 0) this.bursts.splice(i, 1);
    }

    // Landing squash-and-stretch feedback
    if (!wasOnGround && p.onGround) {
      p.squashX = 1.26;
      p.squashY = 0.78;
    }
    p.squashX += (1 - p.squashX) * Math.min(1, 14 * dt);
    p.squashY += (1 - p.squashY) * Math.min(1, 14 * dt);

    // Animation phase
    const speedRatio = Math.min(1, Math.abs(p.vx) / PHYSICS.maxSpeed);
    p.animTime += dt * (p.onGround ? 3 + speedRatio * 10 : 5);

    // Motion trail
    p.trail.unshift({ x: p.x, y: p.y });
    if (p.trail.length > 10) p.trail.pop();
  }

  drawStainedGlassRose(cx, cy, maxRadius) {
    const ctx = this.ctx;
    const t = this.elapsedTime;
    const rings = [
      { inner: 0.08, outer: 0.24, segments: 12, speed: 0.08, alpha: 0.52 },
      { inner: 0.24, outer: 0.44, segments: 16, speed: -0.055, alpha: 0.42 },
      { inner: 0.44, outer: 0.68, segments: 20, speed: 0.035, alpha: 0.34 },
      { inner: 0.68, outer: 0.98, segments: 24, speed: -0.02, alpha: 0.25 },
    ];

    ctx.save();
    ctx.translate(cx, cy);

    for (let r = 0; r < rings.length; r++) {
      const ring = rings[r];
      const innerR = maxRadius * ring.inner;
      const outerR = maxRadius * ring.outer;
      const step = (Math.PI * 2) / ring.segments;

      ctx.save();
      ctx.rotate(t * ring.speed);

      for (let i = 0; i < ring.segments; i++) {
        const a0 = i * step;
        const a1 = (i + 1) * step;
        const aMid = (a0 + a1) * 0.5;
        const baseColor = STAINED_GLASS_PALETTE[(i + r * 2) % STAINED_GLASS_PALETTE.length];
        const shimmer = 0.8 + 0.2 * Math.sin(t * 1.8 + i * 0.9 + r);

        // Diamond-faceted stained-glass pane
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
        ctx.lineTo(Math.cos(aMid) * outerR, Math.sin(aMid) * outerR);
        ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
        ctx.closePath();

        ctx.fillStyle = baseColor;
        ctx.globalAlpha = ring.alpha * shimmer * (this.highGlow ? 1 : 0.72);
        ctx.fill();

        // Dark lead caming outline
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = '#070412';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Adjacent inverted glass shard
        const nextMid = aMid + step;
        ctx.beginPath();
        ctx.moveTo(Math.cos(aMid) * outerR, Math.sin(aMid) * outerR);
        ctx.lineTo(Math.cos(a1) * innerR, Math.sin(a1) * innerR);
        ctx.lineTo(Math.cos(nextMid) * outerR, Math.sin(nextMid) * outerR);
        ctx.closePath();

        ctx.fillStyle = STAINED_GLASS_PALETTE[(i + r * 2 + 3) % STAINED_GLASS_PALETTE.length];
        ctx.globalAlpha = ring.alpha * 0.62 * shimmer * (this.highGlow ? 1 : 0.7);
        ctx.fill();

        ctx.globalAlpha = 0.65;
        ctx.strokeStyle = '#070412';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Luminous ring divider
      ctx.globalAlpha = this.highGlow ? 0.35 : 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  drawParticles(cx, cy, baseDim) {
    const ctx = this.ctx;
    ctx.save();
    for (const p of this.particles) {
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 2.4 + p.phase);
      const r = baseDim * p.distance;
      const x = cx + Math.cos(p.angle) * r;
      const y = cy + Math.sin(p.angle) * r * 0.78;

      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.8 + pulse * 0.4), 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = pulse * (this.highGlow ? 0.85 : 0.5);
      if (this.highGlow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 14;
      }
      ctx.fill();
    }
    ctx.restore();
  }

  drawDecorativeTracery(cx, cy, radius) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);

    // Outer circular stone-and-lead frame
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
    ctx.strokeStyle = '#070412';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Ornate Gothic petal arches around the perimeter
    const petals = 12;
    for (let i = 0; i < petals; i++) {
      const angle = (i / petals) * Math.PI * 2;
      ctx.save();
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.moveTo(radius * 0.58, 0);
      ctx.quadraticCurveTo(radius * 0.78, -radius * 0.14, radius * 0.92, 0);
      ctx.quadraticCurveTo(radius * 0.78, radius * 0.14, radius * 0.58, 0);
      ctx.closePath();

      const color = STAINED_GLASS_PALETTE[i % STAINED_GLASS_PALETTE.length];
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.14;
      ctx.fill();

      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#090616';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Thin luminous highlight inside each petal
      ctx.globalAlpha = this.highGlow ? 0.35 : 0.18;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.restore();
    }

    // Subtle vertical light shafts
    ctx.save();
    ctx.globalAlpha = this.highGlow ? 0.08 : 0.04;
    const beamGrad = ctx.createLinearGradient(0, -radius, 0, radius);
    beamGrad.addColorStop(0, '#22e6ff');
    beamGrad.addColorStop(0.5, '#ffbe3b');
    beamGrad.addColorStop(1, '#ff3cac');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(-radius * 0.12, -radius, radius * 0.24, radius * 2);
    ctx.restore();

    ctx.restore();
  }

  drawFlywheel(cx, cy, radius) {
    const ctx = this.ctx;
    const wheelR = radius * 0.34;
    const teeth = 16;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer tachometer ring glow
    ctx.beginPath();
    ctx.arc(0, 0, wheelR * 1.18, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Redline limit danger zone arc (top 15% of tachometer)
    const redlineStart = -Math.PI * 0.8 + 0.85 * Math.PI * 1.6;
    const redlineEnd = -Math.PI * 0.8 + Math.PI * 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, wheelR * 1.18, redlineStart, redlineEnd);
    ctx.strokeStyle = this.flywheel.redlineWarning ? '#ff2a55' : 'rgba(255, 42, 85, 0.55)';
    ctx.lineWidth = this.flywheel.redlineWarning ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    const rpmRatio = Math.min(1, this.flywheel.rpm / CONFIG.redlineRpm);
    const arcGrad = ctx.createLinearGradient(-wheelR, 0, wheelR, 0);
    arcGrad.addColorStop(0, '#22e6ff');
    arcGrad.addColorStop(0.5, '#ffbe3b');
    arcGrad.addColorStop(1, '#ff3cac');
    ctx.beginPath();
    ctx.arc(0, 0, wheelR * 1.18, -Math.PI * 0.8, -Math.PI * 0.8 + rpmRatio * Math.PI * 1.6);
    ctx.strokeStyle = this.flywheel.redlineWarning ? '#ff2a55' : arcGrad;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    if (this.highGlow) {
      ctx.shadowColor = this.flywheel.redlineWarning ? '#ff2a55' : '#ffbe3b';
      ctx.shadowBlur = this.flywheel.redlineWarning ? 22 : 16;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Rotating gear flywheel
    ctx.save();
    ctx.rotate(this.flywheel.angle);

    // Gear teeth
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = '#c89b3c';
      ctx.strokeStyle = '#090616';
      ctx.lineWidth = 1.8;
      ctx.fillRect(wheelR - 4, -6, 13, 12);
      ctx.strokeRect(wheelR - 4, -6, 13, 12);
      ctx.restore();
    }

    // Brass rim
    ctx.beginPath();
    ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 12, 34, 0.72)';
    ctx.fill();
    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Inner stained-glass spokes
    const spokes = 6;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(wheelR * 0.92, 0);
      ctx.strokeStyle = STAINED_GLASS_PALETTE[i % STAINED_GLASS_PALETTE.length];
      ctx.lineWidth = 4;
      if (this.highGlow) {
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 10;
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, wheelR * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = '#0d0920';
    ctx.fill();
    ctx.strokeStyle = '#22e6ff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // RPM readout inside hub
    ctx.fillStyle = this.flywheel.redlineWarning ? '#ff7b93' : '#f8f7ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${Math.max(11, Math.round(wheelR * 0.19))}px system-ui, sans-serif`;
    ctx.fillText(`${this.flywheel.rpm}`, 0, -3);
    ctx.fillStyle = 'rgba(200, 235, 255, 0.75)';
    ctx.font = `600 ${Math.max(8, Math.round(wheelR * 0.095))}px system-ui, sans-serif`;
    ctx.fillText(`/${CONFIG.redlineRpm} RPM`, 0, wheelR * 0.12);

    ctx.restore();
  }

  drawAuxFlywheels(cx, cy, minDim) {
    const ctx = this.ctx;
    const baseR = minDim * 0.46 * 0.17;

    // Cross-link mechanism arc between AUX-L and AUX-R in Level 2+
    if (this.level >= 2 && this.auxFlywheels.length >= 2) {
      const lx = cx + this.auxFlywheels[0].xOffset * this.width;
      const ly = cy + this.auxFlywheels[0].yOffset * this.height;
      const rx = cx + this.auxFlywheels[1].xOffset * this.width;
      const ry = cy + this.auxFlywheels[1].yOffset * this.height;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(cx, cy - minDim * 0.26, rx, ry);
      ctx.strokeStyle = 'rgba(255, 190, 59, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -this.flywheel.angle * 22;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const activeAuxCount = this.level === 1 ? 1 : this.auxFlywheels.length;
    for (let i = 0; i < activeAuxCount; i++) {
      const aux = this.auxFlywheels[i];
      const fx = cx + aux.xOffset * this.width;
      const fy = cy + aux.yOffset * this.height;
      const r = baseR;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(fx, fy);
      ctx.strokeStyle = aux.color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -this.flywheel.angle * 18 * aux.direction;
      ctx.stroke();
      ctx.setLineDash([]);

      // Traveling sync bead along the coupling shaft
      const syncT = (Math.abs(this.flywheel.angle * 0.25) % 1);
      const bx = cx + (fx - cx) * syncT;
      const by = cy + (fy - cy) * syncT;
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(aux.angle);

      // Mini gear teeth
      const teeth = 10;
      for (let i = 0; i < teeth; i++) {
        ctx.save();
        ctx.rotate((i / teeth) * Math.PI * 2);
        ctx.fillStyle = aux.color;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(r - 3, -3.5, 8, 7);
        ctx.restore();
      }

      // Rim
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 9, 28, 0.8)';
      ctx.fill();
      ctx.strokeStyle = aux.color;
      ctx.lineWidth = 3;
      if (this.highGlow) {
        ctx.shadowColor = aux.color;
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Cross spokes
      for (let s = 0; s < 4; s++) {
        ctx.save();
        ctx.rotate((s / 4) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(r * 0.9, 0);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // Rotation speed & gear ratio readout
      ctx.save();
      ctx.fillStyle = '#f8f7ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(9, Math.round(r * 0.34))}px system-ui, sans-serif`;
      ctx.fillText(`${aux.rpm}`, fx, fy - 2);
      ctx.fillStyle = 'rgba(220, 230, 255, 0.72)';
      ctx.font = `600 ${Math.max(7, Math.round(r * 0.19))}px system-ui, sans-serif`;
      ctx.fillText('RPM', fx, fy + r * 0.3);
      ctx.fillStyle = aux.color;
      ctx.font = `700 ${Math.max(8, Math.round(r * 0.22))}px system-ui, sans-serif`;
      const ratioSign = aux.direction > 0 ? '+' : '−';
      ctx.fillText(`${ratioSign}${aux.gearRatio.toFixed(2)}×`, fx, fy + r + 14);
      ctx.restore();
    }
  }

  drawSymmetryShards(cx, cy, minDim) {
    const ctx = this.ctx;
    ctx.save();

    // Connect mirrored shard pairs with luminous symmetry lines
    for (let i = 0; i < this.shards.length; i += 2) {
      const a = this.shards[i];
      const b = this.shards[i + 1];
      const ax = cx + Math.cos(a.baseAngle) * (minDim * a.orbitRadius);
      const ay = cy + Math.sin(a.baseAngle) * (minDim * a.orbitRadius);
      const bx = cx + Math.cos(b.baseAngle) * (minDim * b.orbitRadius);
      const by = cy + Math.sin(b.baseAngle) * (minDim * b.orbitRadius);

      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx, cy);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = this.highGlow ? 0.24 : 0.12;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Draw crystal shards (dimmed while on cooldown after interaction)
    for (const shard of this.shards) {
      if (shard.cooldown > 0) continue;
      const r = minDim * shard.orbitRadius;
      const sx = cx + Math.cos(shard.baseAngle) * r;
      const sy = cy + Math.sin(shard.baseAngle) * r;
      const pulse = 0.88 + 0.18 * Math.sin(this.elapsedTime * 3 + shard.pairId);
      const s = shard.size * pulse;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(shard.baseAngle + Math.PI / 2);

      // Diamond crystal shard
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.2);
      ctx.lineTo(s * 0.65, 0);
      ctx.lineTo(0, s * 1.2);
      ctx.lineTo(-s * 0.65, 0);
      ctx.closePath();

      ctx.globalAlpha = 0.88;
      ctx.fillStyle = shard.color;
      if (this.highGlow) {
        ctx.shadowColor = shard.color;
        ctx.shadowBlur = 18;
      }
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Inner facet highlight
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.65);
      ctx.lineTo(s * 0.28, 0);
      ctx.lineTo(0, s * 0.65);
      ctx.lineTo(-s * 0.28, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  drawPlatforms() {
    const ctx = this.ctx;
    ctx.save();

    for (const p of this.platforms) {
      if (p.collapsed) continue;
      const w = p.w * this.width;
      const h = p.h * this.height;
      let shakeX = 0;
      let shakeY = 0;
      if (p.unstable && p.triggered) {
        const urgency = 1 - Math.max(0, p.collapseTimer / 2.0);
        shakeX = (Math.random() - 0.5) * (3 + urgency * 7);
        shakeY = (Math.random() - 0.5) * (2 + urgency * 4);
      }
      const x = p.x * this.width - w / 2 + shakeX;
      const y = p.y * this.height - h / 2 + shakeY;
      const r = h * 0.45;

      // Glowing stained-glass platform body
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      const grad = ctx.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, p.unstable && p.triggered ? '#ff2a55' : p.color);
      grad.addColorStop(1, 'rgba(18, 10, 38, 0.92)');
      ctx.fillStyle = grad;
      if (this.highGlow) {
        ctx.shadowColor = p.unstable && p.triggered ? '#ff2a55' : p.glow;
        ctx.shadowBlur = p.unstable && p.triggered ? 24 : 18;
      }
      ctx.fill();

      // Dark lead frame border
      ctx.shadowBlur = 0;
      ctx.strokeStyle = p.unstable && p.triggered ? '#ffd166' : '#090616';
      ctx.lineWidth = p.unstable && p.triggered ? 2.5 : 3;
      ctx.stroke();

      // Inner bright bevel line
      ctx.beginPath();
      ctx.moveTo(x + r, y + 3);
      ctx.lineTo(x + w - r, y + 3);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Decorative vertical glass dividers inside platform
      const cells = 4;
      ctx.strokeStyle = 'rgba(9, 6, 22, 0.7)';
      ctx.lineWidth = 2;
      for (let i = 1; i < cells; i++) {
        const dx = x + (w / cells) * i;
        ctx.beginPath();
        ctx.moveTo(dx, y + 2);
        ctx.lineTo(dx, y + h - 2);
        ctx.stroke();
      }

      // Countdown warning bar across triggered unstable floor tile
      if (p.unstable && p.triggered) {
        const ratio = Math.max(0, p.collapseTimer / 2.0);
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(x + 4, y + h - 5, (w - 8) * ratio, 3);
      }
    }

    ctx.restore();
  }

  drawPlayer(minDim) {
    if (!this.player) return;
    const ctx = this.ctx;
    const p = this.player;
    const r = Math.max(12, minDim * p.radius);
    const px = p.x * this.width;
    const py = p.y * this.height;
    const bob = p.onGround ? Math.sin(p.animTime) * (Math.abs(p.vx) > 0.02 ? 3 : 1.5) : 0;

    ctx.save();

    // Glowing prism trail
    for (let i = 1; i < p.trail.length; i++) {
      const pt = p.trail[i];
      const alpha = (1 - i / p.trail.length) * (this.highGlow ? 0.35 : 0.18);
      ctx.beginPath();
      ctx.arc(pt.x * this.width, pt.y * this.height - r * 0.9, r * (0.55 - i * 0.035), 0, Math.PI * 2);
      ctx.fillStyle = STAINED_GLASS_PALETTE[i % STAINED_GLASS_PALETTE.length];
      ctx.globalAlpha = alpha;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ground contact shadow
    if (p.onGround) {
      ctx.beginPath();
      ctx.ellipse(px, py + 2, r * 0.95, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      ctx.fill();
    }

    ctx.translate(px, py + bob);
    ctx.scale(p.facing * p.squashX, p.squashY);

    // Flowing prism cape / scarf
    const sway = Math.sin(p.animTime * 1.4) * 5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 1.35);
    ctx.quadraticCurveTo(-r * 1.25, -r * 1.0 + sway, -r * 1.45, -r * 0.35 + sway * 1.4);
    ctx.lineTo(-r * 0.55, -r * 0.65);
    ctx.closePath();
    ctx.fillStyle = '#ff3cac';
    if (this.highGlow) {
      ctx.shadowColor = '#ff3cac';
      ctx.shadowBlur = 14;
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    // Stained-glass diamond torso
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.6);
    ctx.lineTo(r * 0.72, -r * 0.92);
    ctx.lineTo(0, -r * 0.15);
    ctx.lineTo(-r * 0.72, -r * 0.92);
    ctx.closePath();
    const bodyGrad = ctx.createLinearGradient(-r, -r * 1.6, r, -r * 0.15);
    bodyGrad.addColorStop(0, '#22e6ff');
    bodyGrad.addColorStop(0.5, '#ffbe3b');
    bodyGrad.addColorStop(1, '#ff3cac');
    ctx.fillStyle = bodyGrad;
    if (this.highGlow) {
      ctx.shadowColor = '#22e6ff';
      ctx.shadowBlur = 16;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#090616';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Head orb
    ctx.beginPath();
    ctx.arc(0, -r * 1.92, r * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#f8f7ff';
    if (this.highGlow) {
      ctx.shadowColor = '#22e6ff';
      ctx.shadowBlur = 14;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#090616';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glowing visor eye
    ctx.beginPath();
    ctx.roundRect(r * 0.04, -r * 2.04, r * 0.34, r * 0.2, 4);
    ctx.fillStyle = '#22e6ff';
    ctx.fill();

    // Animated legs
    const stride = p.onGround && Math.abs(p.vx) > 0.02 ? Math.sin(p.animTime * 1.2) * r * 0.45 : 0;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-r * 0.2, -r * 0.35);
    ctx.lineTo(-r * 0.22 - stride, -2);
    ctx.moveTo(r * 0.2, -r * 0.35);
    ctx.lineTo(r * 0.22 + stride, -2);
    ctx.stroke();

    ctx.restore();
  }

  drawBursts() {
    const ctx = this.ctx;
    ctx.save();
    for (const b of this.bursts) {
      const alpha = Math.max(0, b.life / b.maxLife);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.size * alpha, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.globalAlpha = alpha;
      if (this.highGlow) {
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 12;
      }
      ctx.fill();
    }
    ctx.restore();
  }

  drawControlNodes(cx, cy, minDim) {
    const ctx = this.ctx;
    const nodeR = Math.max(16, minDim * 0.032);

    ctx.save();
    for (let i = 0; i < this.controlNodes.length; i++) {
      const node = this.controlNodes[i];
      const nx = cx + Math.cos(node.angle) * (minDim * node.dist);
      const ny = cy + Math.sin(node.angle) * (minDim * node.dist);
      const isSelected = i === this.selectedNodeIndex;

      // Conduit line connecting control node to central flywheel
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(nx, ny);
      ctx.strokeStyle = node.active ? node.color : 'rgba(255, 255, 255, 0.2)';
      ctx.globalAlpha = node.active ? 0.55 + node.pulse * 0.45 : 0.3;
      ctx.lineWidth = node.active ? 2 + node.level * 1.1 : 1.6;
      if (this.highGlow && node.active) {
        ctx.shadowColor = node.color;
        ctx.shadowBlur = 12;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Traveling energy pulse along active conduit
      if (node.active) {
        const travel = (this.elapsedTime * (0.4 + node.level * 0.25) + i * 0.25) % 1;
        const px = nx + (cx - nx) * travel;
        const py = ny + (cy - ny) * travel;
        ctx.beginPath();
        ctx.arc(px, py, 3.5 + node.level * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.9;
        ctx.fill();
      }

      // Node outer selection halo
      ctx.globalAlpha = 1;
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR + 6 + Math.sin(this.elapsedTime * 5) * 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Node body
      ctx.beginPath();
      ctx.arc(nx, ny, nodeR + node.pulse * 5, 0, Math.PI * 2);
      ctx.fillStyle = node.active ? 'rgba(18, 12, 38, 0.9)' : 'rgba(12, 9, 24, 0.72)';
      if (this.highGlow && node.active) {
        ctx.shadowColor = node.color;
        ctx.shadowBlur = 18;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = node.active ? node.color : 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Tuning level arc (1..3 segments)
      for (let s = 0; s < node.level; s++) {
        const startA = -Math.PI / 2 + (s * Math.PI * 2) / 3 + 0.14;
        const endA = startA + (Math.PI * 2) / 3 - 0.28;
        ctx.beginPath();
        ctx.arc(nx, ny, nodeR - 4, startA, endA);
        ctx.strokeStyle = node.color;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Node label & level readout
      ctx.fillStyle = node.active ? '#f8f7ff' : 'rgba(220, 220, 245, 0.6)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(10, Math.round(nodeR * 0.56))}px system-ui, sans-serif`;
      ctx.fillText(node.label, nx, ny - 3);
      ctx.font = `600 ${Math.max(8, Math.round(nodeR * 0.4))}px system-ui, sans-serif`;
      ctx.fillText(`L${node.level}`, nx, ny + nodeR * 0.42);
    }
    ctx.restore();
  }

  drawSymmetryAxis(cx, cy, minDim) {
    if (!this.axisMisaligned) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.axisAngle);

    ctx.beginPath();
    ctx.moveTo(0, -minDim * 0.48);
    ctx.lineTo(0, minDim * 0.48);
    ctx.strokeStyle = '#ff3cac';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -this.elapsedTime * 36;
    if (this.highGlow) {
      ctx.shadowColor = '#ff3cac';
      ctx.shadowBlur = 18;
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ff7bc6';
    ctx.textAlign = 'center';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillText('AXIS MISALIGNED (L/R INVERTED)', 0, -minDim * 0.42);
    ctx.restore();
  }

  drawEnvironment(cx, cy, minDim) {
    this.drawDecorativeTracery(cx, cy, minDim * 0.46);
    this.drawSymmetryAxis(cx, cy, minDim);
    this.drawAuxFlywheels(cx, cy, minDim);
    this.drawControlNodes(cx, cy, minDim);
    this.drawSymmetryShards(cx, cy, minDim);
    this.drawFlywheel(cx, cy, minDim * 0.46);
    this.drawPlatforms();
    this.drawPlayer(minDim);
    this.drawBursts();
  }

  render() {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxDim = Math.max(this.width, this.height);
    const minDim = Math.min(this.width, this.height);

    // Base deep canvas fill
    ctx.fillStyle = CONFIG.backgroundColor;
    ctx.fillRect(0, 0, this.width, this.height);

    // Rotating stained-glass rose window background
    this.drawStainedGlassRose(cx, cy, maxDim * 0.62);

    // Soft central glow to blend glass panes into UI
    const centerGlow = ctx.createRadialGradient(cx, cy, minDim * 0.05, cx, cy, maxDim * 0.65);
    centerGlow.addColorStop(0, this.highGlow ? 'rgba(255, 60, 172, 0.22)' : 'rgba(139, 92, 246, 0.14)');
    centerGlow.addColorStop(0.45, 'rgba(12, 8, 28, 0.28)');
    centerGlow.addColorStop(1, 'rgba(6, 4, 16, 0.82)');
    ctx.fillStyle = centerGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Floating prism particles
    this.drawParticles(cx, cy, maxDim);

    // When Play is clicked, render the single-screen rose window environment
    if (this.state === 'playing') {
      ctx.save();
      if (this.screenShake > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * this.screenShake,
          (Math.random() - 0.5) * this.screenShake
        );
      }
      this.drawEnvironment(cx, cy, minDim);
      ctx.restore();
    }
  }

  loop(now) {
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;

    this.update(dt);
    this.render();

    this.rafId = requestAnimationFrame(this.loop);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const game = new Game('gameCanvas');
  game.init();
});
