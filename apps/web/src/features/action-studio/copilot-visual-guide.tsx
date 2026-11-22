import type { ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  AltArrowDownIcon,
  BoltIcon,
  ChatRoundDotsIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  InfoCircleIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
} from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { cn } from '@/lib/utils';

interface CopilotVisualGuideProps {
  expanded: boolean;
  onToggle: () => void;
}

interface SafetyTierCard {
  id: string;
  dotClass: string;
  badgeVariant: 'success' | 'info' | 'warning' | 'error';
  levelAr: string;
  levelEn: string;
  titleAr: string;
  titleEn: string;
  exampleAr: string;
  exampleEn: string;
}

const SAFETY_TIERS: SafetyTierCard[] = [
  {
    id: 'tier0',
    dotClass: 'bg-success',
    badgeVariant: 'success',
    levelAr: 'المستوى 0 · آمن تماماً',
    levelEn: 'Level 0 · Safe Read',
    titleAr: 'قراءة وعرض فوري',
    titleEn: 'Instant Read',
    exampleAr: 'مثال: البحث عن عميل أو عرض حالة فاتورة.',
    exampleEn: 'Example: Look up a customer or invoice status.',
  },
  {
    id: 'tier1',
    dotClass: 'bg-info',
    badgeVariant: 'info',
    levelAr: 'المستوى 1 · تأكيد الموظف',
    levelEn: 'Level 1 · Employee Confirm',
    titleAr: 'تعديل بسيط بعد التأكيد',
    titleEn: 'Light Edit w/ Confirm',
    exampleAr: 'مثال: إضافة ملاحظة أو تحديث رقم هاتف بعد ضغط «تأكيد».',
    exampleEn: 'Example: Add a note or update a phone after clicking Confirm.',
  },
  {
    id: 'tier2',
    dotClass: 'bg-warning',
    badgeVariant: 'warning',
    levelAr: 'المستوى 2 · موافقة مدير',
    levelEn: 'Level 2 · Manager Approval',
    titleAr: 'قرار حساس يتوقف للموافقة',
    titleEn: 'Sensitive Action (Paused)',
    exampleAr: 'مثال: خصم كبير أو استرداد مبلغ — ينتظر موافقة المدير.',
    exampleEn: 'Example: Big discount or refund — waits for manager approval.',
  },
  {
    id: 'tier3',
    dotClass: 'bg-error',
    badgeVariant: 'error',
    levelAr: 'المستوى 3 · محظور',
    levelEn: 'Level 3 · Blocked',
    titleAr: 'ممنوع على المساعد',
    titleEn: 'Never Allowed',
    exampleAr: 'مثال: حذف قاعدة العملاء أو كشف الأرباح السرية.',
    exampleEn: 'Example: Delete customer records or expose secret margins.',
  },
];

