import { useState, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { BellIcon } from '@/components/ui/icons';
import { haptic } from '@/lib/haptics';
import { useLocale } from '@/lib/i18n/locale-provider';

/** Asks for browser notification permission only when the member chooses to. */
export function NotificationsToggle(): ReactElement | null {
  const { t } = useLocale();
  const [permission, setPermission] = useState<NotificationPermission | null>(() =>
    typeof Notification === 'undefined' ? null : Notification.permission,
  );

  if (permission !== 'default') {
    return null;
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => {
        haptic('tap');
        void Notification.requestPermission().then(setPermission);
      }}
    >
      <BellIcon aria-hidden="true" className="size-4" />
      <span>{t('notificationsEnable')}</span>
    </Button>
  );
}
