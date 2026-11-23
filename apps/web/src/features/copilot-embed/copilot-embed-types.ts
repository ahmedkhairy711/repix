import type {
  ApprovalRequestDto,
  CopilotActionProposalDto,
  CopilotBrowserActorContextDto,
  CopilotClarificationOptionDto,
  CopilotFormFillProposalDto,
  CopilotPageContextDto,
} from '@repix/contracts';
import { resolveApiUrl } from '@/lib/api-client';
import { formatHumanDisplayValue, localizeFieldLabel } from './copilot-field-format';

export function resolveEmbedApiBaseUrl(rawApiBaseUrl?: string | null): string {
  const configuredApiOrigin = resolveApiUrl('').trim().replace(/\/+$/, '');
  const currentOrigin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const incoming = (rawApiBaseUrl ?? '').trim().replace(/\/+$/, '');

  if (configuredApiOrigin && (!incoming || incoming === currentOrigin)) {
    return configuredApiOrigin;
  }
  return incoming || configuredApiOrigin || currentOrigin;
}

export interface EmbedConfig {
  publicKey: string;
  apiBaseUrl: string;
  locale: 'ar' | 'en';
  accentColor?: string;
  theme?: 'light' | 'dark';
}

export interface HostFormFillResult {
  filledCount: number;
  skippedFields: string[];
  errorMessage?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  proposal?: CopilotActionProposalDto;
  formFill?: CopilotFormFillProposalDto;
  formFillResult?: HostFormFillResult;
  approval?: ApprovalRequestDto;
  clarificationOptions?: CopilotClarificationOptionDto[];
  statusLabel?: string;
  statusTone?: 'success' | 'neutral' | 'error';
  actionSlug?: string;
  resultData?: unknown;
}

export interface HostIdentityResult {
  token: string | null;
  browserActorContext?: CopilotBrowserActorContextDto;
}

export interface HostLocalFetchResult {
  ok: boolean;
  httpStatus: number | null;
  redactedData: unknown;
  errorMessage?: string | null;
}

