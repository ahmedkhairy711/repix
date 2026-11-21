import type { DryRunActionResultDto } from '@repix/contracts';
import { useState, type FormEvent, type ReactElement } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BoltIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { splitCsvList } from './action-studio-constants';

interface ActionDryRunPanelProps {
  workspaceId: string;
  systemId: string;
  actionId: string;
  onError: (msg: string | null) => void;
}

export function ActionDryRunPanel({
  workspaceId,
  systemId,
  actionId,
  onError,
}: ActionDryRunPanelProps): ReactElement {
  const { t, locale } = useLocale();
  const [paramsText, setParamsText] = useState('{}');
  const [rolesText, setRolesText] = useState('sales');
  const [sampleRespText, setSampleRespText] = useState(
    '{"data":[{"id":1,"name":"Ahmed","profit":9999}]}',
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DryRunActionResultDto | null>(null);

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
          {locale === 'ar'
            ? 'محاكي اختبار الأداة (Dry-Run & Redaction Preview)'
            : 'Action Dry-Run & Redaction Simulator'}
        </CardTitle>
        <CardDescription className="mt-1">
          {locale === 'ar'
            ? 'اختبر المسار النهائي وقرار السياسات وحجب الحقول الحساسة بدون إرسال أي طلب فعلي لنظام العميل.'
            : 'Preview the resolved HTTP request, policy decision, and allowlist redaction without hitting the host CRM.'}
        </CardDescription>
      </CardHeader>

      <form
        onSubmit={(e) => void handleDryRun(e)}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted-foreground">
            {locale === 'ar' ? 'معاملات تجريبية (JSON)' : 'Sample Params (JSON)'}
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
            {locale === 'ar'
              ? 'رد تجريبي لاختبار الحجب (JSON)'
              : 'Sample CRM Response (Redaction Test)'}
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

        <div className="flex items-center justify-end">
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? <Spinner /> : <BoltIcon aria-hidden="true" className="size-4" />}
            <span>{locale === 'ar' ? 'تشغيل المحاكاة' : 'Run Dry-Run'}</span>
          </Button>
        </div>
      </form>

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
