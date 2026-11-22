import type {
  KnowledgeEntryDto,
  ServicePrice,
  WorkspaceKnowledgeCitationDto,
} from '@repix/contracts';
import { entryTitle } from './workspace-knowledge-prompt.js';

export const DETERMINISTIC_SOLVER_PROVIDER = 'deterministic-solver';
export const DETERMINISTIC_SOLVER_MODEL = 'repix-solver-v1';

export interface DeterministicSolveInput {
  workspaceName: string;
  locale: 'ar' | 'en';
  message: string;
  entries: KnowledgeEntryDto[];
  profileBlock: string | null;
}

export interface DeterministicSolveResult {
  reply: string;
  citations: WorkspaceKnowledgeCitationDto[];
  provider: typeof DETERMINISTIC_SOLVER_PROVIDER;
  model: typeof DETERMINISTIC_SOLVER_MODEL;
}

const COMPLEX_INTENT_REGEX =
  /(اكتب|صيغ|ترجم|قارن|حلل|اقترح|خطه|خطة|جدول|ايميل|إيميل|بريد|رسالة عميل|write\b|draft\b|translate\b|compare\b|analy[sz]e\b|compose\b|email\b|script\b|explain why)/i;

const GREETING_ONLY_REGEX =
  /^(صباح الخير|صباح النور|مساء الخير|مساء النور|السلام عليكم|أهلا|اهلا|مرحبا|مرحبًا|ازيك|إزيك|ايه الاخبار|إيه الأخبار|مساعدة|ساعدني|hi|hello|hey|good morning|good evening|good afternoon|help)[!؟?.\s]*$/i;

const SERVICES_INTENT_REGEX =
  /(الخدمات|خدمات|الأسعار|الاسعار|أسعار|اسعار|سعر|باقات|services?\b|prices?\b|pricing\b|catalog\b|fees?\b)/i;

const POLICIES_INTENT_REGEX =
  /(السياسات|سياسات|سياسة|الاسترداد|استرداد|إلغاء|الغاء|الخصم|خصم|قواعد|policies?\b|policy\b|refund\b|cancellation\b|discount\b|terms\b)/i;

const CONTACT_BRANCHES_INTENT_REGEX =
  /(الفروع|فروع|فرع|العنوان|عناوين|عنوان|التواصل|تواصل|تليفون|هاتف|رقم|مواعيد|الإجازات|اجازات|branches?\b|contact\b|address\b|phone\b|location\b|hours?\b|closures?\b)/i;

function formatLocalizedPrice(price: ServicePrice, locale: 'ar' | 'en'): string {
  const currency = locale === 'ar' ? 'ج.م' : 'EGP';
  switch (price.kind) {
    case 'fixed':
      return `${String(price.amountMinor / 100)} ${currency}`;
    case 'from':
      return locale === 'ar'
        ? `تبدأ من ${String(price.amountMinor / 100)} ${currency}`
        : `from ${String(price.amountMinor / 100)} ${currency}`;
    case 'range':
      return `${String(price.minMinor / 100)}–${String(price.maxMinor / 100)} ${currency}`;
    case 'on_request':
      return locale === 'ar' ? 'السعر عند الطلب' : 'price on request';
    default:
      return locale === 'ar' ? 'السعر عند الطلب' : 'price on request';
  }
}