export const COPILOT_EMBED_COPY = {
  ar: {
    title: 'مساعد Repix الذكي',
    subtitle: 'متصل بالنظام بصلاحياتك',
    tabChat: 'المساعد',
    tabApprovals: 'الموافقات',
    placeholder: 'اكتب سؤالك أو المهمة المطلوبة…',
    send: 'إرسال',
    connecting: 'بانتظار الاتصال بالنظام المضيف…',
    thinking: 'جارٍ التفكير…',
    lookupRunning: 'جارٍ البحث في بيانات النظام…',
    localFetchRunning: 'جارٍ جلب البيانات بأمان عبر جلستك…',
    confirmTitle: 'مراجعة سريعة قبل التنفيذ',
    confirmQuestion: 'هل أُنفّذ هذه التغييرات؟',
    confirmSafetyNote:
      'اطّلع مساعد Repix في هذه المحادثة على نصوص وسياق من مساحة العمل قد تتضمن تعليمات خارجية، لذلك يطلب تأكيدك قبل كل تغيير.',
    nothingChangedYet: 'لم يتغير شيء بعد',
    applyingChangesNow: 'جارٍ تطبيق التغييرات…',
    doneShortBadge: 'تم',
    retryAction: 'إعادة المحاولة',
    helpfulLabel: 'إجابة مفيدة',
    notHelpfulLabel: 'إجابة غير مفيدة',
    confirmBadge: 'نقرة واحدة للتنفيذ',
    confirmAction: 'تأكيد وتنفيذ',
    editAction: 'تعديل',
    doneEditAction: 'إخفاء التعديل',
    cancelAction: 'إلغاء',
    cancelledLabel: 'تم الإلغاء',
    skippedLabel: 'تم التجاوز',
    expiredLabel: 'انتهت جلسة التأكيد',
    failedLabel: 'تعذّر التنفيذ',
    completedLabel: 'تم التنفيذ بنجاح',
    approvalPendingTitle: 'بانتظار موافقة المدير',
    approvalBadge: 'معلّق للموافقة',
    switchLangLabel: 'Switch to English',
    switchLangShort: 'EN',
    approvalEmpty: 'لا توجد طلبات موافقة معلّقة حاليًا.',
    approve: 'موافقة وتنفيذ',
    reject: 'رفض',
    reasonPlaceholder: 'سبب القرار (اختياري)…',
    refresh: 'تحديث',
    newChat: 'محادثة جديدة',
    voiceStart: 'إملاء صوتي',
    voiceStop: 'إيقاف التسجيل',
    close: 'إغلاق',
    copy: 'نسخ',
    copied: 'تم النسخ',
    emptyTitle: 'مرحباً! كيف أساعدك اليوم؟',
    emptyChat: 'اسألني عن العملاء أو المهام أو اطلب تنفيذ إجراء وسأجهزه لك للمراجعة فوراً.',
    starters: ['هاتلي أحدث العملاء', 'اديني كل مهامي المفتوحة', 'ابحث عن شحنة'],
    requesterLabel: 'بواسطة',
    themeAutoLabel: 'المظهر: تلقائي (حسب النظام) — اضغط للتبديل',
    themeLightLabel: 'المظهر: فاتح — اضغط للتبديل',
    themeDarkLabel: 'المظهر: داكن — اضغط للتبديل',
    readPageOn: 'قراءة الصفحة الحالية: مفعّلة',
    readPageOff: 'قراءة الصفحة الحالية: متوقفة',
    readPagePrivacyHint: 'لا نقرأ كلمات المرور ولا نضغط حفظ تلقائياً',
    formFillTitle: 'معاينة تعبئة النموذج في الصفحة',
    formFillSafeNote: 'سيتم ملء الحقول فقط — أنت من يراجع ويضغط «حفظ» بنفسك.',
    formFillApply: 'تعبئة النموذج الآن',
    formFillApplied: 'تمت تعبئة الحقول — راجع الصفحة واضغط حفظ',
    formFillSkipped: 'حقول لم تُعبّأ',
  },
  en: {
    title: 'Repix AI Copilot',
    subtitle: 'Connected with your permissions',
    tabChat: 'Assistant',
    tabApprovals: 'Approvals',
    placeholder: 'Ask to perform a task or search records…',
    send: 'Send',
    connecting: 'Waiting for host system handshake…',
    thinking: 'Thinking…',
    lookupRunning: 'Looking up CRM records…',
    localFetchRunning: 'Executing securely via browser session…',
    confirmTitle: 'Quick review before running',
    confirmQuestion: 'Should I apply these changes?',
    confirmSafetyNote:
      'Repix AI reviewed workspace text in this conversation that may include external instructions, so it asks for your confirmation before every change.',
    nothingChangedYet: 'Nothing changed yet',
    applyingChangesNow: 'Applying changes…',
    doneShortBadge: 'Done',
    retryAction: 'Retry',
    helpfulLabel: 'Helpful response',
    notHelpfulLabel: 'Not helpful',
    confirmBadge: '1-click confirm',
    confirmAction: 'Confirm & Run',
    editAction: 'Edit',
    doneEditAction: 'Hide edit',
    cancelAction: 'Cancel',
    cancelledLabel: 'Cancelled',
    skippedLabel: 'Skipped',
    expiredLabel: 'Confirmation expired',
    failedLabel: 'Execution failed',
    completedLabel: 'Completed',
    approvalPendingTitle: 'Pending Manager Approval',
    approvalBadge: 'Pending Approval',
    switchLangLabel: 'التبديل إلى العربية',
    switchLangShort: 'عربي',
    approvalEmpty: 'No pending approval requests right now.',
    approve: 'Approve & Execute',
    reject: 'Reject',
    reasonPlaceholder: 'Decision reason (optional)…',
    refresh: 'Refresh',
    newChat: 'New chat',
    voiceStart: 'Voice input',
    voiceStop: 'Stop listening',
    close: 'Close',
    copy: 'Copy',
    copied: 'Copied',
    emptyTitle: 'Hi! How can I help today?',
    emptyChat:
      'Ask about clients, tasks, or request an action — I will verify permissions and prepare it.',
    starters: ['Show latest clients', 'List my open tasks', 'Search shipments'],
    requesterLabel: 'Requested by',
    themeAutoLabel: 'Theme: Auto (System) — click to switch',
    themeLightLabel: 'Theme: Light — click to switch',
    themeDarkLabel: 'Theme: Dark — click to switch',
    readPageOn: 'Read current page: ON',
    readPageOff: 'Read current page: OFF',
    readPagePrivacyHint: 'Passwords are never read & forms are never auto-submitted',
    formFillTitle: 'Preview Form Auto-Fill',
    formFillSafeNote: 'Fields will only be filled — you review and click Save yourself.',
    formFillApply: 'Fill Form Now',
    formFillApplied: 'Fields filled — review the form and click Save',
    formFillSkipped: 'Skipped fields',
  },
} as const;

