import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { soundEngine } from '../utils/sound';

interface DartboardStageProps {
  pool: number[];
  isDrawing: boolean;
  activeTarget: { seat: number; triggerId: number } | null;
  highlightedWinner: number | null;
  onStartDraw: () => void;
  onAnimationComplete: (seat: number) => void;
}

interface SectorSlot {
  seat: number;
  ringIndex: number;
  rInner: number;
  rOuter: number;
  startAngle: number;
  endAngle: number;
  centerX: number;
  centerY: number;
  fill: string;
  textColor: string;
}

function buildSectors(pool: number[], cx: number, cy: number, maxBoardR: number): SectorSlot[] {
  const n = pool.length;
  if (n === 0) return [];

  // Distribute into 1, 2, or 3 concentric rings so every seat number has generous touch & read space
  let ringCount = 1;
  if (n > 22) ringCount = 2;
  if (n > 54) ringCount = 3;

  const bullseyeR = Math.max(24, maxBoardR * 0.14);
  const usableR = maxBoardR - bullseyeR;
  const ringDepth = usableR / ringCount;

  // Partition seats across rings roughly proportional to ring circumference
  const rings: number[][] = Array.from({ length: ringCount }, () => []);
  if (ringCount === 1) {
    rings[0] = [...pool];
  } else if (ringCount === 2) {
    const innerCount = Math.max(6, Math.floor(n * 0.4));
    rings[0] = pool.slice(0, innerCount);
    rings[1] = pool.slice(innerCount);
  } else {
    const r0 = Math.max(6, Math.floor(n * 0.24));
    const r1 = Math.max(10, Math.floor(n * 0.34));
    rings[0] = pool.slice(0, r0);
    rings[1] = pool.slice(r0, r0 + r1);
    rings[2] = pool.slice(r0 + r1);
  }

  const slots: SectorSlot[] = [];

  rings.forEach((ringSeats, ringIdx) => {
    const count = ringSeats.length;
    if (count === 0) return;

    const rInner = bullseyeR + ringIdx * ringDepth;
    const rOuter = rInner + ringDepth;
    const slice = (Math.PI * 2) / count;
    // Offset alternating rings by half a slice for visual harmony
    const baseOffset = -Math.PI / 2 + (ringIdx % 2 === 1 ? slice / 2 : 0);

    ringSeats.forEach((seat, idx) => {
      const startAngle = baseOffset + idx * slice;
      const endAngle = startAngle + slice;
      const midAngle = (startAngle + endAngle) / 2;
      const midR = (rInner + rOuter) / 2;

      const isEven = (idx + ringIdx) % 2 === 0;
      const fill = isEven ? '#F8FAFC' : '#1E293B';
      const textColor = isEven ? '#0F172A' : '#FFFFFF';

      slots.push({
        seat,
        ringIndex: ringIdx,
        rInner,
        rOuter,
        startAngle,
        endAngle,
        centerX: cx + Math.cos(midAngle) * midR,
        centerY: cy + Math.sin(midAngle) * midR,
        fill,
        textColor,
      });
    });
  });

  return slots;
}

