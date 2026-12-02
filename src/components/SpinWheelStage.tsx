import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { soundEngine } from '../utils/sound';

interface SpinWheelStageProps {
  pool: number[];
  isDrawing: boolean;
  activeTarget: { seat: number; triggerId: number } | null;
  highlightedWinner: number | null;
  onStartDraw: () => void;
  onAnimationComplete: (seat: number) => void;
}

const SLICE_PALETTE = [
  '#2563EB', // Cobalt Blue
  '#EA580C', // Energetic Coral
  '#059669', // Classroom Emerald
  '#D97706', // Warm Amber
  '#0D9488', // Deep Teal
  '#E11D48', // Crisp Crimson
  '#4F46E5', // Indigo
  '#0284C7', // Cerulean
];

function pickNonAdjacentColors(count: number): string[] {
  const colors: string[] = [];
  for (let i = 0; i < count; i++) {
    let color = SLICE_PALETTE[i % SLICE_PALETTE.length];
    if (i === count - 1 && count > 1 && color === colors[0]) {
      color = SLICE_PALETTE[(i + 1) % SLICE_PALETTE.length];
    }
    colors.push(color);
  }
  return colors;
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

export function SpinWheelStage({
  pool,
  isDrawing,
  activeTarget,
  highlightedWinner,
  onStartDraw,
  onAnimationComplete,
}: SpinWheelStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotationRef = useRef<number>(0);
  const flapperAngleRef = useRef<number>(0);
  const animRef = useRef<number | null>(null);
  const lastProcessedTriggerRef = useRef<number>(0);
  const [canvasSize, setCanvasSize] = useState<number>(580);

  // Measure container responsively for a larger classroom-visible wheel
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = () => {
      const width = el.clientWidth;
      const maxViewportBound =
        typeof window !== 'undefined' ? Math.max(480, Math.round(window.innerHeight * 0.72)) : 680;
      const size = Math.max(300, Math.min(width - 8, maxViewportBound, 680));
      setCanvasSize(size);
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const drawWheel = useCallback(
    (rotation: number, flapperAngle: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const targetPx = Math.round(canvasSize * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, canvasSize, canvasSize);

      const cx = canvasSize / 2;
      const cy = canvasSize / 2 + 10;
      const outerRadius = canvasSize / 2 - 26;
      const wheelRadius = outerRadius - 10;

      // Subtle drop shadow under outer bezel
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy + 4, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
      ctx.fill();
      ctx.restore();

      // Outer wooden/slate rim bezel
      ctx.beginPath();
      ctx.arc(cx, cy, outerRadius, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#334155';
      ctx.stroke();

      const n = pool.length;

      if (n === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, wheelRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.font = '600 18px "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('目前沒有可抽的座號', cx, cy - 12);
        ctx.font = '400 13px "Noto Sans TC", sans-serif';
        ctx.fillStyle = '#64748B';
        ctx.fillText('請調整範圍或重置已抽名單', cx, cy + 16);
        ctx.restore();
        return;
      }

      const sliceAngle = (Math.PI * 2) / n;
      const colors = pickNonAdjacentColors(n);

      // Draw wedges
      for (let i = 0; i < n; i++) {
        const startAngle = rotation + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;
        const seat = pool[i];
        const isWinner = highlightedWinner === seat && !isDrawing;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, wheelRadius, startAngle, endAngle);
        ctx.closePath();

        ctx.fillStyle = colors[i];
        ctx.fill();

        if (isWinner) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          ctx.fill();
          ctx.restore();
        }

        ctx.lineWidth = n > 40 ? 1 : 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Seat number label
        const midAngle = startAngle + sliceAngle / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(midAngle);

        const labelRadius = n > 32 ? wheelRadius * 0.78 : wheelRadius * 0.72;
        let fontSize = 26;
        if (n > 50) fontSize = 14;
        else if (n > 36) fontSize = 16;
        else if (n > 24) fontSize = 19;
        else if (n > 14) fontSize = 22;

        ctx.font = `700 ${fontSize}px "Outfit", "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Crisp dark outline behind white digits for maximum contrast on every hue
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
        ctx.strokeText(String(seat), labelRadius, 0);

        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(String(seat), labelRadius, 0);
        ctx.restore();
      }

      // Draw golden/brass rim pegs at every wedge boundary
      const pegRadius = n > 45 ? 2.2 : 3.5;
      const pegOrbit = outerRadius - 5;
      for (let i = 0; i < n; i++) {
        const angle = rotation + i * sliceAngle;
        const px = cx + Math.cos(angle) * pegOrbit;
        const py = cy + Math.sin(angle) * pegOrbit;

        ctx.beginPath();
        ctx.arc(px, py, pegRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#FBBF24';
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#92400E';
        ctx.stroke();
      }

      // Center hub ring
      const hubRadius = Math.max(30, wheelRadius * 0.19);
      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius + 5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#E2E8F0';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, hubRadius, 0, Math.PI * 2);
      ctx.fillStyle = isDrawing ? '#334155' : '#0F172A';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(hubRadius * 0.42)}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDrawing ? '轉動中' : '抽號', cx, cy + 1);

      // Top mechanical flapper pointer at 12 o'clock
      ctx.save();
      ctx.translate(cx, cy - outerRadius + 2);
      ctx.rotate(flapperAngle);

      // Shadow
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.lineTo(-13, -14);
      ctx.lineTo(13, -14);
      ctx.closePath();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fill();

      // Pointer body
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.lineTo(-12, -14);
      ctx.arc(0, -14, 12, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = '#EA580C';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      // Pivot pin
      ctx.beginPath();
      ctx.arc(0, -12, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FEF3C7';
      ctx.fill();

      ctx.restore();
      ctx.restore();
    },
    [canvasSize, highlightedWinner, isDrawing, pool]
  );

  // Redraw when idle state changes
  useEffect(() => {
    if (!isDrawing) {
      drawWheel(rotationRef.current, 0);
    }
  }, [drawWheel, isDrawing, pool, canvasSize, highlightedWinner]);

  // Trigger spin animation when activeTarget updates
  useEffect(() => {
    if (!activeTarget || activeTarget.triggerId === lastProcessedTriggerRef.current) return;
    lastProcessedTriggerRef.current = activeTarget.triggerId;

    const targetIndex = pool.indexOf(activeTarget.seat);
    if (targetIndex === -1 || pool.length === 0) {
      onAnimationComplete(activeTarget.seat);
      return;
    }

    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
    }

    const n = pool.length;
    const slice = (Math.PI * 2) / n;
    const reducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Slight safe random offset inside the wedge [-0.3, +0.3] so it never lands right on a border line
    const safeOffset = (Math.random() - 0.5) * 0.6;
    const desiredCenter = -Math.PI / 2 - (targetIndex + 0.5 + safeOffset) * slice;
    const twoPi = Math.PI * 2;
    const startRot = rotationRef.current;
    const startMod = ((startRot % twoPi) + twoPi) % twoPi;
    const targetMod = ((desiredCenter % twoPi) + twoPi) % twoPi;
    const deltaMod = (targetMod - startMod + twoPi) % twoPi;

    const extraSpins = reducedMotion ? 1 : 6 + Math.floor(Math.random() * 3);
    const totalDelta = extraSpins * twoPi + deltaMod;
    const duration = reducedMotion ? 250 : 4200;
    const startTime = performance.now();

    let lastPegIndex = Math.floor(((-Math.PI / 2 - startRot) % twoPi + twoPi) % twoPi / slice);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = easeOutQuint(t);
      const currentRot = startRot + totalDelta * eased;
      rotationRef.current = currentRot;

      // Detect peg crossing top pointer
      const pointerPhase = ((-Math.PI / 2 - currentRot) % twoPi + twoPi) % twoPi;
      const currentPegIndex = Math.floor(pointerPhase / slice) % n;

      if (currentPegIndex !== lastPegIndex && !reducedMotion) {
        lastPegIndex = currentPegIndex;
        flapperAngleRef.current = -0.36; // flick left as wheel spins clockwise
        const speedPitch = 1.15 - t * 0.3;
        soundEngine.playTick(speedPitch);
      } else {
        // Spring decay on flapper
        flapperAngleRef.current *= 0.8;
      }

      drawWheel(currentRot, flapperAngleRef.current);

      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        flapperAngleRef.current = 0;
        drawWheel(currentRot, 0);
        animRef.current = null;
        onAnimationComplete(activeTarget.seat);
      }
    };

    animRef.current = requestAnimationFrame(step);

    return () => {
      if (animRef.current) {
        cancelAnimationFrame(animRef.current);
      }
    };
  }, [activeTarget, drawWheel, onAnimationComplete, pool]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isDrawing || pool.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - (rect.height / 2 + 10);
    const dist = Math.hypot(x, y);
    if (dist <= rect.width * 0.45) {
      onStartDraw();
    }
  };

  return (
    <div className="flex flex-col items-center justify-center gap-5 w-full">
      <div
        ref={containerRef}
        className="relative flex w-full items-center justify-center min-h-[340px] sm:min-h-[520px]"
      >
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          style={{ width: canvasSize, height: canvasSize }}
          className={`block select-none ${
            isDrawing || pool.length === 0 ? 'cursor-default' : 'cursor-pointer'
          }`}
          aria-label="班級座號幸運轉盤"
        />
      </div>

      <button
        type="button"
        onClick={onStartDraw}
        disabled={isDrawing || pool.length === 0}
        className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-8 py-4 text-lg font-bold text-white shadow-sm transition-all duration-150 hover:bg-blue-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        <RotateCw className={`h-5 w-5 ${isDrawing ? 'animate-spin' : ''}`} />
        <span>{isDrawing ? '轉盤轉動中...' : '啟動轉盤抽號碼'}</span>
      </button>
    </div>
  );
}
