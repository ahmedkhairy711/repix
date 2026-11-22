import type {
  KnowledgeEntryDto,
  ServicePrice,
  WorkspaceKnowledgeActionLinkDto,
} from '@repix/contracts';

export interface ProfileSummaryRow {
  category: string | null;
  categoryCustomLabel: string | null;
  description: string | null;
  publicPhone: string | null;
  businessEmail: string | null;
  website: string | null;
  governorateCity: string | null;
  streetAddress: string | null;
}

function formatPrice(price: ServicePrice): string {
  switch (price.kind) {
    case 'fixed':
      return `${String(price.amountMinor / 100)} EGP`;
    case 'from':
      return `from ${String(price.amountMinor / 100)} EGP`;
    case 'range':
      return `${String(price.minMinor / 100)}–${String(price.maxMinor / 100)} EGP`;
    case 'on_request':
      return 'price on request';
    default:
      return 'price on request';
  }
}

export function entryTitle(entry: KnowledgeEntryDto): string {
  switch (entry.type) {
    case 'service':
      return entry.content.name;
    case 'faq':
      return entry.content.question;
    case 'policy':
      return entry.content.title;
    case 'branch':
      return entry.content.name;
    case 'closure':
      return entry.content.title;
    default:
      return '';
  }
}

export function formatEntryForPrompt(entry: KnowledgeEntryDto): string {
  switch (entry.type) {
    case 'service': {
      const desc = entry.content.description ? ` — ${entry.content.description}` : '';
      return `[Service] ${entry.content.name} (${formatPrice(entry.content.price)})${desc}`;
    }
    case 'faq':
      return `[FAQ] Q: ${entry.content.question}\nA: ${entry.content.answer}`;
    case 'policy':
      return `[Policy: ${entry.content.kind}] ${entry.content.title}: ${entry.content.body}`;
    case 'branch': {
      const details = [entry.content.area, entry.content.streetAddress, entry.content.phone]
        .filter(Boolean)
        .join(' | ');
      return `[Branch] ${entry.content.name}: ${details}`;
    }
    case 'closure': {
      const scope = entry.branchName ? ` (${entry.branchName})` : ' (all branches)';
      return `[Closure] ${entry.content.title}${scope}: ${entry.content.startsOn} to ${entry.content.endsOn}`;
    }
    default:
      return '';
  }
}

export function buildProfileBlock(
  workspaceName: string,
  profile: ProfileSummaryRow | null,
): string | null {
  if (!profile) {
    return null;
  }
  const lines = [
    profile.description ? `Description: ${profile.description}` : null,
    profile.categoryCustomLabel || profile.category
      ? `Category: ${profile.categoryCustomLabel ?? profile.category}`
      : null,
    profile.governorateCity || profile.streetAddress
      ? `Address: ${[profile.governorateCity, profile.streetAddress].filter(Boolean).join(', ')}`
      : null,
    profile.publicPhone ? `Phone: ${profile.publicPhone}` : null,
    profile.businessEmail ? `Email: ${profile.businessEmail}` : null,
    profile.website ? `Website: ${profile.website}` : null,
  ].filter((line): line is string => line !== null);

  if (lines.length === 0) {
    return null;
  }
  return `Business Profile (${workspaceName}):\n${lines.join('\n')}`;
}

const GREETING_AR_REGEX =
  /(صباح الخير|صباح النور|مساء الخير|السلام عليكم|أهلا|اهلا|مرحبا|مرحبًا|ازيك|إزيك|ايه الاخبار|إيه الأخبار)/i;
const GREETING_EN_REGEX = /^(hi|hello|hey|good morning|good evening|good afternoon)\b/i;

export function buildEmptyKnowledgeReply(
  workspaceName: string,
  locale: 'ar' | 'en',
  message: string,
): { reply: string; actions: WorkspaceKnowledgeActionLinkDto[] } {
  if (locale === 'ar') {
    const greeting = GREETING_AR_REGEX.test(message)
      ? 'صباح النور وأهلاً بك!'
      : 'أهلاً بك في مساعد Repix!';
    return {
      reply: `${greeting} مساحة عمل **"${workspaceName}"** لا تحتوي بعد على عناصر معتمدة في قاعدة المعرفة أو تفاصيل في ملف النشاط.\n\nاختر خطوتك الأولى مباشرة من الأزرار بالأسفل للبدء خلال ثوانٍ:`,
      actions: [
        { label: 'فتح قاعدة المعرفة', to: '/app/knowledge', variant: 'primary' },
        { label: 'إكمال ملف النشاط', to: '/app/settings/business', variant: 'outline' },
        { label: 'ربط نظام CRM', to: '/app/copilot', variant: 'outline' },
      ],
    };
  }
  const greeting = GREETING_EN_REGEX.test(message) ? 'Hello and welcome!' : 'Welcome to Repix!';
  return {
    reply: `${greeting} **"${workspaceName}"** does not have any approved Knowledge Base entries or business profile details yet.\n\nJump straight to any setup screen below to get started in seconds:`,
    actions: [
      { label: 'Open Knowledge Base', to: '/app/knowledge', variant: 'primary' },
      { label: 'Complete Business Profile', to: '/app/settings/business', variant: 'outline' },
      { label: 'Connect CRM', to: '/app/copilot', variant: 'outline' },
    ],
  };
}
