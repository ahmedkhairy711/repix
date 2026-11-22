import { ExecutionMode, type ExternalSystemDto } from '@repix/contracts';
import { useMemo, useState, type ReactElement } from 'react';
import { AnimatedAccordion, AnimatedAccordionItem } from '@/components/ui/animated-accordion';
import { AnimatedButton } from '@/components/ui/animated-button';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  CopyIcon,
  CpuBoltIcon,
  GlobalIcon,
  ShieldUserIcon,
  StarsMinimalisticIcon,
  UserHandUpIcon,
} from '@/components/ui/icons';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { resolveApiUrl } from '@/lib/api-client';
import { useLocale } from '@/lib/i18n/locale-provider';
import { MODE_LABELS } from './action-studio-constants';
import { NonTechSetupGuide } from './non-tech-setup-guide';
import { generateSetupSnippet, type SnippetStack } from './setup-snippets';

type GuidePersona = 'all' | 'non_tech' | 'developer';

interface IntegrationGuideCardProps {
  system: ExternalSystemDto;
  canEdit: boolean;
  onCopy: (value: string) => Promise<void>;
  onTestHandshake: (system: ExternalSystemDto) => Promise<void>;
  onUpgradeMode: (system: ExternalSystemDto, nextMode: ExecutionMode) => Promise<void>;
  onOpenActionsTab?: () => void;
}

function buildDeveloperShareBrief(
  system: ExternalSystemDto,
  oneLineSnippet: string,
  locale: 'ar' | 'en',
): string {
  if (locale === 'ar') {
    return [
      `مرحباً، نريد تركيب مساعد Repix الذكي على نظامنا (${system.name} - ${system.baseUrl}).`,
      `التركيب يتم في دقيقة واحدة فقط عن طريق إضافة سطر واحد قبل إغلاق </body> في القالب الرئيسي (أو عبر Google Tag Manager):`,
      '',
      oneLineSnippet,
      '',
      `مفتاح النظام العام (Public Key): ${system.publicKey}`,
      'شكراً لك!',
    ].join('\n');
  }
  return [
    `Hi! We want to embed the Repix AI Copilot on our system (${system.name} - ${system.baseUrl}).`,
    `It takes 1 minute — just paste this single <script> tag before </body> in the main layout (or via Google Tag Manager):`,
    '',
    oneLineSnippet,
    '',
    `System Public Key: ${system.publicKey}`,
    'Thank you!',
  ].join('\n');
}