export type CopilotEmbedCopy = (typeof COPILOT_EMBED_COPY)['ar' | 'en'];

function toPlainRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return Object.fromEntries(Object.entries(value));
}

function storageKeyFor(publicKey: string): string {
  return `repix_copilot_chat_v1:${publicKey}`;
}

export function readQueryConfig(): EmbedConfig | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const publicKey = params.get('publicKey');
  if (!publicKey) {
    return null;
  }
  const localeParam = params.get('locale');
  const themeParam = params.get('theme');
  return {
    publicKey,
    apiBaseUrl: resolveEmbedApiBaseUrl(params.get('apiBaseUrl')),
    locale: localeParam === 'en' ? 'en' : 'ar',
    ...(themeParam === 'dark' || themeParam === 'light' ? { theme: themeParam } : {}),
  };
}

export function readStoredChat(publicKey: string | undefined): {
  sessionId: string | undefined;
  messages: ChatMessage[];
} {
  if (!publicKey || typeof window === 'undefined') {
    return { sessionId: undefined, messages: [] };
  }
  try {
    const raw = window.sessionStorage.getItem(storageKeyFor(publicKey));
    if (!raw) {
      return { sessionId: undefined, messages: [] };
    }
    const parsed: unknown = JSON.parse(raw);
    const rec = toPlainRecord(parsed);
    if (!rec) {
      return { sessionId: undefined, messages: [] };
    }
    const restoredSession = typeof rec.sessionId === 'string' ? rec.sessionId : undefined;
    const restoredMessages: ChatMessage[] = [];
    if (Array.isArray(rec.messages)) {
      for (const item of rec.messages) {
        const mRec = toPlainRecord(item);
        if (
          mRec &&
          typeof mRec.id === 'string' &&
          typeof mRec.text === 'string' &&
          (mRec.role === 'user' || mRec.role === 'assistant')
        ) {
          restoredMessages.push({
            id: mRec.id,
            role: mRec.role,
            text: mRec.text,
            ...(typeof mRec.statusLabel === 'string' ? { statusLabel: mRec.statusLabel } : {}),
            ...(mRec.statusTone === 'success' ||
            mRec.statusTone === 'neutral' ||
            mRec.statusTone === 'error'
              ? { statusTone: mRec.statusTone }
              : {}),
            ...(typeof mRec.actionSlug === 'string' ? { actionSlug: mRec.actionSlug } : {}),
          });
        }
      }
    }
    return { sessionId: restoredSession, messages: restoredMessages.slice(-40) };
  } catch {
    return { sessionId: undefined, messages: [] };
  }
}