function toCitations(
  entries: KnowledgeEntryDto[],
  includeProfile: boolean,
  workspaceName: string,
): WorkspaceKnowledgeCitationDto[] {
  const citations: WorkspaceKnowledgeCitationDto[] = entries.map((entry) => ({
    id: entry.id,
    title: entryTitle(entry),
    type: entry.type,
  }));
  if (includeProfile) {
    citations.push({ id: 'business-profile', title: workspaceName, type: 'profile' });
  }
  return citations;
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

function findStrongFaqMatch(
  message: string,
  entries: KnowledgeEntryDto[],
): KnowledgeEntryDto | null {
  const queryTokens = new Set(normalizeTokens(message));
  if (queryTokens.size < 2) {
    return null;
  }

  let best: { entry: KnowledgeEntryDto; score: number } | null = null;
  for (const entry of entries) {
    if (entry.type !== 'faq') {
      continue;
    }
    const faqTokens = normalizeTokens(entry.content.question);
    if (faqTokens.length === 0) {
      continue;
    }
    let overlap = 0;
    for (const token of faqTokens) {
      if (queryTokens.has(token)) {
        overlap += 1;
      }
    }
    const ratio = overlap / Math.min(queryTokens.size, faqTokens.length);
    if (overlap >= 2 && ratio >= 0.6 && (!best || ratio > best.score)) {
      best = { entry, score: ratio };
    }
  }
  return best?.entry ?? null;
}

/**
 * Tier 0 Deterministic Knowledge Solver (`039-hybrid-solver-and-open-source-ai`).
 * Answers greetings, direct catalog/policy/contact lookups, and high-confidence FAQ matches
 * strictly from approved PostgreSQL knowledge at $0 token cost and <20ms latency.
 */
export function trySolveKnowledgeDeterministically(
  input: DeterministicSolveInput,
): DeterministicSolveResult | null {
  const trimmed = input.message.trim();
  if (!trimmed || COMPLEX_INTENT_REGEX.test(trimmed)) {
    return null;
  }

  const { workspaceName, locale, entries, profileBlock } = input;
  const isAr = locale === 'ar';

  if (GREETING_ONLY_REGEX.test(trimmed)) {
    const count = entries.length;
    const reply = isAr
      ? `أهلاً بك في مساعد **${workspaceName}**! لدي **${String(count)}** عنصر معتمد في قاعدة المعرفة وجاهز لمساعدتك فوراً.\n\nاسألني عن **الخدمات والأسعار**، أو **السياسات المعتمدة**، أو **بيانات التواصل والفروع**، أو أي سؤال شائع.`
      : `Welcome to **${workspaceName}** Assistant! I have **${String(count)}** approved knowledge entries ready to help.\n\nAsk me about **services & prices**, **company policies**, **branches & contact info**, or any FAQ.`;
    return {
      reply,
      citations: [],
      provider: DETERMINISTIC_SOLVER_PROVIDER,
      model: DETERMINISTIC_SOLVER_MODEL,
    };
  }

  if (SERVICES_INTENT_REGEX.test(trimmed)) {
    const services = entries.filter((e) => e.type === 'service');
    if (services.length > 0) {
      const lines = services.map((entry) => {
        const desc = entry.content.description ? ` — ${entry.content.description}` : '';
        return `- **${entry.content.name}** (${formatLocalizedPrice(entry.content.price, locale)})${desc}`;
      });
      const header = isAr
        ? `الخدمات والأسعار المعتمدة في **${workspaceName}**:`
        : `Approved services and prices for **${workspaceName}**:`;
      return {
        reply: `${header}\n\n${lines.join('\n')}`,
        citations: toCitations(services, false, workspaceName),
        provider: DETERMINISTIC_SOLVER_PROVIDER,
        model: DETERMINISTIC_SOLVER_MODEL,
      };
    }
  }

  if (POLICIES_INTENT_REGEX.test(trimmed)) {
    const policies = entries.filter((e) => e.type === 'policy');
    if (policies.length > 0) {
      const lines = policies.map((entry) => `- **${entry.content.title}:** ${entry.content.body}`);
      const header = isAr
        ? `السياسات المعتمدة في **${workspaceName}**:`
        : `Approved company policies for **${workspaceName}**:`;
      return {
        reply: `${header}\n\n${lines.join('\n')}`,
        citations: toCitations(policies, false, workspaceName),
        provider: DETERMINISTIC_SOLVER_PROVIDER,
        model: DETERMINISTIC_SOLVER_MODEL,
      };
    }
  }

  if (CONTACT_BRANCHES_INTENT_REGEX.test(trimmed)) {
    const branches = entries.filter((e) => e.type === 'branch');
    const closures = entries.filter((e) => e.type === 'closure');
    if (branches.length > 0 || closures.length > 0 || profileBlock) {
      const sections: string[] = [];
      if (profileBlock) {
        const cleanLines = profileBlock
          .split('\n')
          .slice(1)
          .map((line) => `- ${line}`);
        if (cleanLines.length > 0) {
          sections.push(
            `${isAr ? `**ملف النشاط (${workspaceName}):**` : `**Business Profile (${workspaceName}):**`}\n${cleanLines.join('\n')}`,
          );
        }
      }
      if (branches.length > 0) {
        const branchLines = branches.map((entry) => {
          const details = [entry.content.area, entry.content.streetAddress, entry.content.phone]
            .filter(Boolean)
            .join(' · ');
          return `- **${entry.content.name}:** ${details}`;
        });
        sections.push(
          `${isAr ? '**الفروع المعتمدة:**' : '**Approved Branches:**'}\n${branchLines.join('\n')}`,
        );
      }
      if (closures.length > 0) {
        const closureLines = closures.map((entry) => {
          const scope = entry.branchName
            ? ` (${entry.branchName})`
            : isAr
              ? ' (كل الفروع)'
              : ' (all branches)';
          return `- **${entry.content.title}**${scope}: ${entry.content.startsOn} → ${entry.content.endsOn}`;
        });
        sections.push(
          `${isAr ? '**مواعيد الإغلاق القادمة:**' : '**Upcoming Closures:**'}\n${closureLines.join('\n')}`,
        );
      }
      return {
        reply: sections.join('\n\n'),
        citations: toCitations([...branches, ...closures], Boolean(profileBlock), workspaceName),
        provider: DETERMINISTIC_SOLVER_PROVIDER,
        model: DETERMINISTIC_SOLVER_MODEL,
      };
    }
  }

  const faqMatch = findStrongFaqMatch(trimmed, entries);
  if (faqMatch && faqMatch.type === 'faq') {
    return {
      reply: faqMatch.content.answer,
      citations: toCitations([faqMatch], false, workspaceName),
      provider: DETERMINISTIC_SOLVER_PROVIDER,
      model: DETERMINISTIC_SOLVER_MODEL,
    };
  }

  return null;
}