export function IntegrationGuideCard({
  system,
  canEdit,
  onCopy,
  onTestHandshake,
  onUpgradeMode,
  onOpenActionsTab,
}: IntegrationGuideCardProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [persona, setPersona] = useState<GuidePersona>('all');
  const [snippetStack, setSnippetStack] = useState<SnippetStack>('html_one_liner');

  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://app.repix.ai';
  const apiOrigin = resolveApiUrl('').trim().replace(/\/+$/, '') || origin;

  const oneLineSnippet = useMemo(
    () =>
      generateSetupSnippet(
        'html_one_liner',
        system.publicKey,
        system.executionMode,
        origin,
        apiOrigin,
      ),
    [apiOrigin, origin, system.executionMode, system.publicKey],
  );

  const snippetCode = useMemo(
    () =>
      generateSetupSnippet(snippetStack, system.publicKey, system.executionMode, origin, apiOrigin),
    [apiOrigin, origin, snippetStack, system.executionMode, system.publicKey],
  );

  const developerBrief = useMemo(
    () => buildDeveloperShareBrief(system, oneLineSnippet, locale),
    [locale, oneLineSnippet, system],
  );

  return (
    <Card className="space-y-6 border-primary/25 p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <CardHeader className="p-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-lg">
              {t('copilotSetupSnippetsTitle')} — {system.name}
            </CardTitle>
            <Badge variant="success">{MODE_LABELS[system.executionMode][locale]}</Badge>
          </div>
          <CardDescription className="mt-1">
            {isAr
              ? 'اختر الشرح المبسط خطوة بخطوة (لغير التقنيين بدون أي برمجة) أو دليل المطورين الكامل.'
              : 'Follow the 3-step no-code guide for non-technical teams or the full developer integration reference.'}
          </CardDescription>
        </CardHeader>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-muted/50 p-1">
          {(
            [
              {
                id: 'all' as const,
                label: isAr ? 'الكل (مبسّط + للمطور)' : 'All Guides',
                icon: <StarsMinimalisticIcon className="size-3.5" />,
              },
              {
                id: 'non_tech' as const,
                label: isAr ? 'لغير التقنيين (بدون برمجة)' : 'For Non-Technical Users',
                icon: <UserHandUpIcon className="size-3.5" />,
              },
              {
                id: 'developer' as const,
                label: isAr ? 'للمطورين (الأكواد والـ API)' : 'For Developers',
                icon: <CpuBoltIcon className="size-3.5" />,
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPersona(item.id)}
              className={
                persona === item.id
                  ? 'inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-2xs transition-all'
                  : 'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground'
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </div>

      {persona !== 'developer' ? (
        <NonTechSetupGuide
          system={system}
          canEdit={canEdit}
          oneLineSnippet={oneLineSnippet}
          developerBrief={developerBrief}
          onCopy={onCopy}
          onTestHandshake={onTestHandshake}
          onOpenActionsTab={onOpenActionsTab}
        />
      ) : null}

      {persona !== 'non_tech' ? (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-md bg-primary/15 text-primary">
              <CpuBoltIcon className="size-3.5" />
            </span>
            <h3 className="text-sm font-bold text-foreground">
              {isAr
                ? 'ثانياً: دليل المطورين المتقدم وأكواد الربط (Developer SDK & Backend Adapters)'
                : 'Track 2: Developer Architecture & Stack Integration Snippets'}
            </h3>
          </div>

          <AnimatedAccordion multiple defaultValue={['dev-1', 'dev-2']}>
            <AnimatedAccordionItem
              value="dev-1"
              icon={<GlobalIcon className="size-4" />}
              title={
                isAr
                  ? '١. أكواد الربط الجاهزة حسب تقنية نظامك (Frontend & Backend Snippets)'
                  : '1. Ready-to-Paste Stack Snippets (HTML / React / Laravel / Node / .NET / Spring)'
              }
              subtitle={t('copilotSetupSnippetsSubtitle')}
              badge="SDK v1"
            >
              <div className="space-y-3">
                <SegmentedTabs
                  label={t('copilotSetupSnippetsTitle')}
                  value={snippetStack}
                  onChange={setSnippetStack}
                  options={[
                    { value: 'html_one_liner', label: '1-Line HTML / GTM' },
                    { value: 'chrome_extension', label: 'Chrome Enterprise' },
                    { value: 'nginx_cloudflare', label: 'Nginx / Cloudflare' },
                    { value: 'react_spa', label: 'React SPA' },
                    { value: 'widget_script', label: 'Custom JS' },
                    { value: 'laravel', label: 'Laravel' },
                    { value: 'nodejs', label: 'Node.js' },
                    { value: 'dotnet', label: '.NET' },
                    { value: 'spring_boot', label: 'Spring Boot' },
                  ]}
                />
                <pre
                  dir="ltr"
                  className="overflow-x-auto rounded-xl border border-border bg-muted/60 p-4 text-xs leading-relaxed text-foreground"
                >
                  <code>{snippetCode}</code>
                </pre>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <AnimatedButton
                    variant="beam"
                    size="sm"
                    icon={<CopyIcon className="size-3.5" />}
                    copyValue={snippetCode}
                    copiedLabel={t('copilotCopiedNotice')}
                    onCopyValue={onCopy}
                  >
                    {t('copilotCopySnippet')}
                  </AnimatedButton>
                  <span dir="ltr" className="font-mono text-[11px] text-muted-foreground">
                    publicKey: {system.publicKey}
                  </span>
                </div>
              </div>
            </AnimatedAccordionItem>

            <AnimatedAccordionItem
              value="dev-2"
              icon={<ShieldUserIcon className="size-4" />}
              title={
                isAr
                  ? '٢. مستويات التشغيل والهوية (Level 1 Browser Proxy -> Level 3 Server Act-As)'
                  : '2. Execution & Identity Levels (Level 1 Browser Proxy -> Level 3 Server Act-As)'
              }
              subtitle={
                isAr
                  ? 'ابدأ بالمستوى ١ بدون تعديل الباك-إند، أو رقِّ للمستوى ٣ للتوقيع المشفر والعمل من الموبايل'
                  : 'Start with Level 1 zero-backend proxy or upgrade to Level 3 signed server-to-server Act-As'
              }
              badge={MODE_LABELS[system.executionMode][locale]}
              badgeTone="success"
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="space-y-2 rounded-xl border border-border bg-card p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">Level 1 — Browser Proxy</span>
                    {system.executionMode === ExecutionMode.BrowserProxy ? (
                      <Badge variant="success">{isAr ? 'الحالي' : 'Active'}</Badge>
                    ) : null}
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    {isAr
                      ? 'ينفذ الطلبات مباشرة من متصفح الموظف بنفس جلسة الـ CRM (`getLocalFetchHeaders`) بدون أي كود سيرفر.'
                      : 'Executes requests directly via the authenticated browser tab (`getLocalFetchHeaders`) with zero backend code.'}
                  </p>
                  {canEdit && system.executionMode !== ExecutionMode.BrowserProxy ? (
                    <AnimatedButton
                      variant="glass"
                      size="sm"
                      onClick={() => void onUpgradeMode(system, ExecutionMode.BrowserProxy)}
                    >
                      {isAr ? 'التحويل للمستوى ١ (بدون كود)' : 'Switch to Level 1 (Zero Code)'}
                    </AnimatedButton>
                  ) : null}
                </div>

                <div className="space-y-2 rounded-xl border border-border bg-card p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">Level 2 — User Token</span>
                    {system.executionMode === ExecutionMode.UserTokenPassthrough ? (
                      <Badge variant="success">{isAr ? 'الحالي' : 'Active'}</Badge>
                    ) : null}
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    {isAr
                      ? 'يمرر الـ Bearer Token الخاص بالموظف إلى Repix ويتحقق من هويته وصلاحياته عبر `/api/me`.'
                      : 'Forwards the user Bearer token from `getAuthToken()` and verifies identity via your `/api/me` endpoint.'}
                  </p>
                  {canEdit && system.executionMode === ExecutionMode.BrowserProxy ? (
                    <AnimatedButton
                      variant="glass"
                      size="sm"
                      onClick={() => void onUpgradeMode(system, ExecutionMode.UserTokenPassthrough)}
                    >
                      {t('copilotUpgradeLevel2')}
                    </AnimatedButton>
                  ) : null}
                </div>

                <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/[0.03] p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-foreground">Level 3 — Server Act-As</span>
                    {system.executionMode === ExecutionMode.ServerActAs ? (
                      <Badge variant="success">{isAr ? 'الحالي' : 'Active'}</Badge>
                    ) : null}
                  </div>
                  <p className="leading-relaxed text-muted-foreground">
                    {isAr
                      ? 'اتصال سيرفر-لسيرفر موقّع بـ HMAC-SHA256 + Host JWT (HS256) ويعمل من الويدجت ومن بوابة الموبايل المستقلة.'
                      : 'Signed HMAC-SHA256 server-to-server execution + HS256 Host JWT. Works in both embedded widget and mobile portal.'}
                  </p>
                  {canEdit && system.executionMode !== ExecutionMode.ServerActAs ? (
                    <AnimatedButton
                      variant="beam"
                      size="sm"
                      onClick={() => void onUpgradeMode(system, ExecutionMode.ServerActAs)}
                    >
                      {t('copilotUpgradeLevel3')}
                    </AnimatedButton>
                  ) : null}
                </div>
              </div>
            </AnimatedAccordionItem>
          </AnimatedAccordion>
        </section>
      ) : null}
    </Card>
  );
}
