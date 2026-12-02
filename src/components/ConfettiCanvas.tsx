import { useEffect, useRef } from 'react';

interface ConfettiCanvasProps {
  triggerKey: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vr: number;
  life: number;
  maxLife: number;
  shape: 'rect' | 'circle';
}

const COLORS = ['#2563EB', '#EA580C', '#059669', '#D97706', '#E11D48', '#0D9488'];

export function ConfettiCanvas({ triggerKey }: ConfettiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (triggerKey === 0) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    const originX = rect.width * 0.5;
    const originY = rect.height * 0.44;

    const burst: Particle[] = [];
    for (let i = 0; i < 85; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4 + Math.random() * 10;
      burst.push({
        x: originX,
        y: originY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.5,
        size: 6 + Math.random() * 6,
        color: COLORS[i % COLORS.length],
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.25,
        life: 0,
        maxLife: 70 + Math.random() * 45,
        shape: i % 3 === 0 ? 'circle' : 'rect',
      });
    }

    particlesRef.current = [...particlesRef.current, ...burst];

    const animate = () => {
      const c = canvasRef.current;
      if (!c) return;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const currentRect = c.getBoundingClientRect();
      const currentDpr = window.devicePixelRatio || 1;
      if (c.width !== Math.round(currentRect.width * currentDpr) || c.height !== Math.round(currentRect.height * currentDpr)) {
        c.width = Math.round(currentRect.width * currentDpr);
        c.height = Math.round(currentRect.height * currentDpr);
      }

      ctx.save();
      ctx.scale(currentDpr, currentDpr);
      ctx.clearRect(0, 0, currentRect.width, currentRect.height);

      const nextParticles: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.28; // gravity
        p.vx *= 0.985; // air drag
        p.rotation += p.vr;
        p.life += 1;

        if (p.life < p.maxLife) {
          nextParticles.push(p);
          const alpha = Math.max(0, 1 - Math.pow(p.life / p.maxLife, 2));
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size * 0.5, -p.size * 0.28, p.size, p.size * 0.56);
          }
          ctx.restore();
        }
      }

      ctx.restore();
      particlesRef.current = nextParticles;

      if (nextParticles.length > 0) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        rafRef.current = null;
      }
    };

    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(animate);
    }
  }, [triggerKey]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}