export function CopilotVisualGuide({ expanded, onToggle }: CopilotVisualGuideProps): ReactElement {
  const { locale } = useLocale();
  const isAr = locale === 'ar';

  return (
    <Card className="overflow-hidden border-primary/20 bg-gradient-to-br from-primary/[0.04] via-card to-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <InfoCircleIcon aria-hidden="true" className="size-4.5" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              {isAr
                ? 'كيف يعمل المساعد الذكي داخل نظامك بأمان؟ (شرح مبسّط بالرسم)'
                : 'How Repix Copilot Works Safely (Visual Guide for Everyone)'}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? 'لا تحتاج لأي خبرة برمجية — كل عملية تمر بـ ٤ محطات أمان قبل عرض النتيجة لموظفك.'
                : 'No coding knowledge required — every request passes 4 clear safety checkpoints.'}
            </p>
          </div>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onToggle}>
          <span>
            {expanded
              ? isAr
                ? 'إخفاء الشرح المرئي'
                : 'Hide Visual Guide'
              : isAr
                ? 'عرض الرسم التوضيحي'
                : 'Show Visual Guide'}
          </span>
          <AltArrowDownIcon
            aria-hidden="true"
            className={cn('size-3.5 transition-transform', expanded ? 'rotate-180' : '')}
          />
        </Button>
      </div>

      {expanded ? (
        <div className="mt-5 space-y-5 border-t border-border/70 pt-5">
          {/* 1. 4-Stage Visual Flow Diagram */}
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-foreground">
              {isAr ? 'مسار أي طلب يكتبه الموظف:' : 'Lifecycle of every employee request:'}
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="relative rounded-xl border border-border bg-card p-3.5 shadow-2xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <ChatRoundDotsIcon aria-hidden="true" className="size-4" />
                  </span>
                  <Badge variant="outline">{isAr ? '١. السؤال' : '1. Ask'}</Badge>
                </div>
                <p className="text-xs font-semibold text-foreground">
                  {isAr ? 'الموظف يطلب بلغته الطبيعية' : 'Employee asks in plain language'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {isAr
                    ? '«اعرض طلبات العميل أحمد» أو «أضف خصم 15% للفاتورة».'
                    : '"Show Ahmed\'s orders" or "Apply a 15% discount".'}
                </p>
              </div>

              <div className="relative rounded-xl border border-warning/40 bg-warning/[0.04] p-3.5 shadow-2xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-warning/20 text-foreground">
                    <ShieldUserIcon aria-hidden="true" className="size-4" />
                  </span>
                  <Badge variant="warning">{isAr ? '٢. فحص القواعد' : '2. Guardrails'}</Badge>
                </div>
                <p className="text-xs font-semibold text-foreground">
                  {isAr ? 'بوابة الأمان وقواعد الموافقة' : 'Safety & Policy Gate'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {isAr
                    ? 'نتحقق من صلاحية الموظف، مستوى الخطورة، وقواعدك (مثل طلب موافقة المدير).'
                    : 'Checks employee role, safety tier, and custom rules (e.g. manager approval).'}
                </p>
              </div>

              <div className="relative rounded-xl border border-border bg-card p-3.5 shadow-2xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-info/20 text-foreground">
                    <BoltIcon aria-hidden="true" className="size-4" />
                  </span>
                  <Badge variant="info">{isAr ? '٣. التنفيذ' : '3. Execute'}</Badge>
                </div>
                <p className="text-xs font-semibold text-foreground">
                  {isAr ? 'تنفيذ داخل نظام الـ CRM' : 'Runs inside your CRM'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  {isAr
                    ? 'ينفذ فقط الأدوات التي فعّلتها أنت — وبنفس صلاحيات حساب الموظف.'
                    : "Only runs actions you explicitly enabled, under the user's own access."}
                </p>
              </div>

              <div className="relative rounded-xl border border-success/40 bg-success/[0.04] p-3.5 shadow-2xs">
                <div className="mb-2 flex items-center justify-between">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-success/20 text-foreground">
                    <StarsMinimalisticIcon aria-hidden="true" className="size-4" />
                  </span>
                  <Badge variant="success">
                    {isAr ? '٤. حماية البيانات' : '4. Privacy Shield'}
                  </Badge>
                </div>
                <p className="text-xs font-semibold text-foreground">
                  {isAr ? 'إخفاء البيانات السرية تلقائياً' : 'Sensitive data masked'}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                  <span className="inline-flex items-center gap-0.5 rounded bg-success/15 px-1.5 py-0.5 text-foreground">
                    <CheckCircleIcon aria-hidden="true" className="size-3" />
                    {isAr ? 'الاسم والحالة' : 'Name & Status'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 rounded bg-error/15 px-1.5 py-0.5 text-foreground line-through">
                    <CloseCircleIcon aria-hidden="true" className="size-3" />
                    {isAr ? 'الأرباح والسرية' : 'Profit & Secrets'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 2. Visual 4-Level Safety Ladder */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                {isAr
                  ? 'دليل مستويات الأمان الأربعة (كيف تتحكم في كل أداة):'
                  : 'The 4 Safety Levels (How you control every action):'}
              </p>
              <span className="text-[11px] text-muted-foreground">
                {isAr ? 'من الأكثر أماناً ← إلى المحظور' : 'Safest → Strictly Blocked'}
              </span>
            </div>

            {/* Colored spectrum bar */}
            <div
              aria-hidden="true"
              className="grid h-1.5 grid-cols-4 gap-1 overflow-hidden rounded-full"
            >
              <div className="rounded-full bg-success" />
              <div className="rounded-full bg-info" />
              <div className="rounded-full bg-warning" />
              <div className="rounded-full bg-error" />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {SAFETY_TIERS.map((tier) => (
                <div
                  key={tier.id}
                  className="space-y-1.5 rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={cn('size-2 rounded-full', tier.dotClass)} />
                    <Badge variant={tier.badgeVariant}>{isAr ? tier.levelAr : tier.levelEn}</Badge>
                  </div>
                  <p className="text-xs font-semibold text-foreground">
                    {isAr ? tier.titleAr : tier.titleEn}
                  </p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    {isAr ? tier.exampleAr : tier.exampleEn}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
