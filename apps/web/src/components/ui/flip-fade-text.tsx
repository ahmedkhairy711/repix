import { memo, useEffect, useMemo, useState, type ReactElement } from 'react';
import { cn } from '@/lib/utils';

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

export interface FlipFadeTextProps {
  /** Phrases or words to cycle through cleanly. */
  words: readonly string[];
  /** Interval between phrase transitions in milliseconds (default: 2400). */
  intervalMs?: number;
  /** Additional classes for the outer wrapper. */
  className?: string;
  /** Additional classes for the animated text span. */
  textClassName?: string;
  /** Stagger delay per token in milliseconds (default: 45). */
  staggerMs?: number;
}

interface TokenProps {
  token: string;
  delayMs: number;
}

const FlipToken = memo(function FlipToken({ token, delayMs }: TokenProps): ReactElement {
  return (
    <span className="repix-flip-token" style={{ animationDelay: `${String(delayMs)}ms` }}>
      {token === ' ' ? '\u00A0' : token}
    </span>
  );
});

/**
 * 3D flip-and-blur cycling text primitive.
 * Automatically animates Arabic text word-by-word so cursive ligatures never break,
 * while animating Latin strings character-by-character with crisp 3D depth.
 */
export function FlipFadeText({
  words,
  intervalMs = 2400,
  className,
  textClassName,
  staggerMs = 42,
}: FlipFadeTextProps): ReactElement {
  const safeWords = words.length > 0 ? words : ['Repix'];
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (safeWords.length <= 1) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % safeWords.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs, safeWords.length]);

  const currentWord = safeWords[index % safeWords.length] ?? safeWords[0] ?? '';

  const tokens = useMemo(() => {
    // Keep Arabic words intact so connected cursive letters render naturally.
    if (ARABIC_CHAR_REGEX.test(currentWord)) {
      return currentWord
        .split(' ')
        .flatMap((word, i, arr) => (i < arr.length - 1 ? [word, ' '] : [word]));
    }
    return Array.from(currentWord);
  }, [currentWord]);

  const stepDelay = ARABIC_CHAR_REGEX.test(currentWord) ? staggerMs * 1.6 : staggerMs;

  return (
    <span
      className={cn('inline-flex items-center', className)}
      style={{ perspective: '900px' }}
      aria-live="polite"
    >
      <span
        key={`${String(index)}:${currentWord}`}
        className={cn('inline-flex flex-wrap items-center', textClassName)}
      >
        {tokens.map((token, tokenIndex) => (
          <FlipToken
            key={`${String(tokenIndex)}:${token}`}
            token={token}
            delayMs={Math.round(tokenIndex * stepDelay)}
          />
        ))}
      </span>
    </span>
  );
}
