/**
 * Kaleido Tachometer - 2D Game
 * Phase 2: Colourful Main Menu, Stained-Glass Background, Glow Effects & Navigation
 */

const CONFIG = {
  baseWidth: 1280,
  baseHeight: 720,
  backgroundColor: '#090616',
  particleCount: 42,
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

    this.lastTime = 0;
    this.elapsedTime = 0;
    this.rafId = null;

    this.particles = [];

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
      btnToggleSound: document.getElementById('btn-toggle-sound'),
      btnToggleGlow: document.getElementById('btn-toggle-glow'),
    };

    this.handleResize = this.handleResize.bind(this);
    this.loop = this.loop.bind(this);
  }

  init() {
    this.handleResize();
    this.initParticles();
    this.bindUI();
    this.setScreen('menu');

    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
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

    const toggleSound = () => {
      this.soundEnabled = !this.soundEnabled;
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

  setScreen(nextState) {
    this.state = nextState;

    this.ui.mainMenu?.classList.toggle('active', nextState === 'menu');
    this.ui.panelHowto?.classList.toggle('active', nextState === 'howto');
    this.ui.panelScores?.classList.toggle('active', nextState === 'scores');
    this.ui.panelSettings?.classList.toggle('active', nextState === 'settings');
    this.ui.gameHud?.classList.toggle('hidden', nextState !== 'playing');
  }

  initParticles() {
    this.particles = [];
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

  drawPlayPreview(cx, cy, radius) {
    const ctx = this.ctx;
    const t = this.elapsedTime;
    const needleAngle = -Math.PI * 0.8 + Math.sin(t * 1.6) * Math.PI * 0.75;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer tachometer arc
    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 0.75, Math.PI * 2.25);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Glowing spectrum arc
    const arcGrad = ctx.createLinearGradient(-radius, 0, radius, 0);
    arcGrad.addColorStop(0, '#22e6ff');
    arcGrad.addColorStop(0.5, '#ffbe3b');
    arcGrad.addColorStop(1, '#ff3cac');

    ctx.beginPath();
    ctx.arc(0, 0, radius, Math.PI * 0.75, Math.PI * 1.75 + Math.sin(t * 1.6) * 0.45);
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    if (this.highGlow) {
      ctx.shadowColor = '#ff3cac';
      ctx.shadowBlur = 20;
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Animated tachometer needle
    ctx.save();
    ctx.rotate(needleAngle);
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(radius - 14, 0);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    if (this.highGlow) {
      ctx.shadowColor = '#22e6ff';
      ctx.shadowBlur = 16;
    }
    ctx.stroke();
    ctx.restore();

    // Center hub
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#0d0920';
    ctx.fill();
    ctx.strokeStyle = '#ffbe3b';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Caption
    ctx.fillStyle = '#f8f7ff';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(radius * 0.14)}px system-ui, sans-serif`;
    ctx.fillText('TACHOMETER ARENA', 0, radius * 0.56);

    ctx.restore();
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

    // When Play is clicked, show the tachometer preview arena
    if (this.state === 'playing') {
      this.drawPlayPreview(cx, cy, minDim * 0.34);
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
