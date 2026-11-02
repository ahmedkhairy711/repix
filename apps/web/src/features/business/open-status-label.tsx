import type { WeeklyHours } from '@repix/contracts';
import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { CheckCircleIcon, ClockCircleIcon } from '@/components/ui/icons';
import { formatClock } from '@/lib/format-clock';
import { useLocale } from '@/lib/i18n/locale-provider';
import { WEEKDAY_LABEL_KEYS } from '@/lib/i18n/weekdays';
import { cn } from '@/lib/utils';
import { computeOpenStatus } from './open-status';

const REFRESH_MS = 60_000;

export function OpenStatusLabel({
  hours,
  timezone,
  className,
}: {
  hours: WeeklyHours;
  timezone: string;
  className?: string;
}): ReactElement {
  const { locale, t } = useLocale();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), REFRESH_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const status = useMemo(() => computeOpenStatus(hours, now, timezone), [hours, now, timezone]);

  let text: string;
  switch (status.state) {
    case 'always_open':
      text = t('statusAlwaysOpen');
      break;
    case 'open':
      text = t('statusOpenCloses').replace('{time}', formatClock(status.closesAt, locale));
      break;
    case 'closed':
      text = t('statusClosedOpens')
        .replace('{day}', t(WEEKDAY_LABEL_KEYS[status.opensOn]))
        .replace('{time}', formatClock(status.opensAt, locale));
      break;
    case 'closed_indefinitely':
      text = t('statusClosed');
      break;
  }

  const isOpen = status.state === 'open' || status.state === 'always_open';
  const Icon = isOpen ? CheckCircleIcon : ClockCircleIcon;

  return (
    <p className={cn('inline-flex items-center gap-1.5 text-sm font-medium', className)}>
      <Icon aria-hidden="true" className={cn('size-4 shrink-0', isOpen && 'text-success')} />
      <span>{text}</span>
    </p>
  );
}
