import { Moon, Sun } from 'lucide-react';
import type { ReactElement } from 'react';
import { useLocale } from '@/lib/i18n/locale-provider';
import { useTheme } from '@/lib/theme/theme-provider';
import { Button } from './button';

export function ThemeToggleButton(): ReactElement {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLocale();
  const label = theme === 'dark' ? t('switchToLightMode') : t('switchToDarkMode');

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="px-2.5"
    >
      {theme === 'dark' ? (
        <Sun aria-hidden="true" className="size-4" />
      ) : (
        <Moon aria-hidden="true" className="size-4" />
      )}
    </Button>
  );
}