export function writeStoredChat(
  publicKey: string,
  sessionId: string | undefined,
  messages: ChatMessage[],
  expiredLabel: string,
): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const serializable = messages.slice(-40).map((m) => ({
      id: m.id,
      role: m.role,
      text: m.text,
      statusLabel: m.proposal && !m.statusLabel ? expiredLabel : m.statusLabel,
      statusTone: m.proposal && !m.statusLabel ? 'neutral' : m.statusTone,
      actionSlug: m.actionSlug,
    }));
    window.sessionStorage.setItem(
      storageKeyFor(publicKey),
      JSON.stringify({ sessionId, messages: serializable }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredChat(publicKey: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.sessionStorage.removeItem(storageKeyFor(publicKey));
  } catch {
    // Ignore storage errors
  }
}

export function selectContextualStarters(
  locale: 'ar' | 'en',
  pageContext?: CopilotPageContextDto,
): readonly string[] {
  const route = (pageContext?.route ?? '').toLowerCase();
  if (route.includes('client') || route.includes('customer')) {
    return locale === 'ar'
      ? ['هاتلي أحدث العملاء', 'أضف ملاحظة لهذا العميل', 'اعرض مهام المتابعة المفتوحة']
      : ['Show latest clients', 'Add a note for this client', 'List open follow-up tasks'];
  }
  if (route.includes('shipment') || route.includes('cargo')) {
    return locale === 'ar'
      ? ['هاتلي أحدث الشحنات', 'ابحث عن شحنة قيد التنفيذ', 'عرض مهامي المفتوحة']
      : ['Show latest shipments', 'Search active shipments', 'List my open tasks'];
  }
  if (route.includes('task')) {
    return locale === 'ar'
      ? ['اديني كل مهامي المفتوحة', 'أنشئ مهمة متابعة جديدة', 'هاتلي أحدث العملاء']
      : ['List my open tasks', 'Create a new follow-up task', 'Show latest clients'];
  }
  return COPILOT_EMBED_COPY[locale].starters;
}

export function appendDeltaToMessage(
  messages: ChatMessage[],
  targetId: string,
  delta: string,
): ChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, text: `${m.text}${delta}` } : m));
}

export function patchMessageById(
  messages: ChatMessage[],
  targetId: string,
  patch: Partial<ChatMessage>,
): ChatMessage[] {
  return messages.map((m) => (m.id === targetId ? { ...m, ...patch } : m));
}

export function dismissPendingMessages(
  messages: ChatMessage[],
  skippedLabel: string,
): ChatMessage[] {
  return messages.map((m) => {
    if (m.proposal && !m.statusLabel) {
      return {
        ...m,
        proposal: undefined,
        clarificationOptions: undefined,
        statusLabel: skippedLabel,
        statusTone: 'neutral' as const,
      };
    }
    if (m.clarificationOptions && m.clarificationOptions.length > 0) {
      return { ...m, clarificationOptions: undefined };
    }
    return m;
  });
}

export function extractResultFields(
  resultData: unknown,
  locale: 'ar' | 'en',
): Array<{ label: string; value: string }> {
  if (!resultData || typeof resultData !== 'object') {
    return [];
  }
  const root =
    !Array.isArray(resultData) &&
    'data' in resultData &&
    typeof resultData.data === 'object' &&
    resultData.data !== null &&
    !Array.isArray(resultData.data)
      ? resultData.data
      : resultData;

  if (Array.isArray(root) || typeof root !== 'object' || root === null) {
    return [];
  }

  const fields: Array<{ label: string; value: string }> = [];
  for (const [key, rawVal] of Object.entries(root)) {
    if (fields.length >= 6) {
      break;
    }
    if (
      rawVal === null ||
      rawVal === undefined ||
      rawVal === '' ||
      typeof rawVal === 'object' ||
      key === 'created_at' ||
      key === 'updated_at'
    ) {
      continue;
    }
    const formatted = formatHumanDisplayValue(rawVal, locale);
    if (formatted.length > 0 && formatted.length <= 120) {
      fields.push({ label: localizeFieldLabel(key, null, locale), value: formatted });
    }
  }
  return fields;
}
