import React, { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  alpha: number;
  shape: 'coin' | 'confetti';
  active: boolean;
}

const COLORS = ['#FDE047', '#F59E0B', '#F43F5E', '#10B981', '#38BDF8', '#E879F9', '#FFFFFF'];
const MAX_PARTICLES = 110;

interface ConfettiCanvasProps {
  burstKey: number;
  intensity: 'small' | 'big' | 'mega' | 'jackpot';
}

/**
 * Pooled Canvas2D celebration burst (coins & confetti).
 * Uses zero-GC object reuse and stops animating automatically once particles settle.
 */
export const ConfettiCanvas: React.FC<ConfettiCanvasProps> = ({ burstKey, intensity }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (particlesRef.current.length === 0) {
      particlesRef.current = Array.from({ length: MAX_PARTICLES }, () => ({
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        color: '#F59E0B',
        rotation: 0,
        vr: 0,
        alpha: 0,
        shape: 'confetti',
        active: false,
      }));
    }
  }, []);

  useEffect(() => {
    if (burstKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count =
      intensity === 'jackpot' ? MAX_PARTICLES : intensity === 'mega' ? 85 : intensity === 'big' ? 52 : 24;

    const originX = width / 2;
    const originY = height * 0.44;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particlesRef.current[i];
      if (i < count) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 3 + Math.random() * (intensity === 'jackpot' ? 11 : 7.5);
        p.x = originX + (Math.random() - 0.5) * 160;
        p.y = originY + (Math.random() - 0.5) * 60;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - (3.5 + Math.random() * 4.5);
        p.size = 5 + Math.random() * 8;
        p.color = COLORS[Math.floor(Math.random() * COLORS.length)];
        p.rotation = Math.random() * Math.PI * 2;
        p.vr = (Math.random() - 0.5) * 0.25;
        p.alpha = 1;
        p.shape = i % 3 === 0 ? 'coin' : 'confetti';
        p.active = true;
      } else {
        p.active = false;
      }
    }

    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 16.667, 2.2);
      last = now;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particlesRef.current) {
        if (!p.active) continue;
        p.vy += 0.24 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;
        p.alpha -= (intensity === 'jackpot' ? 0.0085 : 0.013) * dt;

        if (p.alpha <= 0.02 || p.y > height + 40) {
          p.active = false;
          continue;
        }
        alive++;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        if (p.shape === 'coin') {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.85, p.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [burstKey, intensity]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none"
    />
  );
};
