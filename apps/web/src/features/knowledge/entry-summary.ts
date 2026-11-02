import type { KnowledgeTyped } from '@repix/contracts';
import type { MessageKey } from '@/lib/i18n/messages';
import { POLICY_KIND_KEYS } from './knowledge-labels';
import { formatPrice } from './price';

type Translate = (key: MessageKey) => string;

function formatDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

/** One short line under an entry's title in lists and preview results. */
export function entrySummary(
  entry: KnowledgeTyped & { branchName?: string | null },
  t: Translate,
  locale: string,
): string {
  switch (entry.type) {
    case 'service': {
      const price = formatPrice(entry.content.price, locale, {
        onRequest: t('knowledgePriceOnRequest'),
        from: t('knowledgePriceFrom'),
      });
      const duration =
        entry.content.durationMinutes === null
          ? null
          : t('knowledgeDuration').replace(
              '{minutes}',
              entry.content.durationMinutes.toLocaleString(locale === 'ar' ? 'ar-EG' : 'en-US'),
            );
      return [price, duration, entry.content.group].filter(Boolean).join(' · ');
    }
    case 'faq':
      return entry.content.answer;
    case 'policy':
      return `${t(POLICY_KIND_KEYS[entry.content.kind])} · ${entry.content.body}`;
    case 'branch':
      return [entry.content.area, entry.content.workingHours ? null : t('knowledgeSameHours')]
        .filter(Boolean)
        .join(' · ');
    case 'closure': {
      const { startsOn, endsOn } = entry.content;
      const range =
        startsOn === endsOn
          ? formatDay(startsOn, locale)
          : `${formatDay(startsOn, locale)} – ${formatDay(endsOn, locale)}`;
      return `${range} · ${entry.branchName ?? t('knowledgeWholeBusiness')}`;
    }
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}
