import {
  ActionRiskTier,
  type ActionDefinitionDto,
  type CopilotPageContextDto,
} from '@repix/contracts';

export const DEFAULT_MAX_ROUTED_TOOLS = 16;

/**
 * Bilingual Arabic/English CRM domain synonym expansion so Arabic user queries
 * accurately match English OpenAPI/Postman slugs and paths even across 100+ tools.
 */
const DOMAIN_SYNONYMS: ReadonlyArray<readonly string[]> = [
  [
    'client',
    'clients',
    'customer',
    'customers',
    'lead',
    'leads',
    'عميل',
    'عملاء',
    'العميل',
    'العملاء',
    'زبون',
    'زبائن',
  ],
  [
    'task',
    'tasks',
    'todo',
    'followup',
    'follow_up',
    'مهمة',
    'مهمه',
    'مهام',
    'مهامي',
    'متابعة',
    'تاسك',
  ],
  [
    'shipment',
    'shipments',
    'shipping',
    'cargo',
    'freight',
    'container',
    'شحنة',
    'شحنه',
    'شحنات',
    'الشحن',
    'حاوية',
    'بوليصة',
  ],
  [
    'invoice',
    'invoices',
    'bill',
    'billing',
    'payment',
    'payments',
    'transaction',
    'transactions',
    'accounting',
    'finance',
    'financial',
    'treasury',
    'revenue',
    'expense',
    'expenses',
    'deal',
    'deals',
    'فاتورة',
    'فاتوره',
    'فواتير',
    'دفعة',
    'دفعه',
    'مدفوعات',
    'تحصيل',
    'معاملة',
    'معامله',
    'معاملات',
    'المعاملات',
    'حركة',
    'حركه',
    'حركات',
    'صفقة',
    'صفقه',
    'صفقات',
    'إيراد',
    'ايراد',
    'إيرادات',
    'ايرادات',
    'مصروف',
    'مصروفات',
    'خزينة',
    'خزينه',
    'مالية',
    'ماليه',
    'محاسبة',
    'محاسبه',
  ],
  ['note', 'notes', 'comment', 'comments', 'ملاحظة', 'ملاحظه', 'ملاحظات', 'تعليق'],
  ['approval', 'approvals', 'approve', 'reject', 'موافقة', 'موافقه', 'موافقات', 'اعتماد', 'رفض'],
  ['attendance', 'checkin', 'checkout', 'leave', 'حضور', 'انصراف', 'غياب', 'إجازة', 'اجازه'],
  ['user', 'users', 'employee', 'employees', 'team', 'staff', 'موظف', 'موظفين', 'مستخدم', 'فريق'],
  [
    'report',
    'reports',
    'stats',
    'analytics',
    'summary',
    'dashboard',
    'تقرير',
    'تقارير',
    'إحصائيات',
    'ملخص',
  ],
  ['search', 'find', 'lookup', 'query', 'بحث', 'ابحث', 'دور', 'استعلام'],
  ['create', 'add', 'new', 'إنشاء', 'انشاء', 'اضافة', 'إضافة', 'اضف', 'أضف', 'جديد', 'اعمل'],
  ['update', 'edit', 'modify', 'تعديل', 'تحديث', 'عدل', 'غير'],
  ['delete', 'remove', 'cancel', 'حذف', 'امسح', 'إلغاء', 'الغاء'],
  ['order', 'orders', 'quote', 'quotation', 'طلب', 'طلبات', 'عرض', 'تسعير'],
  ['port', 'ports', 'vessel', 'ميناء', 'موانئ', 'سفينة'],
];

const SYNONYM_LOOKUP = new Map<string, readonly string[]>();
for (const group of DOMAIN_SYNONYMS) {
  for (const term of group) {
    SYNONYM_LOOKUP.set(term, group);
  }
}

function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replaceAll(/[أإآ]/g, 'ا')
    .replaceAll('ة', 'ه')
    .replaceAll('ى', 'ي')
    .trim();
}

function tokenizeText(text: string): string[] {
  const parts = text
    .split(/[^a-zA-Z0-9\u0600-\u06FF]+/)
    .map(normalizeToken)
    .filter((token) => token.length >= 2);
  return [...new Set(parts)];
}

function expandWithSynonyms(tokens: string[]): Set<string> {
  const expanded = new Set<string>();
  for (const token of tokens) {
    expanded.add(token);
    const group = SYNONYM_LOOKUP.get(token);
    if (group) {
      for (const synonym of group) {
        expanded.add(normalizeToken(synonym));
      }
    }
  }
  return expanded;
}

export interface RouteToolsInput {
  permittedActions: ActionDefinitionDto[];
  prompt: string;
  pageContext?: CopilotPageContextDto;
  recentToolNames?: string[];
  maxTools?: number;
}

/**
 * Deterministic, sub-millisecond Smart Tool Router (`019-copilot-pro-ux-and-routing`).
 *
 * SECURITY INVARIANT: Caller MUST apply `filterPermittedActions` BEFORE invoking this router
 * so unauthorized tools can never enter the routed set.
 */
export function routePermittedActions(input: RouteToolsInput): ActionDefinitionDto[] {
  const maxTools = input.maxTools ?? DEFAULT_MAX_ROUTED_TOOLS;
  if (input.permittedActions.length <= maxTools) {
    return input.permittedActions;
  }

  const promptTokens = expandWithSynonyms(tokenizeText(input.prompt));
  const routeTokens = expandWithSynonyms(tokenizeText(input.pageContext?.route ?? ''));
  const entityTokens = expandWithSynonyms(
    tokenizeText(input.pageContext?.activeEntity?.type ?? ''),
  );
  const recentSet = new Set(input.recentToolNames ?? []);

  const scored = input.permittedActions.map((action, index) => {
    let score = 0;

    if (recentSet.has(action.slug)) {
      score += 6;
    }

    const actionTokens = new Set(
      tokenizeText(
        `${action.slug} ${action.displayNameEn} ${action.displayNameAr} ${action.description} ${action.pathTemplate}`,
      ),
    );
    const pathAndSlugTokens = new Set(tokenizeText(`${action.slug} ${action.pathTemplate}`));

    for (const token of routeTokens) {
      if (pathAndSlugTokens.has(token)) {
        score += 8;
      }
    }

    for (const token of entityTokens) {
      if (pathAndSlugTokens.has(token)) {
        score += 6;
      }
    }

    let promptMatches = 0;
    for (const token of promptTokens) {
      if (actionTokens.has(token)) {
        promptMatches += 1;
      }
    }
    score += Math.min(promptMatches, 6) * 5;

    // Slight tie-breaker boost for safe read/search discovery tools
    if (action.riskTier === ActionRiskTier.Tier0Read) {
      score += 2;
      if (action.slug.includes('search') || action.slug.includes('list')) {
        score += 1;
      }
    }

    return { action, score, index };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  return scored.slice(0, maxTools).map((entry) => entry.action);
}
