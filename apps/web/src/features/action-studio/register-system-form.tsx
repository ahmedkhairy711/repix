import { ExecutionMode, ExternalSystemEnvironment } from '@repix/contracts';
import type { ExternalSystemGeneratedSecretsDto } from '@repix/contracts';
import { useId, useState, type FormEvent, type ReactElement } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { AddCircleIcon } from '@/components/ui/icons';
import { Input } from '@/components/ui/input';
import { Listbox } from '@/components/ui/listbox';
import { Spinner } from '@/components/ui/spinner';
import { useLocale } from '@/lib/i18n/locale-provider';
import { actionStudioApi } from './action-studio-api';
import { MODE_LABELS } from './action-studio-constants';
import {
  validateRegisterSystemForm,
  type RegisterSystemErrors,
  type RegisterSystemFieldKey,
} from './action-studio-validation';

interface RegisterSystemFormProps {
  workspaceId: string;
  onCreated: (
    systemId: string,
    revealed: { systemName: string; secrets: ExternalSystemGeneratedSecretsDto } | null,
  ) => Promise<void>;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
  onCancel?: () => void;
}

export function RegisterSystemForm({
  workspaceId,
  onCreated,
  onError,
  onSuccess,
  onCancel,
}: RegisterSystemFormProps): ReactElement {
  const { t, locale } = useLocale();
  const isAr = locale === 'ar';
  const sysNameId = useId();
  const sysUrlId = useId();
  const sysEnvId = useId();
  const sysModeId = useId();
  const sysIdentityId = useId();
  const sysHandshakeId = useId();

  const [sysName, setSysName] = useState('');
  const [sysBaseUrl, setSysBaseUrl] = useState('');
  const [sysEnv, setSysEnv] = useState<ExternalSystemEnvironment>(
    ExternalSystemEnvironment.Staging,
  );
  const [sysMode, setSysMode] = useState<ExecutionMode>(ExecutionMode.BrowserProxy);
  const [sysIdentityEndpoint, setSysIdentityEndpoint] = useState('/api/me');
  const [sysHandshakeEndpoint, setSysHandshakeEndpoint] = useState('/api/repix/handshake');
  const [fieldErrors, setFieldErrors] = useState<RegisterSystemErrors>({});
  const [creating, setCreating] = useState(false);

  const clearError = (key: RegisterSystemFieldKey): void => {
    setFieldErrors((prev) => {
      if (!prev[key]) {
        return prev;
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const validation = validateRegisterSystemForm(
      {
        name: sysName,
        baseUrl: sysBaseUrl,
        executionMode: sysMode,
        identityEndpoint: sysIdentityEndpoint,
        handshakeEndpoint: sysHandshakeEndpoint,
      },
      isAr,
    );
    setFieldErrors(validation.errors);
    if (!validation.ok) {
      return;
    }

    setCreating(true);
    onError(null);
    onSuccess(null);
    try {
      const created = await actionStudioApi.createSystem(workspaceId, {
        name: sysName.trim(),
        environment: sysEnv,
        executionMode: sysMode,
        baseUrl: sysBaseUrl.trim().replace(/\/+$/, ''),
        identityEndpoint:
          sysMode === ExecutionMode.UserTokenPassthrough ? sysIdentityEndpoint.trim() : null,
        handshakeEndpoint:
          sysMode === ExecutionMode.ServerActAs ? sysHandshakeEndpoint.trim() : null,
      });
      setSysName('');
      setSysBaseUrl('');
      setFieldErrors({});
      const hasSecrets = Boolean(
        created.generatedSecrets.jwtSigningSecret ||
        created.generatedSecrets.signingSecret ||
        created.generatedSecrets.serviceApiKey,
      );
      await onCreated(
        created.system.id,
        hasSecrets ? { systemName: created.system.name, secrets: created.generatedSecrets } : null,
      );
      onSuccess(t('copilotSystemCreated'));
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : t('copilotStudioSaveError'));
    } finally {
      setCreating(false);
    }
  };

  return (
    <Card className="p-6">
      <CardHeader className="p-0">
        <CardTitle className="text-base">{t('copilotCreateSystemTitle')}</CardTitle>
        <CardDescription className="mt-1">{t('copilotCreateSystemDesc')}</CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="mt-4 space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id={sysNameId} label={t('copilotSystemNameLabel')} errorKey={null} required>
            <Input
              id={sysNameId}
              value={sysName}
              aria-invalid={Boolean(fieldErrors.name)}
              onChange={(e) => {
                setSysName(e.target.value);
                clearError('name');
              }}
              placeholder={t('copilotSystemNamePlaceholder')}
            />
            {fieldErrors.name ? (
              <p role="alert" className="mt-1 text-xs font-medium text-error">
                {fieldErrors.name}
              </p>
            ) : null}
          </FormField>
          <FormField id={sysUrlId} label={t('copilotBaseUrlLabel')} errorKey={null} required>
            <Input
              id={sysUrlId}
              dir="ltr"
              value={sysBaseUrl}
              aria-invalid={Boolean(fieldErrors.baseUrl)}
              onChange={(e) => {
                setSysBaseUrl(e.target.value);
                clearError('baseUrl');
              }}
              placeholder="https://crm.example.com"
            />
            {fieldErrors.baseUrl ? (
              <p role="alert" className="mt-1 text-xs font-medium text-error">
                {fieldErrors.baseUrl}
              </p>
            ) : null}
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField id={sysEnvId} label={t('copilotEnvLabel')} errorKey={null} required>
            <Listbox
              id={sysEnvId}
              aria-label={t('copilotEnvLabel')}
              value={sysEnv}
              onChange={setSysEnv}
              options={[
                { value: ExternalSystemEnvironment.Staging, label: 'Staging' },
                { value: ExternalSystemEnvironment.Production, label: 'Production' },
              ]}
            />
          </FormField>
          <FormField id={sysModeId} label={t('copilotModeLabel')} errorKey={null} required>
            <Listbox
              id={sysModeId}
              aria-label={t('copilotModeLabel')}
              value={sysMode}
              onChange={(nextMode) => {
                setSysMode(nextMode);
                clearError('identityEndpoint');
                clearError('handshakeEndpoint');
              }}
              options={[
                { value: ExecutionMode.BrowserProxy, label: MODE_LABELS.browser_proxy[locale] },
                {
                  value: ExecutionMode.UserTokenPassthrough,
                  label: MODE_LABELS.user_token_passthrough[locale],
                },
                { value: ExecutionMode.ServerActAs, label: MODE_LABELS.server_act_as[locale] },
              ]}
            />
          </FormField>
        </div>

        {sysMode === ExecutionMode.UserTokenPassthrough ? (
          <FormField id={sysIdentityId} label={t('copilotIdentityEndpointLabel')} errorKey={null}>
            <Input
              id={sysIdentityId}
              dir="ltr"
              value={sysIdentityEndpoint}
              aria-invalid={Boolean(fieldErrors.identityEndpoint)}
              onChange={(e) => {
                setSysIdentityEndpoint(e.target.value);
                clearError('identityEndpoint');
              }}
            />
            {fieldErrors.identityEndpoint ? (
              <p role="alert" className="mt-1 text-xs font-medium text-error">
                {fieldErrors.identityEndpoint}
              </p>
            ) : null}
          </FormField>
        ) : null}

        {sysMode === ExecutionMode.ServerActAs ? (
          <FormField id={sysHandshakeId} label={t('copilotHandshakeEndpointLabel')} errorKey={null}>
            <Input
              id={sysHandshakeId}
              dir="ltr"
              value={sysHandshakeEndpoint}
              aria-invalid={Boolean(fieldErrors.handshakeEndpoint)}
              onChange={(e) => {
                setSysHandshakeEndpoint(e.target.value);
                clearError('handshakeEndpoint');
              }}
            />
            {fieldErrors.handshakeEndpoint ? (
              <p role="alert" className="mt-1 text-xs font-medium text-error">
                {fieldErrors.handshakeEndpoint}
              </p>
            ) : null}
          </FormField>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {onCancel ? (
            <Button type="button" variant="outline" disabled={creating} onClick={onCancel}>
              {t('aiCancel')}
            </Button>
          ) : null}
          <Button type="submit" disabled={creating}>
            {creating ? <Spinner /> : <AddCircleIcon aria-hidden="true" className="size-4" />}
            <span>{t('copilotCreateSystemButton')}</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
