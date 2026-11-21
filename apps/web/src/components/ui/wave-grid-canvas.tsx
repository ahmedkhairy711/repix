import { useEffect, useRef, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

interface Ripple {
  x: number;
  y: number;
  bornAt: number;
  strength: number;
}

export interface WaveGridCanvasProps {
  /** Extra CSS classes for the canvas wrapper. */
  className?: string;
  /** Number of columns/rows in the ambient wave grid (default: 18). */
  gridDensity?: number;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/**
 * Lightweight zero-dependency Canvas 2D interactive wave-grid backdrop.
 * Emits cascading Repix violet/indigo wave ripples in response to pointer movement
 * (and gentle ambient ripples when idle), pausing cleanly when offscreen or hidden.
 */
export function WaveGridCanvas({ className, gridDensity = 18 }: WaveGridCanvasProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) {
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return undefined;
    }

    const reduced = prefersReducedMotion();
    const ripples: Ripple[] = [];
    let width = container.clientWidth || 320;
    let height = container.clientHeight || 320;
    let rafId: number | null = null;
    let lastDraw = 0;
    let lastAmbientAt = 0;
    let lastPointerAt = 0;

    const resize = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = container.clientWidth || 320;
      height = container.clientHeight || 320;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(container);

    const addRipple = (x: number, y: number, strength: number, now: number): void => {
      if (ripples.length >= 14) {
        ripples.shift();
      }
      ripples.push({ x, y, bornAt: now, strength });
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (reduced) {
        return;
      }
      const now = performance.now();
      if (now - lastPointerAt < 70) {
        return;
      }
      const rect = container.getBoundingClientRect();
      addRipple(event.clientX - rect.left, event.clientY - rect.top, 1, now);
      lastPointerAt = now;
    };

    container.addEventListener('pointermove', onPointerMove, { passive: true });

    const drawGrid = (now: number): void => {
      ctx.clearRect(0, 0, width, height);

      const cols = gridDensity;
      const rows = Math.max(10, Math.round((height / Math.max(width, 1)) * gridDensity));
      const cellW = width / cols;
      const cellH = height / rows;

      // Expire ripples older than 2.6 seconds
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const ripple = ripples[i];
        if (ripple && now - ripple.bornAt > 2600) {
          ripples.splice(i, 1);
        }
      }

      if (!reduced && now - lastPointerAt > 1800 && now - lastAmbientAt > 1600) {
        addRipple(
          width * (0.2 + Math.random() * 0.6),
          height * (0.2 + Math.random() * 0.6),
          0.75,
          now,
        );
        lastAmbientAt = now;
      }

      for (let r = 0; r <= rows; r += 1) {
        for (let c = 0; c <= cols; c += 1) {
          const px = c * cellW;
          const py = r * cellH;
          let energy = 0;

          if (!reduced) {
            for (const ripple of ripples) {
              const age = (now - ripple.bornAt) / 1000;
              const dist = Math.hypot(px - ripple.x, py - ripple.y);
              const waveFront = age * 190;
              const delta = dist - waveFront;
              const band = Math.exp(-(delta * delta) / 2800);
              const fade = Math.exp(-age * 0.95);
              energy += band * fade * ripple.strength;
            }
          }

          const clamped = Math.min(1, energy);
          const lift = clamped * 6;
          const radius = 1.2 + clamped * 2.4;
          const alpha = 0.12 + clamped * 0.62;

          ctx.fillStyle =
            clamped > 0.22
              ? `rgba(167, 139, 250, ${alpha.toFixed(3)})`
              : `rgba(255, 255, 255, ${(0.08 + clamped * 0.25).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py - lift, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = (now: number): void => {
      if (!document.hidden && now - lastDraw >= 33) {
        drawGrid(now);
        lastDraw = now;
      }
      if (!reduced) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    drawGrid(performance.now());
    if (!reduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      container.removeEventListener('pointermove', onPointerMove);
      resizeObserver?.disconnect();
    };
  }, [gridDensity]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn('pointer-events-auto absolute inset-0 overflow-hidden', className)}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
