import type { ReactElement } from 'react';
import { cn } from '@/lib/utils';

export type ThinkingOrbState =
  | 'working'
  | 'searching'
  | 'solving'
  | 'listening'
  | 'connecting'
  | 'weaving'
  | 'composing'
  | 'breathing'
  | 'shaping';

export interface ThinkingOrbProps {
  /** Nine hand-tuned animated states for AI thinking and execution phases. */
  state?: ThinkingOrbState;
  /** 64 (chat-avatar scale) or 20 (inline-text scale) — each is separately tuned. */
  size?: 20 | 64;
  /** Multiplies the animation clock, default 1. */
  speed?: number;
  /** Picks the light or dark surface tuning. */
  dark?: boolean;
  /** Freezes the animation. */
  paused?: boolean;
  className?: string;
}

interface OrbTuning {
  primaryColor: string;
  secondaryColor: string;
  coreColor: string;
  cycleSeconds: number;
  dashArray: string;
}

const STATE_TUNING: Record<ThinkingOrbState, OrbTuning> = {
  working: {
    primaryColor: '#7c3aed',
    secondaryColor: '#a78bfa',
    coreColor: '#6d28d9',
    cycleSeconds: 1.8,
    dashArray: '18 10',
  },
  searching: {
    primaryColor: '#2563eb',
    secondaryColor: '#60a5fa',
    coreColor: '#3b82f6',
    cycleSeconds: 1.4,
    dashArray: '12 8 6 8',
  },
  solving: {
    primaryColor: '#7c3aed',
    secondaryColor: '#38bdf8',
    coreColor: '#8b5cf6',
    cycleSeconds: 1.6,
    dashArray: '22 12',
  },
  listening: {
    primaryColor: '#10b981',
    secondaryColor: '#34d399',
    coreColor: '#059669',
    cycleSeconds: 2.2,
    dashArray: '14 14',
  },
  connecting: {
    primaryColor: '#6366f1',
    secondaryColor: '#a5b4fc',
    coreColor: '#4f46e5',
    cycleSeconds: 1.5,
    dashArray: '8 8',
  },
  weaving: {
    primaryColor: '#8b5cf6',
    secondaryColor: '#c084fc',
    coreColor: '#7c3aed',
    cycleSeconds: 1.9,
    dashArray: '16 6 4 6',
  },
  composing: {
    primaryColor: '#0ea5e9',
    secondaryColor: '#a78bfa',
    coreColor: '#6366f1',
    cycleSeconds: 1.7,
    dashArray: '20 10',
  },
  breathing: {
    primaryColor: '#7c3aed',
    secondaryColor: '#c4b5fd',
    coreColor: '#8b5cf6',
    cycleSeconds: 2.8,
    dashArray: '28 8',
  },
  shaping: {
    primaryColor: '#059669',
    secondaryColor: '#6ee7b7',
    coreColor: '#10b981',
    cycleSeconds: 1.6,
    dashArray: '15 9',
  },
};

/**
 * Zero-dependency ThinkingOrb component with 9 hand-tuned states (`working`, `searching`,
 * `solving`, `listening`, `connecting`, `weaving`, `composing`, `breathing`, `shaping`)
 * and separate geometry for `size={20}` (inline-text scale) and `size={64}` (avatar scale).
 */
export function ThinkingOrb({
  state = 'searching',
  size = 20,
  speed = 1,
  dark = false,
  paused = false,
  className,
}: ThinkingOrbProps): ReactElement {
  const tuning = STATE_TUNING[state];
  const safeSpeed = speed > 0 ? speed : 1;
  const duration = `${(tuning.cycleSeconds / safeSpeed).toFixed(2)}s`;
  const strokeWidth = size === 64 ? 2.6 : 3.2;

  return (
    <span
      aria-hidden="true"
      data-orb-state={state}
      data-orb-size={size}
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-full select-none',
        dark ? 'bg-white/[0.04]' : 'bg-primary/[0.06]',
        className,
      )}
    >
      <svg
        viewBox="0 0 36 36"
        className={cn('size-full overflow-visible', !paused && 'animate-spin')}
        style={{ animationDuration: duration }}
      >
        <circle
          cx="18"
          cy="18"
          r="14"
          fill="none"
          stroke={tuning.secondaryColor}
          strokeOpacity={dark ? 0.32 : 0.25}
          strokeWidth={strokeWidth}
        />
        <circle
          cx="18"
          cy="18"
          r="14"
          fill="none"
          stroke={tuning.primaryColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={tuning.dashArray}
        />
      </svg>
      <span
        className={cn(
          'pointer-events-none absolute rounded-full transition-colors duration-300',
          size === 64 ? 'size-6' : 'size-2',
          !paused && 'animate-pulse',
        )}
        style={{
          backgroundColor: tuning.coreColor,
          boxShadow: `0 0 ${size === 64 ? '16px' : '6px'} ${tuning.primaryColor}`,
          animationDuration: duration,
        }}
      />
    </span>
  );
}
