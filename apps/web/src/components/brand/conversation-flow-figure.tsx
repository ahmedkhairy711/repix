import { useEffect, useId, useRef, useState, type ReactElement } from 'react';
import { cn } from '@/lib/utils';
import { PixelRMarkGeometry, type RepixLogoVariant } from './repix-logo';

/**
 * Repix's hero figure: messages leave two channel tiles, pass through the inbox plate, and land on
 * a lead card. An isometric line drawing in the spirit of Hairline (MIT, Lucas Marques): solid
 * plates hide what is behind them, four stroke weights carry depth, and the drawing answers the
 * pointer. It plays on its own, rests under reduced motion, and is one described image.
 */

type Point3 = [number, number, number];

const COS30 = Math.cos(Math.PI / 6);
// Sized so the scene, including lifted plates, sits inside the 400 by 320 view with margin.
const UNIT = 24;
const ORIGIN_X = 164;
const ORIGIN_Y = 64;
const CYCLE_MS = 3600;
const PACKETS = 3;

function project([x, y, z]: Point3): string {
  return `${(ORIGIN_X + (x - y) * COS30 * UNIT).toFixed(1)},${(ORIGIN_Y + ((x + y) * 0.5 - z) * UNIT).toFixed(1)}`;
}

function polygon(points: Point3[]): string {
  return points.map(project).join(' ');
}

interface Box {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z: number;
}

function Plate({ box, lit }: { box: Box; lit: boolean }): ReactElement {
  const { x, y, w, d, h, z } = box;
  const top = z + h;
  const edge = lit ? 'var(--flow-hi)' : 'var(--flow-edge)';
  return (
    <g>
      <polygon
        points={polygon([
          [x, y + d, top],
          [x + w, y + d, top],
          [x + w, y + d, z],
          [x, y + d, z],
        ])}
        fill="var(--flow-plate-side)"
        stroke={edge}
      />
      <polygon
        points={polygon([
          [x + w, y, top],
          [x + w, y + d, top],
          [x + w, y + d, z],
          [x + w, y, z],
        ])}
        fill="var(--flow-plate-shade)"
        stroke={edge}
      />
      <polygon
        points={polygon([
          [x, y, top],
          [x + w, y, top],
          [x + w, y + d, top],
          [x, y + d, top],
        ])}
        fill="var(--flow-plate)"
        stroke={edge}
      />
    </g>
  );
}

const MARK_WIDTH = 240;
const MARK_HEIGHT = 208;

/**
 * An affine transform that lays the 240 by 208 Repix mark flat on a plate's top face, so the real
 * app icon sits in the drawing at the same isometric angle as everything else.
 */
function markOnTop(box: Box, share: number): string {
  const size = box.w * share;
  const scale = size / MARK_WIDTH;
  const x0 = box.x + (box.w - size) / 2;
  const y0 = box.y + (box.d - MARK_HEIGHT * scale) / 2;
  const top = box.z + box.h;
  const a = scale * COS30 * UNIT;
  const b = scale * 0.5 * UNIT;
  const e = ORIGIN_X + (x0 - y0) * COS30 * UNIT;
  const f = ORIGIN_Y + ((x0 + y0) * 0.5 - top) * UNIT;
  return `matrix(${a.toFixed(4)} ${b.toFixed(4)} ${(-a).toFixed(4)} ${b.toFixed(4)} ${e.toFixed(2)} ${f.toFixed(2)})`;
}

/** A path on top of a plate, given in the plate's own 0..1 coordinates. */
function onTop(box: Box, points: [number, number][]): string {
  return points
    .map(([u, v]) => project([box.x + u * box.w, box.y + v * box.d, box.z + box.h]))
    .join(' ');
}

const WHATSAPP: Box = { x: 0, y: 0, w: 2.6, d: 2.6, h: 0.35, z: 0 };
const MESSENGER: Box = { x: 0, y: 4.4, w: 2.6, d: 2.6, h: 0.35, z: 0 };
const HUB: Box = { x: 4.6, y: 1.7, w: 3.8, d: 3.8, h: 0.7, z: 0 };
const LEAD: Box = { x: 10.4, y: 2.5, w: 2.6, d: 2.3, h: 0.3, z: 0.45 };

const GROUND = 0.02;
const ROUTES: [number, number][][] = [
  [
    [2.6, 1.3],
    [3.6, 1.3],
    [3.6, 3.0],
    [4.6, 3.0],
  ],
  [
    [2.6, 5.7],
    [3.6, 5.7],
    [3.6, 4.2],
    [4.6, 4.2],
  ],
];
const EXIT: [number, number][] = [
  [8.4, 3.6],
  [10.4, 3.6],
];

