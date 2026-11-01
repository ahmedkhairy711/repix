import { useId, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

export type RepixLogoAnimation = 'none' | 'entrance' | 'assemble' | 'idle';
export type RepixLogoVariant = 'default' | 'inverted';

const ANIMATION_CLASSES: Record<RepixLogoAnimation, string> = {
  none: '',
  entrance: 'repix-animate-entrance',
  assemble: 'repix-animate-assemble',
  idle: 'repix-animate-idle',
};

const PIXEL_R_GLYPH_PATH =
  'M 68 3 H 156 C 203 3 235 35 235 81 C 235 114 216 138 187 148 L 233 197 A 5 5 0 0 1 229 204 H 171 A 10 10 0 0 1 163 200 L 116 147 A 10 10 0 0 1 113 140 V 114 A 10 10 0 0 1 123 104 H 151 A 25 25 0 0 0 151 54 H 68 A 12 12 0 0 1 56 42 V 15 A 12 12 0 0 1 68 3 Z';

const WORDMARK_R_PATH =
  'M 272 26 H 335 C 366 26 384 44 384 73 C 384 95 372 111 352 117 L 388 168 H 348 L 317 121 H 307 V 168 H 272 V 26 Z M 307 53 V 94 H 331 C 343 94 350 86 350 73.5 C 350 61 343 53 331 53 H 307 Z';

const WORDMARK_E_PATH =
  'M 495 121 H 422 C 424 136 433 145 447 145 C 457 145 464 141 469 133 L 492 145 C 483 161 467 170 445 170 C 411 170 389 147 389 114 C 389 81 411 58 443 58 C 476 58 495 81 495 113 C 495 116 495 119 495 121 Z M 422 101 H 463 C 461 88 454 81 443 81 C 431 81 424 88 422 101 Z';

const WORDMARK_P_PATH =
  'M 503 60 H 535 V 72 C 543 62 555 58 569 58 C 597 58 615 81 615 114 C 615 147 597 170 569 170 C 555 170 544 165 536 156 V 203 H 503 V 60 Z M 559 85 C 545 85 536 96 536 114 C 536 132 545 143 559 143 C 573 143 583 132 583 114 C 583 96 573 85 559 85 Z';

const WORDMARK_X_PATH =
  'M 668 61 H 707 L 724 91 L 741 61 H 780 L 745 113 L 781 168 H 742 L 723.5 136 L 705 168 H 666 L 702 113 L 668 61 Z';

export interface MarkGeometryProps {
  idPrefix: string;
  variant: RepixLogoVariant;
}

/** The mark's vector shapes in its 240 by 208 space, for embedding inside other drawings. */
export function PixelRMarkGeometry({ idPrefix, variant }: MarkGeometryProps): ReactElement {
  const isInverted = variant === 'inverted';
  const rGradId = `${idPrefix}-r`;
  const bridgeGradId = `${idPrefix}-bridge`;

  return (
    <>
      {!isInverted && (
        <defs>
          <linearGradient
            id={rGradId}
            x1="56"
            y1="16"
            x2="228"
            y2="204"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="var(--logo-r-start)" />
            <stop offset="52%" stopColor="var(--logo-r-mid)" />
            <stop offset="100%" stopColor="var(--logo-r-end)" />
          </linearGradient>
          <linearGradient
            id={bridgeGradId}
            x1="57"
            y1="104"
            x2="120"
            y2="151"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="var(--logo-pixel-bridge-start)" />
            <stop offset="100%" stopColor="var(--logo-pixel-bridge-end)" />
          </linearGradient>
        </defs>
      )}

      {/* Upper-left pixel */}
      <rect
        className="repix-pixel-1"
        x="4"
        y="59"
        width="55"
        height="51"
        rx="12"
        fill={isInverted ? 'var(--color-lavender-100)' : 'var(--logo-pixel-top)'}
      />

      {/* Lower-left baseline pixel */}
      <rect
        className="repix-pixel-2"
        x="4"
        y="151"
        width="55"
        height="53"
        rx="12"
        fill={isInverted ? 'var(--color-purple-500)' : 'var(--logo-pixel-bottom)'}
      />

      {/* Center-bridge orchid pixel + soft shoulder joint */}
      <g className="repix-pixel-3">
        <rect
          x="92"
          y="104"
          width="32"
          height="47"
          rx="8"
          opacity={isInverted ? '0.45' : '0.58'}
          fill={isInverted ? 'var(--color-purple-300)' : `url(#${bridgeGradId})`}
        />
        <rect
          x="57"
          y="104"
          width="56"
          height="47"
          rx="11"
          fill={isInverted ? 'var(--color-purple-300)' : `url(#${bridgeGradId})`}
        />
      </g>

      {/* Main R glyph */}
      <path
        className="repix-glyph-r"
        d={PIXEL_R_GLYPH_PATH}
        fill={isInverted ? 'var(--color-white)' : `url(#${rGradId})`}
      />
    </>
  );
}

export interface RepixMarkProps {
  className?: string;
  /** Hide from assistive tech when accompanied by a visible wordmark or label. */
  decorative?: boolean;
  /** Vector animation mode (respects prefers-reduced-motion). */
  animate?: RepixLogoAnimation;
  /** Color adaptation for light/adaptive surfaces vs fixed Deep Navy surfaces. */
  variant?: RepixLogoVariant;
}

/**
 * Official Repix Pixel-R vector mark (Brand Identity System v1.0).
 * Structured into independent SVG nodes (.repix-pixel-1/2/3, .repix-glyph-r) for animation.
 */
export function RepixMark({
  className,
  decorative = false,
  animate = 'none',
  variant = 'default',
}: RepixMarkProps): ReactElement {
  const rawId = useId();
  const idPrefix = `repix-mark-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <svg
      viewBox="0 0 240 208"
      className={cn('repix-logo-root shrink-0', ANIMATION_CLASSES[animate], className)}
      aria-hidden={decorative ? 'true' : undefined}
      xmlns="http://www.w3.org/2000/svg"
    >
      {!decorative && <title>Repix</title>}
      <PixelRMarkGeometry idPrefix={idPrefix} variant={variant} />
    </svg>
  );
}

export interface RepixLogoProps {
  className?: string;
  /** Show the geometric "Repix" vector wordmark alongside the Pixel-R mark. */
  withWordmark?: boolean;
  /** Hide from assistive tech when accompanied by an adjacent accessible heading/label. */
  decorative?: boolean;
  /** Vector animation mode (respects prefers-reduced-motion). */
  animate?: RepixLogoAnimation;
  /** Color adaptation for light/adaptive surfaces vs fixed Deep Navy surfaces. */
  variant?: RepixLogoVariant;
}

/**
 * Full Repix vector lockup (Pixel-R mark + geometric "Repix" wordmark with circular i-dot).
 */
export function RepixLogo({
  className,
  withWordmark = true,
  decorative = false,
  animate = 'none',
  variant = 'default',
}: RepixLogoProps): ReactElement {
  const rawId = useId();
  const idPrefix = `repix-logo-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  if (!withWordmark) {
    return (
      <RepixMark
        className={className}
        decorative={decorative}
        animate={animate}
        variant={variant}
      />
    );
  }

  const wordmarkFill =
    variant === 'inverted' ? 'var(--color-white)' : 'var(--secondary-foreground)';

  return (
    <svg
      viewBox="0 0 788 208"
      className={cn(
        'repix-logo-root inline-block w-auto shrink-0',
        ANIMATION_CLASSES[animate],
        className,
      )}
      aria-hidden={decorative ? 'true' : undefined}
      xmlns="http://www.w3.org/2000/svg"
    >
      {!decorative && <title>Repix</title>}
      <PixelRMarkGeometry idPrefix={idPrefix} variant={variant} />

      <g className="repix-wordmark" fill={wordmarkFill}>
        <path fillRule="evenodd" d={WORDMARK_R_PATH} />
        <path fillRule="evenodd" d={WORDMARK_E_PATH} />
        <path fillRule="evenodd" d={WORDMARK_P_PATH} />
        <rect x="625" y="61" width="33" height="107" rx="1.5" />
        <circle className="repix-wordmark-dot" cx="642" cy="29.5" r="20" />
        <path d={WORDMARK_X_PATH} />
      </g>
    </svg>
  );
}
