import { useEffect, useState, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

export type MotionGridCoord = readonly [number, number];
export type MotionGridFrame = readonly MotionGridCoord[];
export type MotionGridFrames = readonly MotionGridFrame[];

const IMPORTING_FRAMES: MotionGridFrames = [
  [[2, 2]],
  [
    [1, 2],
    [2, 1],
    [2, 3],
    [3, 2],
  ],
  [
    [2, 2],
    [0, 2],
    [1, 1],
    [1, 3],
    [2, 0],
    [2, 4],
    [3, 1],
    [3, 3],
    [4, 2],
  ],
  [
    [0, 1],
    [0, 3],
    [1, 0],
    [1, 2],
    [1, 4],
    [2, 1],
    [2, 3],
    [3, 0],
    [3, 2],
    [3, 4],
    [4, 1],
    [4, 3],
  ],
  [
    [0, 0],
    [0, 2],
    [0, 4],
    [1, 1],
    [1, 3],
    [2, 0],
    [2, 2],
    [2, 4],
    [3, 1],
    [3, 3],
    [4, 0],
    [4, 2],
    [4, 4],
  ],
  [
    [0, 1],
    [1, 0],
    [3, 0],
    [4, 1],
    [0, 3],
    [1, 4],
    [3, 4],
    [4, 3],
  ],
  [
    [0, 0],
    [0, 4],
    [4, 0],
    [4, 4],
  ],
];

const ARROW_DOWN_FRAMES: MotionGridFrames = [
  [[2, 0]],
  [
    [1, 0],
    [2, 0],
    [3, 0],
    [2, 1],
  ],
  [
    [2, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [2, 2],
  ],
  [
    [2, 0],
    [2, 1],
    [1, 2],
    [2, 2],
    [3, 2],
    [2, 3],
  ],
  [
    [2, 1],
    [2, 2],
    [1, 3],
    [2, 3],
    [3, 3],
    [2, 4],
  ],
  [
    [2, 2],
    [2, 3],
    [1, 4],
    [2, 4],
    [3, 4],
  ],
  [
    [2, 3],
    [2, 4],
  ],
  [[2, 4]],
];

const ARROW_UP_FRAMES: MotionGridFrames = [
  [[2, 4]],
  [
    [1, 4],
    [2, 4],
    [3, 4],
    [2, 3],
  ],
  [
    [2, 4],
    [1, 3],
    [2, 3],
    [3, 3],
    [2, 2],
  ],
  [
    [2, 4],
    [2, 3],
    [1, 2],
    [2, 2],
    [3, 2],
    [2, 1],
  ],
  [
    [2, 3],
    [2, 2],
    [1, 1],
    [2, 1],
    [3, 1],
    [2, 0],
  ],
  [
    [2, 2],
    [2, 1],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  [
    [2, 1],
    [2, 0],
  ],
  [[2, 0]],
];

const SYNCING_FRAMES: MotionGridFrames = [...ARROW_DOWN_FRAMES, ...ARROW_UP_FRAMES];

const SEARCHING_FRAMES: MotionGridFrames = [
  [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
  ],
  [
    [2, 0],
    [1, 1],
    [2, 1],
    [3, 1],
    [2, 2],
  ],
  [
    [3, 0],
    [2, 1],
    [3, 1],
    [4, 1],
    [3, 2],
  ],
  [
    [3, 1],
    [2, 2],
    [3, 2],
    [4, 2],
    [3, 3],
  ],
  [
    [3, 2],
    [2, 3],
    [3, 3],
    [4, 3],
    [3, 4],
  ],
  [
    [1, 2],
    [0, 3],
    [1, 3],
    [2, 3],
    [1, 4],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ],
];

const BUSY_FRAMES: MotionGridFrames = [
  [
    [0, 1],
    [0, 2],
    [0, 3],
    [1, 2],
    [4, 1],
    [4, 2],
    [4, 3],
  ],
  [
    [0, 1],
    [0, 2],
    [0, 3],
    [2, 3],
    [4, 2],
    [4, 3],
    [4, 4],
  ],
  [
    [0, 1],
    [0, 2],
    [0, 3],
    [3, 4],
    [4, 2],
    [4, 3],
    [4, 4],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
    [4, 2],
    [4, 3],
    [4, 4],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [2, 1],
    [4, 1],
    [4, 2],
    [4, 3],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [3, 0],
    [4, 0],
    [4, 1],
    [4, 2],
  ],
];

const INITIALIZING_FRAMES: MotionGridFrames = [
  [
    [1, 0],
    [3, 0],
  ],
  [
    [1, 0],
    [3, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 1],
  ],
  [
    [1, 0],
    [3, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 2],
  ],
  [
    [1, 0],
    [3, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [3, 1],
    [4, 1],
    [0, 2],
    [1, 2],
    [2, 2],
    [3, 2],
    [4, 2],
    [1, 3],
    [2, 3],
    [3, 3],
    [2, 4],
  ],
  [
    [1, 2],
    [2, 1],
    [2, 2],
    [2, 3],
    [3, 2],
  ],
  [[2, 2]],
];

export const MOTION_GRID_PRESETS = {
  initializing: INITIALIZING_FRAMES,
  searching: SEARCHING_FRAMES,
  syncing: SYNCING_FRAMES,
  busy: BUSY_FRAMES,
  importing: IMPORTING_FRAMES,
} as const;

export type MotionGridState = keyof typeof MOTION_GRID_PRESETS;

const GRID_CELLS: readonly MotionGridCoord[] = Array.from({ length: 25 }, (_, idx) => [
  idx % 5,
  Math.floor(idx / 5),
]);

export interface MotionGridProps {
  state?: MotionGridState;
  frames?: MotionGridFrames;
  intervalMs?: number;
  paused?: boolean;
  className?: string;
  activeCellClassName?: string;
  inactiveCellClassName?: string;
}

/**
 * 5x5 animated dot-matrix status indicator inspired by `@animate-ui/react/primitives/motion-grid`.
 * Renders crisp frame-by-frame patterns for AI searching, syncing, initializing, and busy states.
 */
export function MotionGrid({
  state = 'searching',
  frames,
  intervalMs = 150,
  paused = false,
  className,
  activeCellClassName,
  inactiveCellClassName,
}: MotionGridProps): ReactElement {
  const activeFrames = frames ?? MOTION_GRID_PRESETS[state];
  const [frameIndex, setFrameIndex] = useState(0);

  useEffect(() => {
    if (paused || activeFrames.length <= 1) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setFrameIndex((prev) => (prev + 1) % activeFrames.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeFrames.length, intervalMs, paused]);

  const currentFrame = activeFrames[frameIndex % activeFrames.length] ?? [];
  const activeSet = new Set(currentFrame.map(([x, y]) => `${String(x)},${String(y)}`));

  return (
    <span
      aria-hidden="true"
      data-state={state}
      className={cn('inline-grid grid-cols-5 gap-[2px] p-0.5', className)}
    >
      {GRID_CELLS.map(([x, y]) => {
        const key = `${String(x)},${String(y)}`;
        const isLit = activeSet.has(key);
        return (
          <span
            key={key}
            className={cn(
              'size-[3px] rounded-[1px] transition-all duration-150',
              isLit
                ? (activeCellClassName ?? 'scale-110 bg-foreground shadow-[0_0_4px_currentColor]')
                : (inactiveCellClassName ?? 'bg-muted-foreground/25'),
            )}
          />
        );
      })}
    </span>
  );
}
