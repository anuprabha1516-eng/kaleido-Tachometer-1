/**
 * Kaleido Tachometer - 2D Game
 * Phase 1: Project Setup, HTML5 Canvas Initialization & Screen Configuration
 */

const CONFIG = {
  baseWidth: 1280,
  baseHeight: 720,
  backgroundColor: '#0b0b18',
};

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

    this.lastTime = 0;
    this.elapsedTime = 0;
    this.rafId = null;

    this.handleResize = this.handleResize.bind(this);
    this.loop = this.loop.bind(this);
  }

  init() {
    this.handleResize();
    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  handleResize() {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : {
      width: window.innerWidth,
      height: window.innerHeight,
    };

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
  }

  render() {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const radius = Math.min(this.width, this.height) * 0.28;

    // Clear game screen
    ctx.fillStyle = CONFIG.backgroundColor;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle radial backdrop glow
    const bgGlow = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, Math.max(this.width, this.height) * 0.6);
    bgGlow.addColorStop(0, 'rgba(110, 90, 255, 0.14)');
    bgGlow.addColorStop(0.5, 'rgba(30, 180, 220, 0.05)');
    bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = bgGlow;
    ctx.fillRect(0, 0, this.width, this.height);

    // Simple kaleidoscope ring placeholder to verify canvas rendering
    const segments = 12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.elapsedTime * 0.25);

    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const hue = (i * 30 + this.elapsedTime * 40) % 360;

      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(radius, 0, radius * 0.08, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, 85%, 62%, 0.75)`;
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Title & status overlay
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = '#f4f6ff';
    ctx.font = `700 ${Math.round(Math.min(this.width, this.height) * 0.055)}px system-ui, sans-serif`;
    ctx.fillText('KALEIDO TACHOMETER', cx, cy - 12);

    ctx.fillStyle = 'rgba(200, 210, 255, 0.72)';
    ctx.font = `400 ${Math.round(Math.min(this.width, this.height) * 0.025)}px system-ui, sans-serif`;
    ctx.fillText(`Phase 1 Ready • Canvas ${this.width}×${this.height}`, cx, cy + 28);
    ctx.restore();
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
