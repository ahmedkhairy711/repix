import type { DryRunActionResultDto } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BoltIcon, CheckCircleIcon, StarsMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import {
  extractResponseFieldsFromSample,
  type ExtractedResponseFieldsResult,
} from './action-schema-helpers';
import { actionStudioApi } from './action-studio-api';
import { splitCsvList } from './action-studio-constants';

interface ActionDryRunPanelProps {
  workspaceId: string;
  systemId: string;
  actionId: string;
  onApplyAllowlist?: (fields: string[], rootPath: string | null) => Promise<void>;
  onError: (msg: string | null) => void;
}

export function ActionDryRunPanel({
  workspaceId,
  systemId,
  actionId,
  onApplyAllowlist,
  onError,
}: ActionDryRunPanelProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const [paramsText, setParamsText] = useState('{}');
  const [rolesText, setRolesText] = useState('sales');
  const [sampleRespText, setSampleRespText] = useState(
    '{"data":[{"id":1,"name":"Ahmed","profit":9999}]}',
  );
  const [busy, setBusy] = useState(false);
  const [applyingFields, setApplyingFields] = useState(false);
  const [result, setResult] = useState<DryRunActionResultDto | null>(null);
  const [extracted, setExtracted] = useState<ExtractedResponseFieldsResult | null>(null);
  const [checkedFields, setCheckedFields] = useState<Set<string>>(new Set());

  const handleExtractFields = (): void => {
    onError(null);
    const parsed = extractResponseFieldsFromSample(sampleRespText);
    if (!parsed) {
      onError(
        isAr
          ? 'تعذر قراءة حقول JSON من الرد التجريبي. تأكد من صحة صيغة JSON.'
          : 'Could not extract fields from the sample JSON response.',
      );
      return;
    }
    setExtracted(parsed);
    setCheckedFields(new Set(parsed.fields.filter((f) => !f.sensitive).map((f) => f.key)));
  };

  const handleToggleField = (key: string): void => {
    setCheckedFields((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const handleApplyFields = async (): Promise<void> => {
    if (!onApplyAllowlist || !extracted) {
      return;
    }
    setApplyingFields(true);
    try {
      await onApplyAllowlist([...checkedFields], extracted.rootPath);
    } finally {
      setApplyingFields(false);
    }
  };

  const handleDryRun = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    onError(null);
    try {
      const parsedParams: unknown = JSON.parse(paramsText || '{}');
      if (
        typeof parsedParams !== 'object' ||
        parsedParams === null ||
        Array.isArray(parsedParams)
      ) {
        throw new Error('Sample params must be a JSON object');
      }
      const parsedSampleResp: unknown = sampleRespText.trim()
        ? JSON.parse(sampleRespText)
        : undefined;
      const res = await actionStudioApi.dryRunAction(workspaceId, systemId, actionId, {
        sampleParams: Object.fromEntries(Object.entries(parsedParams)),
        actorRoles: splitCsvList(rolesText),
        ...(parsedSampleResp !== undefined ? { sampleResponse: parsedSampleResp } : {}),
      });
      setResult(res);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-4 p-6">
      <CardHeader className="p-0">
        <CardTitle className="text-base">
          {isAr
            ? 'محاكي اختبار الأداة واختيار الحقول المسموحة (Dry-Run & Allowlist Picker)'
            : 'Action Dry-Run & Interactive Allowlist Picker'}
        </CardTitle>
        <CardDescription className="mt-1">
          {isAr
            ? 'اختبر المسار وقرار السياسات، أو الصق عينة من رد نظامك لاستخراج الحقول المسموحة (outputAllowlist) بضغطة زر.'
            : 'Preview the resolved HTTP request and policy decision, or paste a sample JSON response to pick outputAllowlist fields with checkboxes.'}
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={(e) => void handleDryRun(e)}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {isAr ? 'معاملات تجريبية (JSON)' : 'Sample Params (JSON)'}
          </span>
          <textarea
            dir="ltr"
            rows={3}
            value={paramsText}
            onChange={(e) => setParamsText(e.target.value)}
            className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs text-foreground"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {isAr ? 'رد تجريبي من نظامك (JSON)' : 'Sample CRM Response (JSON)'}
          </span>
          <textarea
            dir="ltr"
            rows={3}
            value={sampleRespText}
            onChange={(e) => setSampleRespText(e.target.value)}
            className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs text-foreground"
          />
        </label>

        <Input
          dir="ltr"
          value={rolesText}
          onChange={(e) => setRolesText(e.target.value)}
          placeholder="sales, operations"
        />

        <div className="flex flex-wrap items-center justify-end gap-2">
          {onApplyAllowlist ? (
            <Button type="button" size="sm" variant="outline" onClick={handleExtractFields}>
              <StarsMinimalisticIcon aria-hidden="true" className="size-4 text-primary" />
              <span>{isAr ? 'استخراج الحقول المسموحة' : 'Pick Allowed Fields'}</span>
            </Button>
          ) : null}
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-4" />}
            <span>{isAr ? 'تشغيل المحاكاة' : 'Run Dry-Run'}</span>
          </Button>
        </div>
      </form>

      {extracted ? (
        <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-foreground">
                {isAr
                  ? 'اختر الحقول التي يُسمح للذكاء الاصطناعي برؤيتها فقط:'
                  : 'Select fields visible to the AI (sensitive keys auto-unchecked):'}
              </p>
              {extracted.rootPath ? (
                <p className="text-[11px] text-muted-foreground">
                  {isAr
                    ? `تم اكتشاف مسار الجذر تلقائياً: ${extracted.rootPath}`
                    : `Auto-detected responseRootPath: ${extracted.rootPath}`}
                </p>
              ) : null}
            </div>
            <Button
              type="button"
              size="sm"
              disabled={applyingFields || checkedFields.size === 0}
              onClick={() => void handleApplyFields()}
            >
              {applyingFields ? (
                <Spinner />
              ) : (
                <CheckCircleIcon aria-hidden="true" className="size-4" />
              )}
              <span>
                {isAr
                  ? `حفظ في outputAllowlist (${String(checkedFields.size)})`
                  : `Apply to outputAllowlist (${String(checkedFields.size)})`}
              </span>
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {extracted.fields.map((field) => {
              const checked = checkedFields.has(field.key);
              return (
                <label
                  key={field.key}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    checked
                      ? 'border-primary bg-primary/10 text-foreground'
                      : 'border-border bg-card text-muted-foreground'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleField(field.key)}
                    className="size-3.5 accent-primary"
                  />
                  <span dir="ltr" className="font-mono">
                    {field.key}
                  </span>
                  {field.sensitive ? (
                    <Badge variant="warning">{isAr ? 'حساس' : 'Sensitive'}</Badge>
                  ) : null}
                </label>
              );
            })}
          </div>
        </div>
      ) : null}

      {result ? (
        <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{result.method}</Badge>
            <code dir="ltr" className="font-mono text-foreground">
              {result.resolvedPath}
            </code>
            <Badge variant={result.policyOutcome === 'deny' ? 'outline' : 'success'}>
              {result.policyOutcome}
            </Badge>
          </div>
          <p className="text-muted-foreground">{result.policyReason}</p>
          <pre
            dir="ltr"
            className="overflow-x-auto rounded-sm bg-background p-2.5 font-mono text-[11px] text-foreground"
          >
            {JSON.stringify(
              { query: result.query, body: result.body, redactedOutput: result.redactedOutput },
              null,
              2,
            )}
          </pre>
        </div>
      ) : null}
    </Card>
  );
}
