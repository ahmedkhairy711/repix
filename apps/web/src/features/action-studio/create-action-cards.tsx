import { ActionHttpMethod, ActionRiskTier } from '@repix/contracts';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { AddCircleIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import {
  buildSchemaAndMappingFromVisualParams,
  type VisualParamRow,
} from './action-schema-helpers';
import { actionStudioApi } from './action-studio-api';
import { RISK_LABELS } from './action-studio-constants';
import {
  slugifyActionName,
  validateCreateActionForm,
  type CreateActionErrors,
  type CreateActionFieldKey,
} from './action-studio-validation';
import { SmartActionImporter } from './smart-action-importer';
import { VisualParamsEditor } from './visual-params-editor';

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
  const isAr = locale === 'ar';
  const actSlugId = useId();
  const actNameArId = useId();
  const actNameEnId = useId();
  const actDescId = useId();
  const actMethodId = useId();
  const actPathId = useId();
  const actRiskId = useId();

  const [manualOpen, setManualOpen] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const [actSlug, setActSlug] = useState('');
  const [actNameAr, setActNameAr] = useState('');
  const [actNameEn, setActNameEn] = useState('');
  const [actDesc, setActDesc] = useState('');
  const [actMethod, setActMethod] = useState<ActionHttpMethod>(ActionHttpMethod.Get);
  const [actPath, setActPath] = useState('/api/');
  const [actRisk, setActRisk] = useState<ActionRiskTier>(ActionRiskTier.Tier0Read);
  const [paramRows, setParamRows] = useState<VisualParamRow[]>([]);
  const [fieldErrors, setFieldErrors] = useState<CreateActionErrors>({});
  const [creatingAction, setCreatingAction] = useState(false);

  const clearError = (key: CreateActionFieldKey): void => {
    setFieldErrors((prev) => {
      if (!prev[key]) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleCreateAction = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const validation = validateCreateActionForm(
      {
        slug: actSlug,
        displayNameAr: actNameAr,
        displayNameEn: actNameEn,
        description: actDesc,
        pathTemplate: actPath,
      },
      isAr,
    );
    setFieldErrors(validation.errors);
    if (!validation.ok) {
      return;
    }

    setCreatingAction(true);
    onError(null);
    try {
      const { inputSchemaJson, requestMappingJson } =
        buildSchemaAndMappingFromVisualParams(paramRows);
      await actionStudioApi.createAction(workspaceId, systemId, {
        slug: actSlug.trim(),
        displayNameAr: actNameAr.trim(),
        displayNameEn: actNameEn.trim(),
        description: actDesc.trim(),
        httpMethod: actMethod,
        pathTemplate: actPath.trim(),
        inputSchemaJson,
        requestMappingJson: requestMappingJson.length > 0 ? requestMappingJson : null,
        riskTier: actRisk,
        isEnabled: false,
      });
      await onReloadActions();
      setActSlug('');
      setSlugTouched(false);
      setActNameAr('');
      setActNameEn('');
      setActDesc('');
      setActPath('/api/');
      setParamRows([]);
      setFieldErrors({});
      setManualOpen(false);
      onSuccess(t('copilotActionCreated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCreatingAction(false);
    }
  };

  return (
    <div className="space-y-4">
      <SmartActionImporter
        workspaceId={workspaceId}
        systemId={systemId}
        onReloadActions={onReloadActions}
        onError={onError}
        onSuccess={onSuccess}
      />

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardHeader className="p-0">
            <CardTitle className="text-sm">{t('copilotCreateActionTitle')}</CardTitle>
            <CardDescription className="mt-0.5 text-xs">
              {isAr
                ? 'أو أنشئ أداة مخصصة يدوياً مع محرر المعاملات المرئي بدون كتابة JSON.'
                : 'Or define a single custom action manually using the visual parameters builder.'}
            </CardDescription>
          </CardHeader>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setManualOpen((prev) => !prev)}
          >
            <AddCircleIcon aria-hidden="true" className="size-4" />
            <span>
              {manualOpen
                ? isAr
                  ? 'إخفاء النموذج اليدوي'
                  : 'Hide manual form'
                : isAr
                  ? 'إنشاء أداة يدوياً'
                  : 'Create manually'}
            </span>
          </Button>
        </div>

        {manualOpen ? (
          <form
            onSubmit={(e) => void handleCreateAction(e)}
            noValidate
            className="mt-4 space-y-3.5 border-t border-border/70 pt-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField id={actNameEnId} label={t('copilotNameEnLabel')} errorKey={null} required>
                <Input
                  id={actNameEnId}
                  dir="ltr"
                  value={actNameEn}
                  aria-invalid={Boolean(fieldErrors.displayNameEn)}
                  placeholder="Search Customers"
                  onChange={(e) => {
                    const nextEn = e.target.value;
                    setActNameEn(nextEn);
                    clearError('displayNameEn');
                    if (!slugTouched) {
                      setActSlug(slugifyActionName(nextEn));
                      clearError('slug');
                    }
                  }}
                />
                {fieldErrors.displayNameEn ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-error">
                    {fieldErrors.displayNameEn}
                  </p>
                ) : null}
              </FormField>

              <FormField id={actNameArId} label={t('copilotNameArLabel')} errorKey={null} required>
                <Input
                  id={actNameArId}
                  value={actNameAr}
                  aria-invalid={Boolean(fieldErrors.displayNameAr)}
                  placeholder="بحث عن عميل"
                  onChange={(e) => {
                    setActNameAr(e.target.value);
                    clearError('displayNameAr');
                  }}
                />
                {fieldErrors.displayNameAr ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-error">
                    {fieldErrors.displayNameAr}
                  </p>
                ) : null}
              </FormField>

              <FormField id={actSlugId} label="Slug" errorKey={null} required>
                <Input
                  id={actSlugId}
                  dir="ltr"
                  value={actSlug}
                  aria-invalid={Boolean(fieldErrors.slug)}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setActSlug(e.target.value);
                    clearError('slug');
                  }}
                  placeholder="search_customers"
                />
                {fieldErrors.slug ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-error">
                    {fieldErrors.slug}
                  </p>
                ) : null}
              </FormField>
            </div>

            <FormField id={actDescId} label={t('copilotDescLabel')} errorKey={null} required>
              <Input
                id={actDescId}
                value={actDesc}
                aria-invalid={Boolean(fieldErrors.description)}
                placeholder={
                  isAr
                    ? 'مثال: يبحث عن بيانات العميل ورقم الفاتورة من نظام المبيعات'
                    : 'e.g. Searches customer records and latest invoice status'
                }
                onChange={(e) => {
                  setActDesc(e.target.value);
                  clearError('description');
                }}
              />
              {fieldErrors.description ? (
                <p role="alert" className="mt-1 text-xs font-medium text-error">
                  {fieldErrors.description}
                </p>
              ) : null}
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                  dir="ltr"
                  value={actPath}
                  aria-invalid={Boolean(fieldErrors.pathTemplate)}
                  placeholder="/api/customers/{id}"
                  onChange={(e) => {
                    setActPath(e.target.value);
                    clearError('pathTemplate');
                  }}
                />
                {fieldErrors.pathTemplate ? (
                  <p role="alert" className="mt-1 text-xs font-medium text-error">
                    {fieldErrors.pathTemplate}
                  </p>
                ) : null}
              </FormField>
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
                    {
                      value: ActionRiskTier.Tier3Blocked,
                      label: RISK_LABELS.tier_3_blocked[locale],
                    },
                  ]}
                />
              </FormField>
            </div>

            <VisualParamsEditor rows={paramRows} onChange={setParamRows} />

            <div className="flex justify-end">
              <Button type="submit" disabled={creatingAction}>
                {creatingAction ? <Spinner /> : null}
                <span>{t('copilotCreateActionButton')}</span>
              </Button>
            </div>
          </form>
        ) : null}
      </Card>
    </div>
  );
}