function along(route: [number, number][], t: number): [number, number] {
  const lengths = route.slice(1).map((point, index) => {
    const previous = route[index] ?? point;
    return Math.hypot(point[0] - previous[0], point[1] - previous[1]);
  });
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let remaining = Math.min(Math.max(t, 0), 1) * total;
  for (let index = 0; index < lengths.length; index += 1) {
    const length = lengths[index] ?? 0;
    const start = route[index];
    const end = route[index + 1];
    if (start && end && remaining <= length) {
      const f = length === 0 ? 0 : remaining / length;
      return [start[0] + (end[0] - start[0]) * f, start[1] + (end[1] - start[1]) * f];
    }
    remaining -= length;
  }
  return route.at(-1) ?? [0, 0];
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

/** Fades a packet in as it leaves a channel and out as it lands on the lead. */
function packetOpacity(t: number): number {
  return Math.min(1, t / 0.06, (1 - t) / 0.05);
}

/** Where packet `index` is at time `now`: on a channel route, crossing the hub, or heading out. */
function packetPosition(
  index: number,
  phase: number,
): { at: Point3; arriving: boolean; opacity: number } {
  const t = (phase + index / PACKETS) % 1;
  const opacity = packetOpacity(t);
  const route = ROUTES[index % ROUTES.length] ?? ROUTES[0] ?? [];
  if (t < 0.45) {
    const [x, y] = along(route, easeInOut(t / 0.45));
    return { at: [x, y, GROUND], arriving: false, opacity };
  }
  if (t < 0.6) {
    const [x, y] = along(
      [
        [4.6, 3.6],
        [8.4, 3.6],
      ],
      easeInOut((t - 0.45) / 0.15),
    );
    return { at: [x, y, HUB.h + 0.02], arriving: false, opacity };
  }
  const exit = easeInOut((t - 0.6) / 0.4);
  const [x, y] = along(EXIT, exit);
  return { at: [x, y, GROUND + exit * LEAD.z], arriving: t > 0.9, opacity };
}

function Packet({ at, opacity }: { at: Point3; opacity: number }): ReactElement {
  const [x, y, z] = at;
  const box: Box = { x: x - 0.25, y: y - 0.25, w: 0.5, d: 0.5, h: 0.14, z };
  return (
    <g opacity={opacity}>
      <polygon
        points={polygon([
          [box.x, box.y, z + box.h],
          [box.x + box.w, box.y, z + box.h],
          [box.x + box.w, box.y + box.d, z + box.h],
          [box.x, box.y + box.d, z + box.h],
        ])}
        fill="var(--flow-accent)"
        stroke="var(--flow-hi)"
      />
    </g>
  );
}

type Zone = 'channels' | 'hub' | 'lead';

interface Lifts {
  channels: number;
  hub: number;
  lead: number;
  /** 0..1, how lit the lead card is. */
  glow: number;
}

const RESTING: Lifts = { channels: 0, hub: 0, lead: 0, glow: 0 };
const EASE = 0.14;

function liftTargets(hover: Zone | null, arriving: boolean): Lifts {
  const leadActive = hover === 'lead' || arriving;
  return {
    channels: hover === 'channels' ? 0.28 : 0,
    hub: hover === 'hub' ? 0.2 : 0,
    lead: (hover === 'lead' ? 0.28 : 0) + (arriving ? 0.12 : 0),
    glow: leadActive ? 1 : 0,
  };
}

function approach(value: number, target: number): number {
  const next = value + (target - value) * EASE;
  return Math.abs(target - next) < 0.001 ? target : next;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

export function ConversationFlowFigure({
  label,
  markVariant = 'default',
  className,
}: {
  label: string;
  /** `inverted` for the navy brand panel, `default` on cards. */
  markVariant?: RepixLogoVariant;
  className?: string;
}): ReactElement {
  const markId = `repix-flow-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [phase, setPhase] = useState(0.2);
  const [hover, setHover] = useState<Zone | null>(null);
  const [lifts, setLifts] = useState<Lifts>(RESTING);
  const [reduced] = useState(prefersReducedMotion);
  const frameRef = useRef<number | null>(null);
  const hoverRef = useRef<Zone | null>(null);

  useEffect(() => {
    if (reduced) {
      return undefined;
    }
    let start: number | null = null;
    function tick(now: number): void {
      start ??= now;
      if (!document.hidden) {
        const nextPhase = ((now - start) % CYCLE_MS) / CYCLE_MS;
        setPhase(nextPhase);
        // Each lift eases toward its target, so plates glide rather than jump.
        const arrivingNow = Array.from({ length: PACKETS }, (_unused, index) =>
          packetPosition(index, nextPhase),
        ).some((packet) => packet.arriving);
        setLifts((current) => {
          const target = liftTargets(hoverRef.current, arrivingNow);
          return {
            channels: approach(current.channels, target.channels),
            hub: approach(current.hub, target.hub),
            lead: approach(current.lead, target.lead),
            glow: approach(current.glow, target.glow),
          };
        });
      }
      frameRef.current = requestAnimationFrame(tick);
    }
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, [reduced]);

  const packets = Array.from({ length: PACKETS }, (_unused, index) => packetPosition(index, phase));
  // Under reduced motion the figure still answers the pointer, but without easing.
  const current = reduced ? liftTargets(hover, false) : lifts;
  const leadLit = current.glow > 0.5;
  const whatsapp = { ...WHATSAPP, z: WHATSAPP.z + current.channels };
  const messenger = { ...MESSENGER, z: MESSENGER.z + current.channels };
  const hub = { ...HUB, z: HUB.z + current.hub };
  const lead = { ...LEAD, z: LEAD.z + current.lead };
  const behindHub = packets.filter(
    (packet) => packet.at[0] < HUB.x + HUB.w && packet.at[2] < HUB.h,
  );
  const onHubOrAfter = packets.filter((packet) => !behindHub.includes(packet));

  return (
    <svg
      viewBox="0 0 400 320"
      className={cn('h-auto w-full overflow-visible', className)}
      style={{ strokeWidth: 0.9, strokeLinejoin: 'round', strokeLinecap: 'round' }}
      onPointerMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        // The drawing is not mirrored in Arabic, so zones follow the screen, not the reading direction.
        const ratio = (event.clientX - rect.left) / rect.width;
        const zone: Zone = ratio < 0.36 ? 'channels' : ratio < 0.72 ? 'hub' : 'lead';
        hoverRef.current = zone;
        setHover(zone);
      }}
      onPointerLeave={() => {
        hoverRef.current = null;
        setHover(null);
      }}
    >
      <title>{label}</title>
      {/* Routes on the ground, drawn first so every plate covers them. */}
      {[...ROUTES, EXIT].map((route) => (
        <polyline
          key={route.map((point) => point.join(':')).join('|')}
          points={route.map(([x, y]) => project([x, y, GROUND])).join(' ')}
          fill="none"
          stroke="var(--flow-lo)"
          strokeDasharray="3 4"
        />
      ))}

      <Plate box={whatsapp} lit={hover === 'channels'} />
      <polyline
        points={onTop(whatsapp, [
          [0.22, 0.3],
          [0.78, 0.3],
          [0.78, 0.66],
          [0.42, 0.66],
          [0.26, 0.8],
          [0.3, 0.66],
          [0.22, 0.66],
          [0.22, 0.3],
        ])}
        fill="none"
        stroke="var(--flow-mid)"
      />
      <Plate box={messenger} lit={hover === 'channels'} />
      <polyline
        points={onTop(messenger, [
          [0.3, 0.42],
          [0.7, 0.42],
        ])}
        fill="none"
        stroke="var(--flow-mid)"
      />
      <polyline
        points={onTop(messenger, [
          [0.3, 0.58],
          [0.56, 0.58],
        ])}
        fill="none"
        stroke="var(--flow-mid)"
      />

      {behindHub.map((packet, index) => (
        <Packet key={`b${String(index)}`} at={packet.at} opacity={packet.opacity} />
      ))}

      <Plate box={hub} lit={hover === 'hub'} />
      <polygon
        points={onTop(hub, [
          [0.14, 0.14],
          [0.86, 0.14],
          [0.86, 0.86],
          [0.14, 0.86],
        ])}
        fill="none"
        stroke="var(--flow-mid)"
      />
      {/* The Repix app icon, lying flat on the inbox plate. */}
      <g transform={markOnTop(hub, 0.62)}>
        <PixelRMarkGeometry idPrefix={markId} variant={markVariant} />
      </g>

      {onHubOrAfter.map((packet, index) => (
        <Packet key={`a${String(index)}`} at={packet.at} opacity={packet.opacity} />
      ))}

      <Plate box={lead} lit={leadLit} />
      <polyline
        points={onTop(lead, [
          [0.22, 0.52],
          [0.38, 0.68],
          [0.68, 0.32],
        ])}
        fill="none"
        stroke="var(--flow-success)"
        style={{ strokeWidth: 0.9 + current.glow * 0.8, strokeOpacity: 0.35 + current.glow * 0.65 }}
      />
    </svg>
  );
}
