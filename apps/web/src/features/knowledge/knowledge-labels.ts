import type {
  ClosureStatus,
  KnowledgeEntryState,
  KnowledgeEntryType,
  KnowledgeTyped,
  PolicyKind,
} from '@repix/contracts';
import type { BadgeProps } from '@/components/ui/badge';
import {
  CalendarIcon,
  DocumentTextIcon,
  MapPointIcon,
  QuestionCircleIcon,
  TagPriceIcon,
} from '@/components/ui/icons';
import type { MessageKey } from '@/lib/i18n/messages';

export const KNOWLEDGE_TYPES: readonly KnowledgeEntryType[] = [
  'service',
  'faq',
  'policy',
  'branch',
  'closure',
];

export const TYPE_META: Record<
  KnowledgeEntryType,
  { labelKey: MessageKey; addKey: MessageKey; emptyKey: MessageKey; icon: typeof TagPriceIcon }
> = {
  service: {
    labelKey: 'knowledgeTypeService',
    addKey: 'knowledgeAddService',
    emptyKey: 'knowledgeEmptyService',
    icon: TagPriceIcon,
  },
  faq: {
    labelKey: 'knowledgeTypeFaq',
    addKey: 'knowledgeAddFaq',
    emptyKey: 'knowledgeEmptyFaq',
    icon: QuestionCircleIcon,
  },
  policy: {
    labelKey: 'knowledgeTypePolicy',
    addKey: 'knowledgeAddPolicy',
    emptyKey: 'knowledgeEmptyPolicy',
    icon: DocumentTextIcon,
  },
  branch: {
    labelKey: 'knowledgeTypeBranch',
    addKey: 'knowledgeAddBranch',
    emptyKey: 'knowledgeEmptyBranch',
    icon: MapPointIcon,
  },
  closure: {
    labelKey: 'knowledgeTypeClosure',
    addKey: 'knowledgeAddClosure',
    emptyKey: 'knowledgeEmptyClosure',
    icon: CalendarIcon,
  },
};

export const POLICY_KIND_KEYS: Record<PolicyKind, MessageKey> = {
  booking: 'knowledgePolicyBooking',
  cancellation: 'knowledgePolicyCancellation',
  delivery: 'knowledgePolicyDelivery',
  returns: 'knowledgePolicyReturns',
  payment: 'knowledgePolicyPayment',
  other: 'knowledgePolicyOther',
};

/** State is always written as a word; color only supports it. */
export const STATE_BADGES: Record<
  KnowledgeEntryState,
  { key: MessageKey; variant: NonNullable<BadgeProps['variant']> }
> = {
  draft: { key: 'knowledgeStateDraft', variant: 'warning' },
  approved: { key: 'knowledgeStateApproved', variant: 'success' },
  archived: { key: 'knowledgeStateArchived', variant: 'outline' },
};

export const CLOSURE_STATUS_BADGES: Record<
  ClosureStatus,
  { key: MessageKey; variant: NonNullable<BadgeProps['variant']> }
> = {
  upcoming: { key: 'knowledgeClosureUpcoming', variant: 'info' },
  active: { key: 'knowledgeClosureActive', variant: 'error' },
  past: { key: 'knowledgeClosurePast', variant: 'outline' },
};

/** The line that names an entry in lists and results. */
export function entryTitle(entry: KnowledgeTyped): string {
  switch (entry.type) {
    case 'service':
    case 'branch':
      return entry.content.name;
    case 'faq':
      return entry.content.question;
    case 'policy':
    case 'closure':
      return entry.content.title;
    default: {
      const unreachable: never = entry;
      return unreachable;
    }
  }
}
