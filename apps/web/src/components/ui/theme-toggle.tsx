import type { MouseEvent, ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useTheme } from '@/lib/theme/theme-provider';
import { Button } from './button';
import { MoonIcon, SunIcon } from './icons';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

async function runCircularReveal(
  ready: Promise<void>,
  x: number,
  y: number,
  maxRadius: number,
): Promise<void> {
  await ready;
  if (typeof document.documentElement.animate === 'function') {
    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${String(x)}px ${String(y)}px)`,
          `circle(${String(Math.ceil(maxRadius))}px at ${String(x)}px ${String(y)}px)`,
        ],
      },
      {
        duration: 420,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        pseudoElement: '::view-transition-new(root)',
      },
    );
  }
}

export function ThemeToggleButton(): ReactElement {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const label = theme === 'dark' ? t('switchToLightMode') : t('switchToDarkMode');
  const Icon = theme === 'dark' ? SunIcon : MoonIcon;

  const handleToggle = (event: MouseEvent<HTMLButtonElement>): void => {
    if (prefersReducedMotion() || typeof document.startViewTransition !== 'function') {
      toggleTheme();
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );

    const transition = document.startViewTransition(() => {
      toggleTheme();
    });
    void runCircularReveal(transition.ready, x, y, maxRadius);
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="w-9 px-0"
    >
      <Icon key={theme} aria-hidden="true" className="repix-icon-swap size-4" />
    </Button>
  );
}
