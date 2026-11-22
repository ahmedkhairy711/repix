import {
  ActionDiscoverySource,
  type ActionRiskTier,
  type DiscoveredActionDraftDto,
  type PreviewActionDiscoveryResultDto,
} from '@repix/contracts';
import { useId, useState, type ChangeEvent, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { StarsMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { SegmentedTabs } from '@/components/ui/segmented-tabs';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { ActionImportPreviewTable } from './action-import-preview-table';
import { actionStudioApi } from './action-studio-api';
import { ChromeExtensionDownloadCard } from './chrome-extension-download-card';

interface SmartActionImporterProps {
  workspaceId: string;
  systemId: string;
  onReloadActions: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

type ImporterTab = 'curl' | 'swagger_url' | 'file_spec';

export function SmartActionImporter({
  workspaceId,
  systemId,
  onReloadActions,
  onError,
  onSuccess,
}: SmartActionImporterProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const urlId = useId();
  const authId = useId();
  const fileInputId = useId();

  const [tab, setTab] = useState<ImporterTab>('curl');
  const [curlText, setCurlText] = useState('');
  const [specUrl, setSpecUrl] = useState('');
  const [authHeader, setAuthHeader] = useState('');
  const [specText, setSpecText] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [committing, setCommitting] = useState(false);

  const [preview, setPreview] = useState<PreviewActionDiscoveryResultDto | null>(null);
  const [drafts, setDrafts] = useState<DiscoveredActionDraftDto[]>([]);
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string>>(new Set());
  const [showNoisy, setShowNoisy] = useState(false);

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const content = await file.text();
    setSpecText(content);
    setUploadedFileName(file.name);
  };

  const handleAnalyze = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setAnalyzing(true);
    onError(null);
    onSuccess(null);
    try {
      const payload =
        tab === 'curl'
          ? { source: ActionDiscoverySource.Curl, content: curlText }
          : tab === 'swagger_url'
            ? {
                source: ActionDiscoverySource.SwaggerUrl,
                specUrl: specUrl.trim(),
                ...(authHeader.trim().length > 0 ? { authHeader: authHeader.trim() } : {}),
              }
            : { source: ActionDiscoverySource.SpecText, content: specText };

      const res = await actionStudioApi.previewDiscovery(workspaceId, systemId, payload);
      setPreview(res);
      setDrafts(res.drafts);
      setSelectedSlugs(new Set(res.drafts.filter((d) => !d.isNoisy).map((d) => d.slug)));
      setShowNoisy(res.drafts.every((d) => d.isNoisy));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleSlug = (slug: string): void => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      return next;
    });
  };

  const handleChangeRiskTier = (slug: string, tier: ActionRiskTier): void => {
    setDrafts((prev) => prev.map((d) => (d.slug === slug ? { ...d, riskTier: tier } : d)));
  };

  const handleEnrichSelected = async (): Promise<void> => {
    const chosen = drafts.filter((d) => selectedSlugs.has(d.slug)).slice(0, 25);
    if (chosen.length === 0) {
      return;
    }
    setEnriching(true);
    onError(null);
    try {
      const res = await actionStudioApi.enrichDiscovery(workspaceId, systemId, {
        actions: chosen.map((d) => ({
          slug: d.slug,
          httpMethod: d.httpMethod,
          pathTemplate: d.pathTemplate,
          description: d.description,
          inputSchemaJson: d.inputSchemaJson,
        })),
      });
      const bySlug = new Map(res.items.map((item) => [item.slug, item]));
      setDrafts((prev) =>
        prev.map((d) => {
          const enriched = bySlug.get(d.slug);
          return enriched
            ? {
                ...d,
                displayNameAr: enriched.displayNameAr,
                displayNameEn: enriched.displayNameEn,
                description: enriched.description,
              }
            : d;
        }),
      );
      onSuccess(
        isAr
          ? `تم تحسين أسماء ووصف ${String(res.enrichedCount)} أداة بالذكاء الاصطناعي.`
          : `AI enriched labels and descriptions for ${String(res.enrichedCount)} actions.`,
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setEnriching(false);
    }
  };

  const handleCommitSelected = async (): Promise<void> => {
    const chosen = drafts.filter((d) => selectedSlugs.has(d.slug));
    if (chosen.length === 0) {
      return;
    }
    setCommitting(true);
    onError(null);
    try {
      const res = await actionStudioApi.commitDiscovery(workspaceId, systemId, {
        actions: chosen.map((d) => ({
          slug: d.slug,
          displayNameAr: d.displayNameAr,
          displayNameEn: d.displayNameEn,
          description: d.description,
          httpMethod: d.httpMethod,
          pathTemplate: d.pathTemplate,
          inputSchemaJson: d.inputSchemaJson,
          requestMappingJson: d.requestMappingJson,
          riskTier: d.riskTier,
        })),
      });
      await onReloadActions();
      setPreview(null);
      setDrafts([]);
      setSelectedSlugs(new Set());
      setCurlText('');
      setSpecText('');
      setAuthHeader('');
      setUploadedFileName(null);
      onSuccess(
        isAr
          ? `تم استيراد ${String(res.createdCount)} أداة جديدة وتحديث ${String(res.updatedCount)} أداة بأمان (مع الحفاظ على تسمياتك وسياساتك).`
          : `Imported ${String(res.createdCount)} new actions and safely updated ${String(res.updatedCount)} existing schemas.`,
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCommitting(false);
    }
  };

  const canAnalyze =
    (tab === 'curl' && curlText.trim().length > 0) ||
    (tab === 'swagger_url' && specUrl.trim().length > 0) ||
    (tab === 'file_spec' && specText.trim().length > 0);

  return (
    <Card className="space-y-4 p-6">
      <CardHeader className="p-0">
        <CardTitle className="text-base">
          {isAr
            ? 'اكتشاف واستيراد الأدوات الذكي (Smart Action Discovery)'
            : 'Smart Action Discovery & Importer'}
        </CardTitle>
        <CardDescription className="mt-1">
          {isAr
            ? 'الصق أمر cURL من المتصفح، أو أدخل رابط Swagger، أو ارفع ملف OpenAPI / Postman / HAR للمعاينة والتنقية قبل الحفظ.'
            : 'Paste a Chrome DevTools cURL command, fetch a Swagger URL, or upload an OpenAPI, Postman, or HAR file with safe preview before saving.'}
        </CardDescription>
      </CardHeader>

      <ChromeExtensionDownloadCard compact />

      <SegmentedTabs<ImporterTab>
        label={isAr ? 'مصدر الاستيراد' : 'Discovery source'}
        value={tab}
        onChange={(nextTab) => {
          setTab(nextTab);
          setPreview(null);
        }}
        options={[
          { value: 'curl', label: isAr ? 'لصق cURL' : 'Paste cURL' },
          { value: 'swagger_url', label: isAr ? 'رابط Swagger URL' : 'Swagger URL' },
          {
            value: 'file_spec',
            label: isAr ? 'ملف OpenAPI / Postman / HAR' : 'OpenAPI / Postman / HAR',
          },
        ]}
      />

      <form onSubmit={(e) => void handleAnalyze(e)} className="space-y-3">
        {tab === 'curl' ? (
          <div className="space-y-1.5">
            <p className="text-xs text-muted-foreground">
              {isAr
                ? 'في Chrome DevTools ← Network ← كليك يمين على أي طلب ← Copy as cURL ثم الصقه هنا. يتم حذف التوكنز والكوكيز تلقائياً.'
                : 'In Chrome DevTools → Network → right-click any API request → Copy as cURL and paste below. Auth headers & cookies are stripped automatically.'}
            </p>
            <textarea
              dir="ltr"
              rows={6}
              value={curlText}
              onChange={(e) => setCurlText(e.target.value)}
              placeholder={`curl 'https://api.mycrm.com/api/v1/customers/42?include=orders' -H 'Authorization: Bearer ...'`}
              className="w-full rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground"
            />
          </div>
        ) : null}

        {tab === 'swagger_url' ? (
          <div className="space-y-3">
            <FormField
              id={urlId}
              label={isAr ? 'رابط Swagger / OpenAPI أو رابط النظام' : 'Swagger / OpenAPI URL'}
              hint={
                isAr
                  ? 'يمكنك إدخال الرابط المباشر أو الدومين الأساسي وسنكتشف /openapi.json و /swagger.json تلقائياً.'
                  : 'Enter a direct spec URL or base API origin — we auto-probe /openapi.json and /swagger.json.'
              }
              errorKey={null}
              required
            >
              <Input
                id={urlId}
                dir="ltr"
                value={specUrl}
                onChange={(e) => setSpecUrl(e.target.value)}
                placeholder="https://api.mycrm.com/openapi.json"
              />
            </FormField>

            <FormField
              id={authId}
              label={
                isAr
                  ? 'ترويسة مصادقة مؤقتة (اختياري للروابط المحمية)'
                  : 'Temporary Authorization Header (optional)'
              }
              hint={
                isAr
                  ? 'تُستخدم مرة واحدة لجلب الملف فقط ولا تُحفظ في قاعدة البيانات أو السجلات أبداً.'
                  : 'Used once to fetch the spec — NEVER stored in the database or written to logs.'
              }
              errorKey={null}
            >
              <Input
                id={authId}
                type="password"
                dir={authHeader ? 'ltr' : undefined}
                autoComplete="off"
                value={authHeader}
                onChange={(e) => setAuthHeader(e.target.value)}
                placeholder="Bearer eyJhbGciOi..."
              />
            </FormField>
          </div>
        ) : null}

        {tab === 'file_spec' ? (
          <div className="space-y-2.5">
            <label
              htmlFor={fileInputId}
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/25 p-4 text-center transition-colors hover:border-primary/50"
            >
              <span className="text-xs font-semibold text-foreground">
                {uploadedFileName
                  ? isAr
                    ? `تم تحميل الملف: ${uploadedFileName}`
                    : `Loaded file: ${uploadedFileName}`
                  : isAr
                    ? 'اضغط لرفع ملف (.json, .yaml, .yml, .har)'
                    : 'Click to upload OpenAPI (.json/.yaml), Postman (.json), or Chrome HAR (.har)'}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {isAr
                  ? 'أو الصق محتوى الملف مباشرة في الصندوق بالأسفل (حتى 2 ميجابايت)'
                  : 'Or paste raw JSON/YAML directly below (up to 2 MB)'}
              </span>
              <input
                id={fileInputId}
                type="file"
                accept=".json,.yaml,.yml,.har,application/json,text/yaml"
                onChange={(e) => void handleFileUpload(e)}
                className="sr-only"
              />
            </label>
            <textarea
              dir="ltr"
              rows={6}
              value={specText}
              onChange={(e) => {
                setSpecText(e.target.value);
                setUploadedFileName(null);
              }}
              placeholder={
                'openapi: "3.0.3"\npaths:\n  /api/customers:\n    get:\n      operationId: search_customers'
              }
              className="w-full rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground"
            />
          </div>
        ) : null}

        <Button type="submit" disabled={analyzing || !canAnalyze}>
          {analyzing ? (
            <Spinner />
          ) : (
            <StarsMinimalisticIcon aria-hidden="true" className="size-4" />
          )}
          <span>{isAr ? 'تحليل ومعاينة الأدوات' : 'Analyze & Preview Actions'}</span>
        </Button>
      </form>

      {preview ? (
        <ActionImportPreviewTable
          preview={preview}
          drafts={drafts}
          selectedSlugs={selectedSlugs}
          showNoisy={showNoisy}
          enriching={enriching}
          committing={committing}
          onToggleShowNoisy={() => setShowNoisy((v) => !v)}
          onToggleSlug={handleToggleSlug}
          onChangeRiskTier={handleChangeRiskTier}
          onEnrichSelected={handleEnrichSelected}
          onCommitSelected={handleCommitSelected}
          onDiscard={() => {
            setPreview(null);
            setDrafts([]);
            setSelectedSlugs(new Set());
          }}
        />
      ) : null}
    </Card>
  );
}
