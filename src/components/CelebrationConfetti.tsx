import React, { useEffect, useRef } from 'react';

interface CelebrationConfettiProps {
  active: boolean;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  shape: 'rect' | 'circle' | 'star' | 'ribbon';
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
}

const PALETTE = [
  '#FF4D6D',
  '#FF9F1C',
  '#FFD60A',
  '#2EC4B6',
  '#38BDF8',
  '#A855F7',
  '#84CC16',
  '#FB7185',
  '#FACC15',
  '#34D399',
];

const SHAPES: ReadonlyArray<ConfettiParticle['shape']> = ['rect', 'rect', 'ribbon', 'circle', 'star'];

function drawStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outerAngle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const innerAngle = outerAngle + Math.PI / 5;
    const ox = Math.cos(outerAngle) * r;
    const oy = Math.sin(outerAngle) * r;
    const ix = Math.cos(innerAngle) * (r * 0.45);
    const iy = Math.sin(innerAngle) * (r * 0.45);
    if (i === 0) ctx.moveTo(ox, oy);
    else ctx.lineTo(ox, oy);
    ctx.lineTo(ix, iy);
  }
  ctx.closePath();
  ctx.fill();
}

export const CelebrationConfetti: React.FC<CelebrationConfettiProps> = ({ active }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const particles: ConfettiParticle[] = [];

    const resize = () => {
      const parent = canvas.parentElement;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const spawnFireworkBurst = (originX: number, originY: number, count: number, power = 1) => {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (220 + Math.random() * 440) * power;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 90 * power,
          size: 7 + Math.random() * 7,
          aspect: 0.48 + Math.random() * 0.45,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 11,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 4 + Math.random() * 7,
          shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
          alpha: 1,
          decay: 0.14 + Math.random() * 0.14,
          gravity: 340 + Math.random() * 140,
          drag: 0.965,
        });
      }
    };

    const spawnCannon = (fromLeft: boolean, count: number) => {
      const originX = fromLeft ? width * 0.04 : width * 0.96;
      const originY = height * 0.92;
      for (let i = 0; i < count; i++) {
        const baseAngle = fromLeft ? -Math.PI * 0.34 : -Math.PI * 0.66;
        const spread = (Math.random() - 0.5) * 0.52;
        const speed = 560 + Math.random() * 480;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(baseAngle + spread) * speed,
          vy: Math.sin(baseAngle + spread) * speed,
          size: 8 + Math.random() * 7,
          aspect: 0.45 + Math.random() * 0.45,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 12,
          tilt: Math.random() * Math.PI * 2,
          vTilt: 5 + Math.random() * 7,
          shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
          alpha: 1,
          decay: 0.12 + Math.random() * 0.1,
          gravity: 420 + Math.random() * 140,
          drag: 0.975,
        });
      }
    };

    // Opening grand explosion: twin side cannons + twin upper firework bursts!
    spawnCannon(true, 62);
    spawnCannon(false, 62);
    spawnFireworkBurst(width * 0.28, height * 0.26, 48, 0.95);
    spawnFireworkBurst(width * 0.72, height * 0.24, 48, 0.95);

    let waveCount = 0;
    const waveTimer = window.setInterval(() => {
      waveCount += 1;
      if (waveCount === 1) {
        spawnFireworkBurst(width * 0.5, height * 0.22, 64, 1.1);
      } else if (waveCount <= 6) {
        const rx = width * (0.18 + Math.random() * 0.64);
        const ry = height * (0.16 + Math.random() * 0.3);
        spawnFireworkBurst(rx, ry, 42, 0.88);
        if (waveCount % 2 === 0) {
          spawnCannon(true, 28);
          spawnCannon(false, 28);
        }
      } else {
        // Gentle celebratory rain bursts
        spawnFireworkBurst(width * (0.2 + Math.random() * 0.6), height * 0.15, 22, 0.68);
      }
    }, 1150);

    let prev = performance.now();
    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prev) / 1000));
      prev = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const dragStep = Math.pow(p.drag, dt * 60);
        p.vx *= dragStep;
        p.vy = p.vy * dragStep + p.gravity * dt;
        p.x += p.vx * dt + Math.sin(p.tilt) * 28 * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.tilt += p.vTilt * dt;
        p.alpha -= p.decay * dt;

        if (p.alpha <= 0.02 || p.y > height + 40) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const scaleY = 0.35 + Math.abs(Math.cos(p.tilt)) * 0.65;
        ctx.scale(1, scaleY);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.46, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          drawStar(ctx, p.size * 0.62);
        } else if (p.shape === 'ribbon') {
          ctx.fillRect(-p.size * 0.85, -p.size * 0.22, p.size * 1.7, p.size * 0.44);
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * p.aspect * 0.5, p.size, p.size * p.aspect);
        }

        ctx.restore();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(waveTimer);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-40 h-full w-full"
    />
  );
};
