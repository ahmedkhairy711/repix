import { ActionHttpMethod, ActionRiskTier } from '@repix/contracts';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { StarsMinimalisticIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { RISK_LABELS } from './action-studio-constants';

interface CreateActionCardsProps {
  workspaceId: string;
  systemId: string;
  onReloadActions: () => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

export function CreateActionCards({
  workspaceId,
  systemId,
  onReloadActions,
  onError,
  onSuccess,
}: CreateActionCardsProps): ReactElement {
  const { t, locale } = useLocale();
  const actSlugId = useId();
  const actNameArId = useId();
  const actNameEnId = useId();
  const actDescId = useId();
  const actMethodId = useId();
  const actPathId = useId();
  const actRiskId = useId();

  const [actSlug, setActSlug] = useState('');
  const [actNameAr, setActNameAr] = useState('');
  const [actNameEn, setActNameEn] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actMethod, setActMethod] = useState<ActionHttpMethod>(ActionHttpMethod.Get);
  const [actPath, setActPath] = useState('/api/');
  const [actRisk, setActRisk] = useState<ActionRiskTier>(ActionRiskTier.Tier0Read);
  const [creatingAction, setCreatingAction] = useState(false);
  const [openApiText, setOpenApiText] = useState('');
  const [importingOpenApi, setImportingOpenApi] = useState(false);

  const handleCreateAction = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setCreatingAction(true);
    onError(null);
    try {
      await actionStudioApi.createAction(workspaceId, systemId, {
        slug: actSlug.trim(),
        displayNameAr: actNameAr.trim(),
        displayNameEn: actNameEn.trim(),
        description: actDesc.trim(),
        httpMethod: actMethod,
        pathTemplate: actPath.trim(),
        inputSchemaJson: { type: 'object', properties: {} },
        riskTier: actRisk,
        isEnabled: false,
      });
      await onReloadActions();
      setActSlug('');
      setActNameAr('');
      setActNameEn('');
      setActDesc('');
      onSuccess(t('copilotActionCreated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCreatingAction(false);
    }
  };

  const handleImportOpenApi = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (!openApiText.trim()) {
      return;
    }
    setImportingOpenApi(true);
    onError(null);
    try {
      const res = await actionStudioApi.importOpenApi(workspaceId, systemId, {
        specContent: openApiText,
      });
      await onReloadActions();
      setOpenApiText('');
      onSuccess(t('copilotOpenApiImported').replace('{count}', String(res.importedCount)));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setImportingOpenApi(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card className="p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">{t('copilotCreateActionTitle')}</CardTitle>
        </CardHeader>
        <form onSubmit={(e) => void handleCreateAction(e)} className="mt-4 space-y-3">
          <FormField id={actSlugId} label="Slug" errorKey={null} required>
            <Input
              id={actSlugId}
              required
              dir="ltr"
              value={actSlug}
              onChange={(e) => setActSlug(e.target.value)}
              placeholder="create_invoice"
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id={actNameArId} label={t('copilotNameArLabel')} errorKey={null} required>
              <Input
                id={actNameArId}
                required
                value={actNameAr}
                onChange={(e) => setActNameAr(e.target.value)}
              />
            </FormField>
            <FormField id={actNameEnId} label={t('copilotNameEnLabel')} errorKey={null} required>
              <Input
                id={actNameEnId}
                required
                dir="ltr"
                value={actNameEn}
                onChange={(e) => setActNameEn(e.target.value)}
              />
            </FormField>
          </div>
          <FormField id={actDescId} label={t('copilotDescLabel')} errorKey={null} required>
            <Input
              id={actDescId}
              required
              value={actDesc}
              onChange={(e) => setActDesc(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id={actMethodId} label="HTTP Method" errorKey={null} required>
              <Listbox
                id={actMethodId}
                aria-label="HTTP Method"
                value={actMethod}
                onChange={setActMethod}
                options={[
                  { value: ActionHttpMethod.Get, label: 'GET' },
                  { value: ActionHttpMethod.Post, label: 'POST' },
                  { value: ActionHttpMethod.Put, label: 'PUT' },
                  { value: ActionHttpMethod.Patch, label: 'PATCH' },
                  { value: ActionHttpMethod.Delete, label: 'DELETE' },
                ]}
              />
            </FormField>
            <FormField id={actPathId} label="Path" errorKey={null} required>
              <Input
                id={actPathId}
                required
                dir="ltr"
                value={actPath}
                onChange={(e) => setActPath(e.target.value)}
              />
            </FormField>
          </div>
          <FormField id={actRiskId} label={t('copilotRiskTierLabel')} errorKey={null} required>
            <Listbox
              id={actRiskId}
              aria-label={t('copilotRiskTierLabel')}
              value={actRisk}
              onChange={setActRisk}
              options={[
                { value: ActionRiskTier.Tier0Read, label: RISK_LABELS.tier_0_read[locale] },
                {
                  value: ActionRiskTier.Tier1WriteLow,
                  label: RISK_LABELS.tier_1_write_low[locale],
                },
                {
                  value: ActionRiskTier.Tier2WriteHigh,
                  label: RISK_LABELS.tier_2_write_high[locale],
                },
                { value: ActionRiskTier.Tier3Blocked, label: RISK_LABELS.tier_3_blocked[locale] },
              ]}
            />
          </FormField>
          <Button type="submit" disabled={creatingAction}>
            {creatingAction ? <Spinner /> : null}
            <span>{t('copilotCreateActionButton')}</span>
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <CardHeader className="p-0">
          <CardTitle className="text-base">{t('copilotOpenApiTitle')}</CardTitle>
          <CardDescription className="mt-1">{t('copilotOpenApiDesc')}</CardDescription>
        </CardHeader>
        <form onSubmit={(e) => void handleImportOpenApi(e)} className="mt-4 space-y-3">
          <textarea
            dir="ltr"
            rows={10}
            value={openApiText}
            onChange={(e) => setOpenApiText(e.target.value)}
            placeholder={
              'openapi: "3.0.3"\npaths:\n  /api/customers:\n    get:\n      operationId: search_customers'
            }
            className="w-full rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground"
          />
          <Button type="submit" disabled={importingOpenApi || !openApiText.trim()}>
            {importingOpenApi ? (
              <Spinner />
            ) : (
              <StarsMinimalisticIcon aria-hidden="true" className="size-4" />
            )}
            <span>{t('copilotOpenApiButton')}</span>
          </Button>
        </form>
      </Card>
    </div>
  );
}