export function DartboardStage({
  pool,
  isDrawing,
  activeTarget,
  highlightedWinner,
  onStartDraw,
  onAnimationComplete,
}: DartboardStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(0);
  const [canvasSize, setCanvasSize] = useState<number>(580);

  // Persistent dart position after landing
  const landedDartRef = useRef<{ x: number; y: number; seat: number } | null>(null);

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

  const cx = canvasSize / 2;
  const cy = canvasSize / 2;
  const outerBezelR = canvasSize / 2 - 18;
  const maxBoardR = outerBezelR - 14;

  const sectors = useMemo(() => buildSectors(pool, cx, cy, maxBoardR), [pool, cx, cy, maxBoardR]);

  const drawDart = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number,
    wobbleAngle: number,
    shadowOffset: number
  ) => {
    // Cast shadow onto board surface
    ctx.save();
    ctx.translate(x + shadowOffset, y + shadowOffset * 1.1);
    ctx.rotate(-0.65 + wobbleAngle * 0.3);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(18 * scale, 0, 22 * scale, 5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Dart body anchored at needle tip (0,0)
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(-0.65 + wobbleAngle);

    // Impact pin dot
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    // Steel needle point
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, -1.8);
    ctx.lineTo(14, 1.8);
    ctx.closePath();
    ctx.fillStyle = '#CBD5E1';
    ctx.fill();

    // Brass / Cobalt barrel
    ctx.beginPath();
    ctx.roundRect(14, -4, 24, 8, 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Grip bands
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(18, -4, 3, 8);
    ctx.fillRect(25, -4, 3, 8);

    // Shaft
    ctx.beginPath();
    ctx.moveTo(38, -2.5);
    ctx.lineTo(54, -2);
    ctx.lineTo(54, 2);
    ctx.lineTo(38, 2.5);
    ctx.closePath();
    ctx.fillStyle = '#475569';
    ctx.fill();

    // Tail flights (bright coral-red)
    ctx.beginPath();
    ctx.moveTo(48, 0);
    ctx.lineTo(66, -13);
    ctx.lineTo(72, -10);
    ctx.lineTo(68, 0);
    ctx.lineTo(72, 10);
    ctx.lineTo(66, 13);
    ctx.closePath();
    ctx.fillStyle = '#EA580C';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.restore();
  };

  const renderBoard = useCallback(
    (opts?: {
      aimX?: number;
      aimY?: number;
      aimActive?: boolean;
      hoverSeat?: number | null;
      dartPos?: { x: number; y: number; scale: number; wobble: number; shadow: number } | null;
      rippleProgress?: number;
      ripplePos?: { x: number; y: number } | null;
    }) => {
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

      // Outer shadow
      ctx.beginPath();
      ctx.arc(cx, cy + 5, outerBezelR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.fill();

      // Tournament dark frame
      ctx.beginPath();
      ctx.arc(cx, cy, outerBezelR, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      // Thin scoring ring border
      ctx.beginPath();
      ctx.arc(cx, cy, maxBoardR + 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 4;
      ctx.stroke();

      if (pool.length === 0) {
        ctx.beginPath();
        ctx.arc(cx, cy, maxBoardR, 0, Math.PI * 2);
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

      // Draw all sectors
      for (const s of sectors) {
        const isWinner = !isDrawing && highlightedWinner === s.seat;
        const isHovered = opts?.hoverSeat === s.seat;

        ctx.beginPath();
        ctx.arc(cx, cy, s.rOuter, s.startAngle, s.endAngle);
        ctx.arc(cx, cy, s.rInner, s.endAngle, s.startAngle, true);
        ctx.closePath();

        if (isWinner) {
          ctx.fillStyle = '#F59E0B';
        } else if (isHovered) {
          ctx.fillStyle = '#2563EB';
        } else {
          ctx.fillStyle = s.fill;
        }
        ctx.fill();

        ctx.lineWidth = pool.length > 40 ? 1 : 1.5;
        ctx.strokeStyle = isWinner ? '#FEF08A' : '#64748B';
        ctx.stroke();

        // Sector number
        const ringThickness = s.rOuter - s.rInner;
        const arcLength = ((s.rInner + s.rOuter) / 2) * (s.endAngle - s.startAngle);
        const fontSize = Math.max(12, Math.min(24, Math.min(ringThickness * 0.48, arcLength * 0.56)));

        ctx.save();
        ctx.font = `700 ${Math.round(fontSize)}px "Outfit", "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isWinner || isHovered ? '#FFFFFF' : s.textColor;
        ctx.fillText(String(s.seat), s.centerX, s.centerY);
        ctx.restore();
      }

      // Center Bullseye
      const bullR = Math.max(24, maxBoardR * 0.14);
      ctx.beginPath();
      ctx.arc(cx, cy, bullR, 0, Math.PI * 2);
      ctx.fillStyle = '#059669';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, bullR * 0.56, 0, Math.PI * 2);
      ctx.fillStyle = '#DC2626';
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 ${Math.round(bullR * 0.42)}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('靶心', cx, cy + 1);

      // Impact ripple shockwave
      if (opts?.ripplePos && typeof opts.rippleProgress === 'number' && opts.rippleProgress > 0 && opts.rippleProgress < 1) {
        const p = opts.rippleProgress;
        ctx.save();
        ctx.beginPath();
        ctx.arc(opts.ripplePos.x, opts.ripplePos.y, 8 + p * 44, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(234, 88, 12, ${1 - p})`;
        ctx.lineWidth = 3.5 * (1 - p);
        ctx.stroke();
        ctx.restore();
      }

      // Aiming crosshair reticle
      if (opts?.aimActive && typeof opts.aimX === 'number' && typeof opts.aimY === 'number') {
        ctx.save();
        ctx.translate(opts.aimX, opts.aimY);

        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.strokeStyle = '#EA580C';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(-30, 0);
        ctx.lineTo(-10, 0);
        ctx.moveTo(10, 0);
        ctx.lineTo(30, 0);
        ctx.moveTo(0, -30);
        ctx.lineTo(0, -10);
        ctx.moveTo(0, 10);
        ctx.lineTo(0, 30);
        ctx.strokeStyle = '#EA580C';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#EA580C';
        ctx.fill();
        ctx.restore();
      }

      // Active or landed dart
      if (opts?.dartPos) {
        drawDart(ctx, opts.dartPos.x, opts.dartPos.y, opts.dartPos.scale, opts.dartPos.wobble, opts.dartPos.shadow);
      } else if (!isDrawing && landedDartRef.current && highlightedWinner === landedDartRef.current.seat) {
        const sector = sectors.find((s) => s.seat === landedDartRef.current?.seat);
        if (sector) {
          drawDart(ctx, sector.centerX, sector.centerY, 1, 0, 6);
        }
      }

      ctx.restore();
    },
    [canvasSize, cx, cy, highlightedWinner, isDrawing, maxBoardR, outerBezelR, pool.length, sectors]
  );

  // Clear stale landed dart if winner was cleared or pool changed
  useEffect(() => {
    if (!highlightedWinner) {
      landedDartRef.current = null;
    }
    if (!isDrawing) {
      renderBoard();
    }
  }, [highlightedWinner, isDrawing, renderBoard, sectors]);

  // Trigger dart throw animation
  useEffect(() => {
    if (!activeTarget || activeTarget.triggerId === lastTriggerRef.current) return;
    lastTriggerRef.current = activeTarget.triggerId;

    const targetSector = sectors.find((s) => s.seat === activeTarget.seat);
    if (!targetSector) {
      onAnimationComplete(activeTarget.seat);
      return;
    }

    if (animRef.current) cancelAnimationFrame(animRef.current);

    const reducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      landedDartRef.current = { x: targetSector.centerX, y: targetSector.centerY, seat: targetSector.seat };
      renderBoard({
        dartPos: { x: targetSector.centerX, y: targetSector.centerY, scale: 1, wobble: 0, shadow: 6 },
      });
      onAnimationComplete(activeTarget.seat);
      return;
    }

    // Build 7 aiming waypoints across random sectors, ending at targetSector
    const waypoints: SectorSlot[] = [];
    const hopCount = Math.min(7, Math.max(3, sectors.length));
    for (let i = 0; i < hopCount - 1; i++) {
      waypoints.push(sectors[Math.floor(Math.random() * sectors.length)]);
    }
    waypoints.push(targetSector);

    const aimDuration = 1050;
    const flightDuration = 420;
    const settleDuration = 550;
    const totalDuration = aimDuration + flightDuration + settleDuration;
    const startTime = performance.now();

    let lastStep = -1;
    let throwSoundPlayed = false;
    let hitSoundPlayed = false;

    const launchX = canvasSize * 0.88;
    const launchY = canvasSize * 0.92;

    const frame = (now: number) => {
      const elapsed = now - startTime;

      if (elapsed < aimDuration) {
        // Phase 1: Energetic reticle sweep across sectors
        const p = elapsed / aimDuration;
        const segmentFloat = p * (waypoints.length - 1);
        const idx = Math.min(waypoints.length - 2, Math.floor(segmentFloat));
        const localT = segmentFloat - idx;
        const easeLocal = 1 - Math.pow(1 - localT, 2);

        const from = waypoints[idx];
        const to = waypoints[idx + 1];
        const aimX = from.centerX + (to.centerX - from.centerX) * easeLocal;
        const aimY = from.centerY + (to.centerY - from.centerY) * easeLocal;

        if (idx !== lastStep) {
          lastStep = idx;
          soundEngine.playAimBeep(idx);
        }

        renderBoard({
          aimX,
          aimY,
          aimActive: true,
          hoverSeat: localT > 0.5 ? to.seat : from.seat,
        });
      } else if (elapsed < aimDuration + flightDuration) {
        // Phase 2: Dart flies through air toward target
        if (!throwSoundPlayed) {
          throwSoundPlayed = true;
          soundEngine.playDartThrow();
        }
        const p = (elapsed - aimDuration) / flightDuration;
        const ease = 1 - Math.pow(1 - p, 2);
        const arcLift = Math.sin(p * Math.PI) * 55;

        const x = launchX + (targetSector.centerX - launchX) * ease;
        const y = launchY + (targetSector.centerY - launchY) * ease - arcLift;
        const scale = 2.3 - 1.3 * ease;
        const shadow = 38 * (1 - ease) + 6;

        renderBoard({
          aimX: targetSector.centerX,
          aimY: targetSector.centerY,
          aimActive: true,
          hoverSeat: targetSector.seat,
          dartPos: { x, y, scale, wobble: 0, shadow },
        });
      } else {
        // Phase 3: Impact, shockwave, and spring wobble
        if (!hitSoundPlayed) {
          hitSoundPlayed = true;
          soundEngine.playDartHit();
        }
        const p = Math.min(1, (elapsed - aimDuration - flightDuration) / settleDuration);
        const wobble = Math.sin(p * Math.PI * 5) * Math.exp(-p * 4) * 0.25;

        renderBoard({
          hoverSeat: targetSector.seat,
          dartPos: {
            x: targetSector.centerX,
            y: targetSector.centerY,
            scale: 1,
            wobble,
            shadow: 6,
          },
          rippleProgress: p,
          ripplePos: { x: targetSector.centerX, y: targetSector.centerY },
        });
      }

      if (elapsed < totalDuration) {
        animRef.current = requestAnimationFrame(frame);
      } else {
        landedDartRef.current = {
          x: targetSector.centerX,
          y: targetSector.centerY,
          seat: targetSector.seat,
        };
        animRef.current = null;
        onAnimationComplete(activeTarget.seat);
      }
    };

    animRef.current = requestAnimationFrame(frame);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [activeTarget, canvasSize, onAnimationComplete, renderBoard, sectors]);

  return (
    <div className="flex flex-col items-center justify-center gap-5 w-full">
      <div
        ref={containerRef}
        className="relative flex w-full items-center justify-center min-h-[340px] sm:min-h-[520px]"
      >
        <canvas
          ref={canvasRef}
          onClick={() => {
            if (!isDrawing && pool.length > 0) onStartDraw();
          }}
          style={{ width: canvasSize, height: canvasSize }}
          className={`block select-none ${
            isDrawing || pool.length === 0 ? 'cursor-default' : 'cursor-pointer'
          }`}
          aria-label="班級座號射飛鏢靶心"
        />
      </div>

      <button
        type="button"
        onClick={onStartDraw}
        disabled={isDrawing || pool.length === 0}
        className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-orange-600 px-8 py-4 text-lg font-bold text-white shadow-sm transition-all duration-150 hover:bg-orange-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
      >
        <Crosshair className={`h-5 w-5 ${isDrawing ? 'animate-pulse' : ''}`} />
        <span>{isDrawing ? '飛鏢瞄準投擲中...' : '投擲飛鏢抽號碼'}</span>
      </button>
    </div>
  );
}
