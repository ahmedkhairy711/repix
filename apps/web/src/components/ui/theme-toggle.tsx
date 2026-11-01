import type { ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useTheme } from '@/lib/theme/theme-provider';
import { Button } from './button';
import { MoonIcon, SunIcon } from './icons';

export function ThemeToggleButton(): ReactElement {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const label = theme === 'dark' ? t('switchToLightMode') : t('switchToDarkMode');
  const Icon = theme === 'dark' ? SunIcon : MoonIcon;

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="w-9 px-0"
    >
      <Icon key={theme} aria-hidden="true" className="repix-icon-swap size-4" />
    </Button>
  );
}
