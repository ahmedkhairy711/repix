import type { ExternalSystemDto } from '@repix/contracts';
import type { ReactElement } from 'react';
import { AnimatedAccordion, AnimatedAccordionItem } from '@/components/ui/animated-accordion';
import { AnimatedButton } from '@/components/ui/animated-button';
import { Badge } from '@/components/ui/badge';
import {
  BoltIcon,
  CheckCircleIcon,
  CopyIcon,
  LetterIcon,
  StarsMinimalisticIcon,
  UserHandUpIcon,
} from '@/components/ui/icons';
import { useLocale } from '@/lib/i18n/locale-provider';
import { ChromeExtensionDownloadCard } from './chrome-extension-download-card';

interface NonTechSetupGuideProps {
  system: ExternalSystemDto;
  canEdit: boolean;
  oneLineSnippet: string;
  developerBrief: string;
  onCopy: (value: string) => Promise<void>;
  onTestHandshake: (system: ExternalSystemDto) => Promise<void>;
  onOpenActionsTab?: () => void;
}

export function NonTechSetupGuide({
  system,
  canEdit,
  oneLineSnippet,
  developerBrief,
  onCopy,
  onTestHandshake,
  onOpenActionsTab,
}: NonTechSetupGuideProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md bg-primary/15 text-primary">
          <UserHandUpIcon className="size-3.5" />
        </span>
        <h3 className="text-sm font-bold text-foreground">
          {isAr
            ? 'أولاً: خطوات الربط السريع لغير التقنيين (٣ خطوات بسيطة بدون كود)'
            : 'Track 1: Simple 3-Step Setup for Non-Technical Users (Zero Coding)'}
        </h3>
      </div>

      <AnimatedAccordion multiple defaultValue={['nt-1', 'nt-2']}>
        <AnimatedAccordionItem
          value="nt-1"
          stepNumber={1}
          title={
            isAr
              ? 'اختر كيف سيفتح موظفوك المساعد الذكي'
              : 'Choose how your team will open the AI Assistant'
          }
          subtitle={
            isAr
              ? 'يمكنك تشغيله فوراً من داخل Repix أو كأيقونة عائمة داخل موقعك'
              : 'Use it immediately inside Repix or as a floating icon inside your website/CRM'
          }
          badge={isAr ? 'دقيقة واحدة' : '1 min'}
          badgeTone="success"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
              <Badge variant="success">
                {isAr ? 'الأسهل — بدون تركيب' : 'Easiest — Zero Install'}
              </Badge>
              <p className="text-xs font-semibold text-foreground">
                {isAr ? '١. من داخل بوابة Repix مباشرة' : '1. Directly Inside Repix Portal'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isAr
                  ? 'افتح تبويب «المساعد الذكي» من القائمة الجانبية واستخدمه على الموبايل أو الكمبيوتر فوراً.'
                  : 'Open "AI Assistant" in the sidebar to query and run CRM tasks on desktop or mobile.'}
              </p>
              <a
                href="/app/assistant"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                <StarsMinimalisticIcon className="size-3.5" />
                <span>{isAr ? 'افتح المساعد الذكي الآن' : 'Open AI Assistant now'}</span>
              </a>
            </div>

            <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.03] p-3.5">
              <Badge variant="outline">
                {isAr ? 'الأشهر للمواقع والـ CRM' : 'Most Popular for CRMs'}
              </Badge>
              <p className="text-xs font-semibold text-foreground">
                {isAr ? '٢. أيقونة عائمة داخل نظامك' : '2. Floating Icon Inside Your CRM'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isAr
                  ? 'سطر واحد يُلصق مرة واحدة في إعدادات موقعك أو Google Tag Manager ليظهر لكل الموظفين.'
                  : 'Paste 1 line in your website footer or Google Tag Manager — live for all employees.'}
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-card p-3.5">
              <Badge variant="outline">
                {isAr ? 'للأنظمة المغلقة (Odoo / Zoho)' : 'For Closed SaaS CRMs'}
              </Badge>
              <p className="text-xs font-semibold text-foreground">
                {isAr ? '٣. إضافة متصفح Chrome للشركات' : '3. Enterprise Chrome Extension'}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {isAr
                  ? 'حمّلها لتشغيل المساعد داخل أي نظام بدون تعديل الكود أو لتسجيل الأفعال تلقائياً.'
                  : 'Download to run Copilot on any CRM with zero code changes or record actions automatically.'}
              </p>
            </div>
          </div>
          <div className="mt-3">
            <ChromeExtensionDownloadCard compact onCopy={onCopy} />
          </div>
        </AnimatedAccordionItem>

        <AnimatedAccordionItem
          value="nt-2"
          stepNumber={2}
          title={
            isAr
              ? 'انسخ سطر التفعيل الجاهز أو أرسله لمسؤول موقعك بضغطة زر'
              : 'Copy the 1-line activation code or send a ready message to your developer'
          }
          subtitle={
            isAr
              ? 'جهزنا لك الكود ورسالة كاملة جاهزة للإرسال على واتساب أو الإيميل'
              : 'We prepared both the 1-line code and a complete message you can forward on WhatsApp/Email'
          }
          badge={isAr ? 'نسخ بضغطة واحدة' : '1-Click Copy'}
        >
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {isAr
                ? 'إذا كنت تستخدم Google Tag Manager أو لوحة تحكم موقعك، انسخ هذا السطر والصقه. أو اضغط «نسخ رسالة جاهزة للمطور» وأرسلها لمسؤول الموقع:'
                : 'Paste this single line into Google Tag Manager / your site header, or click "Copy Ready Message for Developer" and forward it:'}
            </p>
            <pre
              dir="ltr"
              className="overflow-x-auto rounded-xl border border-border bg-muted/60 p-3.5 text-xs leading-relaxed text-foreground"
            >
              <code>{oneLineSnippet}</code>
            </pre>
            <div className="flex flex-wrap items-center gap-2.5">
              <AnimatedButton
                variant="beam"
                icon={<CopyIcon className="size-4" />}
                copyValue={oneLineSnippet}
                copiedLabel={isAr ? 'تم نسخ سطر التفعيل!' : 'Activation Code Copied!'}
                onCopyValue={onCopy}
              >
                {isAr ? 'نسخ سطر التفعيل الجاهز' : 'Copy 1-Line Activation Code'}
              </AnimatedButton>

              <AnimatedButton
                variant="glass"
                icon={<LetterIcon className="size-4 text-primary" />}
                copyValue={developerBrief}
                copiedLabel={isAr ? 'تم نسخ الرسالة الجاهزة للمطور!' : 'Developer Message Copied!'}
                onCopyValue={onCopy}
              >
                {isAr
                  ? 'نسخ رسالة جاهزة لإرسالها للمطور (واتساب / إيميل)'
                  : 'Copy Ready Message for Your Developer'}
              </AnimatedButton>
            </div>
          </div>
        </AnimatedAccordionItem>

        <AnimatedAccordionItem
          value="nt-3"
          stepNumber={3}
          title={
            isAr
              ? 'فعّل المهام المسموحة واختبر الاتصال المباشر'
              : 'Turn on allowed tasks & test your connection'
          }
          subtitle={
            isAr
              ? 'حدّد المهام التي تريد من المساعد تنفيذها وتأكد من جاهزية الربط'
              : 'Choose which actions the assistant can perform and verify connectivity'
          }
          badge={isAr ? 'خطوة أخيرة' : 'Final Step'}
          badgeTone="neutral"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
              {isAr
                ? 'الأكشنز الجديدة تبدأ معطّلة افتراضياً لحمايتك. افتح تبويب «الأكشنز والسياسات» لتفعيل المهام التي تريدها بضغطة زر، أو اضغط هنا لاختبار الاتصال بنظامك الآن.'
                : 'New actions start disabled by default for safety. Open the "Actions & Policies" tab to enable the tasks you want, or test the connection right now.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenActionsTab ? (
                <AnimatedButton
                  variant="glass"
                  size="sm"
                  icon={<CheckCircleIcon className="size-4 text-primary" />}
                  onClick={onOpenActionsTab}
                >
                  {isAr ? 'الانتقال لتفعيل الأكشنز' : 'Go to Enable Actions'}
                </AnimatedButton>
              ) : null}
              {canEdit ? (
                <AnimatedButton
                  variant="beam"
                  size="sm"
                  icon={<BoltIcon className="size-4" />}
                  onClick={() => void onTestHandshake(system)}
                >
                  {t('copilotTestHandshake')}
                </AnimatedButton>
              ) : null}
            </div>
          </div>
        </AnimatedAccordionItem>
      </AnimatedAccordion>
    </section>
  );
}
